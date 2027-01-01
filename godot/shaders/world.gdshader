// Static world surface: vertex colour (sRGB) times a tiling detail texture picked by the
// vertex alpha (1.0 plain, 0.9 plaster, 0.8 brick, 0.7 tin, 0.6 mud, 0.5 thatch,
// 0.4 wood, 0.3 leaves, 0.2 bark, 0.1 metal, 0.0 glossy paint). One texture-array fetch per
// pixel, no branches.
shader_type spatial;
uniform sampler2DArray detail : source_color, filter_linear_mipmap_anisotropic, repeat_enable;
uniform float lift = 0.04;
global uniform vec3 amb_sky;
global uniform vec3 amb_ground;
varying vec3 wpos;
varying vec3 wnrm;
const float SCALE[8] = float[8](0.55, 1.35, 1.2, 0.45, 0.9, 1.1, 0.7, 1.4);
const float ROUGH[10] = float[10](0.92, 0.9, 0.42, 0.95, 0.96, 0.82, 0.85, 0.95, 0.32, 0.26);
void vertex() {
	wpos = (MODEL_MATRIX * vec4(VERTEX, 1.0)).xyz;
	wnrm = normalize((MODEL_MATRIX * vec4(NORMAL, 0.0)).xyz);
}
void fragment() {
	float layer = floor((1.0 - COLOR.a) * 10.0 + 0.5) - 1.0;
	int lr = int(clamp(layer, 0.0, 9.0));
	int li = min(lr, 7);
	vec3 an = abs(wnrm);
	vec2 uv = an.y > max(an.x, an.z) ? wpos.xz : (an.x > an.z ? wpos.zy : wpos.xy);
	vec3 d = texture(detail, vec3(uv * SCALE[li], float(li))).rgb * 1.6;
	float use = step(-0.5, layer) * step(layer, 7.5);
	float shiny = step(7.5, layer);
	vec3 base = pow(COLOR.rgb, vec3(2.2)) * mix(vec3(1.0), d, use);
	ALBEDO = base;
	ROUGHNESS = layer < -0.5 ? 0.9 : ROUGH[lr];
	METALLIC = step(7.5, layer) * step(layer, 8.5) * 0.65;
	SPECULAR = mix(0.35, 0.6, shiny);
	// hemispheric ambient: sky light from above, warm ground bounce from below
	vec3 hemi = mix(amb_ground, amb_sky, clamp(wnrm.y * 0.5 + 0.5, 0.0, 1.0));
	EMISSION = base * (lift + hemi);
}
