class_name Humanoid
extends Node3D
## Realistic skinned human (MakeHuman CC0 anatomy, 53-bone game rig with fingers) animated
## in code. Model faces +z, +x is the character's left. Rest rotations are identity, so each
## bone's euler angles below are relative to its parent in character axes.

const SHADER := """
shader_type spatial;
uniform vec3 top_tint : source_color = vec3(1.0);
uniform vec3 bottom_tint : source_color = vec3(1.0);
uniform vec3 hair_tint : source_color = vec3(1.0);
uniform float wet = 0.0;
uniform sampler2D atlas : source_color, filter_linear_mipmap, repeat_disable;
uniform sampler2D fabric : filter_linear_mipmap, repeat_enable;
uniform bool has_atlas = false;
global uniform float char_lift;
global uniform vec3 amb_sky;
global uniform vec3 amb_ground;
varying vec3 wn;
void vertex() {
	wn = normalize((MODEL_MATRIX * vec4(NORMAL, 0.0)).xyz);
}
void fragment() {
	float z = COLOR.a;
	vec3 t = z > 0.87 ? vec3(1.0) : (z > 0.62 ? top_tint : (z > 0.37 ? bottom_tint : (z > 0.12 ? hair_tint : vec3(1.0))));
	vec4 a = has_atlas ? texture(atlas, UV) : vec4(0.5, 0.5, 0.5, 1.0);
	vec3 base = COLOR.rgb * t * a.rgb * 2.0;
	float rough = 0.55;
	float spec = 0.36;
	if (z > 0.87) {
		// skin: pull saturation down so warm sun and the tonemapper do not turn it orange
		float l = dot(base, vec3(0.3, 0.59, 0.11));
		base = mix(vec3(l), base, 0.72) * 0.92;
	}
	if (z > 0.37 && z < 0.87) {
		vec2 u2 = UV2;
		bool plaid = u2.x > 500.0;
		if (plaid) { u2.x -= 1000.0; }
		base *= texture(fabric, u2).r * 1.6;
		if (plaid) {
			vec2 q = fract(u2 * vec2(1.6, 1.8));
			vec2 e = fwidth(u2 * vec2(1.6, 1.8)) * 1.5;
			float bx = mix(0.55, 1.0, smoothstep(0.18 - e.x, 0.18 + e.x, q.x));
			float by = mix(0.62, 1.0, smoothstep(0.18 - e.y, 0.18 + e.y, q.y));
			float fx = 1.0 - 0.15 * (1.0 - smoothstep(0.05 - e.x, 0.05 + e.x, abs(q.x - 0.6)));
			float fy = 1.0 - 0.15 * (1.0 - smoothstep(0.05 - e.y, 0.05 + e.y, abs(q.y - 0.6)));
			base *= bx * by * fx * fy;
		}
		base = min(base, vec3(0.68));
		rough = 0.86;
		spec = 0.22;
	} else if (z > 0.12 && z <= 0.37) {
		rough = 0.5;
		spec = 0.45;
	}
	ALBEDO = base * (1.0 - wet * 0.22);
	ALPHA = a.a;
	ALPHA_SCISSOR_THRESHOLD = 0.5;
	ROUGHNESS = mix(rough, 0.35, wet);
	SPECULAR = spec;
	RIM = 0.22;
	RIM_TINT = 0.6;
	vec3 hemi = mix(amb_ground, amb_sky, clamp(wn.y * 0.5 + 0.5, 0.0, 1.0));
	EMISSION = ALBEDO * (char_lift + hemi);
}
"""
const USED := ["pelvis", "spine_01", "spine_02", "spine_03", "neck_01", "head", "clavicle_l", "clavicle_r",
	"upperarm_l", "upperarm_r", "lowerarm_l", "lowerarm_r", "hand_l", "hand_r", "thigh_l", "thigh_r",
	"calf_l", "calf_r", "foot_l", "foot_r"]
const FINGERS := ["index", "middle", "ring", "pinky"]

static var _scenes: Dictionary = {}
static var _atlases: Dictionary = {}
static var _fabric: Texture2D


## Lifts character shading so faces and dark skin never read as black silhouettes.
static func set_lift(v: float) -> void:
	RenderingServer.global_shader_parameter_set("char_lift", v)
static var _shader: Shader
static var _shadow_mesh: QuadMesh

