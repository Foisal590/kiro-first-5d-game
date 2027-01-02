class_name Vehicle
extends Node3D
## Rideable vehicles: detailed glTF models from scripts/godot/make-vehicles.py (wheel, fork,
## crank and oar pivots plus rider anchors in assets/vehicles/vehicles.json), GTA-style
## handling (gas, brake then reverse, handbrake slide, speed-sensitive steering, lateral grip),
## yoked bullocks and horse that walk at the cart's speed, and a posed rider whose feet and
## hands are placed on pedals, pegs, grips, oar or cart handles by IK.
## Kinds: cycle, rickshaw, cng, van, bike, nouka, thela, gorur, tomtom.

const SPEC := {
	"cycle": {"max": 9.0, "acc": 6.0, "turn": 2.6, "r": 0.7, "pose": "pedal", "bell": "bell", "bn": "সাইকেল", "en": "cycle", "gear": 2.2},
	"rickshaw": {"max": 7.5, "acc": 4.0, "turn": 1.9, "r": 1.1, "pose": "pedal", "bell": "bell", "bn": "রিকশা", "en": "rickshaw", "gear": 2.6},
	"cng": {"max": 14.0, "acc": 7.0, "turn": 1.8, "r": 1.3, "pose": "drive", "bell": "horn", "bn": "সিএনজি", "en": "CNG"},
	"van": {"max": 13.0, "acc": 6.0, "turn": 1.5, "r": 1.8, "pose": "drive", "bell": "horn", "bn": "মাইকিং ভ্যান", "en": "miking van"},
	"bike": {"max": 16.0, "acc": 8.0, "turn": 2.4, "r": 0.8, "pose": "ride", "bell": "horn", "bn": "মোটরসাইকেল", "en": "motorbike"},
	"nouka": {"max": 3.4, "acc": 1.4, "turn": 0.85, "r": 1.5, "pose": "row", "bell": "none", "water": true, "bn": "নৌকা", "en": "boat"},
	"thela": {"max": 3.0, "acc": 1.6, "turn": 1.3, "r": 1.1, "pose": "carry", "bell": "none", "bn": "ঠেলাগাড়ি", "en": "push cart"},
	"gorur": {"max": 2.6, "acc": 1.0, "turn": 0.9, "r": 1.7, "pose": "sit", "bell": "bell", "bn": "গরুর গাড়ি", "en": "bullock cart"},
	"tomtom": {"max": 6.5, "acc": 2.2, "turn": 1.2, "r": 1.5, "pose": "sit", "bell": "bell", "bn": "টমটম (ঘোড়ার গাড়ি)", "en": "horse cart"},
}
## Lateral grip per second (higher = less sliding) and how strongly the handbrake frees the rear.
const GRIP := {"cycle": 9.0, "bike": 8.0, "rickshaw": 7.0, "cng": 7.5, "van": 7.0, "nouka": 1.4, "thela": 12.0, "gorur": 14.0, "tomtom": 10.0}
const FOUR_WHEEL := ["cng", "van", "rickshaw"]
const C := Builders.C
const TYRE := Color("1d1d1d")
const STEEL := Color("9aa1a8")
const CHROME := Color("d0d4d8")

static var _cache: Dictionary = {}
static var _meta: Dictionary = {}
static var _glb: Dictionary = {}

var kind := "cycle"
var spec: Dictionary
var speed := 0.0
var steer := 0.0
var seat: Node3D
var body: MeshInstance3D
var fork: Node3D
var crank: Node3D
var oar: Node3D
var wheels: Array[Node3D] = []
var wheel_r: Array[float] = []
var anchors: Dictionary = {}
var game: Node
var rider: Node3D = null
var rider_model: Humanoid = null
var driver_npc: Node3D = null
var ai_route := PackedVector2Array()
var ai_i := 0
var parked := true
var stuck := 0.0
var crank_angle := 0.0
var throttle_in := 0.0
var _stuck_push := 0.0
var _last_throttle := 0.0
var _bob := 0.0
var _stroke := 0.0
var vel := Vector2.ZERO
var slip := 0.0
var brake_in := 0.0
var handbrake := false
var pullers: Array[Animal] = []
var _dust: CPUParticles3D
## Boarding animation: +1 getting on, -1 getting off, 0 idle. Times in seconds.
var _board := 0
var _board_t := 0.0
var _board_from := Vector3.ZERO
var _board_side := Vector3.ZERO
var _board_seat := Vector3.ZERO
var _board_exit := Vector2.ZERO
const WALK_T := 0.45
const CLIMB_T := 0.75
const STRADDLE := ["cycle", "bike"]


