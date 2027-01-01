class_name Vehicle
extends Node3D
## Rideable vehicles with arcade handling. One merged vertex-colour mesh each.
## Kinds: cycle, rickshaw, cng, van, bike, nouka, thela, gorur.

const SPEC := {
	"cycle": {"max": 9.0, "acc": 6.0, "turn": 2.6, "r": 0.7, "seat": Vector3(0, 0.45, -0.15), "pose": "pedal", "bell": "bell", "bn": "সাইকেল", "en": "cycle"},
	"rickshaw": {"max": 7.5, "acc": 4.0, "turn": 1.9, "r": 1.1, "seat": Vector3(0, 0.62, 0.55), "pose": "pedal", "bell": "bell", "bn": "রিকশা", "en": "rickshaw"},
	"cng": {"max": 14.0, "acc": 7.0, "turn": 1.8, "r": 1.3, "seat": Vector3(0, 0.42, 0.5), "pose": "drive", "bell": "horn", "bn": "সিএনজি", "en": "CNG"},
	"van": {"max": 13.0, "acc": 6.0, "turn": 1.5, "r": 1.8, "seat": Vector3(-0.35, 0.72, 0.9), "pose": "drive", "bell": "horn", "bn": "মাইকিং ভ্যান", "en": "miking van"},
	"bike": {"max": 16.0, "acc": 8.0, "turn": 2.4, "r": 0.8, "seat": Vector3(0, 0.55, -0.15), "pose": "ride", "bell": "horn", "bn": "মোটরসাইকেল", "en": "motorbike"},
	"nouka": {"max": 3.4, "acc": 1.4, "turn": 0.85, "r": 1.5, "seat": Vector3(0, 0.3, -1.6), "pose": "row", "bell": "none", "water": true, "bn": "নৌকা", "en": "boat"},
	"thela": {"max": 3.0, "acc": 1.6, "turn": 1.3, "r": 1.1, "seat": Vector3(0, 0.0, -1.55), "pose": "carry", "bell": "none", "bn": "ঠেলাগাড়ি", "en": "push cart"},
	"gorur": {"max": 2.6, "acc": 1.0, "turn": 0.9, "r": 1.7, "seat": Vector3(0, 1.0, 0.3), "pose": "sit", "bell": "bell", "bn": "গরুর গাড়ি", "en": "bullock cart"},
}
const C := Builders.C

static var _meshes: Dictionary = {}

var kind := "cycle"
var spec: Dictionary
var speed := 0.0
var steer := 0.0
var seat: Node3D
var body: MeshInstance3D
var game: Node
var rider: Node3D = null
var driver_npc: Node3D = null
var ai_route := PackedVector2Array()
var ai_i := 0
var parked := true
var stuck := 0.0
var _stuck_push := 0.0
var _last_throttle := 0.0
var _bob := 0.0


static func create(k: String, g: Node, tint := Color.WHITE) -> Vehicle:
	var v := Vehicle.new()
	v.kind = k
	v.game = g
	v.spec = SPEC[k]
	v._build(tint)
	return v


func display_name() -> String:
	return GS.tt(spec.bn, spec.en)


func _build(tint: Color) -> void:
	var key := "%s_%s" % [kind, tint.to_html(false)]
	if not _meshes.has(key):
		_meshes[key] = _model(tint).commit()
	body = MeshInstance3D.new()
	body.mesh = _meshes[key]
	body.material_override = MeshKit.material()
	body.visibility_range_end = 140.0
	body.cast_shadow = GeometryInstance3D.SHADOW_CASTING_SETTING_OFF
	add_child(body)
	seat = Node3D.new()
	seat.position = spec.seat
	add_child(seat)
	var sh := MeshInstance3D.new()
	var q := QuadMesh.new()
	q.size = Vector2(spec.r * 1.6, spec.r * 2.6)
	q.orientation = PlaneMesh.FACE_Y
	sh.mesh = q
	var m := StandardMaterial3D.new()
	m.shading_mode = BaseMaterial3D.SHADING_MODE_UNSHADED
	m.transparency = BaseMaterial3D.TRANSPARENCY_ALPHA
	m.albedo_color = Color(0, 0, 0, 0.28)
	sh.material_override = m
	sh.position.y = 0.05
	sh.visibility_range_end = 50.0
	sh.cast_shadow = GeometryInstance3D.SHADOW_CASTING_SETTING_OFF
	if kind != "nouka":
		add_child(sh)


