class_name MeshKit
extends RefCounted
## Low-poly mesh builder: flat-shaded, vertex-coloured, non-indexed triangles.
## Kits are merged with native array ops, so a whole village cell becomes one draw call.
## Faces are given counter-clockwise as seen from outside; Godot wants clockwise, so
## triangles are emitted as (a, c, b).

var verts := PackedVector3Array()
var norms := PackedVector3Array()
var cols := PackedColorArray()
var uvs := PackedVector2Array()


func tri(a: Vector3, b: Vector3, c: Vector3, col: Color) -> void:
	var n := (b - a).cross(c - a).normalized()
	verts.append(a)
	verts.append(c)
	verts.append(b)
	norms.append(n)
	norms.append(n)
	norms.append(n)
	cols.append(col)
	cols.append(col)
	cols.append(col)


func quad(a: Vector3, b: Vector3, c: Vector3, d: Vector3, col: Color) -> void:
	tri(a, b, c, col)
	tri(a, c, d, col)


## Axis-aligned box centred at `c` (bottom face at c.y - s.y/2), optional yaw and per-face colours.
func box(c: Vector3, s: Vector3, col: Color, yaw := 0.0, top: Color = Color(0, 0, 0, 0), skip_bottom := true) -> void:
	var h := s * 0.5
	var b := Basis(Vector3.UP, yaw)
	var p := func(x: float, y: float, z: float) -> Vector3: return c + b * Vector3(x * h.x, y * h.y, z * h.z)
	var tc := top if top.a > 0.0 else col
	var side := col
	var dark := col.darkened(0.12)
	quad(p.call(-1, -1, 1), p.call(1, -1, 1), p.call(1, 1, 1), p.call(-1, 1, 1), side)  # +z
	quad(p.call(1, -1, -1), p.call(-1, -1, -1), p.call(-1, 1, -1), p.call(1, 1, -1), dark)  # -z
	quad(p.call(1, -1, 1), p.call(1, -1, -1), p.call(1, 1, -1), p.call(1, 1, 1), dark)  # +x
	quad(p.call(-1, -1, -1), p.call(-1, -1, 1), p.call(-1, 1, 1), p.call(-1, 1, -1), side)  # -x
	quad(p.call(-1, 1, 1), p.call(1, 1, 1), p.call(1, 1, -1), p.call(-1, 1, -1), tc)  # top
	if not skip_bottom:
		quad(p.call(-1, -1, -1), p.call(1, -1, -1), p.call(1, -1, 1), p.call(-1, -1, 1), dark)


## Gable roof (triangular prism) over a w x d footprint, ridge along local x.
func gable(c: Vector3, w: float, d: float, h: float, col: Color, yaw := 0.0, over := 0.35, gable_col: Color = Color(0, 0, 0, 0)) -> void:
	var b := Basis(Vector3.UP, yaw)
	var hw := w * 0.5 + over
	var hd := d * 0.5 + over
	var p := func(x: float, y: float, z: float) -> Vector3: return c + b * Vector3(x, y, z)
	var r0: Vector3 = p.call(-hw, h, 0)
	var r1: Vector3 = p.call(hw, h, 0)
	quad(p.call(-hw, 0, hd), p.call(hw, 0, hd), r1, r0, col)
	quad(p.call(hw, 0, -hd), p.call(-hw, 0, -hd), r0, r1, col.darkened(0.1))
	var gc := gable_col if gable_col.a > 0.0 else col.darkened(0.2)
	tri(p.call(w * 0.5, 0, d * 0.5), p.call(w * 0.5, 0, -d * 0.5), p.call(w * 0.5, h, 0), gc)
	tri(p.call(-w * 0.5, 0, -d * 0.5), p.call(-w * 0.5, 0, d * 0.5), p.call(-w * 0.5, h, 0), gc)


## Hip roof (chouchala): four sloped faces meeting at a short ridge.
func hip(c: Vector3, w: float, d: float, h: float, col: Color, yaw := 0.0, over := 0.4) -> void:
	var b := Basis(Vector3.UP, yaw)
	var hw := w * 0.5 + over
	var hd := d * 0.5 + over
	var ridge := maxf(0.0, hw - hd)
	var p := func(x: float, y: float, z: float) -> Vector3: return c + b * Vector3(x, y, z)
	var r0: Vector3 = p.call(-ridge, h, 0)
	var r1: Vector3 = p.call(ridge, h, 0)
	quad(p.call(-hw, 0, hd), p.call(hw, 0, hd), r1, r0, col)
	quad(p.call(hw, 0, -hd), p.call(-hw, 0, -hd), r0, r1, col.darkened(0.08))
	tri(p.call(hw, 0, hd), p.call(hw, 0, -hd), r1, col.darkened(0.15))
	tri(p.call(-hw, 0, -hd), p.call(-hw, 0, hd), r0, col.darkened(0.04))


## Cylinder / cone / frustum along +y from c. sides >= 3.
func cyl(c: Vector3, r0: float, r1: float, h: float, col: Color, sides := 6, cap := true, top_col: Color = Color(0, 0, 0, 0)) -> void:
	var tc := top_col if top_col.a > 0.0 else col
	for i in sides:
		var a0 := TAU * i / sides
		var a1 := TAU * (i + 1) / sides
		var d0 := Vector3(cos(a0), 0, sin(a0))
		var d1 := Vector3(cos(a1), 0, sin(a1))
		var shade := col.darkened(0.12 * (0.5 + 0.5 * sin(a0 + 0.8)))
		if r1 <= 0.001:
			tri(c + d1 * r0, c + d0 * r0, c + Vector3(0, h, 0), shade)
		else:
			quad(c + d1 * r0, c + d0 * r0, c + d0 * r1 + Vector3(0, h, 0), c + d1 * r1 + Vector3(0, h, 0), shade)
			if cap:
				tri(c + Vector3(0, h, 0), c + d1 * r1 + Vector3(0, h, 0), c + d0 * r1 + Vector3(0, h, 0), tc)