static func create(k: String, g: Node, tint := Color.WHITE) -> Vehicle:
	var v := Vehicle.new()
	v.kind = k
	v.game = g
	v.spec = SPEC[k]
	v._build(tint)
	return v


func display_name() -> String:
	return GS.tt(spec.bn, spec.en)


func _build(_tint: Color) -> void:
	seat = Node3D.new()
	add_child(seat)
	if _meta.is_empty():
		_meta = JSON.parse_string(FileAccess.get_file_as_string("res://assets/vehicles/vehicles.json"))
	var m: Dictionary = _meta[kind]
	if not _glb.has(kind):
		_glb[kind] = load("res://assets/vehicles/%s.glb" % kind)
	var inst: Node3D = _glb[kind].instantiate()
	add_child(inst)
	_dress(inst)
	for w: Dictionary in m.wheels:
		wheels.append(_part(inst, w.node))
		wheel_r.append(float(w.r))
	fork = _part(inst, "Fork")
	crank = _part(inst, "Crank")
	oar = _part(inst, "Oar")
	for k: String in m.anchors:
		var v: Variant = m.anchors[k]
		anchors[k] = Vector3(v[0], v[1], v[2]) if v is Array else v
	if fork and anchors.has("wheel_tilt"):
		fork.rotation.x = anchors.wheel_tilt
	for a: Dictionary in m.get("animals", []):
		var an := Animal.create(a.kind, Color(a.coat), Color(a.coat2))
		an.mode = "pull"
		an.position = Vector3(a.at[0], a.at[1], a.at[2])
		add_child(an)
		pullers.append(an)
	var sz: Variant = m.get("shadow")
	if sz != null:
		var sh := MeshInstance3D.new()
		var q := QuadMesh.new()
		q.size = Vector2(sz[0], sz[1])
		q.orientation = PlaneMesh.FACE_Y
		sh.mesh = q
		sh.material_override = _shadow_mat()
		sh.position.y = 0.04
		sh.visibility_range_end = 50.0
		sh.cast_shadow = GeometryInstance3D.SHADOW_CASTING_SETTING_OFF
		add_child(sh)
	if kind in ["cng", "van", "bike", "rickshaw", "tomtom", "gorur", "cycle"]:
		_dust = CPUParticles3D.new()
		_dust.amount = 24
		_dust.lifetime = 0.9
		_dust.emitting = false
		_dust.local_coords = false
		_dust.direction = Vector3(0, 1, 0)
		_dust.spread = 50.0
		_dust.initial_velocity_min = 0.4
		_dust.initial_velocity_max = 1.2
		_dust.gravity = Vector3(0, 0.3, 0)
		_dust.scale_amount_min = 0.5
		_dust.scale_amount_max = 1.2
		var dm := QuadMesh.new()
		dm.size = Vector2(0.45, 0.45)
		var mm := StandardMaterial3D.new()
		mm.shading_mode = BaseMaterial3D.SHADING_MODE_UNSHADED
		mm.transparency = BaseMaterial3D.TRANSPARENCY_ALPHA
		mm.billboard_mode = BaseMaterial3D.BILLBOARD_ENABLED
		mm.albedo_color = Color(0.62, 0.52, 0.4, 0.28)
		mm.vertex_color_use_as_albedo = true
		dm.material = mm
		_dust.mesh = dm
		var fade := Gradient.new()
		fade.set_color(0, Color(1, 1, 1, 0.9))
		fade.set_color(1, Color(1, 1, 1, 0))
		_dust.color_ramp = fade
		_dust.position = Vector3(0, 0.1, -0.5)
		add_child(_dust)