var kind := "man"
var skel: Skeleton3D
var body: MeshInstance3D
var mat: ShaderMaterial
var shadow: MeshInstance3D
var speed := 0.0
var state := "move"
var action := ""
var action_t := 0.0
var action_len := 0.0
var phase := 0.0
var look_yaw := 0.0
var winded := false
var crouch := 0.0
var swim_moving := false
var grip := 0.0
var seated_offset := 0.0
var lod_skip := 0
var _bones: Dictionary = {}
var _cur: Dictionary = {}
var _rest_pos: Dictionary = {}
var _arm_down := 0.75
var _finger_axes: Dictionary = {}
var _acc := 0.0
var _frame := 0
## Limb targets in this model's local space (foot_l, foot_r, hand_l, hand_r), set by vehicles.
var ik: Dictionary = {}
var pedal_phase := 0.0
## Getting on or off vehicles: 0..1 right leg swinging over a saddle, or left leg stepping up.
var leg_over := 0.0
var step_up := 0.0
var _rest_g: Dictionary = {}
const IK_BONES := ["pelvis", "spine_01", "spine_02", "spine_03", "clavicle_l", "clavicle_r", "thigh_l", "thigh_r", "calf_l", "calf_r",
	"foot_l", "foot_r", "upperarm_l", "upperarm_r", "lowerarm_l", "lowerarm_r", "hand_l", "hand_r"]


static func create(kind_id: String, tints: Dictionary = {}, lod := false) -> Humanoid:
	var h := Humanoid.new()
	h.kind = kind_id
	h._build(tints, lod)
	return h


func _build(tints: Dictionary, lod: bool) -> void:
	var file := kind + ("_lod" if lod and ResourceLoader.exists("res://assets/characters/%s_lod.glb" % kind) else "")
	if not _scenes.has(file):
		_scenes[file] = load("res://assets/characters/%s.glb" % file)
	var inst: Node3D = _scenes[file].instantiate()
	add_child(inst)
	skel = _find(inst, "Skeleton3D")
	body = _find(inst, "MeshInstance3D")
	if _shader == null:
		_shader = Shader.new()
		_shader.code = SHADER
	mat = ShaderMaterial.new()
	mat.shader = _shader
	if not _atlases.has(kind):
		var tp := "res://assets/characters/tex/%s.png" % kind
		_atlases[kind] = load(tp) if ResourceLoader.exists(tp) else null
	if _fabric == null:
		_fabric = load("res://assets/textures/fabric.png")
	if _atlases[kind]:
		mat.set_shader_parameter("atlas", _atlases[kind])
		mat.set_shader_parameter("has_atlas", true)
	mat.set_shader_parameter("fabric", _fabric)
	for k in tints:
		mat.set_shader_parameter(k, tints[k])
	body.material_override = mat
	body.cast_shadow = GeometryInstance3D.SHADOW_CASTING_SETTING_ON if GS.settings.quality != "low" else GeometryInstance3D.SHADOW_CASTING_SETTING_OFF
	body.visibility_range_end = 70.0
	for b in USED:
		var i := skel.find_bone(b)
		_bones[b] = i
		_cur[b] = Vector3.ZERO
		_rest_pos[b] = skel.get_bone_rest(i).origin
	for side: String in ["l", "r"]:
		for f in FINGERS + ["thumb"]:
			for seg in 3:
				var n := "%s_0%d_%s" % [f, seg + 1, side]
				var i := skel.find_bone(n)
				if i >= 0:
					_bones[n] = i
					_cur[n] = Vector3.ZERO
	for b in IK_BONES:
		_rest_g[b] = skel.get_bone_global_rest(_bones[b]).origin
	var ua := skel.get_bone_global_rest(_bones.upperarm_l).origin
	var hd := skel.get_bone_global_rest(_bones.hand_l).origin
	_arm_down = maxf(0.0, (hd - ua).normalized().angle_to(Vector3.DOWN) - 0.13)
	_make_shadow()


static func _find(n: Node, cls: String) -> Node:
	if n.is_class(cls):
		return n
	for c in n.get_children():
		var r := _find(c, cls)
		if r:
			return r
	return null