## Low-poly blob (squashed octahedron-ish sphere) for canopies, heads and haystacks.
func blob(c: Vector3, r: Vector3, col: Color, seg := 6, rings := 3, jitter := 0.0, seed_v := 0) -> void:
	var rng := RandomNumberGenerator.new()
	rng.seed = seed_v
	var pts: Array[PackedVector3Array] = []
	for j in rings + 1:
		var phi := PI * j / rings
		var ring := PackedVector3Array()
		for i in seg:
			var th := TAU * i / seg + (0.5 if j % 2 == 1 else 0.0) * TAU / seg
			var k := 1.0 + (rng.randf_range(-jitter, jitter) if j > 0 and j < rings else 0.0)
			ring.append(c + Vector3(sin(phi) * cos(th) * r.x * k, cos(phi) * r.y, sin(phi) * sin(th) * r.z * k))
		pts.append(ring)
	for j in rings:
		for i in seg:
			var a := pts[j][i]
			var b := pts[j][(i + 1) % seg]
			var cc := pts[j + 1][(i + 1) % seg]
			var d := pts[j + 1][i]
			var shade := col.lightened(0.06) if j == 0 else (col if j < rings - 1 else col.darkened(0.15))
			if j == 0:
				tri(a, cc, d, shade)
			elif j == rings - 1:
				tri(a, b, d, shade)
			else:
				quad(a, b, cc, d, shade)


## Thin beam between two points (poles, bamboo, rails, wires).
func beam(a: Vector3, b: Vector3, t: float, col: Color) -> void:
	var dir := b - a
	var len := dir.length()
	if len < 0.001:
		return
	var yaw := atan2(dir.x, dir.z)
	var pitch := atan2(Vector2(dir.x, dir.z).length(), dir.y)
	var basis := Basis(Vector3.UP, yaw) * Basis(Vector3.RIGHT, pitch)
	var xf := Transform3D(basis, a)
	var k := MeshKit.new()
	k.box(Vector3(0, len * 0.5, 0), Vector3(t, len, t), col)
	append(k, xf)


func append(o: MeshKit, xf: Transform3D) -> void:
	verts.append_array(xf * o.verts)
	norms.append_array(Transform3D(xf.basis, Vector3.ZERO) * o.norms)
	cols.append_array(o.cols)


func append_tinted(o: MeshKit, xf: Transform3D, tint: Color) -> void:
	verts.append_array(xf * o.verts)
	norms.append_array(Transform3D(xf.basis, Vector3.ZERO) * o.norms)
	for c in o.cols:
		cols.append(c * tint)


func is_empty() -> bool:
	return verts.is_empty()


func commit(mesh: ArrayMesh = null) -> ArrayMesh:
	var m := mesh if mesh else ArrayMesh.new()
	if verts.is_empty():
		return m
	var arr := []
	arr.resize(Mesh.ARRAY_MAX)
	arr[Mesh.ARRAY_VERTEX] = verts
	arr[Mesh.ARRAY_NORMAL] = norms
	arr[Mesh.ARRAY_COLOR] = cols
	if uvs.size() == verts.size():
		arr[Mesh.ARRAY_TEX_UV] = uvs
	m.add_surface_from_arrays(Mesh.PRIMITIVE_TRIANGLES, arr)
	return m


static var _mat: ShaderMaterial
static var _mat_vertex: ShaderMaterial
static var _mat_local: ShaderMaterial


## Shared world material: vertex colour + detail texture array (one material for the world).
static func material(per_vertex := false) -> ShaderMaterial:
	if per_vertex:
		if _mat_vertex == null:
			_mat_vertex = _make(true)
		return _mat_vertex
	if _mat == null:
		_mat = _make(false)
	return _mat


## Same look for moving things (vehicles): detail texture in object space, so it does not swim.
static func material_local() -> ShaderMaterial:
	if _mat_local == null:
		_mat_local = _make(false, true)
	return _mat_local


static func _make(per_vertex: bool, local := false) -> ShaderMaterial:
	var sh := Shader.new()
	var code: String = load("res://shaders/world.gdshader").code
	if local:
		code = code.replace("wpos = (MODEL_MATRIX * vec4(VERTEX, 1.0)).xyz;", "wpos = VERTEX;").replace("wnrm = normalize((MODEL_MATRIX * vec4(NORMAL, 0.0)).xyz);", "wnrm = normalize((MODEL_MATRIX * vec4(NORMAL, 0.0)).xyz);\n\tonrm = NORMAL;").replace("vec3 an = abs(wnrm);", "vec3 an = abs(onrm);").replace("varying vec3 wnrm;", "varying vec3 wnrm;\nvarying vec3 onrm;")
	if per_vertex:
		code = code.replace("shader_type spatial;", "shader_type spatial;\nrender_mode vertex_lighting;")
	sh.code = code
	var m := ShaderMaterial.new()
	m.shader = sh
	m.set_shader_parameter("detail", load("res://assets/textures/world_detail.png"))
	return m


## Night and shade lift for the world (keeps dark corners readable on phones).
static func set_lift(v: float) -> void:
	for m in [_mat, _mat_vertex, _mat_local]:
		if m:
			m.set_shader_parameter("lift", v)
