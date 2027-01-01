class_name Animal
extends Node3D
## Skinned quadrupeds (deshi zebu bullock, horse, goat) from scripts/godot/make-animals.py,
## animated in code: lateral-sequence walk with swing and stance, knee and hock fold, head
## nod, tail swish, grazing and breathing. Faces +z, +x is the animal's left.

const SHADER := """
shader_type spatial;
uniform vec3 coat : source_color = vec3(1.0);
uniform vec3 coat2 : source_color = vec3(1.0);
uniform sampler2D grain : filter_linear_mipmap, repeat_enable;
uniform float wet = 0.0;
global uniform float char_lift;
global uniform vec3 amb_sky;
global uniform vec3 amb_ground;
varying vec3 opos;
varying vec3 wn;
void vertex() {
	opos = VERTEX;
	wn = normalize((MODEL_MATRIX * vec4(NORMAL, 0.0)).xyz);
}
void fragment() {
	float z = COLOR.a;
	vec3 t = z > 0.75 ? coat : (z > 0.25 ? coat2 : vec3(1.0));
	vec3 an = abs(wn);
	vec2 uv = an.x > an.z ? opos.zy : opos.xy;
	float g = texture(grain, uv * 3.1).r * 1.6;
	vec3 base = COLOR.rgb * t * mix(1.0, g, 0.55) * (1.0 - wet * 0.2);
	ALBEDO = base;
	ROUGHNESS = z > 0.25 ? 0.82 : 0.5;
	SPECULAR = 0.28;
	RIM = 0.3;
	RIM_TINT = 0.7;
	vec3 hemi = mix(amb_ground, amb_sky, clamp(wn.y * 0.5 + 0.5, 0.0, 1.0));
	EMISSION = base * (char_lift * 0.7 + hemi);
}
"""
const SPEC := {
	"cow": {"stride": 1.25, "amp": 0.34, "nod": 0.05},
	"horse": {"stride": 1.5, "amp": 0.42, "nod": 0.08},
	"goat": {"stride": 0.7, "amp": 0.4, "nod": 0.06},
}
const LEGS := {"hl": 0.0, "fl": 0.25, "hr": 0.5, "fr": 0.75}

static var _scenes: Dictionary = {}
static var _shader: Shader
static var _grain: Texture2D

var kind := "cow"
var skel: Skeleton3D
var mat: ShaderMaterial
var speed := 0.0
## "walk" (follows speed), "graze" (head down when idle) or "pull" (yoked, head held level).
var mode := "walk"
var phase := 0.0
var _b: Dictionary = {}
var _t := 0.0
var _graze := 0.0
var _graze_timer := 0.0
var _swish := 0.0
var lod_skip := 0
var _acc := 0.0


static func create(k: String, coat := Color.WHITE, coat2 := Color.WHITE) -> Animal:
	var a := Animal.new()
	a.kind = k
	a._build(coat, coat2)
	return a


func _build(coat: Color, coat2: Color) -> void:
	if not _scenes.has(kind):
		_scenes[kind] = load("res://assets/animals/%s.glb" % kind)
	var inst: Node3D = _scenes[kind].instantiate()
	add_child(inst)
	skel = Humanoid._find(inst, "Skeleton3D")
	var body: MeshInstance3D = Humanoid._find(inst, "MeshInstance3D")
	if _shader == null:
		_shader = Shader.new()
		_shader.code = SHADER
		_grain = load("res://assets/textures/terrain_detail.png")
	mat = ShaderMaterial.new()
	mat.shader = _shader
	mat.set_shader_parameter("coat", coat)
	mat.set_shader_parameter("coat2", coat2)
	mat.set_shader_parameter("grain", _grain)
	body.material_override = mat
	body.cast_shadow = GeometryInstance3D.SHADOW_CASTING_SETTING_ON if GS.settings.quality != "low" else GeometryInstance3D.SHADOW_CASTING_SETTING_OFF
	body.visibility_range_end = 90.0
	for i in skel.get_bone_count():
		_b[skel.get_bone_name(i)] = i
	phase = randf()
	_graze_timer = randf_range(2.0, 8.0)
	_swish = randf() * TAU


