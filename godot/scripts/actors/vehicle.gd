class_name Vehicle
extends Node3D
## Rideable vehicles with arcade handling and a posed rider: wheels spin with speed, pedals
## turn at a real cadence, the fork and handlebar steer, two-wheelers lean into turns and the
## rider's feet and hands are placed on pedals, pegs, grips, oar or cart handles by IK.
## Kinds: cycle, rickshaw, cng, van, bike, nouka, thela, gorur.

const SPEC := {
	"cycle": {"max": 9.0, "acc": 6.0, "turn": 2.6, "r": 0.7, "pose": "pedal", "bell": "bell", "bn": "সাইকেল", "en": "cycle", "gear": 2.2},
	"rickshaw": {"max": 7.5, "acc": 4.0, "turn": 1.9, "r": 1.1, "pose": "pedal", "bell": "bell", "bn": "রিকশা", "en": "rickshaw", "gear": 2.6},
	"cng": {"max": 14.0, "acc": 7.0, "turn": 1.8, "r": 1.3, "pose": "drive", "bell": "horn", "bn": "সিএনজি", "en": "CNG"},
	"van": {"max": 13.0, "acc": 6.0, "turn": 1.5, "r": 1.8, "pose": "drive", "bell": "horn", "bn": "মাইকিং ভ্যান", "en": "miking van"},
	"bike": {"max": 16.0, "acc": 8.0, "turn": 2.4, "r": 0.8, "pose": "ride", "bell": "horn", "bn": "মোটরসাইকেল", "en": "motorbike"},
	"nouka": {"max": 3.4, "acc": 1.4, "turn": 0.85, "r": 1.5, "pose": "row", "bell": "none", "water": true, "bn": "নৌকা", "en": "boat"},
	"thela": {"max": 3.0, "acc": 1.6, "turn": 1.3, "r": 1.1, "pose": "carry", "bell": "none", "bn": "ঠেলাগাড়ি", "en": "push cart"},
	"gorur": {"max": 2.6, "acc": 1.0, "turn": 0.9, "r": 1.7, "pose": "sit", "bell": "bell", "bn": "গরুর গাড়ি", "en": "bullock cart"},
}
const C := Builders.C
const TYRE := Color("1d1d1d")
const STEEL := Color("9aa1a8")
const CHROME := Color("d0d4d8")

static var _cache: Dictionary = {}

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


static func create(k: String, g: Node, tint := Color.WHITE) -> Vehicle:
	var v := Vehicle.new()
	v.kind = k
	v.game = g
	v.spec = SPEC[k]
	v._build(tint)
	return v


func display_name() -> String:
	return GS.tt(spec.bn, spec.en)


static func _mat() -> Material:
	return MeshKit.material()


func _mi(k: MeshKit, key: String, parent: Node3D, range_end := 140.0) -> MeshInstance3D:
	if not _cache.has(key):
		_cache[key] = k.commit()
	var m := MeshInstance3D.new()
	m.mesh = _cache[key]
	m.material_override = _mat()
	m.visibility_range_end = range_end
	m.cast_shadow = GeometryInstance3D.SHADOW_CASTING_SETTING_ON if GS.settings.quality != "low" else GeometryInstance3D.SHADOW_CASTING_SETTING_OFF
	parent.add_child(m)
	return m


static func wheel_kit(r: float, w: float, spokes: int, hub: Color) -> MeshKit:
	var k := MeshKit.new()
	var seg := 16
	for i in seg:
		var a0 := TAU * i / seg
		var a1 := TAU * (i + 1) / seg
		for side: float in [-1.0, 1.0]:
			var x := side * w * 0.5
			var o0 := Vector3(x, sin(a0) * r, cos(a0) * r)
			var o1 := Vector3(x, sin(a1) * r, cos(a1) * r)
			var i0 := Vector3(x, sin(a0) * r * 0.82, cos(a0) * r * 0.82)
			var i1 := Vector3(x, sin(a1) * r * 0.82, cos(a1) * r * 0.82)
			if side > 0:
				k.quad(i0, o0, o1, i1, TYRE)
			else:
				k.quad(o0, i0, i1, o1, TYRE)
		k.quad(Vector3(-w * 0.5, sin(a0) * r, cos(a0) * r), Vector3(w * 0.5, sin(a0) * r, cos(a0) * r), Vector3(w * 0.5, sin(a1) * r, cos(a1) * r), Vector3(-w * 0.5, sin(a1) * r, cos(a1) * r), TYRE.lightened(0.05))
	for i in spokes:
		var a := PI * i / maxf(1, spokes)
		k.beam(Vector3(0, sin(a) * r * 0.82, cos(a) * r * 0.82), Vector3(0, -sin(a) * r * 0.82, -cos(a) * r * 0.82), 0.012 if spokes > 6 else 0.06, CHROME if spokes > 6 else hub)
	k.cyl(Vector3(-w * 0.45, 0, 0), r * 0.12, r * 0.12, 0.001, hub, 8)
	var hubk := MeshKit.new()
	hubk.cyl(Vector3.ZERO, r * 0.13, r * 0.13, w * 0.9, hub, 8)
	k.append(hubk, Transform3D(Basis(Vector3.FORWARD, PI * 0.5), Vector3(w * 0.45, 0, 0)))
	return k


