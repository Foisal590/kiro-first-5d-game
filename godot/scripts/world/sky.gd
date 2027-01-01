class_name SkyRig
extends Node3D
## Day-night cycle, sky dome, clouds, fog, rain and lightning. One directional light,
## colour-only ambient and a tiny unshaded dome shader keep it cheap on phones.

# hour, zenith, horizon, light colour, light energy, ambient colour, ambient energy
const KEYS := [
	[0.0, "1c2750", "3a4878", "b4c6ea", 0.5, "6a7aa6", 0.82],
	[5.0, "2c3668", "8e7496", "ffb48c", 0.55, "8a80a0", 0.82],
	[6.5, "5d8dd2", "f6c4a0", "ffca96", 1.0, "b4a6a4", 0.72],
	[9.0, "4d91e2", "b4d0ea", "fff3de", 1.3, "b4c4d6", 0.74],
	[13.0, "488de2", "bcd6ee", "fff8ec", 1.4, "bac8d8", 0.76],
	[16.5, "5888d2", "f2d2a2", "ffd090", 1.3, "ccb8a2", 0.74],
	[18.0, "4c558c", "f2a474", "ffa066", 0.9, "a88a94", 0.86],
	[19.5, "25305c", "52507a", "b4c6ea", 0.5, "62709c", 0.82],
	[24.0, "1c2750", "3a4878", "b4c6ea", 0.5, "6a7aa6", 0.82],
]
const DOME_SHADER := """
shader_type spatial;
render_mode unshaded, fog_disabled, depth_draw_never, cull_disabled, shadows_disabled;
uniform vec3 zenith : source_color;
uniform vec3 horizon : source_color;
uniform vec3 sun_dir = vec3(0.0, 1.0, 0.0);
uniform vec3 sun_col : source_color = vec3(1.0);
uniform float night = 0.0;
varying vec3 dir;
void vertex() { dir = VERTEX; }
void fragment() {
	vec3 d = normalize(dir);
	float t = clamp(d.y, 0.0, 1.0);
	vec3 c = mix(horizon, zenith, pow(t, 0.55));
	c = mix(c, horizon * 0.8, clamp(-d.y * 3.0, 0.0, 1.0));
	float s = max(dot(d, normalize(sun_dir)), 0.0);
	c += sun_col * (pow(s, 900.0) * 3.0 + pow(s, 12.0) * 0.22);
	float h = fract(sin(dot(floor(d * 240.0), vec3(12.9898, 78.233, 37.719))) * 43758.5453);
	c += vec3(step(0.9986, h) * night * t * 1.4);
	ALBEDO = c;
}
"""
const CLOUD_SHADER := """
shader_type spatial;
render_mode unshaded, fog_disabled, shadows_disabled;
uniform vec3 tint : source_color = vec3(1.0);
void fragment() { ALBEDO = COLOR.rgb * tint; }
"""

var env: Environment
var sun: DirectionalLight3D
var dome: MeshInstance3D
var dome_mat: ShaderMaterial
var clouds: MeshInstance3D
var cloud_mat: ShaderMaterial
var rain: CPUParticles3D
var rain_level := 0.0
var fog_level := 0.0
var hour := 7.5
var flash := 0.0
var _next_bolt := 10.0
var _thunder_in := -1.0
var follow: Node3D