static var _shadow_m: StandardMaterial3D


## Finds "Name" or "Parent/Name" anywhere under the imported glTF scene.
static func _part(root: Node, path: String) -> Node3D:
	var bits := path.split("/")
	var n: Node = root.find_child(bits[0], true, false)
	for i in range(1, bits.size()):
		if n == null:
			return null
		n = n.get_node_or_null(NodePath(bits[i]))
	return n as Node3D


static func _shadow_mat() -> StandardMaterial3D:
	if _shadow_m == null:
		_shadow_m = StandardMaterial3D.new()
		_shadow_m.shading_mode = BaseMaterial3D.SHADING_MODE_UNSHADED
		_shadow_m.transparency = BaseMaterial3D.TRANSPARENCY_ALPHA
		var g := GradientTexture2D.new()
		g.fill = GradientTexture2D.FILL_RADIAL
		g.fill_from = Vector2(0.5, 0.5)
		g.fill_to = Vector2(0.5, 0.0)
		var gr := Gradient.new()
		gr.set_color(0, Color(0, 0, 0, 0.42))
		gr.set_color(1, Color(0, 0, 0, 0))
		g.gradient = gr
		_shadow_m.albedo_texture = g
	return _shadow_m


func _dress(n: Node) -> void:
	if n is MeshInstance3D:
		var mi: MeshInstance3D = n
		mi.material_override = MeshKit.material_local()
		var wheel := String(mi.get_parent().name).begins_with("W")
		mi.visibility_range_end = 70.0 if wheel else 150.0
		mi.cast_shadow = GeometryInstance3D.SHADOW_CASTING_SETTING_ON if GS.settings.quality != "low" else GeometryInstance3D.SHADOW_CASTING_SETTING_OFF
	for c in n.get_children():
		_dress(c)


# ---------------------------------------------------------------- riding

func seat_model(m: Humanoid) -> void:
	rider_model = m
	if m.get_parent():
		m.get_parent().remove_child(m)
	add_child(m)
	var pose: String = spec.pose
	m.state = pose
	m.rotation = Vector3.ZERO
	if anchors.has("walk"):
		m.position = anchors.walk
	else:
		var s: Vector3 = anchors.seat
		m.position = s - m.pelvis_rest() + Vector3(0, 0, 0.06 if pose != "row" else 0.0)
	_update_rider(0.0)


func unseat_model() -> Humanoid:
	var m := rider_model
	rider_model = null
	if m:
		m.ik = {}
		remove_child(m)
	return m


func boarding() -> bool:
	return _board != 0


## Where a rider stands to get on or off: beside the seat on the left (+x), on the ground.
func _side_point() -> Vector3:
	var s: Vector3 = anchors.get("seat", Vector3(0, 1, 0))
	var out := float(spec.r) * 0.55 + 0.45
	if kind in ["cng", "van", "tomtom", "gorur", "rickshaw"]:
		out = float(spec.r) * 0.75 + 0.5
	return Vector3(out, 0, s.z - (0.15 if kind in STRADDLE else 0.0))


func enter_player(p: Player, animated := false) -> void:
	if driver_npc and is_instance_valid(driver_npc):
		var d: Node3D = driver_npc
		driver_npc = null
		d.call("hop_off", self)
	rider = p
	parked = false
	ai_route = PackedVector2Array()
	var start := p.global_position
	p.mount(self, seat, spec.pose)
	Audio.sfx("bell" if spec.bell == "bell" else "engine_start", 0.6)
	if animated and kind not in ["thela", "nouka"] and rider_model:
		_board = 1
		_board_t = 0.0
		_board_seat = rider_model.position
		_board_side = _side_point() - rider_model.pelvis_rest() * Vector3(0, 0, 0)
		_board_side.y = 0.0
		_board_from = to_local(start)
		_board_from.y = 0.0
		if _board_from.distance_to(_board_side) > 3.0:
			_board_from = _board_side + (_board_from - _board_side).normalized() * 3.0
		rider_model.ik = {}
		rider_model.state = "move"