func _make_shadow() -> void:
	if _shadow_mesh == null:
		_shadow_mesh = QuadMesh.new()
		_shadow_mesh.size = Vector2(1.0, 1.0)
		_shadow_mesh.orientation = PlaneMesh.FACE_Y
		var g := GradientTexture2D.new()
		g.fill = GradientTexture2D.FILL_RADIAL
		g.fill_from = Vector2(0.5, 0.5)
		g.fill_to = Vector2(0.5, 0.0)
		g.width = 64
		g.height = 64
		var gr := Gradient.new()
		gr.set_color(0, Color(0, 0, 0, 0.5))
		gr.set_color(1, Color(0, 0, 0, 0))
		g.gradient = gr
		var m := StandardMaterial3D.new()
		m.shading_mode = BaseMaterial3D.SHADING_MODE_UNSHADED
		m.transparency = BaseMaterial3D.TRANSPARENCY_ALPHA
		m.albedo_texture = g
		m.disable_receive_shadows = true
		_shadow_mesh.material = m
	shadow = MeshInstance3D.new()
	shadow.mesh = _shadow_mesh
	shadow.cast_shadow = GeometryInstance3D.SHADOW_CASTING_SETTING_OFF
	shadow.position.y = 0.04
	shadow.visibility_range_end = 45.0
	add_child(shadow)


## Rest position of the pelvis joint in model space (vehicles seat the rider by it).
func pelvis_rest() -> Vector3:
	return _rest_g.pelvis


func _q(b: String) -> Quaternion:
	return Quaternion.from_euler(_cur[b])


## Two-bone IK: rotates upper and lower so the end joint reaches `target`, bending toward `pole`.
func _limb(u: String, l: String, e: String, root: Vector3, rp: Quaternion, target: Vector3, pole: Vector3) -> Quaternion:
	var a: float = (_rest_g[l] - _rest_g[u]).length()
	var b: float = (_rest_g[e] - _rest_g[l]).length()
	var to := target - root
	var c := clampf(to.length(), 0.05, a + b - 0.003)
	var dirv := to.normalized()
	var ca := clampf((a * a + c * c - b * b) / (2.0 * a * c), -1.0, 1.0)
	var perp := (pole - dirv * pole.dot(dirv)).normalized()
	var mid := root + (dirv * ca + perp * sqrt(maxf(0.0, 1.0 - ca * ca))) * a
	var endp := root + dirv * c
	var du: Vector3 = (_rest_g[l] - _rest_g[u]).normalized()
	var dl: Vector3 = (_rest_g[e] - _rest_g[l]).normalized()
	var lu := Quaternion(du, (rp.inverse() * (mid - root)).normalized())
	var ru := rp * lu
	var ll := Quaternion(dl, (ru.inverse() * (endp - mid)).normalized())
	skel.set_bone_pose_rotation(_bones[u], lu)
	skel.set_bone_pose_rotation(_bones[l], ll)
	return ru * ll


func _apply_ik(bob: float) -> void:
	if ik.is_empty():
		return
	var pel: Vector3 = _rest_g.pelvis + Vector3(0, bob, 0)
	var r_pel := _q("pelvis")
	for s: String in ["l", "r"]:
		var key := "foot_" + s
		if ik.has(key):
			var hip: Vector3 = pel + r_pel * (_rest_g["thigh_" + s] - _rest_g.pelvis)
			var side := 1.0 if s == "l" else -1.0
			var rl := _limb("thigh_" + s, "calf_" + s, "foot_" + s, hip, r_pel, ik[key], Vector3(0.18 * side, 0.1, 1.0))
			skel.set_bone_pose_rotation(_bones["foot_" + s], rl.inverse())
	if ik.has("hand_l") or ik.has("hand_r"):
		var r1 := r_pel * _q("spine_01")
		var p1: Vector3 = pel + r_pel * (_rest_g.spine_01 - _rest_g.pelvis)
		var r2 := r1 * _q("spine_02")
		var p2: Vector3 = p1 + r1 * (_rest_g.spine_02 - _rest_g.spine_01)
		var r3 := r2 * _q("spine_03")
		var p3: Vector3 = p2 + r2 * (_rest_g.spine_03 - _rest_g.spine_02)
		for s: String in ["l", "r"]:
			var key := "hand_" + s
			if not ik.has(key):
				continue
			var pc: Vector3 = p3 + r3 * (_rest_g["clavicle_" + s] - _rest_g.spine_03)
			var sh: Vector3 = pc + r3 * (_rest_g["upperarm_" + s] - _rest_g["clavicle_" + s])
			var side := 1.0 if s == "l" else -1.0
			_limb("upperarm_" + s, "lowerarm_" + s, "hand_" + s, sh, r3, ik[key], Vector3(0.55 * side, -0.45, -0.7))