func _add_wheel(center: Vector3, r: float, w: float, spokes: int, parent: Node3D, hub := STEEL) -> void:
	var piv := Node3D.new()
	piv.position = center
	parent.add_child(piv)
	_mi(wheel_kit(r, w, spokes, hub), "wheel_%.2f_%.2f_%d_%s" % [r, w, spokes, hub.to_html(false)], piv, 70.0)
	wheels.append(piv)
	wheel_r.append(r)


func _build(tint: Color) -> void:
	seat = Node3D.new()
	add_child(seat)
	var b := MeshKit.new()
	var f := MeshKit.new()
	var fork_at := Vector3.ZERO
	var frame: Color = Color("1f3b6f") * tint
	match kind:
		"cycle":
			var rear := Vector3(0, 0.34, -0.52)
			var bb := Vector3(0, 0.31, 0.02)
			var st := Vector3(0, 0.88, -0.2)
			var ht := Vector3(0, 0.86, 0.38)
			b.beam(rear, bb, 0.028, frame)
			b.beam(rear, st, 0.025, frame)
			b.beam(bb, st, 0.034, frame)
			b.beam(bb, ht + Vector3(0, -0.1, 0), 0.036, frame)
			b.beam(st, ht, 0.03, frame)
			b.box(st + Vector3(0, 0.05, 0.02), Vector3(0.14, 0.05, 0.27), Color("2a2a2a"))
			b.box(Vector3(0, 0.62, -0.62), Vector3(0.16, 0.02, 0.32), STEEL)
			b.box(Vector3(0.05, 0.34, -0.24), Vector3(0.01, 0.06, 0.55), Color("333333"))
			fork_at = ht
			f.beam(Vector3(0, -0.52, 0.17), Vector3(0, 0.0, 0.0), 0.028, frame)
			f.beam(Vector3(0, 0.0, 0.0), Vector3(0, 0.14, -0.02), 0.03, STEEL)
			f.beam(Vector3(-0.28, 0.14, 0.0), Vector3(0.28, 0.14, 0.0), 0.025, STEEL)
			for s: float in [-1.0, 1.0]:
				f.box(Vector3(s * 0.25, 0.14, 0.0), Vector3(0.09, 0.035, 0.035), Color("151515"))
			f.box(Vector3(0, 0.06, 0.08), Vector3(0.18, 0.12, 0.1), Color("6b4a2e"))
			anchors = {"seat": st + Vector3(0, 0.08, -0.03), "bb": bb, "crank_r": 0.17, "pedal_x": 0.13,
				"grip_l": Vector3(0.25, 0.14, 0.0), "grip_r": Vector3(-0.25, 0.14, 0.0)}
			_add_wheel(rear, 0.34, 0.05, 12, self)
			crank = _crank(bb, 0.17, 0.13)
		"rickshaw":
			var art: Color = C.poster_red * tint
			b.box(Vector3(0, 0.55, -0.35), Vector3(1.2, 0.22, 0.7), art)
			b.box(Vector3(0, 0.78, -0.3), Vector3(1.1, 0.12, 0.6), Color("8a1c2c"))
			b.box(Vector3(0, 1.05, -0.62), Vector3(1.1, 0.5, 0.08), Color("8a1c2c"))
			for i in 3:
				b.box(Vector3(-0.38 + i * 0.38, 0.55, 0.02), Vector3(0.3, 0.18, 0.03), [C.marigold, C.tin_green, C.tin_pink][i])
			var hood := Color("1f3b8f") * tint
			for i in 6:
				var a0 := PI * i / 6.0
				var a1 := PI * (i + 1) / 6.0
				var r := 0.62
				b.quad(Vector3(-0.58, 0.95 + sin(a0) * r, -0.35 - cos(a0) * r * 0.75), Vector3(0.58, 0.95 + sin(a0) * r, -0.35 - cos(a0) * r * 0.75),
					Vector3(0.58, 0.95 + sin(a1) * r, -0.35 - cos(a1) * r * 0.75), Vector3(-0.58, 0.95 + sin(a1) * r, -0.35 - cos(a1) * r * 0.75), hood if i % 2 == 0 else hood.lightened(0.15))
			b.beam(Vector3(0, 0.36, -0.1), Vector3(0, 0.42, 0.9), 0.05, Color("3a3a3a"))
			b.beam(Vector3(0, 0.42, 0.55), Vector3(0, 0.9, 0.42), 0.045, Color("3a3a3a"))
			b.box(Vector3(0, 0.93, 0.42), Vector3(0.2, 0.06, 0.3), Color("2a2a2a"))
			b.beam(Vector3(0, 0.42, 0.9), Vector3(0, 0.96, 0.95), 0.045, Color("3a3a3a"))
			fork_at = Vector3(0, 0.98, 0.98)
			f.beam(Vector3(0, -0.64, 0.08), Vector3(0, 0.0, 0.0), 0.04, Color("3a3a3a"))
			f.beam(Vector3(-0.32, 0.04, -0.04), Vector3(0.32, 0.04, -0.04), 0.03, STEEL)
			anchors = {"seat": Vector3(0, 1.0, 0.4), "bb": Vector3(0, 0.38, 0.72), "crank_r": 0.16, "pedal_x": 0.14,
				"grip_l": Vector3(0.3, 0.04, -0.04), "grip_r": Vector3(-0.3, 0.04, -0.04)}
			_add_wheel(Vector3(-0.62, 0.36, -0.35), 0.36, 0.06, 12, self)
			_add_wheel(Vector3(0.62, 0.36, -0.35), 0.36, 0.06, 12, self)
			crank = _crank(anchors.bb, 0.16, 0.14)
		"cng":
			var g := Color("2e8b57") * tint
			b.box(Vector3(0, 0.55, 0.0), Vector3(1.35, 0.45, 2.4), g)
			b.box(Vector3(0, 1.55, -0.1), Vector3(1.4, 0.1, 2.3), g.darkened(0.1))
			for x: float in [-0.66, 0.66]:
				for z: float in [-1.05, 0.4, 1.1]:
					b.beam(Vector3(x, 0.78, z), Vector3(x * 0.98, 1.52, z * 0.96), 0.045, Color("2a2a2a"))
			b.box(Vector3(0, 1.1, 1.18), Vector3(1.2, 0.5, 0.04), Color(0.2, 0.26, 0.3))
			b.box(Vector3(0, 0.9, -0.35), Vector3(1.2, 0.15, 0.7), Color("5a3a2a"))
			b.box(Vector3(0, 0.72, 0.42), Vector3(0.42, 0.12, 0.38), Color("2a2a2a"))
			fork_at = Vector3(0, 1.02, 0.9)
			f.beam(Vector3(0, -0.76, 0.25), Vector3(0, 0, 0), 0.05, Color("2a2a2a"))
			f.beam(Vector3(-0.32, 0.03, 0), Vector3(0.32, 0.03, 0), 0.03, STEEL)
			anchors = {"seat": Vector3(0, 0.86, 0.36), "foot_l": Vector3(0.14, 0.42, 0.88), "foot_r": Vector3(-0.14, 0.42, 0.88),
				"grip_l": Vector3(0.3, 0.03, 0.0), "grip_r": Vector3(-0.3, 0.03, 0.0)}
			_add_wheel(Vector3(-0.62, 0.26, -0.5), 0.26, 0.12, 5, self, Color("2a2a2a"))
			_add_wheel(Vector3(0.62, 0.26, -0.5), 0.26, 0.12, 5, self, Color("2a2a2a"))
		"van":
			var body_c := Color("e6e1d4") * tint
			b.box(Vector3(0, 0.75, 0.0), Vector3(1.7, 0.6, 3.6), body_c)
			b.box(Vector3(0, 1.35, 1.1), Vector3(1.65, 0.75, 1.3), body_c)
			b.box(Vector3(0, 1.4, 1.76), Vector3(1.5, 0.5, 0.04), Color(0.2, 0.26, 0.3))
			b.box(Vector3(0, 1.3, -0.7), Vector3(1.5, 0.9, 0.06), C.paper)
			b.box(Vector3(0, 1.62, -0.68), Vector3(1.5, 0.22, 0.05), C.poster_red)
			for s: float in [-1.0, 1.0]:
				b.box(Vector3(s * 0.86, 1.0, -0.5), Vector3(0.04, 0.45, 2.2), C.paper)
				b.box(Vector3(s * 0.87, 1.15, -0.5), Vector3(0.03, 0.12, 2.2), C.poster_red)
				b.cyl(Vector3(s * 0.35, 1.75, 1.1), 0.08, 0.32, 0.55, Color("8c939a"), 8)
			b.box(Vector3(-0.38, 0.95, 0.9), Vector3(0.5, 0.1, 0.45), Color("3a3a3a"))
			fork_at = Vector3(-0.38, 1.28, 1.32)
			for i in 10:
				var a0 := TAU * i / 10.0
				var a1 := TAU * (i + 1) / 10.0
				f.beam(Vector3(cos(a0) * 0.17, sin(a0) * 0.17, 0), Vector3(cos(a1) * 0.17, sin(a1) * 0.17, 0), 0.025, Color("202020"))
			f.beam(Vector3(0, 0, 0), Vector3(0, -0.2, 0.2), 0.03, Color("202020"))
			anchors = {"seat": Vector3(-0.38, 1.05, 0.86), "foot_l": Vector3(-0.26, 0.5, 1.48), "foot_r": Vector3(-0.5, 0.5, 1.48),
				"grip_l": Vector3(0.16, 0.03, 0), "grip_r": Vector3(-0.16, 0.03, 0), "wheel_tilt": -0.45}
			for x: float in [-0.8, 0.8]:
				for z: float in [-1.2, 1.2]:
					_add_wheel(Vector3(x, 0.32, z), 0.32, 0.16, 5, self, Color("2a2a2a"))
		"bike":
			var bc := Color("a11d2c") * tint
			b.box(Vector3(0, 0.6, 0.0), Vector3(0.26, 0.3, 0.8), Color("2b2b2b"))
			b.box(Vector3(0, 0.82, 0.24), Vector3(0.32, 0.22, 0.5), bc)
			b.box(Vector3(0, 0.78, -0.26), Vector3(0.26, 0.1, 0.55), Color("1c1c1c"))
			b.box(Vector3(0.12, 0.42, -0.35), Vector3(0.07, 0.07, 0.5), CHROME)
			b.beam(Vector3(0, 0.32, -0.62), Vector3(0, 0.55, -0.05), 0.05, Color("3a3a3a"))
			for s: float in [-1.0, 1.0]:
				b.box(Vector3(s * 0.2, 0.36, 0.02), Vector3(0.1, 0.03, 0.05), Color("222222"))
			fork_at = Vector3(0, 0.95, 0.5)
			f.beam(Vector3(0, -0.63, 0.12), Vector3(0, 0, 0), 0.05, CHROME)
			f.beam(Vector3(-0.36, 0.07, -0.03), Vector3(0.36, 0.07, -0.03), 0.035, Color("333333"))
			f.box(Vector3(0, -0.02, 0.16), Vector3(0.18, 0.16, 0.08), Color("fff2b0"))
			anchors = {"seat": Vector3(0, 0.9, -0.22), "foot_l": Vector3(0.2, 0.4, 0.02), "foot_r": Vector3(-0.2, 0.4, 0.02),
				"grip_l": Vector3(0.33, 0.07, -0.03), "grip_r": Vector3(-0.33, 0.07, -0.03)}
			_add_wheel(Vector3(0, 0.32, -0.62), 0.32, 0.1, 5, self, CHROME)
		"nouka":
			var wood := Color(Color("6b4a2e") * tint, 0.4)
			var n := 10
			for i in n:
				var z0 := -2.6 + 5.2 * i / n
				var z1 := -2.6 + 5.2 * (i + 1) / n
				var w0 := 0.75 * sin(PI * i / n) + 0.08
				var w1 := 0.75 * sin(PI * (i + 1) / n) + 0.08
				var y0 := 0.35 + 0.35 * pow(absf(z0) / 2.6, 3.0)
				var y1 := 0.35 + 0.35 * pow(absf(z1) / 2.6, 3.0)
				b.quad(Vector3(-w0, y0, z0), Vector3(-w1, y1, z1), Vector3(-w1 * 0.6, -0.25, z1), Vector3(-w0 * 0.6, -0.25, z0), wood)
				b.quad(Vector3(w1, y1, z1), Vector3(w0, y0, z0), Vector3(w0 * 0.6, -0.25, z0), Vector3(w1 * 0.6, -0.25, z1), wood.darkened(0.12))
				b.quad(Vector3(-w1, y1 - 0.06, z1), Vector3(-w0, y0 - 0.06, z0), Vector3(w0, y0 - 0.06, z0), Vector3(w1, y1 - 0.06, z1), wood.lightened(0.08))
			for i in 4:
				var a0 := PI * i / 4.0
				var a1 := PI * (i + 1) / 4.0
				b.quad(Vector3(-0.62 * cos(a0), 0.35 + 0.62 * sin(a0), 0.6), Vector3(-0.62 * cos(a1), 0.35 + 0.62 * sin(a1), 0.6),
					Vector3(-0.62 * cos(a1), 0.35 + 0.62 * sin(a1), -0.4), Vector3(-0.62 * cos(a0), 0.35 + 0.62 * sin(a0), -0.4), C.thatch)
			oar = Node3D.new()
			oar.position = Vector3(0.58, 0.5, -2.05)
			add_child(oar)
			var ok := MeshKit.new()
			ok.beam(Vector3(0, 0, 0), Vector3(-0.35, 0.75, 0.55), 0.045, C.wood)
			ok.beam(Vector3(0, 0, 0), Vector3(0.25, -0.9, -0.55), 0.045, C.wood)
			ok.box(Vector3(0.3, -1.05, -0.66), Vector3(0.05, 0.38, 0.2), C.wood)
			_mi(ok, "oar", oar, 80.0)
			anchors = {"seat": Vector3(0, 0.3 + 0.95, -1.62)}
		"thela":
			_add_wheel(Vector3(-0.7, 0.35, 0.2), 0.35, 0.08, 8, self, C.wood)
			_add_wheel(Vector3(0.7, 0.35, 0.2), 0.35, 0.08, 8, self, C.wood)
			b.box(Vector3(0, 0.65, 0.2), Vector3(1.3, 0.08, 2.0), C.wood * tint)
			b.beam(Vector3(-0.45, 0.65, -0.8), Vector3(-0.45, 0.86, -1.5), 0.05, C.wood)
			b.beam(Vector3(0.45, 0.65, -0.8), Vector3(0.45, 0.86, -1.5), 0.05, C.wood)
			for i in 3:
				b.box(Vector3(-0.35 + i * 0.35, 0.85, 0.3), Vector3(0.3, 0.32, 0.4), [C.straw, C.banana, C.marigold][i])
			anchors = {"walk": Vector3(0, 0, -2.0), "hand_l": Vector3(0.45, 0.88, -1.5), "hand_r": Vector3(-0.45, 0.88, -1.5)}
		"gorur":
			_add_wheel(Vector3(-0.85, 0.7, -0.4), 0.7, 0.12, 8, self, C.wood)
			_add_wheel(Vector3(0.85, 0.7, -0.4), 0.7, 0.12, 8, self, C.wood)
			b.box(Vector3(0, 1.0, -0.4), Vector3(1.6, 0.1, 2.2), C.wood * tint)
			b.gable(Vector3(0, 1.05, -0.7), 1.6, 1.3, 0.7, C.thatch)
			b.beam(Vector3(0, 1.0, 0.6), Vector3(0, 0.95, 2.6), 0.08, C.wood)
			for s: float in [-1.0, 1.0]:
				var c := Vector3(s * 0.5, 0, 2.4)
				b.box(c + Vector3(0, 0.95, 0), Vector3(0.55, 0.6, 1.35), Color(Color("e8e2d4"), 0.9))
				b.box(c + Vector3(0, 1.1, 0.8), Vector3(0.35, 0.35, 0.45), Color("ded7c6"))
				b.cyl(c + Vector3(0, 1.2, 0.2), 0.15, 0.1, 0.35, Color("d0c8b5"), 5)
				for lx: float in [-0.18, 0.18]:
					for lz: float in [-0.5, 0.5]:
						b.box(c + Vector3(lx, 0.33, lz), Vector3(0.12, 0.66, 0.12), Color("cfc7b4"))
				b.beam(c + Vector3(-0.12, 1.3, 0.95), c + Vector3(-0.22, 1.55, 0.9), 0.04, Color("3a3a3a"))
				b.beam(c + Vector3(0.12, 1.3, 0.95), c + Vector3(0.22, 1.55, 0.9), 0.04, Color("3a3a3a"))
			anchors = {"seat": Vector3(0, 1.15, 0.72), "foot_l": Vector3(0.16, 0.6, 1.15), "foot_r": Vector3(-0.16, 0.6, 1.15),
				"hand_l": Vector3(0.14, 1.12, 1.15), "hand_r": Vector3(-0.14, 1.12, 1.15)}
	body = _mi(b, "%s_body_%s" % [kind, tint.to_html(false)], self)
	if not f.is_empty() or kind in ["cycle", "bike", "rickshaw", "cng", "van"]:
		fork = Node3D.new()
		fork.position = fork_at
		if anchors.has("wheel_tilt"):
			fork.rotation.x = anchors.wheel_tilt
		add_child(fork)
		_mi(f, "%s_fork_%s" % [kind, tint.to_html(false)], fork)
		match kind:
			"cycle":
				_add_wheel(Vector3(0, 0.34 - fork_at.y, 0.55 - fork_at.z), 0.34, 0.05, 12, fork)
			"rickshaw":
				_add_wheel(Vector3(0, 0.34 - fork_at.y, 1.06 - fork_at.z), 0.34, 0.05, 12, fork)
			"bike":
				_add_wheel(Vector3(0, 0.32 - fork_at.y, 0.62 - fork_at.z), 0.32, 0.1, 5, fork, CHROME)
			"cng":
				_add_wheel(Vector3(0, 0.26 - fork_at.y, 1.15 - fork_at.z), 0.26, 0.12, 5, fork, Color("2a2a2a"))
	var sh := MeshInstance3D.new()
	var q := QuadMesh.new()
	q.size = Vector2(spec.r * 1.6, spec.r * 2.6)
	q.orientation = PlaneMesh.FACE_Y
	sh.mesh = q
	var m := StandardMaterial3D.new()
	m.shading_mode = BaseMaterial3D.SHADING_MODE_UNSHADED
	m.transparency = BaseMaterial3D.TRANSPARENCY_ALPHA
	m.albedo_color = Color(0, 0, 0, 0.26)
	sh.material_override = m
	sh.position.y = 0.05
	sh.visibility_range_end = 50.0
	sh.cast_shadow = GeometryInstance3D.SHADOW_CASTING_SETTING_OFF
	if kind != "nouka":
		add_child(sh)