static func _wheel(k: MeshKit, c: Vector3, r: float, w := 0.07, spokes := true) -> void:
	var seg := 12
	for i in seg:
		var a0 := TAU * i / seg
		var a1 := TAU * (i + 1) / seg
		var p0 := c + Vector3(0, sin(a0) * r, cos(a0) * r)
		var p1 := c + Vector3(0, sin(a1) * r, cos(a1) * r)
		k.beam(p0, p1, w, Color("1c1c1c"))
	if spokes:
		for i in 3:
			var a := PI * i / 3.0
			k.beam(c + Vector3(0, sin(a) * r, cos(a) * r), c - Vector3(0, sin(a) * r, cos(a) * r), 0.015, Color("c9c9c9"))
	else:
		k.box(c, Vector3(w * 0.8, r * 1.3, r * 0.5), Color("6b4a2e"))


func _model(tint: Color) -> MeshKit:
	var k := MeshKit.new()
	match kind:
		"cycle":
			_wheel(k, Vector3(0, 0.34, 0.55), 0.34)
			_wheel(k, Vector3(0, 0.34, -0.55), 0.34)
			var fr: Color = Color("1f3b6f") * tint
			k.beam(Vector3(0, 0.34, -0.55), Vector3(0, 0.62, -0.1), 0.04, fr)
			k.beam(Vector3(0, 0.62, -0.1), Vector3(0, 0.66, 0.42), 0.04, fr)
			k.beam(Vector3(0, 0.34, -0.55), Vector3(0, 0.34, 0.05), 0.04, fr)
			k.beam(Vector3(0, 0.34, 0.05), Vector3(0, 0.66, 0.42), 0.04, fr)
			k.beam(Vector3(0, 0.34, 0.55), Vector3(0, 0.9, 0.45), 0.035, fr)
			k.beam(Vector3(-0.28, 0.92, 0.45), Vector3(0.28, 0.92, 0.45), 0.03, Color("333333"))
			k.box(Vector3(0, 0.72, -0.12), Vector3(0.14, 0.05, 0.26), Color("2a2a2a"))
		"rickshaw":
			_wheel(k, Vector3(0, 0.34, 1.05), 0.34)
			_wheel(k, Vector3(-0.62, 0.36, -0.35), 0.36)
			_wheel(k, Vector3(0.62, 0.36, -0.35), 0.36)
			var art: Color = C.poster_red * tint
			k.box(Vector3(0, 0.55, -0.35), Vector3(1.2, 0.22, 0.7), art)
			k.box(Vector3(0, 0.78, -0.3), Vector3(1.1, 0.12, 0.6), Color("8a1c2c"))
			k.box(Vector3(0, 1.05, -0.62), Vector3(1.1, 0.5, 0.08), Color("8a1c2c"))
			for i in 3:
				k.box(Vector3(-0.38 + i * 0.38, 0.55, 0.02), Vector3(0.3, 0.18, 0.03), [C.marigold, C.tin_green, C.tin_pink][i])
			var hood := Color("1f3b8f") * tint
			for i in 6:
				var a0 := PI * i / 6.0
				var a1 := PI * (i + 1) / 6.0
				var r := 0.62
				k.quad(Vector3(-0.58, 0.95 + sin(a0) * r, -0.35 - cos(a0) * r * 0.75), Vector3(0.58, 0.95 + sin(a0) * r, -0.35 - cos(a0) * r * 0.75),
					Vector3(0.58, 0.95 + sin(a1) * r, -0.35 - cos(a1) * r * 0.75), Vector3(-0.58, 0.95 + sin(a1) * r, -0.35 - cos(a1) * r * 0.75), hood if i % 2 == 0 else hood.lightened(0.15))
			k.beam(Vector3(0, 0.36, -0.1), Vector3(0, 0.62, 0.6), 0.05, Color("3a3a3a"))
			k.beam(Vector3(0, 0.34, 1.05), Vector3(0, 0.98, 0.95), 0.045, Color("3a3a3a"))
			k.beam(Vector3(-0.3, 1.0, 0.92), Vector3(0.3, 1.0, 0.92), 0.035, Color("3a3a3a"))
			k.box(Vector3(0, 0.62, 0.55), Vector3(0.22, 0.06, 0.3), Color("2a2a2a"))
		"cng":
			_wheel(k, Vector3(0, 0.26, 1.15), 0.26, 0.1, false)
			_wheel(k, Vector3(-0.62, 0.26, -0.5), 0.26, 0.1, false)
			_wheel(k, Vector3(0.62, 0.26, -0.5), 0.26, 0.1, false)
			var g := Color("2e8b57") * tint
			k.box(Vector3(0, 0.55, 0.0), Vector3(1.35, 0.45, 2.4), g)
			k.box(Vector3(0, 1.55, -0.1), Vector3(1.4, 0.1, 2.3), g.darkened(0.1))
			for x in [-0.66, 0.66]:
				for z in [-1.05, 0.4, 1.1]:
					k.beam(Vector3(x, 0.78, z), Vector3(x * 0.98, 1.52, z * 0.96), 0.045, Color("2a2a2a"))
			k.box(Vector3(0, 1.1, 1.18), Vector3(1.2, 0.5, 0.04), Color(0.2, 0.26, 0.3))
			k.box(Vector3(0, 0.9, -0.35), Vector3(1.2, 0.15, 0.7), Color("5a3a2a"))
			k.box(Vector3(0, 0.82, 0.5), Vector3(0.4, 0.12, 0.35), Color("2a2a2a"))
		"van":
			for x in [-0.8, 0.8]:
				for z in [-1.2, 1.2]:
					_wheel(k, Vector3(x, 0.32, z), 0.32, 0.14, false)
			var body_c := Color("e6e1d4") * tint
			k.box(Vector3(0, 0.75, 0.0), Vector3(1.7, 0.6, 3.6), body_c)
			k.box(Vector3(0, 1.35, 1.1), Vector3(1.65, 0.75, 1.3), body_c)
			k.box(Vector3(0, 1.4, 1.76), Vector3(1.5, 0.5, 0.04), Color(0.2, 0.26, 0.3))
			k.box(Vector3(0, 1.3, -0.7), Vector3(1.5, 0.9, 0.06), C.paper)
			k.box(Vector3(0, 1.62, -0.68), Vector3(1.5, 0.22, 0.05), C.poster_red)
			for s in [-1.0, 1.0]:
				k.box(Vector3(s * 0.86, 1.0, -0.5), Vector3(0.04, 0.45, 2.2), C.paper)
				k.box(Vector3(s * 0.87, 1.15, -0.5), Vector3(0.03, 0.12, 2.2), C.poster_red)
			for s in [-1.0, 1.0]:
				k.cyl(Vector3(s * 0.35, 1.75, 1.1), 0.08, 0.32, 0.55, Color("8c939a"), 8)
		"bike":
			_wheel(k, Vector3(0, 0.32, 0.62), 0.32, 0.08, false)
			_wheel(k, Vector3(0, 0.32, -0.62), 0.32, 0.08, false)
			var bc := Color("a11d2c") * tint
			k.box(Vector3(0, 0.62, 0.05), Vector3(0.28, 0.32, 0.9), Color("2b2b2b"))
			k.box(Vector3(0, 0.82, 0.25), Vector3(0.32, 0.22, 0.5), bc)
			k.box(Vector3(0, 0.78, -0.25), Vector3(0.26, 0.1, 0.55), Color("1c1c1c"))
			k.beam(Vector3(0, 0.32, 0.62), Vector3(0, 1.02, 0.5), 0.05, Color("888888"))
			k.beam(Vector3(-0.35, 1.02, 0.48), Vector3(0.35, 1.02, 0.48), 0.035, Color("333333"))
			k.box(Vector3(0, 0.92, 0.66), Vector3(0.18, 0.16, 0.08), Color("fff2b0"))
		"nouka":
			var wood := Color("6b4a2e") * tint
			var n := 8
			for i in n:
				var z0 := -2.6 + 5.2 * i / n
				var z1 := -2.6 + 5.2 * (i + 1) / n
				var w0 := 0.75 * sin(PI * (i) / n) + 0.08
				var w1 := 0.75 * sin(PI * (i + 1) / n) + 0.08
				var y0 := 0.35 + 0.35 * pow(absf(z0) / 2.6, 3.0)
				var y1 := 0.35 + 0.35 * pow(absf(z1) / 2.6, 3.0)
				k.quad(Vector3(-w0, y0, z0), Vector3(-w1, y1, z1), Vector3(-w1 * 0.6, -0.25, z1), Vector3(-w0 * 0.6, -0.25, z0), wood)
				k.quad(Vector3(w1, y1, z1), Vector3(w0, y0, z0), Vector3(w0 * 0.6, -0.25, z0), Vector3(w1 * 0.6, -0.25, z1), wood.darkened(0.12))
				k.quad(Vector3(-w0 * 0.6, -0.25, z0), Vector3(-w1 * 0.6, -0.25, z1), Vector3(w1 * 0.6, -0.25, z1), Vector3(w0 * 0.6, -0.25, z0), wood.darkened(0.3))
				k.quad(Vector3(-w1, y1 - 0.06, z1), Vector3(-w0, y0 - 0.06, z0), Vector3(w0, y0 - 0.06, z0), Vector3(w1, y1 - 0.06, z1), wood.lightened(0.08))
			for i in 4:
				var a0 := PI * i / 4.0
				var a1 := PI * (i + 1) / 4.0
				k.quad(Vector3(-0.62 * cos(a0), 0.35 + 0.62 * sin(a0), 0.6), Vector3(-0.62 * cos(a1), 0.35 + 0.62 * sin(a1), 0.6),
					Vector3(-0.62 * cos(a1), 0.35 + 0.62 * sin(a1), -0.4), Vector3(-0.62 * cos(a0), 0.35 + 0.62 * sin(a0), -0.4), C.thatch)
			k.beam(Vector3(0.5, 0.4, -1.8), Vector3(0.9, -0.4, -2.9), 0.06, C.wood)
		"thela":
			_wheel(k, Vector3(-0.7, 0.35, 0.2), 0.35, 0.08)
			_wheel(k, Vector3(0.7, 0.35, 0.2), 0.35, 0.08)
			k.box(Vector3(0, 0.65, 0.2), Vector3(1.3, 0.08, 2.0), C.wood * tint)
			k.beam(Vector3(-0.45, 0.65, -0.8), Vector3(-0.45, 0.85, -1.45), 0.05, C.wood)
			k.beam(Vector3(0.45, 0.65, -0.8), Vector3(0.45, 0.85, -1.45), 0.05, C.wood)
			for i in 3:
				k.box(Vector3(-0.35 + i * 0.35, 0.85, 0.3), Vector3(0.3, 0.32, 0.4), [C.straw, C.banana, C.marigold][i])
		"gorur":
			_wheel(k, Vector3(-0.85, 0.7, -0.4), 0.7, 0.12)
			_wheel(k, Vector3(0.85, 0.7, -0.4), 0.7, 0.12)
			k.box(Vector3(0, 1.0, -0.4), Vector3(1.6, 0.1, 2.2), C.wood * tint)
			k.gable(Vector3(0, 1.05, -0.6), 1.6, 1.4, 0.7, C.thatch)
			k.beam(Vector3(0, 1.0, 0.6), Vector3(0, 0.95, 2.6), 0.08, C.wood)
			for s in [-1.0, 1.0]:
				var c := Vector3(s * 0.5, 0, 2.4)
				k.box(c + Vector3(0, 0.95, 0), Vector3(0.55, 0.6, 1.35), Color("e8e2d4"))
				k.box(c + Vector3(0, 1.1, 0.8), Vector3(0.35, 0.35, 0.45), Color("ded7c6"))
				k.cyl(c + Vector3(0, 1.2, 0.2), 0.15, 0.1, 0.35, Color("d0c8b5"), 5)
				for lx in [-0.18, 0.18]:
					for lz in [-0.5, 0.5]:
						k.box(c + Vector3(lx, 0.33, lz), Vector3(0.12, 0.66, 0.12), Color("cfc7b4"))
				k.beam(c + Vector3(-0.12, 1.3, 0.95), c + Vector3(-0.22, 1.55, 0.9), 0.04, Color("3a3a3a"))
				k.beam(c + Vector3(0.12, 1.3, 0.95), c + Vector3(0.22, 1.55, 0.9), 0.04, Color("3a3a3a"))
	return k


