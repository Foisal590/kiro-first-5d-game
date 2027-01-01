class_name CameraRig
extends Node3D
## Third-person follow camera: smoothed follow, drag/mouse orbit, auto-recentre behind the
## player, terrain clearance, trauma shake, cinematic shots and a dialogue dolly.

var cam: Camera3D
var target: Node3D
var yaw := PI
var pitch := -0.18
var distance := 3.8
var want_distance := 3.8
var height := 1.55
var fov_kick := 0.0
var trauma := 0.0
var _focus := Vector3.ZERO
var _manual_t := 0.0
var _cine := false
var _cine_pos := Vector3.ZERO
var _cine_look := Vector3.ZERO
var _cine_t := 0.0
var _heading := 0.0
var auto_follow := true
var _dist_eff := 3.8
## Camera views cycled by the camera button (GTA style): normal, far, close.
var view := 0
var base_distance := 3.8
var base_height := 1.55
const VIEW_SCALE := [1.0, 1.6, 0.62]


var fill: OmniLight3D


func _ready() -> void:
	fill = OmniLight3D.new()
	fill.light_color = Color("fff4e6")
	fill.light_energy = 0.0
	fill.omni_range = 9.0
	fill.shadow_enabled = false
	add_child(fill)
	cam = Camera3D.new()
	cam.fov = 62.0
	cam.near = 0.08
	cam.far = 900.0
	add_child(cam)
	cam.make_current()


func look(delta_px: Vector2) -> void:
	var s: float = 0.0042 * GS.settings.sensitivity
	yaw -= delta_px.x * s
	pitch = clampf(pitch - delta_px.y * s, -1.05, 0.45)
	_manual_t = 1.6


## Sets the follow distance for on-foot or a vehicle; the chosen view scales it.
func set_base(dist: float, h: float) -> void:
	base_distance = dist
	base_height = h
	_apply_view()


func cycle_view() -> void:
	view = (view + 1) % VIEW_SCALE.size()
	_apply_view()


func _apply_view() -> void:
	want_distance = base_distance * VIEW_SCALE[view]
	height = base_height * (1.0 + (VIEW_SCALE[view] - 1.0) * 0.35)


func set_heading(h: float) -> void:
	_heading = h


func snap() -> void:
	if target:
		_focus = target.global_position + Vector3(0, height, 0)
		yaw = _heading + PI
	_update(0.0, true)


func shake(amount: float) -> void:
	if GS.settings.camera_motion == "full":
		trauma = minf(1.0, trauma + amount)


## Cinematic shot: camera moves to `pos` looking at `look_at` until release().
func cine(pos: Vector3, look_at_p: Vector3) -> void:
	_cine = true
	_cine_pos = pos
	_cine_look = look_at_p
	_cine_t = 0.0


func release() -> void:
	_cine = false


func in_cine() -> bool:
	return _cine


func _process(delta: float) -> void:
	_update(delta, false)


func _update(delta: float, instant: bool) -> void:
	if target == null:
		return
	var moving := false
	if "speed" in target:
		moving = absf(target.speed) > 0.6
	_manual_t = maxf(0.0, _manual_t - delta)
	if auto_follow and moving and _manual_t <= 0.0 and not _cine:
		var want := _heading + PI
		var riding: bool = target.get("vehicle") != null
		yaw = lerp_angle(yaw, want, 1.0 - exp(-(2.6 if riding else 1.6) * delta))
		pitch = lerpf(pitch, -0.2, 1.0 - exp(-1.0 * delta))
	var goal := target.global_position + Vector3(0, height, 0)
	_focus = goal if instant else _focus.lerp(goal, 1.0 - exp(-12.0 * delta))
	distance = lerpf(distance, want_distance, 1.0 - exp(-3.0 * delta)) if not instant else want_distance
	var dir := Vector3(sin(yaw) * cos(pitch), -sin(pitch), cos(yaw) * cos(pitch))
	var d_eff := distance
	var obs: Obstacles = target.get("game").world.obstacles if target.get("game") else null
	if obs:
		# pull in when a building footprint sits between the player and the camera
		var steps := 8
		for i in range(1, steps + 1):
			var k := float(i) / steps
			var q := _focus + dir * distance * k
			if q.y < _focus.y + 2.2 and obs.blocked(Vector2(q.x, q.z), 0.25):
				d_eff = maxf(1.2, distance * (k - 1.0 / steps))
				break
	_dist_eff = lerpf(_dist_eff, d_eff, 1.0 - exp(-(14.0 if d_eff < _dist_eff else 3.0) * maxf(delta, 0.016))) if not instant else d_eff
	var pos := _focus + dir * _dist_eff
	var gy := DB.ground_at(pos.x, pos.z) + 0.45
	var wy := DB.water_surface(pos.x, pos.z) + 0.35
	pos.y = maxf(pos.y, maxf(gy, wy))
	var xf := Transform3D.IDENTITY
	if _cine:
		_cine_t += delta
		var k := 1.0 - exp(-3.2 * delta)
		var sway := Vector3.ZERO
		if GS.settings.camera_motion == "full":
			sway = Vector3(sin(_cine_t * 0.7) * 0.03, sin(_cine_t * 1.1) * 0.02, 0)
			_cine_pos = _cine_pos.lerp(_cine_look, delta * 0.012)
		var p := cam.global_position.lerp(_cine_pos + sway, k) if not instant else _cine_pos
		xf = Transform3D(Basis.IDENTITY, p).looking_at(_cine_look, Vector3.UP)
	else:
		xf = Transform3D(Basis.IDENTITY, pos).looking_at(_focus, Vector3.UP)
	if trauma > 0.0:
		var tt := Time.get_ticks_msec() * 0.001
		var s := trauma * trauma
		xf.origin += xf.basis * Vector3(sin(tt * 37.0) * 0.12 * s, sin(tt * 43.0) * 0.08 * s, 0)
		trauma = maxf(0.0, trauma - delta * 1.8)
	cam.global_transform = xf
	fill.global_position = xf.origin + xf.basis * Vector3(0.6, 0.5, 0.0)
	fill.light_energy = lerpf(fill.light_energy, 0.9 if _cine else 0.0, 1.0 - exp(-4.0 * maxf(delta, 0.016)))
	fill.visible = fill.light_energy > 0.02
	cam.fov = lerpf(cam.fov, 62.0 + fov_kick, 1.0 - exp(-5.0 * delta))
	Audio.listener_pos = xf.origin