func _rot(n: String, e: Vector3) -> void:
	skel.set_bone_pose_rotation(_b[n], Quaternion.from_euler(e))


func _process(delta: float) -> void:
	_acc += delta
	if lod_skip > 0:
		lod_skip -= 1
		return
	var dt := _acc
	_acc = 0.0
	if not is_visible_in_tree():
		return
	var sp: Dictionary = SPEC[kind]
	var moving := absf(speed) > 0.05
	phase = fposmod(phase + speed / float(sp.stride) * dt, 1.0)
	_t += dt
	var amt := clampf(absf(speed) / 1.2, 0.0, 1.0)
	var amp: float = sp.amp * amt
	for leg: String in LEGS:
		var ph: float = fposmod(phase + LEGS[leg], 1.0)
		# swing 0..0.35 (foot in the air moving forward), stance 0.35..1 (foot planted moving back)
		var swing: float
		var lift := 0.0
		if ph < 0.35:
			var s := ph / 0.35
			swing = lerpf(1.0, -1.0, s * s * (3.0 - 2.0 * s))
			lift = sin(s * PI)
		else:
			swing = lerpf(-1.0, 1.0, (ph - 0.35) / 0.65)
		var front := leg.begins_with("f")
		_rot(leg + "_u", Vector3(swing * amp * (0.85 if front else 1.0), 0, 0))
		# front knee (carpus) folds backward, hind hock folds the same way but less
		_rot(leg + "_l", Vector3(lift * amt * (0.95 if front else 0.6) - (0.0 if front else swing * amp * 0.35), 0, 0))
		_rot(leg + "_h", Vector3(-lift * amt * 0.5, 0, 0))
	var bob := sin(phase * TAU * 2.0) * 0.012 * amt
	skel.set_bone_pose_position(_b.hips, skel.get_bone_rest(_b.hips).origin + Vector3(0, bob, 0))
	var sway := sin(phase * TAU) * 0.03 * amt
	_rot("hips", Vector3(0, 0, sway))
	var breath := sin(_t * 1.6) * 0.012
	_rot("chest", Vector3(breath, 0, -sway))
	# grazing when standing in a field
	if mode == "graze" and not moving:
		_graze_timer -= dt
		if _graze_timer <= 0.0:
			_graze_timer = randf_range(4.0, 11.0)
			_graze = 1.0 if _graze < 0.5 else 0.0
	else:
		_graze = 0.0
	var g := _rot_graze(dt)
	var nod: float = sin(phase * TAU * 2.0 + 0.6) * float(sp.nod) * amt
	var look := sin(_t * 0.37 + _swish) * 0.18 * (1.0 - amt) * (1.0 - g)
	_rot("neck", Vector3(nod + g * (0.95 if kind == "cow" else 1.1) + (0.0 if mode != "pull" else 0.08), look, 0))
	_rot("head", Vector3(nod * 0.6 + g * 0.35 + sin(_t * 3.0) * 0.02 * g, look * 0.6, 0))
	_swish += dt * (1.2 + amt * 2.0)
	var flick := pow(maxf(0.0, sin(_t * 0.9 + _swish * 0.2)), 8.0)
	_rot("tail", Vector3(0.05 + amt * 0.1, 0, sin(_swish) * (0.12 + flick * 0.5)))
	_rot("tail2", Vector3(0.05, 0, sin(_swish - 0.8) * (0.18 + flick * 0.6)))


var _g_cur := 0.0


func _rot_graze(dt: float) -> float:
	_g_cur = move_toward(_g_cur, _graze, dt * 0.8)
	return _g_cur * _g_cur * (3.0 - 2.0 * _g_cur)