func exit_player(animated := false) -> void:
	if rider == null or _board != 0:
		return
	if animated and kind not in ["thela", "nouka"] and rider_model and absf(speed) < 2.5:
		var sp := _side_point()
		var w := to_global(sp)
		if not game.world.obstacles.blocked(Vector2(w.x, w.z), 0.4) and DB.water_depth(w.x, w.z) < 0.3:
			_board = -1
			_board_t = 0.0
			_board_seat = rider_model.position
			_board_side = sp
			_board_exit = Vector2(w.x, w.z)
			rider_model.ik = {}
			return
	_finish_exit(Vector2.INF)


func _finish_exit(at_pt: Vector2) -> void:
	var p: Player = rider
	rider = null
	var side := Basis(Vector3.UP, rotation.y) * Vector3(-spec.r - 0.6, 0, 0)
	var at := Vector2(position.x + side.x, position.z + side.z)
	if kind == "nouka":
		at = _bank_point()
	if at_pt != Vector2.INF:
		at = at_pt
	speed = 0.0
	vel = Vector2.ZERO
	parked = true
	_board = 0
	p.dismount(at)


## Steps the boarding animation: walk to the side of the seat, then climb on (straddle
## two-wheelers swing the right leg over, the rest step up), or the reverse when getting off.
func _tick_board(delta: float) -> void:
	var m := rider_model
	if m == null:
		_board = 0
		return
	_board_t += delta
	if _board > 0:
		if _board_t < WALK_T:
			var k := _board_t / WALK_T
			m.state = "move"
			m.speed = 1.3
			m.position = _board_from.lerp(_board_side, k)
			var d := _board_side - _board_from
			m.rotation.y = lerp_angle(atan2(d.x, d.z) if d.length() > 0.05 else 0.0, 0.0, k * k)
		else:
			var k := clampf((_board_t - WALK_T) / CLIMB_T, 0.0, 1.0)
			var e := k * k * (3.0 - 2.0 * k)
			m.state = spec.pose
			m.speed = 0.0
			m.rotation.y = 0.0
			var arc := sin(k * PI) * (0.18 if kind in STRADDLE else 0.28)
			m.position = _board_side.lerp(_board_seat, e) + Vector3(0, arc, 0)
			m.leg_over = sin(k * PI) if kind in STRADDLE else 0.0
			m.step_up = sin(k * PI) if kind not in STRADDLE else 0.0
			if k >= 1.0:
				_board = 0
				m.leg_over = 0.0
				m.step_up = 0.0
				m.position = _board_seat
	else:
		var k := clampf(_board_t / CLIMB_T, 0.0, 1.0)
		var e := k * k * (3.0 - 2.0 * k)
		m.state = "move" if k > 0.55 else spec.pose
		m.speed = 0.0
		var arc := sin(k * PI) * (0.18 if kind in STRADDLE else 0.25)
		m.position = _board_seat.lerp(_board_side - Vector3(0, 0, 0), e) + Vector3(0, arc, 0)
		m.position.y = lerpf(_board_seat.y, 0.0, e) + arc
		m.leg_over = sin(k * PI) if kind in STRADDLE else 0.0
		m.step_up = sin(k * PI) if kind not in STRADDLE else 0.0
		if k >= 1.0:
			m.leg_over = 0.0
			m.step_up = 0.0
			_finish_exit(_board_exit)


func _bank_point() -> Vector2:
	for r in range(2, 20):
		for i in 12:
			var a := TAU * i / 12.0
			var q := Vector2(position.x, position.z) + Vector2(cos(a), sin(a)) * r
			if DB.water_depth(q.x, q.y) < 0.4:
				return q
	return Vector2(position.x, position.z)