func _ready() -> void:
	env = Environment.new()
	env.background_mode = Environment.BG_COLOR
	env.ambient_light_source = Environment.AMBIENT_SOURCE_COLOR
	env.reflected_light_source = Environment.REFLECTION_SOURCE_DISABLED
	env.tonemap_mode = Environment.TONE_MAPPER_ACES
	env.tonemap_white = 6.0
	env.tonemap_exposure = 0.95
	env.fog_enabled = true
	env.fog_density = 0.0026
	env.fog_sky_affect = 0.0
	env.adjustment_enabled = true
	env.adjustment_saturation = 1.0
	env.adjustment_contrast = 1.04
	var we := WorldEnvironment.new()
	we.environment = env
	add_child(we)
	sun = DirectionalLight3D.new()
	sun.shadow_enabled = false
	sun.directional_shadow_mode = DirectionalLight3D.SHADOW_ORTHOGONAL
	sun.directional_shadow_max_distance = 48.0
	sun.shadow_bias = 0.06
	add_child(sun)
	dome_mat = ShaderMaterial.new()
	dome_mat.shader = Shader.new()
	dome_mat.shader.code = DOME_SHADER
	var sm := SphereMesh.new()
	sm.radius = 800.0
	sm.height = 1600.0
	sm.radial_segments = 24
	sm.rings = 12
	dome = MeshInstance3D.new()
	dome.mesh = sm
	dome.material_override = dome_mat
	dome.cast_shadow = GeometryInstance3D.SHADOW_CASTING_SETTING_OFF
	dome.extra_cull_margin = 2000.0
	add_child(dome)
	_make_clouds()
	_make_rain()
	apply_quality()
	set_hour(GS.s.time_of_day)


func apply_quality() -> void:
	var q: String = GS.settings.quality
	sun.shadow_enabled = q != "low"
	sun.directional_shadow_max_distance = 45.0 if q == "high" else 26.0
	sun.shadow_blur = 1.5
	env.glow_enabled = q == "high"
	env.glow_intensity = 0.35
	env.glow_bloom = 0.05
	rain.amount = 520 if q == "high" else (360 if q == "medium" else 220)


func _make_clouds() -> void:
	var k := MeshKit.new()
	var r := RandomNumberGenerator.new()
	r.seed = 42
	for i in 16:
		var a := TAU * i / 16.0 + r.randf() * 0.3
		var d := r.randf_range(480.0, 640.0)
		var c := Vector3(cos(a) * d, r.randf_range(110.0, 190.0), sin(a) * d)
		for j in r.randi_range(3, 5):
			var o := Vector3(r.randf_range(-40, 40), r.randf_range(-6, 8), r.randf_range(-20, 20))
			k.blob(c + o, Vector3(r.randf_range(28, 48), r.randf_range(10, 16), r.randf_range(18, 30)), Color(1, 1, 1), 7, 3, 0.2, i * 10 + j)
	cloud_mat = ShaderMaterial.new()
	cloud_mat.shader = Shader.new()
	cloud_mat.shader.code = CLOUD_SHADER
	clouds = MeshInstance3D.new()
	clouds.mesh = k.commit()
	clouds.material_override = cloud_mat
	clouds.cast_shadow = GeometryInstance3D.SHADOW_CASTING_SETTING_OFF
	clouds.extra_cull_margin = 2000.0
	add_child(clouds)


func _make_rain() -> void:
	rain = CPUParticles3D.new()
	var q := QuadMesh.new()
	q.size = Vector2(0.025, 0.55)
	var m := StandardMaterial3D.new()
	m.shading_mode = BaseMaterial3D.SHADING_MODE_UNSHADED
	m.transparency = BaseMaterial3D.TRANSPARENCY_ALPHA
	m.albedo_color = Color(0.78, 0.84, 0.92, 0.42)
	m.billboard_mode = BaseMaterial3D.BILLBOARD_FIXED_Y
	q.material = m
	rain.mesh = q
	rain.local_coords = false
	rain.emission_shape = CPUParticles3D.EMISSION_SHAPE_BOX
	rain.emission_box_extents = Vector3(22, 0.5, 22)
	rain.direction = Vector3(0.08, -1, 0)
	rain.spread = 3.0
	rain.initial_velocity_min = 15.0
	rain.initial_velocity_max = 19.0
	rain.gravity = Vector3(0, -9.8, 0)
	rain.lifetime = 1.25
	rain.emitting = false
	add_child(rain)


func set_hour(h: float) -> void:
	hour = fposmod(h, 24.0)


