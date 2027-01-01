class_name Player
extends Node3D
## The playable character: walk / run / sprint with stamina, jump, swim (tread and crawl),
## punch combo and push, monsoon mud slips, and riding vehicles. Movement is analytic
## (baked ground height + 2D obstacles) so it costs almost nothing on phones.

const KIND_FOR := {"rahim": "rahim", "sumon": "sumon", "mitu": "mitu", "kalu": "kalu", "oc": "oc", "murobbi": "murobbi"}
const WALK := 1.7
const RUN := 4.3
const SPRINT := 6.9

var game: Node
var model: Humanoid
var char_id := "rahim"
var speed := 0.0
var heading := 0.0
var stamina := 100.0
var winded := false
var swimming := false
var vehicle: Node3D = null
var control := true
var hp := 100.0
var down_t := 0.0
var wet := 0.0
var sprinting := false
var _vy := 0.0
var _air := 0.0
var _combo := 0
var _combo_t := 0.0
var _hit_pending := false
var _hit_kind := ""
var _regen_delay := 0.0
var _turn_acc := 0.0
var _last_heading := 0.0
var _slip_t := 0.0
var _vel := Vector2.ZERO


func setup(g: Node, id: String) -> void:
	game = g
	set_character(id)


func set_character(id: String) -> void:
	char_id = id
	if model:
		model.queue_free()
	model = Humanoid.create(KIND_FOR.get(id, "man"))
	add_child(model)


func teleport(p: Vector2, face := NAN) -> void:
	position = Vector3(p.x, DB.ground_at(p.x, p.y), p.y)
	_vel = Vector2.ZERO
	if not is_nan(face):
		heading = face
		rotation.y = heading


func ground_pos() -> Vector2:
	return Vector2(position.x, position.z)


func _process(delta: float) -> void:
	if vehicle != null:
		speed = vehicle.speed
		model.speed = absf(vehicle.speed)
		position = vehicle.position
		heading = vehicle.rotation.y
		game.rig.set_heading(heading)
		stamina = minf(100.0, stamina + 10.0 * delta)
		return
	var c: Controls = game.controls
	var mv := c.move_vec() if control and down_t <= 0.0 else Vector2.ZERO
	var rig: CameraRig = game.rig
	var f := Vector2(-sin(rig.yaw), -cos(rig.yaw))
	var r := Vector2(-f.y, f.x)
	var dir := f * mv.y + r * mv.x
	var mag := mv.length()
	var depth := DB.water_depth(position.x, position.z)
	swimming = depth > DB.SWIM_DEPTH
	sprinting = c.is_held("sprint") and mag > 0.2 and not winded and control
	var target := 0.0
	if swimming:
		target = (3.0 if sprinting else 1.5) * mag
	else:
		target = (SPRINT if sprinting else (WALK + (RUN - WALK) * clampf((mag - 0.35) / 0.55, 0.0, 1.0))) * mag / maxf(mag, 0.001) * minf(1.0, mag * 1.6)
		if winded:
			target = minf(target, 2.4)
		target *= game.world.mud_factor(position.x, position.z)
	if model.busy() and model.action in ["punch_l", "punch_r", "hook", "push", "lathi"]:
		target *= 0.25
	if _slip_t > 0.0:
		_slip_t -= delta
		target *= 0.2
	if down_t > 0.0:
		down_t -= delta
		target = 0.0
		if down_t <= 0.0:
			model.state = "move"
			hp = 60.0
	# stamina
	if sprinting:
		stamina -= (20.0 if swimming else 16.0) * delta
		_regen_delay = 0.7
		if stamina <= 0.0:
			stamina = 0.0
			winded = true
			Audio.sfx("pant", 0.6, 0.05)
	else:
		_regen_delay -= delta
		if _regen_delay <= 0.0:
			stamina = minf(100.0, stamina + (9.0 if winded else 15.0) * delta)
	if winded and stamina >= 35.0:
		winded = false
	# velocity with inertia, faster turn-in than slow-down
	var want := dir.normalized() * target if mag > 0.05 else Vector2.ZERO
	var acc := 14.0 if want.length() > _vel.length() else 9.0
	if game.world.muddy and not swimming:
		acc *= 0.55
	_vel = _vel.move_toward(want, acc * delta)
	speed = _vel.length()
	if speed > 0.1:
		var h := atan2(_vel.x, _vel.y)
		var nh := lerp_angle(heading, h, 1.0 - exp(-(12.0 if speed < 5.0 else 7.0) * delta))
		_turn_acc = maxf(0.0, _turn_acc - delta * 2.0) + absf(angle_difference(heading, nh))
		heading = nh
	_mud_slip()
	var p := ground_pos() + _vel * delta
	p = game.world.obstacles.resolve(p, 0.34, swimming)
	_vel = (p - ground_pos()) / maxf(delta, 0.0001) if delta > 0.0 else _vel
	# vertical
	var g := DB.ground_at(p.x, p.y)
	var y := g
	if swimming:
		y = DB.water_surface(p.x, p.y) - 1.32
		_air = 0.0
		_vy = 0.0
		wet = 1.0
	else:
		if c.consume("jump") and _air <= 0.001 and control and down_t <= 0.0:
			_vy = 4.6
			Audio.sfx("jump", 0.35)
		if _air > 0.0 or _vy > 0.0:
			_vy -= 13.0 * delta
			_air = maxf(0.0, _air + _vy * delta)
			if _air <= 0.0:
				_vy = 0.0
		y = g + _air
		wet = maxf(0.0, wet - delta / 25.0) if GS.s.rain < 0.3 else minf(1.0, wet + delta * 0.05)
	position = Vector3(p.x, lerpf(position.y, y, 1.0 - exp(-18.0 * delta)) if not swimming else lerpf(position.y, y, 1.0 - exp(-6.0 * delta)), p.y)
	rotation.y = heading
	_fight(delta, c)
	_animate(delta)