# ---------------------------------------------------------------- riding

func enter_player(p: Player) -> void:
	if driver_npc and is_instance_valid(driver_npc):
		var d: Node3D = driver_npc
		driver_npc = null
		d.call("hop_off", self)
	rider = p
	parked = false
	ai_route = PackedVector2Array()
	p.mount(self, seat, spec.pose)
	Audio.sfx("bell" if spec.bell == "bell" else "engine_start", 0.6)


func exit_player() -> void:
	if rider == null:
		return
	var p: Player = rider
	rider = null
	var side := Basis(Vector3.UP, rotation.y) * Vector3(-spec.r - 0.6, 0, 0)
	var at := Vector2(position.x + side.x, position.z + side.z)
	if kind == "nouka":
		at = _bank_point()
	speed = 0.0
	parked = true
	p.dismount(at)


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


func _process(delta: float) -> void:
	var throttle := 0.0
	var turn := 0.0
	var boost := false
	if rider:
		var c: Controls = game.controls
		var mv := c.move_vec()
		throttle = mv.y
		turn = -mv.x
		boost = c.is_held("sprint")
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
		throttle = 0.55
		var pp: Vector2 = game.player_pos()
		var fwd := Vector2(sin(rotation.y), cos(rotation.y))
		var rel := pp - me
		if rel.length() < 7.0 and rel.dot(fwd) > 0.0:
			throttle = 0.0
			if randf() < 0.01:
				honk()
	elif parked:
		speed = move_toward(speed, 0.0, delta * 6.0)
		if speed == 0.0:
			return
	var mx: float = spec.max * (1.25 if boost and kind in ["cng", "bike", "van"] else 1.0)
	var mud: float = game.world.mud_factor(position.x, position.z)
	if kind in ["cycle", "rickshaw", "thela", "gorur"]:
		mx *= mud
	elif kind != "nouka":
		mx *= lerpf(1.0, mud, 0.5)
	if stuck > 0.0:
		if throttle > 0.6 and _last_throttle <= 0.6:
			_stuck_push += 1.0
			Audio.sfx("squelch", 0.6)
		if _stuck_push >= 6.0:
			stuck = 0.0
			game.toast({"bn": "ছাড়া পেয়েছেন! এগিয়ে চলুন।", "en": "Free! Keep going."})
		_last_throttle = throttle
		speed = 0.0
		return
	_last_throttle = throttle
	if throttle > 0.05:
		speed = move_toward(speed, mx * throttle, spec.acc * delta)
	elif throttle < -0.05:
		speed = move_toward(speed, -mx * 0.35 * -throttle, spec.acc * 1.4 * delta)
	else:
		speed = move_toward(speed, 0.0, spec.acc * 0.6 * delta)
	var sf := clampf(absf(speed) / 3.0, 0.0, 1.0) * signf(speed) if kind != "nouka" else clampf(absf(speed) / 1.2, 0.3, 1.0) * (signf(speed) if speed != 0.0 else 1.0)
	steer = lerpf(steer, turn, 1.0 - exp(-8.0 * delta))
	rotation.y += steer * spec.turn * sf * delta
	var fwd3 := Vector3(sin(rotation.y), 0, cos(rotation.y))
	var p := Vector2(position.x, position.z) + Vector2(fwd3.x, fwd3.z) * speed * delta
	var water: bool = spec.get("water", false)
	var depth := DB.water_depth(p.x, p.y)
	if water and depth < 0.7 or not water and depth > 0.45:
		speed = 0.0
		return
	var q: Vector2 = game.world.obstacles.resolve(p, spec.r * 0.8, water)
	if q.distance_to(p) > 0.05:
		if absf(speed) > 4.0 and rider:
			Audio.sfx("bump", 0.7)
			game.rig.shake(0.2)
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
		var f := DB.ground_at(p.x + fwd3.x, p.y + fwd3.z)
		var b := DB.ground_at(p.x - fwd3.x, p.y - fwd3.z)
		rotation.x = lerpf(rotation.x, atan2(b - f, 2.0), 0.2)
		rotation.z = lerpf(rotation.z, -steer * 0.12 * clampf(absf(speed) / mx, 0.0, 1.0) if kind in ["cycle", "bike"] else 0.0, 0.15)
	else:
		rotation.z = sin(_bob * 0.7) * 0.03