func honk() -> void:
	match spec.bell:
		"bell":
			Audio.sfx("bell", 0.8, 0.05)
		"horn":
			Audio.sfx("horn_" + ("bike" if kind == "bike" else "cng"), 0.8, 0.03)


## Local point (vehicle space, optionally on the fork) to the rider model's local space.
func _to_model(p: Vector3, on_fork := false) -> Vector3:
	var v := fork.transform * p if on_fork and fork else p
	return rider_model.transform.affine_inverse() * v


func _update_rider(delta: float) -> void:
	var m := rider_model
	if m == null:
		return
	m.speed = absf(speed)
	m.pedal_phase = crank_angle
	var t: Dictionary = {}
	match kind:
		"cycle", "rickshaw":
			var bb: Vector3 = anchors.bb
			var r: float = anchors.crank_r
			var px: float = anchors.pedal_x
			for s: String in ["l", "r"]:
				var a := crank_angle + (0.0 if s == "l" else PI)
				var side := 1.0 if s == "l" else -1.0
				var pedal := bb + Vector3(side * px, sin(a) * r, cos(a) * r)
				t["foot_" + s] = _to_model(pedal + Vector3(0, 0.075, -0.03))
			if kind == "cycle" and absf(speed) < 0.25 and throttle_in < 0.1 and rider != null:
				t.foot_l = _to_model(Vector3(0.36, 0.08, 0.05))
			t.hand_l = _to_model(anchors.grip_l, true)
			t.hand_r = _to_model(anchors.grip_r, true)
		"bike", "cng", "van":
			t.foot_l = _to_model(anchors.foot_l)
			t.foot_r = _to_model(anchors.foot_r)
			t.hand_l = _to_model(anchors.grip_l, true)
			t.hand_r = _to_model(anchors.grip_r, true)
		"thela":
			t.hand_l = _to_model(anchors.hand_l)
			t.hand_r = _to_model(anchors.hand_r)
		"gorur", "tomtom":
			t.foot_l = _to_model(anchors.foot_l)
			t.foot_r = _to_model(anchors.foot_r)
			t.hand_l = _to_model(anchors.hand_l)
			t.hand_r = _to_model(anchors.hand_r)
		"nouka":
			var sw := sin(_stroke)
			var grip := Vector3(0.3 + 0.1 * sw, 1.18 + 0.05 * cos(_stroke), -1.25 + 0.28 * sw)
			t.hand_r = _to_model(grip + Vector3(-0.12, 0, 0))
			t.hand_l = _to_model(grip + Vector3(0.1, 0.02, 0.12))
	m.ik = t


func _process(delta: float) -> void:
	var gas := 0.0
	var brk := 0.0
	var turn := 0.0
	var boost := false
	handbrake = false
	if rider:
		var c: Controls = game.controls
		var mv := c.move_vec()
		gas = clampf(maxf(mv.y, 0.0) + (1.0 if c.is_held("gas") else 0.0), 0.0, 1.0)
		brk = clampf(maxf(-mv.y, 0.0) + (1.0 if c.is_held("brake") else 0.0), 0.0, 1.0)
		turn = -mv.x
		boost = c.is_held("sprint")
		handbrake = c.is_held("handbrake")
	elif driver_npc and ai_route.size() > 1:
		var tgt := ai_route[ai_i]
		var me := Vector2(position.x, position.z)
		if me.distance_to(tgt) < 4.0:
			ai_i += 1
			if ai_i >= ai_route.size():
				ai_route.reverse()
				ai_i = 1
			tgt = ai_route[ai_i]
		var want := atan2(tgt.x - me.x, tgt.y - me.y)
		turn = clampf(angle_difference(rotation.y, want) * 2.0, -1.0, 1.0)
		gas = 0.55 * (1.0 - absf(turn) * 0.4)
		var pp: Vector2 = game.player_pos()
		var fwd := Vector2(sin(rotation.y), cos(rotation.y))
		var rel := pp - me
		if rel.length() < 7.0 and rel.dot(fwd) > 0.0:
			gas = 0.0
			brk = 0.6
			if randf() < 0.01:
				honk()
	if _board != 0:
		_tick_board(delta)
		speed = move_toward(speed, 0.0, delta * 8.0)
		vel = vel.move_toward(Vector2.ZERO, delta * 8.0)
		return
	throttle_in = gas
	brake_in = brk
	if parked and rider == null and driver_npc == null:
		speed = move_toward(speed, 0.0, delta * 6.0)
		vel = vel.move_toward(Vector2.ZERO, delta * 6.0)
		if speed == 0.0 and rider_model == null:
			for an in pullers:
				an.speed = 0.0
			return
	_drive(delta, gas, brk, turn, boost)
	_animate(delta)