func set_tints(tints: Dictionary) -> void:
	for k in tints:
		mat.set_shader_parameter(k, tints[k])


func set_wet(w: float) -> void:
	mat.set_shader_parameter("wet", w)


## One-shot gesture: punch_l, punch_r, hook, push, lathi, hug, handshake, give, receive, wave, cheer, stagger, kick.
func play(a: String, length := 0.4) -> void:
	action = a
	action_t = 0.0
	action_len = length


func busy() -> bool:
	return action != "" and action_t < action_len


func _process(delta: float) -> void:
	if not is_visible_in_tree():
		return
	_frame += 1
	_acc += delta
	var cam := get_viewport().get_camera_3d()
	if cam:
		var d := cam.global_position.distance_squared_to(global_position)
		lod_skip = 0 if d < 400.0 else (1 if d < 1600.0 else 3)
	if lod_skip > 0 and (_frame % (lod_skip + 1)) != 0:
		return
	var dt := _acc
	_acc = 0.0
	if action != "":
		action_t += dt
		if action_t >= action_len and action not in ["hug", "handshake", "give", "receive", "wave", "cheer", "phone", "talk"]:
			action = ""
	_pose(dt)


func stop_action() -> void:
	action = ""


func _pose(dt: float) -> void:
	var t := {}
	for b in _cur:
		t[b] = Vector3.ZERO
	var bob := 0.0
	var spd := speed
	var a := clampf(spd / 1.5, 0.0, 1.0)
	var r := clampf((spd - 2.4) / 2.6, 0.0, 1.0)
	var sp := clampf((spd - 5.2) / 2.0, 0.0, 1.0)
	var cad := lerpf(0.9, 1.45, r) + sp * 0.15
	var dn := _arm_down
	# arms relaxed at the sides (left arm lowers with -z, right with +z)
	t.upperarm_l = Vector3(0, 0, -dn)
	t.upperarm_r = Vector3(0, 0, dn)
	t.lowerarm_l = Vector3(-0.12, 0, 0)
	t.lowerarm_r = Vector3(-0.12, 0, 0)
	var breath := sin(Time.get_ticks_msec() * 0.0021 + position.x) * 0.5 + 0.5
	t.spine_03 = Vector3(-0.015 * breath, 0, 0)
	match state:
		"move":
			phase += dt * TAU * cad * (0.55 + 0.45 * a) if a > 0.02 else 0.0
			var s := sin(phase)
			var c := cos(phase)
			var sr := sin(phase + PI)
			var cr := cos(phase + PI)
			var stride := (0.42 + 0.32 * r + 0.08 * sp) * a
			t.thigh_l = Vector3(-s * stride - 0.12 * r, 0, 0.02)
			t.thigh_r = Vector3(-sr * stride - 0.12 * r, 0, -0.02)
			t.calf_l = Vector3((0.06 + (0.5 + 0.9 * r) * maxf(0.0, c)) * a + 0.03, 0, 0)
			t.calf_r = Vector3((0.06 + (0.5 + 0.9 * r) * maxf(0.0, cr)) * a + 0.03, 0, 0)
			t.foot_l = Vector3(0.16 * a * s - 0.25 * a * maxf(0.0, c) * r, 0, 0)
			t.foot_r = Vector3(0.16 * a * sr - 0.25 * a * maxf(0.0, cr) * r, 0, 0)
			t.pelvis = Vector3(0.05 * r, 0.07 * a * s, 0.03 * a * c)
			t.spine_01 = Vector3(0.06 * r + 0.12 * sp, 0, 0)
			t.spine_02 = Vector3(0.03 * r, -0.1 * a * s, -0.02 * a * c)
			t.neck_01 = Vector3(-0.08 * r - 0.1 * sp, 0, 0)
			var swing := (0.3 + 0.55 * r + 0.15 * sp) * a
			t.upperarm_l = Vector3(s * swing, 0, -dn + 0.08 * r)
			t.upperarm_r = Vector3(sr * swing, 0, dn - 0.08 * r)
			t.lowerarm_l = Vector3(-(0.15 + 0.25 * a + 1.05 * r) + 0.15 * minf(0.0, -s) * a, 0, 0)
			t.lowerarm_r = Vector3(-(0.15 + 0.25 * a + 1.05 * r) + 0.15 * minf(0.0, -sr) * a, 0, 0)
			bob = -0.018 * a * (1.0 - absf(c)) - 0.035 * r - 0.03 * crouch
			grip = 0.55 * r
			if winded and spd < 0.6:
				t.spine_01 = Vector3(0.55, 0, 0)
				t.spine_02 = Vector3(0.25 + 0.05 * breath, 0, 0)
				t.neck_01 = Vector3(-0.5, 0, 0)
				t.thigh_l = Vector3(-0.35, 0, 0.05)
				t.thigh_r = Vector3(-0.35, 0, -0.05)
				t.calf_l = Vector3(0.45, 0, 0)
				t.calf_r = Vector3(0.45, 0, 0)
				t.upperarm_l = Vector3(-0.75, 0, -dn + 0.25)
				t.upperarm_r = Vector3(-0.75, 0, dn - 0.25)
				bob = -0.12
			if crouch > 0.0:
				for sd: String in ["l", "r"]:
					t["thigh_" + sd].x -= 0.9 * crouch
					t["calf_" + sd].x += 1.3 * crouch
					t["foot_" + sd].x -= 0.4 * crouch
				t.spine_01.x += 0.35 * crouch
				bob -= 0.3 * crouch
		"swim":
			phase += dt * TAU * (0.55 if swim_moving else 0.35)
			var s := sin(phase)
			if swim_moving:
				t.upperarm_l = Vector3(fposmod(phase, TAU) - PI, 0, -0.25)
				t.upperarm_r = Vector3(fposmod(phase + PI, TAU) - PI, 0, 0.25)
				t.lowerarm_l = Vector3(-0.3, 0, 0)
				t.lowerarm_r = Vector3(-0.3, 0, 0)
				t.thigh_l = Vector3(0.25 * sin(phase * 3.0), 0, 0.05)
				t.thigh_r = Vector3(-0.25 * sin(phase * 3.0), 0, -0.05)
				t.calf_l = Vector3(0.25, 0, 0)
				t.calf_r = Vector3(0.25, 0, 0)
				t.head = Vector3(-0.5, 0.35 * maxf(0.0, s), 0)
			else:
				t.upperarm_l = Vector3(-1.2, 0.6 * s, -0.5)
				t.upperarm_r = Vector3(-1.2, -0.6 * s, 0.5)
				t.lowerarm_l = Vector3(-0.6, 0, 0)
				t.lowerarm_r = Vector3(-0.6, 0, 0)
				t.thigh_l = Vector3(-0.35 - 0.3 * s, 0, 0.25)
				t.thigh_r = Vector3(-0.35 - 0.3 * s, 0, -0.25)
				t.calf_l = Vector3(0.7 + 0.4 * s, 0, 0)
				t.calf_r = Vector3(0.7 + 0.4 * s, 0, 0)
		"carry":
			phase += dt * TAU * (0.55 + 0.45 * a) * 0.9 if spd > 0.05 else 0.0
			var s := sin(phase)
			var stride := 0.4 * a
			t.thigh_l = Vector3(-s * stride - 0.15, 0, 0.02)
			t.thigh_r = Vector3(s * stride - 0.15, 0, -0.02)
			t.calf_l = Vector3(0.15 + 0.6 * maxf(0.0, cos(phase)) * a, 0, 0)
			t.calf_r = Vector3(0.15 + 0.6 * maxf(0.0, -cos(phase)) * a, 0, 0)
			t.spine_01 = Vector3(0.38, 0, 0)
			t.neck_01 = Vector3(-0.3, 0, 0)
			bob = -0.03 - 0.015 * absf(s) * a
			grip = 1.0
		"pedal", "drive", "ride", "row", "sit":
			phase += dt * TAU * clampf(spd / 2.5, 0.0, 1.6)
			var s := sin(phase)
			var c := cos(phase)
			t.thigh_l = Vector3(-1.45, 0, 0.08)
			t.thigh_r = Vector3(-1.45, 0, -0.08)
			t.calf_l = Vector3(1.5, 0, 0)
			t.calf_r = Vector3(1.5, 0, 0)
			t.upperarm_l = Vector3(-0.3, 0, -dn + 0.15)
			t.upperarm_r = Vector3(-0.3, 0, dn - 0.15)
			t.lowerarm_l = Vector3(-0.9, 0, 0)
			t.lowerarm_r = Vector3(-0.9, 0, 0)
			match state:
				"pedal":
					var pc := sin(pedal_phase)
					t.pelvis = Vector3(0.12, 0.05 * pc, 0.035 * pc)
					t.spine_01 = Vector3(0.22, -0.03 * pc, -0.02 * pc)
					t.spine_02 = Vector3(0.1, 0, 0)
					t.neck_01 = Vector3(-0.22, 0, 0)
					t.upperarm_l = Vector3(-0.95, 0, -dn + 0.3)
					t.upperarm_r = Vector3(-0.95, 0, dn - 0.3)
					t.lowerarm_l = Vector3(-0.35, 0, 0)
					t.lowerarm_r = Vector3(-0.35, 0, 0)
					grip = 1.0
				"drive", "ride":
					t.spine_01 = Vector3(0.12 if state == "drive" else 0.3, 0, 0)
					t.upperarm_l = Vector3(-1.0, 0, -dn + (0.35 if state == "drive" else 0.15))
					t.upperarm_r = Vector3(-1.0, 0, dn - (0.35 if state == "drive" else 0.15))
					t.lowerarm_l = Vector3(-0.45, 0, 0)
					t.lowerarm_r = Vector3(-0.45, 0, 0)
					if state == "ride":
						t.thigh_l = Vector3(-1.2, 0, 0.3)
						t.thigh_r = Vector3(-1.2, 0, -0.3)
						t.calf_l = Vector3(1.3, 0, 0)
						t.calf_r = Vector3(1.3, 0, 0)
					grip = 1.0
				"row":
					t.thigh_l = Vector3(-0.25, 0, 0.12)
					t.thigh_r = Vector3(-0.05, 0, -0.12)
					t.calf_l = Vector3(0.4, 0, 0)
					t.calf_r = Vector3(0.15, 0, 0)
					t.spine_01 = Vector3(0.2 + 0.25 * s, 0, 0)
					t.upperarm_l = Vector3(-0.8 - 0.45 * s, 0, -dn + 0.3)
					t.upperarm_r = Vector3(-0.8 - 0.45 * s, 0, dn - 0.3)
					t.lowerarm_l = Vector3(-1.0 + 0.6 * s, 0, 0)
					t.lowerarm_r = Vector3(-1.0 + 0.6 * s, 0, 0)
					grip = 1.0
				"carry":
					t.thigh_l = Vector3(-0.35 * s * clampf(spd, 0, 1), 0, 0)
					t.thigh_r = Vector3(0.35 * s * clampf(spd, 0, 1), 0, 0)
					t.calf_l = Vector3(0.3 * maxf(0.0, c), 0, 0)
					t.calf_r = Vector3(0.3 * maxf(0.0, -c), 0, 0)
					t.spine_01 = Vector3(0.35, 0, 0)
					t.upperarm_l = Vector3(-1.0, 0, -dn + 0.1)
					t.upperarm_r = Vector3(-1.0, 0, dn - 0.1)
					t.lowerarm_l = Vector3(-0.2, 0, 0)
					t.lowerarm_r = Vector3(-0.2, 0, 0)
		"down":
			t.upperarm_l = Vector3(0, 0, -0.5)
			t.upperarm_r = Vector3(0, 0, 0.5)
			t.thigh_l = Vector3(-0.15, 0, 0.18)
			t.calf_r = Vector3(0.6, 0, 0)
			t.thigh_r = Vector3(-0.5, 0, -0.1)
			t.head = Vector3(0, 0.6, 0)
	if leg_over > 0.0:
		t.thigh_r = t.thigh_r.lerp(Vector3(0.35, 0, -1.15), leg_over)
		t.calf_r = t.calf_r.lerp(Vector3(0.9, 0, 0), leg_over)
		t.spine_01 = t.spine_01 + Vector3(0.35, 0, 0.12) * leg_over
		t.upperarm_l = t.upperarm_l.lerp(Vector3(-0.9, 0, -dn + 0.3), leg_over)
		t.upperarm_r = t.upperarm_r.lerp(Vector3(-0.9, 0, dn - 0.3), leg_over)
	if step_up > 0.0:
		t.thigh_l = t.thigh_l.lerp(Vector3(-1.25, 0, 0.1), step_up)
		t.calf_l = t.calf_l.lerp(Vector3(1.35, 0, 0), step_up)
		t.spine_01 = t.spine_01 + Vector3(0.4, 0, 0) * step_up
		t.upperarm_r = t.upperarm_r.lerp(Vector3(-1.1, 0, dn - 0.45), step_up)
	_apply_action(t, dn)
	var k := clampf(dt * (18.0 if action != "" else 11.0), 0.0, 1.0)
	for b in _cur:
		var target: Vector3 = t[b]
		var cur: Vector3 = _cur[b]
		cur = cur.lerp(target, k)
		_cur[b] = cur
		skel.set_bone_pose_rotation(_bones[b], Quaternion.from_euler(cur))
	skel.set_bone_pose_position(_bones.pelvis, _rest_pos.pelvis + Vector3(0, bob, 0))
	_apply_ik(bob)
	_fingers(grip if action == "" else maxf(grip, _action_grip()))