func _mud_slip() -> void:
	if not game.world.muddy or swimming or _slip_t > 0.0:
		return
	if sprinting and _turn_acc > 1.6 and game.world.mud_factor(position.x, position.z) < 0.9:
		_turn_acc = 0.0
		_slip_t = 0.8
		model.play("stagger", 0.8)
		_vel *= 0.3
		Audio.sfx("squelch", 0.8)
		game.fx_splash(position, Color("6e5640"))
		if randf() < 0.5:
			game.toast({"bn": "কাদায় পিছলে গেলেন! বর্ষায় আস্তে দৌড়ান।", "en": "Slipped in the mud! Run slower in the monsoon."})


func _fight(delta: float, c: Controls) -> void:
	_combo_t -= delta
	if not control or down_t > 0.0 or swimming:
		return
	if c.consume("punch") and (not model.busy() or model.action_t > model.action_len * 0.55):
		_combo = (_combo % 3) + 1 if _combo_t > 0.0 else 1
		_combo_t = 0.75
		var a: String = ["punch_r", "punch_l", "hook"][_combo - 1]
		model.play(a, 0.46 if _combo == 3 else 0.32)
		_hit_pending = true
		_hit_kind = a
		stamina = maxf(0.0, stamina - 3.0)
		Audio.sfx("whoosh", 0.4)
	elif c.consume("push") and not model.busy():
		model.play("push", 0.45)
		_hit_pending = true
		_hit_kind = "push"
	if _hit_pending and model.action_t >= model.action_len * 0.42:
		_hit_pending = false
		var dmg := 24.0 if _hit_kind == "hook" else (0.0 if _hit_kind == "push" else 11.0)
		game.melee(self, 1.45, dmg, _hit_kind == "hook", _hit_kind == "push")


func take_hit(dmg: float, from: Vector3, knock: bool) -> void:
	if down_t > 0.0:
		return
	hp -= dmg
	var away := Vector2(position.x - from.x, position.z - from.z).normalized()
	_vel += away * (4.0 if knock else 2.0)
	game.rig.shake(0.35)
	if GS.settings.vibration and GS.is_mobile:
		Input.vibrate_handheld(35)
	if hp <= 0.0 or knock and hp < 40.0:
		down_t = 2.2
		model.state = "down"
		hp = 0.0
	else:
		model.play("stagger", 0.45)


func _animate(_delta: float) -> void:
	model.speed = speed
	model.winded = winded
	model.set_wet(wet)
	if down_t > 0.0:
		return
	if swimming:
		model.state = "swim"
		model.swim_moving = speed > 0.4
		model.rotation.x = lerpf(model.rotation.x, 1.15 if model.swim_moving else 0.25, 0.1)
		model.position.y = 0.0
	else:
		model.state = "move"
		model.rotation.x = lerpf(model.rotation.x, 0.0, 0.2)
	game.rig.set_heading(heading)
	game.rig.fov_kick = 6.0 if sprinting and speed > 5.5 else 0.0


## Vehicles call these; the rider sits on the vehicle's seat node.
func mount(v: Node3D, seat: Node3D, pose: String) -> void:
	vehicle = v
	model.state = pose
	remove_child(model)
	seat.add_child(model)
	var sit := pose in ["pedal", "drive", "ride", "sit"]
	model.transform = Transform3D(Basis.IDENTITY, Vector3(0, -0.92 if sit else 0.0, -0.12 if sit else 0.0))
	game.rig.want_distance = 5.6 if pose != "row" else 7.0
	Audio.set_vehicle_song(v.kind != "nouka")


func dismount(at: Vector2) -> void:
	if vehicle == null:
		return
	var parent := model.get_parent()
	parent.remove_child(model)
	add_child(model)
	model.transform = Transform3D.IDENTITY
	model.state = "move"
	heading = vehicle.rotation.y
	vehicle = null
	Audio.set_vehicle_song(false)
	teleport(at, heading)
	game.rig.want_distance = 3.8