func _animate(delta: float) -> void:
	for i in wheels.size():
		wheels[i].rotation.x += speed / wheel_r[i] * delta
	for an in pullers:
		an.speed = absf(speed) * (1.0 if kind == "gorur" else 0.85)
	if _dust:
		_dust.emitting = (absf(slip) > 1.6 or (absf(speed) > 7.0 and not game.world.muddy)) and GS.settings.quality != "low"
	if crank:
		var rr: float = wheel_r[0] if not wheel_r.is_empty() else 0.34
		var cad := speed / rr / float(spec.get("gear", 2.2))
		if throttle_in > 0.1 and absf(speed) < 1.5:
			cad = maxf(cad, 3.5 * throttle_in)
		crank_angle = fposmod(crank_angle + cad * delta, TAU)
		crank.rotation.x = crank_angle
	if fork:
		var steer_vis := steer * (0.45 if kind != "van" else 2.2)
		if kind == "van":
			fork.rotation = Vector3(anchors.wheel_tilt, 0, steer_vis)
		else:
			fork.rotation.y = steer_vis
	if oar:
		_stroke += delta * (1.2 + absf(speed) * 0.9) * (1.0 if rider_model else 0.0)
		oar.rotation = Vector3(0.35 * sin(_stroke), 0.25 * cos(_stroke), 0)
	if kind in ["cycle", "bike"]:
		var lean := -steer * clampf(absf(speed) / 6.0, 0.0, 1.0) * (0.24 if kind == "cycle" else 0.34)
		if kind == "cycle" and absf(speed) < 0.25 and rider != null and throttle_in < 0.1:
			lean = 0.1
		elif kind == "cycle":
			lean += 0.025 * sin(crank_angle) * clampf(throttle_in, 0.0, 1.0)
		rotation.z = lerpf(rotation.z, lean, 1.0 - exp(-6.0 * delta))
	elif kind in ["cng", "van", "rickshaw"]:
		# body roll against the turn and pitch under braking
		var roll := steer * clampf(absf(speed) / float(spec.max), 0.0, 1.0) * 0.05
		rotation.z = lerpf(rotation.z, roll, 1.0 - exp(-4.0 * delta))
	_update_rider(delta)