func _action_grip() -> float:
	return 1.0 if action in ["punch_l", "punch_r", "hook", "lathi", "push"] else 0.2


func _apply_action(t: Dictionary, dn: float) -> void:
	if action == "":
		return
	var p := clampf(action_t / maxf(action_len, 0.01), 0.0, 1.0)
	var strike := sin(clampf((p - 0.15) / 0.55, 0.0, 1.0) * PI)
	var wind := sin(clampf(p / 0.2, 0.0, 1.0) * PI) * (1.0 if p < 0.2 else 0.0)
	var now := Time.get_ticks_msec() * 0.001
	match action:
		"punch_r", "punch_l", "hook":
			var side := "r" if action != "punch_l" else "l"
			var other := "l" if side == "r" else "r"
			var sgn := 1.0 if side == "r" else -1.0
			t["upperarm_" + other] = Vector3(-1.1, 0, -sgn * (dn - 0.35))
			t["lowerarm_" + other] = Vector3(-2.0, 0, 0)
			var hook := action == "hook"
			t["upperarm_" + side] = Vector3(-0.6 - 0.95 * strike + 0.4 * wind, sgn * (0.55 * strike if hook else 0.0), sgn * (dn - 0.25 - (0.9 * strike if hook else 0.55 * strike)))
			t["lowerarm_" + side] = Vector3(-1.8 + 1.65 * strike * (0.4 if hook else 1.0), 0, 0)
			t.spine_02 = Vector3(0.05, -sgn * 0.35 * strike + sgn * 0.15 * wind, 0)
			t.pelvis = Vector3(0.05, -sgn * 0.15 * strike, 0)
			t.thigh_l = t.thigh_l + Vector3(-0.2, 0, 0.05)
			t.calf_l = t.calf_l + Vector3(0.2, 0, 0)
			t.calf_r = t.calf_r + Vector3(0.25, 0, 0)
		"kick":
			t.thigh_r = Vector3(-1.3 * strike, 0, 0)
			t.calf_r = Vector3(0.9 - 0.9 * strike, 0, 0)
			t.spine_01 = Vector3(-0.15 * strike, 0, 0)
			t.upperarm_l = Vector3(-0.6, 0, -dn + 0.4)
			t.upperarm_r = Vector3(0.4 * strike, 0, dn - 0.4)
		"push":
			t.upperarm_l = Vector3(-1.35 * strike - 0.3, 0, -dn + 0.55)
			t.upperarm_r = Vector3(-1.35 * strike - 0.3, 0, dn - 0.55)
			t.lowerarm_l = Vector3(-1.2 + 1.1 * strike, 0, 0)
			t.lowerarm_r = Vector3(-1.2 + 1.1 * strike, 0, 0)
			t.spine_01 = Vector3(0.3 * strike, 0, 0)
		"lathi":
			var sw := -2.6 + 3.4 * strike if p > 0.15 else -2.6 * p / 0.15
			t.upperarm_l = Vector3(sw, 0, -dn + 0.5)
			t.upperarm_r = Vector3(sw, 0, dn - 0.5)
			t.lowerarm_l = Vector3(-0.5, 0, 0)
			t.lowerarm_r = Vector3(-0.5, 0, 0)
			t.spine_01 = Vector3(0.45 * strike - 0.2 * (1.0 - strike), 0, 0)
		"stagger":
			var k := sin(p * PI)
			t.spine_01 = Vector3(-0.35 * k, 0, 0.1 * k)
			t.neck_01 = Vector3(-0.3 * k, 0.2 * k, 0)
			t.upperarm_l = Vector3(0.4 * k, 0, -dn + 0.6 * k)
			t.upperarm_r = Vector3(0.4 * k, 0, dn - 0.6 * k)
		"hug":
			var sw := 1.0 if fmod(action_t, 1.6) < 0.8 else -1.0
			t.upperarm_l = Vector3(-1.25, 0.35, -dn + 0.55)
			t.upperarm_r = Vector3(-1.25, -0.35, dn - 0.55)
			t.lowerarm_l = Vector3(-1.35, 0.3, 0)
			t.lowerarm_r = Vector3(-1.35, -0.3, 0)
			t.head = Vector3(0.1, 0.45 * sw, 0)
			t.spine_02 = Vector3(0.05, 0.12 * sw, 0)
		"handshake":
			t.upperarm_r = Vector3(-0.75, -0.1, dn - 0.2)
			t.lowerarm_r = Vector3(-0.75 + 0.18 * sin(now * 13.0), 0, 0)
			t.head = Vector3(0.12 + 0.06 * sin(now * 6.0), 0, 0)
			t.upperarm_l = Vector3(-0.35, 0, -dn + 0.2)
			t.lowerarm_l = Vector3(-0.9, 0, 0)
		"give":
			t.upperarm_r = Vector3(-0.85, -0.1, dn - 0.25)
			t.lowerarm_r = Vector3(-0.45, 0, 0)
			t.spine_01 = Vector3(0.25, 0, 0)
			t.neck_01 = Vector3(0.2, 0, 0)
		"receive":
			t.upperarm_l = Vector3(-0.9, 0, -dn + 0.5)
			t.upperarm_r = Vector3(-0.9, 0, dn - 0.5)
			t.lowerarm_l = Vector3(-0.8, 0, 0)
			t.lowerarm_r = Vector3(-0.8, 0, 0)
		"wave":
			t.upperarm_r = Vector3(-0.3, 0, dn - 2.45)
			t.lowerarm_r = Vector3(-0.2, 0, -0.5 + 0.45 * sin(now * 9.0))
		"cheer":
			var j := absf(sin(now * 7.0))
			t.upperarm_l = Vector3(-0.2, 0, -dn + 2.7)
			t.upperarm_r = Vector3(-0.2, 0, dn - 2.7)
			t.lowerarm_l = Vector3(-0.3 - 0.3 * j, 0, 0)
			t.lowerarm_r = Vector3(-0.3 - 0.3 * j, 0, 0)
		"phone":
			t.upperarm_r = Vector3(-0.55, 0, dn - 0.55)
			t.lowerarm_r = Vector3(-2.05, 0, 0)
			t.head = Vector3(0.25, 0, 0)
		"talk":
			var g := sin(now * 3.1)
			t.upperarm_r = Vector3(-0.35 - 0.15 * g, 0, dn - 0.25)
			t.lowerarm_r = Vector3(-1.2 - 0.3 * g, 0.3 * sin(now * 2.3), 0)
			t.upperarm_l = Vector3(-0.15, 0, -dn + 0.1)
			t.lowerarm_l = Vector3(-0.5 - 0.2 * sin(now * 1.7), 0, 0)
			t.head = Vector3(0.05 * sin(now * 4.0), 0.1 * sin(now * 1.3), 0)


func _fingers(curl: float) -> void:
	if lod_skip > 1:
		return
	for side: String in ["l", "r"]:
		for f in FINGERS:
			for seg in 3:
				var n := "%s_0%d_%s" % [f, seg + 1, side]
				if _bones.has(n):
					var e := Vector3(0, 0, (-1.0 if side == "l" else 1.0) * curl * (0.9 if seg == 0 else 1.2) + (-0.08 if side == "l" else 0.08))
					skel.set_bone_pose_rotation(_bones[n], Quaternion.from_euler(e))