func _key(h: float) -> Array:
	for i in KEYS.size() - 1:
		var a: Array = KEYS[i]
		var b: Array = KEYS[i + 1]
		if h >= a[0] and h <= b[0]:
			var t: float = (h - a[0]) / (b[0] - a[0])
			return [
				Color(a[1]).lerp(Color(b[1]), t), Color(a[2]).lerp(Color(b[2]), t), Color(a[3]).lerp(Color(b[3]), t),
				lerpf(a[4], b[4], t), Color(a[5]).lerp(Color(b[5]), t), lerpf(a[6], b[6], t),
			]
	return _key(0.0)


func is_night() -> bool:
	return hour < 5.5 or hour > 19.0


func _process(delta: float) -> void:
	var k := _key(hour)
	var zen: Color = k[0]
	var hor: Color = k[1]
	var lc: Color = k[2]
	var le: float = k[3]
	var amb: Color = k[4]
	var ae: float = k[5]
	var wet := rain_level
	var grey := Color("6f7a86")
	zen = zen.lerp(grey.darkened(0.2), wet * 0.75)
	hor = hor.lerp(grey, wet * 0.7)
	le *= 1.0 - wet * 0.6
	ae *= 1.0 - wet * 0.25
	# sun arc: east (+x) at 6h, high in the south (+z) at noon, west at 18h
	var day := hour >= 5.5 and hour <= 18.6
	var ang := (hour - 6.0) / 12.0 * PI if day else (fposmod(hour + 12.0, 24.0) - 6.0) / 12.0 * PI
	var sp := Vector3(cos(ang), maxf(0.12, sin(ang)) * 0.9, 0.45 * sin(ang) + 0.15).normalized()
	sun.transform.basis = Basis.looking_at(-sp, Vector3.UP)
	sun.light_color = lc
	sun.light_energy = le + flash * 2.5
	# split ambient: half flat, half hemispheric in the world and character shaders
	env.ambient_light_color = amb
	env.ambient_light_energy = ae * 0.45 + flash * 1.5
	var sky_amb := zen.lerp(hor, 0.5).lerp(amb, 0.4).srgb_to_linear()
	var ground_amb := (Color("8c7a55").lerp(amb, 0.35) * (1.0 if day else 0.45)).srgb_to_linear()
	RenderingServer.global_shader_parameter_set("amb_sky", Vector3(sky_amb.r, sky_amb.g, sky_amb.b) * ae * 0.5)
	RenderingServer.global_shader_parameter_set("amb_ground", Vector3(ground_amb.r, ground_amb.g, ground_amb.b) * ae * 0.35)
	env.background_color = hor
	env.fog_light_color = hor
	env.fog_density = (0.0014 if day else 0.0022) + fog_level * 0.012 + wet * 0.004
	MeshKit.set_lift(0.02 if day and wet < 0.5 else 0.11)
	Humanoid.set_lift(0.09 if day else 0.24)
	dome_mat.set_shader_parameter("zenith", zen)
	dome_mat.set_shader_parameter("horizon", hor)
	dome_mat.set_shader_parameter("sun_dir", sp)
	dome_mat.set_shader_parameter("sun_col", lc * (1.0 - wet) * (1.0 if day else 0.35))
	dome_mat.set_shader_parameter("night", 0.0 if day else 1.0 - wet)
	cloud_mat.set_shader_parameter("tint", Color(1, 1, 1).lerp(hor, 0.45).lerp(grey, wet * 0.6) * (0.55 if not day else 1.0))
	clouds.rotation.y += delta * 0.004
	if follow:
		var p := follow.global_position
		dome.global_position = p
		clouds.global_position = Vector3(p.x, 0, p.z)
		rain.global_position = p + Vector3(0, 13, 0)
	rain.emitting = wet > 0.05
	flash = maxf(0.0, flash - delta * 3.0)
	if wet > 0.6:
		_next_bolt -= delta
		if _next_bolt <= 0.0:
			_next_bolt = randf_range(9.0, 22.0)
			flash = 1.0
			_thunder_in = randf_range(0.4, 1.8)
	if _thunder_in > 0.0:
		_thunder_in -= delta
		if _thunder_in <= 0.0:
			Audio.sfx("thunder", 0.9, 0.1)
			if GS.settings.vibration and GS.is_mobile:
				Input.vibrate_handheld(60)