func _drive(delta: float, gas: float, brk: float, turn: float, boost: bool) -> void:
	var mx: float = spec.max * (1.25 if boost and kind in ["cng", "bike", "van"] else 1.0)
	var mud: float = game.world.mud_factor(position.x, position.z)
	if kind in ["cycle", "rickshaw", "thela", "gorur", "tomtom"]:
		mx *= mud
	elif kind != "nouka":
		mx *= lerpf(1.0, mud, 0.5)
	if stuck > 0.0:
		if gas > 0.6 and _last_throttle <= 0.6:
			_stuck_push += 1.0
			Audio.sfx("squelch", 0.6)
		if _stuck_push >= 6.0:
			stuck = 0.0
			game.toast({"bn": "ছাড়া পেয়েছেন! এগিয়ে চলুন।", "en": "Free! Keep going."})
		_last_throttle = gas
		speed = 0.0
		vel = Vector2.ZERO
		return
	_last_throttle = gas
	var acc: float = spec.acc
	var brake_dec := acc * 2.6 + 3.0
	var fwd := Vector2(sin(rotation.y), cos(rotation.y))
	var right := Vector2(fwd.y, -fwd.x)
	var vf := vel.dot(fwd)
	var vl := vel.dot(right)
	if gas > 0.05:
		vf = move_toward(vf, 0.0, brake_dec * delta) if vf < -0.3 else move_toward(vf, mx * gas, acc * delta * (1.0 - 0.5 * clampf(vf / mx, 0.0, 1.0)))
	elif brk > 0.05:
		# brake to a stop, then reverse (GTA style)
		vf = move_toward(vf, 0.0, brake_dec * brk * delta) if vf > 0.3 else move_toward(vf, -mx * 0.35 * brk, acc * delta)
	else:
		vf = move_toward(vf, 0.0, acc * 0.45 * delta)
	if handbrake:
		vf = move_toward(vf, 0.0, brake_dec * 0.55 * delta)
	var grip: float = GRIP.get(kind, 8.0) * (0.18 if handbrake and kind not in ["gorur", "thela", "nouka"] else 1.0)
	vl *= exp(-grip * delta)
	steer = lerpf(steer, turn, 1.0 - exp(-8.0 * delta))
	var sf := clampf(absf(vf) / 3.0, 0.0, 1.0) * signf(vf) if kind != "nouka" else clampf(absf(vf) / 1.2, 0.3, 1.0) * (signf(vf) if vf != 0.0 else 1.0)
	var rate: float = spec.turn * sf * (1.0 - 0.4 * clampf(absf(vf) / maxf(1.0, mx), 0.0, 1.0))
	if handbrake and absf(vf) > 3.0 and kind not in ["gorur", "thela", "nouka"]:
		rate *= 1.7
	rotation.y += steer * rate * delta
	fwd = Vector2(sin(rotation.y), cos(rotation.y))
	right = Vector2(fwd.y, -fwd.x)
	vel = fwd * vf + right * vl
	speed = vf
	slip = vl
	var fwd3 := Vector3(fwd.x, 0, fwd.y)
	var p := Vector2(position.x, position.z) + vel * delta
	var water: bool = spec.get("water", false)
	var depth := DB.water_depth(p.x, p.y)
	if water and depth < 0.7 or not water and depth > 0.45:
		speed = 0.0
		vel = Vector2.ZERO
		return
	var q: Vector2 = game.world.obstacles.resolve(p, spec.r * 0.8, water)
	if q.distance_to(p) > 0.05:
		if vel.length() > 4.0 and rider:
			Audio.sfx("bump", 0.7)
			game.rig.shake(0.2)
			if GS.settings.vibration and GS.is_mobile:
				Input.vibrate_handheld(40)
		vel *= 0.6
		speed *= 0.6
	p = q
	if rider and game.world.muddy and kind in ["cycle", "rickshaw", "thela"] and absf(speed) > 3.0 and mud < 0.9 and randf() < 0.0025:
		stuck = 1.0
		_stuck_push = 0.0
		game.toast({"bn": "কাদায় আটকে গেছে! বারবার সামনে চাপুন।", "en": "Stuck in the mud! Mash forward."})
	var y := DB.water_surface(p.x, p.y) - 0.1 if water else DB.ground_at(p.x, p.y)
	_bob += delta * (1.5 if water else absf(speed) * 2.0)
	position = Vector3(p.x, y + (sin(_bob) * 0.04 if water else 0.0), p.y)
	if not water:
		var fy := DB.ground_at(p.x + fwd3.x, p.y + fwd3.z)
		var by := DB.ground_at(p.x - fwd3.x, p.y - fwd3.z)
		var pitch := atan2(by - fy, 2.0) + (0.025 * brk if speed > 1.0 and kind in ["cng", "van"] else 0.0)
		rotation.x = lerpf(rotation.x, pitch, 0.2)
	else:
		rotation.z = sin(_bob * 0.7) * 0.03