func _crank(bb: Vector3, r: float, px: float) -> Node3D:
	var n := Node3D.new()
	n.position = bb
	add_child(n)
	var k := MeshKit.new()
	k.cyl(Vector3(-0.06, 0, 0), 0.09, 0.09, 0.001, Color("2a2a2a"), 10)
	for s: float in [-1.0, 1.0]:
		var end := Vector3(s * px * 0.8, 0, r * s)
		k.beam(Vector3(s * 0.05, 0, 0), end, 0.022, STEEL)
		k.box(end + Vector3(s * 0.05, 0, 0), Vector3(0.1, 0.025, 0.06), Color("151515"))
	_mi(k, "crank_%.2f" % r, n, 60.0)
	return n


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
		"gorur":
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
	throttle_in = throttle
	if parked and rider == null and driver_npc == null:
		speed = move_toward(speed, 0.0, delta * 6.0)
		if speed == 0.0 and rider_model == null:
			return
	_drive(delta, throttle, turn, boost)
	_animate(delta)


func _animate(delta: float) -> void:
	for i in wheels.size():
		wheels[i].rotation.x += speed / wheel_r[i] * delta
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
	_update_rider(delta)


func _drive(delta: float, throttle: float, turn: float, boost: bool) -> void:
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
		var fy := DB.ground_at(p.x + fwd3.x, p.y + fwd3.z)
		var by := DB.ground_at(p.x - fwd3.x, p.y - fwd3.z)
		rotation.x = lerpf(rotation.x, atan2(by - fy, 2.0), 0.2)
	else:
		rotation.z = sin(_bob * 0.7) * 0.03
