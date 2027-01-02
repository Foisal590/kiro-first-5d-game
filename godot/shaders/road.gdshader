// Village roads, drawn procedurally so no texture has to be streamed on phones.
// UV.x: across the road (-1 .. 1 on the carriageway, beyond 1 on the shoulder)
// UV.y: metres along the road. UV2.x: kind (0 mud / kacha, 1 brick soling, 2 pitch)
// UV2.y: carriageway half width in metres. COLOR: ground colour under the shoulder (sRGB).
shader_type spatial;
uniform float wet = 0.0;
uniform float lift = 0.03;
global uniform vec3 amb_sky;
global uniform vec3 amb_ground;

float hash(vec2 p) {
	return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453);
}

float vnoise(vec2 p) {
	vec2 i = floor(p);
	vec2 f = fract(p);
	vec2 u = f * f * (3.0 - 2.0 * f);
	return mix(mix(hash(i), hash(i + vec2(1.0, 0.0)), u.x), mix(hash(i + vec2(0.0, 1.0)), hash(i + vec2(1.0, 1.0)), u.x), u.y);
}

void fragment() {
	float u = UV.x;
	float s = UV.y;
	float kind = UV2.x;
	float hw = UV2.y;
	float au = abs(u);
	vec2 p = vec2(u * hw, s);
	vec3 ground = pow(COLOR.rgb, vec3(2.2));
	float gl = dot(ground, vec3(0.3, 0.59, 0.11));
	ground = mix(vec3(gl), ground, 0.8) * 0.78;
	float n1 = vnoise(p * 1.7);
	float n2 = vnoise(p * 7.0);
	float n3 = vnoise(p * 0.23);
	// ragged edge between carriageway and shoulder
	float edge = 0.9 + 0.12 * (n1 - 0.5) + 0.06 * (n3 - 0.5);
	vec3 dirt = vec3(0.36, 0.27, 0.18) * (0.82 + 0.3 * n1) * (0.92 + 0.14 * n2);
	vec3 base;
	float rough = 0.95;
	float puddle = 0.0;
	if (kind < 0.5) {
		// kacha road: two compacted wheel ruts, a grassy hump between them
		float rut = exp(-pow((au - 0.42) / 0.11, 2.0));
		base = dirt * (1.0 - 0.18 * rut) + vec3(0.02, 0.015, 0.01) * rut;
		float hump = smoothstep(0.22, 0.05, au) * smoothstep(0.35, 0.7, n2 * 0.6 + n3 * 0.6);
		base = mix(base, ground * 0.85, hump * 0.55);
		puddle = wet * rut * smoothstep(0.5, 0.75, n3 + 0.25 * n1);
		base = mix(base, base * vec3(0.55, 0.5, 0.45), wet * 0.6);
	} else if (kind < 1.5) {
		// brick soling: bricks laid across the road in running bond
		vec2 b = p / vec2(0.245, 0.118);
		float row = floor(b.y);
		b.x += mod(row, 2.0) * 0.5;
		vec2 cell = fract(b);
		vec2 id = vec2(floor(b.x), row);
		vec2 fw = fwidth(b) * 1.2;
		float mortar = (1.0 - smoothstep(0.03, 0.03 + fw.x, cell.x) * smoothstep(0.97, 0.97 - fw.x, cell.x))
			+ (1.0 - smoothstep(0.06, 0.06 + fw.y, cell.y) * smoothstep(0.94, 0.94 - fw.y, cell.y));
		// far away the mortar lines are sub-pixel: fade them to their average instead of to mud
		float far = smoothstep(0.12, 0.45, max(fw.x, fw.y));
		mortar = mix(clamp(mortar, 0.0, 1.0), 0.22, far);
		float h = mix(hash(id), 0.5, far);
		vec3 brick = vec3(0.3, 0.12, 0.075) * (0.72 + 0.45 * h) * (0.9 + 0.2 * n2);
		brick = mix(brick, vec3(0.3, 0.24, 0.2), 0.35 * smoothstep(0.55, 0.9, n1));
		base = mix(brick, dirt * 0.8, clamp(mortar, 0.0, 1.0));
		// missing or sunken bricks filled with mud
		base = mix(base, dirt * 0.7, step(0.965, hash(id + 17.0)));
		// worn wheel tracks are smoother and lighter
		base *= 1.0 + 0.1 * exp(-pow((au - 0.45) / 0.15, 2.0));
		rough = 0.86;
		puddle = wet * step(0.965, hash(id + 17.0)) * 0.9;
	} else {
		// pitch road: asphalt with aggregate, patches, a worn lighter centre and crumbling edges
		float agg = hash(floor(p * 38.0));
		base = vec3(0.075, 0.075, 0.078) * (0.85 + 0.35 * agg) * (0.88 + 0.24 * n2);
		float patch = smoothstep(0.62, 0.66, vnoise(p * 0.35 + 7.0));
		base = mix(base, vec3(0.045, 0.046, 0.05), patch);
		base *= 1.0 + 0.22 * exp(-pow((au - 0.5) / 0.16, 2.0));
		float crack = smoothstep(0.03, 0.0, abs(vnoise(p * 2.2) - 0.5)) * smoothstep(0.5, 0.9, n3);
		base *= 1.0 - 0.45 * crack;
		// faded white edge lines on the upazila road
		float line = smoothstep(0.02, 0.0, abs(au - 0.86)) * step(0.35, fract(s / 6.0)) * (0.5 + 0.5 * n1);
		base = mix(base, vec3(0.6, 0.6, 0.56), line * 0.5);
		edge = 0.94 + 0.08 * (n1 - 0.5);
		rough = 0.78;
		puddle = wet * patch * 0.6;
	}
	// carriageway to shoulder: dirt verge, then the ground colour
	float shoulder = smoothstep(edge - 0.03, edge + 0.03, au);
	vec3 verge = mix(dirt * 0.95, ground, smoothstep(1.02, 1.55, au + 0.25 * (n1 - 0.5)));
	base = mix(base, verge, shoulder);
	puddle *= 1.0 - shoulder;
	vec3 water = vec3(0.16, 0.19, 0.2);
	base = mix(base, water, puddle);
	ALBEDO = base;
	ROUGHNESS = mix(mix(rough, 0.45, wet * (1.0 - shoulder)), 0.06, puddle);
	SPECULAR = 0.3 + 0.4 * puddle;
	vec3 hemi = mix(amb_ground, amb_sky, 0.9);
	EMISSION = base * (lift + hemi);
}
