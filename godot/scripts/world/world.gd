class_name World
extends Node3D
## Builds the union procedurally at startup: terrain chunks, water, roads, 11 villages,
## landmarks and scattered trees. Static geometry is merged into one mesh per 104 m cell
## (near + far LOD switched by visibility ranges), so the whole map is a few dozen draw calls.

signal progress(p: float, label: String)

const CELLS := 15
const CELL_SIZE := 104.0
const ORIGIN := -780.0
## Far LOD cells and terrain stop drawing beyond this (fog has hidden them by then).
const FAR_RANGE := 560.0
const NEAR_RANGE := 175.0
const GRID_STEP := 4.0
const PADDY := {
	"hemonto": Color("c9ac4c"), "sheet": Color("d9c23a"), "boshonto": Color("8cbf4e"),
	"grishmo": Color("a9a35a"), "borsha": Color("4f9a3e"), "shorat": Color("6fae4a"),
}

var obstacles := Obstacles.new()
var rng := RandomNumberGenerator.new()
var season := "hemonto"
var muddy := false
var paved := false
var sign_font: Font
var body_font: Font
var water_mat: StandardMaterial3D
var flood_node: MeshInstance3D
var greet_spots: Dictionary = {}
var dev_visit := Vector2.ZERO
var lantern_nodes: Array[Node3D] = []
var poster_nodes: Array[Node3D] = []
var dynamic: Dictionary = {}
var reserved: Array[Vector3] = []

var _near: Array[MeshKit] = []
var _far: Array[MeshKit] = []
var _terrain: Array[MeshInstance3D] = []
var _roads_node: MeshInstance3D
var _puddles_node: MeshInstance3D


func build() -> void:
	rng.seed = 20261
	sign_font = load("res://assets/fonts/Galada-Regular.ttf")
	body_font = load("res://assets/fonts/HindSiliguri-Bold.ttf")
	season = GS.s.season
	muddy = season == "borsha"
	for i in CELLS * CELLS:
		_near.append(MeshKit.new())
		_far.append(MeshKit.new())
	_reserve_spots()
	progress.emit(0.1, "terrain")
	_build_terrain()
	await get_tree().process_frame
	_build_water()
	_build_roads()
	_build_extra_bridges()
	progress.emit(0.3, "landmarks")
	await get_tree().process_frame
	Landmarks.build_all(self)
	progress.emit(0.45, "bazars")
	await get_tree().process_frame
	for v in DB.villages:
		_build_bazar(v)
	DB.bazars = bazars
	progress.emit(0.5, "villages")
	await get_tree().process_frame
	for v in DB.villages:
		_build_village(v)
	progress.emit(0.7, "trees")
	await get_tree().process_frame
	_scatter()
	_build_collectibles()
	progress.emit(0.85, "merge")
	await get_tree().process_frame
	_commit_cells()
	progress.emit(0.95, "done")


# ---------------------------------------------------------------- helpers

func cell_index(x: float, z: float) -> int:
	var cx := clampi(int((x - ORIGIN) / CELL_SIZE), 0, CELLS - 1)
	var cz := clampi(int((z - ORIGIN) / CELL_SIZE), 0, CELLS - 1)
	return cz * CELLS + cx


## Adds a kit at ground position (x, z) with yaw; lod kit (or the same kit) goes to the far mesh.
func place(k: MeshKit, x: float, z: float, yaw := 0.0, far: MeshKit = null, y_off := 0.0, far_too := true) -> void:
	var xf := Transform3D(Basis(Vector3.UP, yaw), Vector3(x, DB.ground_at(x, z) + y_off, z))
	var i := cell_index(x, z)
	_near[i].append(k, xf)
	if far:
		_far[i].append(far, xf)
	elif far_too:
		_far[i].append(k, xf)


## Footprint obstacle for a placed kit, from the vertices below `max_y` (walls, not roofs).
func block_kit(k: MeshKit, x: float, z: float, yaw: float, max_y := 2.2, shrink := 0.1) -> void:
	var mn := Vector2(INF, INF)
	var mx := Vector2(-INF, -INF)
	for v in k.verts:
		if v.y < max_y:
			mn = Vector2(minf(mn.x, v.x), minf(mn.y, v.z))
			mx = Vector2(maxf(mx.x, v.x), maxf(mx.y, v.z))
	if mn.x == INF:
		return
	var c := (mn + mx) * 0.5
	var off := Basis(Vector3.UP, yaw) * Vector3(c.x, 0, c.y)
	obstacles.add_box(x + off.x, z + off.z, (mx.x - mn.x) * 0.5 - shrink, (mx.y - mn.y) * 0.5 - shrink, yaw)


## Cheap far-LOD stand-in for a building: footprint box in the wall colour plus a roof slab
## in the roof colour (about 20 triangles instead of hundreds).
static func far_proxy(k: MeshKit) -> MeshKit:
	var mn := Vector3(INF, INF, INF)
	var mx := Vector3(-INF, -INF, -INF)
	var wall := Color.WHITE
	var roof := Color.WHITE
	var wall_y := INF
	var roof_y := -INF
	for i in k.verts.size():
		var v := k.verts[i]
		mn = mn.min(v)
		mx = mx.max(v)
		if v.y > roof_y:
			roof_y = v.y
			roof = k.cols[i]
		if v.y > 0.9 and v.y < wall_y:
			wall_y = v.y
			wall = k.cols[i]
	var out := MeshKit.new()
	if mn.x == INF:
		return out
	var wh := minf(mx.y * 0.72, 2.6) if mx.y > 3.0 else mx.y * 0.8
	var c := (mn + mx) * 0.5
	out.box(Vector3(c.x, wh * 0.5, c.z), Vector3(mx.x - mn.x - 0.3, wh, mx.z - mn.z - 0.3), wall)
	out.gable(Vector3(c.x, wh, c.z), mx.x - mn.x - 0.6, mx.z - mn.z - 0.6, maxf(0.3, mx.y - wh), roof, 0.0, 0.2)
	return out


## Front door of a house (village id -> list of points a step in front of it), for door-to-door canvassing.
var doors: Dictionary = {}


func _add_door(vid: String, k: MeshKit, x: float, z: float, yaw: float) -> void:
	var front := -INF
	for v in k.verts:
		if v.y < 2.0:
			front = maxf(front, v.z)
	if front == -INF:
		return
	var p := Basis(Vector3.UP, yaw) * Vector3(0, 0, front + 1.3)
	var q := Vector2(x + p.x, z + p.z)
	if obstacles.blocked(q, 0.4) or DB.water_depth(q.x, q.y) > -0.3:
		return
	if not doors.has(vid):
		doors[vid] = []
	doors[vid].append(q)


func is_free(x: float, z: float, r: float, road_gap := 5.5) -> bool:
	if absf(x) > 758 or absf(z) > 758:
		return false
	if DB.water_depth(x, z) > -0.25 or DB.in_river(x, z, 4.0):
		return false
	# the whole footprint must stay off the road and its shoulder (road half width 3 m + 1.5 m),
	# not just the centre: houses used to poke into the carriageway
	if DB.dist_to_road(x, z) < maxf(road_gap, r + 4.5):
		return false
	if DB.ground_type(x, z) == DB.G.FIELD:
		return false
	for s in reserved:
		if Vector2(s.x - x, s.y - z).length() < s.z + r:
			return false
	return not obstacles.blocked(Vector2(x, z), r)


func reserve(x: float, z: float, r: float) -> void:
	reserved.append(Vector3(x, z, r))


func _reserve_spots() -> void:
	for p in DB.map.kissa_spots:
		reserve(p[0], p[1], 3.0)
	for p in DB.map.poster_spots:
		reserve(p[0], p[1], 3.0)
	for v in DB.villages:
		reserve(v.at[0], v.at[1], 9.0)
	for k in DB.loc:
		var r := 20.0 if k in ["bazar", "school", "boroMath", "rahimHouse", "upOffice", "field", "thana", "kaluHouse"] else 12.0
		reserve(DB.loc[k].x, DB.loc[k].y, r)


static func hash2(x: float, z: float) -> float:
	return fposmod(sin(x * 12.9898 + z * 78.233) * 43758.5453, 1.0)


# ---------------------------------------------------------------- terrain

func _ground_color(x: float, z: float, h: float) -> Color:
	var g := DB.ground_type(x, z)
	var n := hash2(x, z)
	var c: Color
	match g:
		DB.G.WATER:
			c = Color("6b6446")
		DB.G.ROAD:
			c = Color("8f8d57")
		DB.G.YARD:
			c = Color("8f8a62").lerp(Color("7a7c4e"), n)
		DB.G.PADDY:
			var pn := hash2(floorf(x / 14.0) * 3.1, floorf(z / 10.0) * 7.7)
			c = PADDY[season]
			c = c.lightened((pn - 0.5) * 0.22) if pn > 0.5 else c.darkened((0.5 - pn) * 0.22)
			if muddy:
				c = c.darkened(0.08)
		DB.G.FIELD:
			c = Color("7aae52").lerp(Color("6e9f4a"), n)
		_:
			c = Color("6f9a47").lerp(Color("5d8a3c"), n)
	if h < -0.2 and g != DB.G.PADDY and (DB.in_river(x, z, 5.0) or DB.water_surface(x, z) > -50.0):
		c = Color("c4b184").lerp(Color("9c8b64"), clampf(-h - 0.2, 0.0, 1.0))
	if muddy and g == DB.G.YARD:
		c = c.darkened(0.18)
	return c


func _build_terrain() -> void:
	var per := int(CELL_SIZE / GRID_STEP) + 1
	var mat := StandardMaterial3D.new()
	mat.vertex_color_use_as_albedo = true
	mat.vertex_color_is_srgb = true
	mat.roughness = 0.95
	mat.metallic_specular = 0.15
	if GS.settings.quality == "low":
		mat.shading_mode = BaseMaterial3D.SHADING_MODE_PER_VERTEX
	mat.albedo_texture = load("res://assets/textures/terrain_detail.png")
	mat.albedo_color = Color(1.32, 1.34, 1.28)
	mat.texture_repeat = true
	mat.texture_filter = BaseMaterial3D.TEXTURE_FILTER_LINEAR_WITH_MIPMAPS_ANISOTROPIC
	for cz in CELLS:
		for cx in CELLS:
			var x0 := ORIGIN + cx * CELL_SIZE
			var z0 := ORIGIN + cz * CELL_SIZE
			var v := PackedVector3Array()
			var nr := PackedVector3Array()
			var idx := PackedInt32Array()
			for j in per:
				for i in per:
					var x := x0 + i * GRID_STEP
					var z := z0 + j * GRID_STEP
					v.append(Vector3(x, DB.height_at(x, z), z))
					var hx := DB.height_at(x + 1.5, z) - DB.height_at(x - 1.5, z)
					var hz := DB.height_at(x, z + 1.5) - DB.height_at(x, z - 1.5)
					nr.append(Vector3(-hx, 3.0, -hz).normalized())
			for j in per - 1:
				for i in per - 1:
					var a := j * per + i
					idx.append_array([a, a + 1, a + per, a + 1, a + per + 1, a + per])
			var arr := []
			arr.resize(Mesh.ARRAY_MAX)
			arr[Mesh.ARRAY_VERTEX] = v
			arr[Mesh.ARRAY_NORMAL] = nr
			arr[Mesh.ARRAY_COLOR] = _terrain_colors(v)
			var uv := PackedVector2Array()
			uv.resize(v.size())
			for q in v.size():
				uv[q] = Vector2(v[q].x, v[q].z) / 7.0
			arr[Mesh.ARRAY_TEX_UV] = uv
			arr[Mesh.ARRAY_INDEX] = idx
			var m := ArrayMesh.new()
			m.add_surface_from_arrays(Mesh.PRIMITIVE_TRIANGLES, arr)
			var mi := MeshInstance3D.new()
			mi.mesh = m
			mi.material_override = mat
			mi.cast_shadow = GeometryInstance3D.SHADOW_CASTING_SETTING_OFF
			mi.visibility_range_end = FAR_RANGE + 80.0
			add_child(mi)
			_terrain.append(mi)


func _terrain_colors(v: PackedVector3Array) -> PackedColorArray:
	var cols := PackedColorArray()
	cols.resize(v.size())
	for i in v.size():
		cols[i] = _ground_color(v[i].x, v[i].z, v[i].y)
	return cols


## Season change (chapter start) or monsoon mud: recolour terrain and roads in place.
func set_season(s: String) -> void:
	if s == season:
		return
	season = s
	muddy = s == "borsha"
	for mi in _terrain:
		var m: ArrayMesh = mi.mesh
		var arr := m.surface_get_arrays(0)
		arr[Mesh.ARRAY_COLOR] = _terrain_colors(arr[Mesh.ARRAY_VERTEX])
		m.clear_surfaces()
		m.add_surface_from_arrays(Mesh.PRIMITIVE_TRIANGLES, arr)
	_build_roads()


# ---------------------------------------------------------------- water

func _build_water() -> void:
	water_mat = StandardMaterial3D.new()
	water_mat.vertex_color_use_as_albedo = true
	water_mat.roughness = 0.08
	water_mat.metallic_specular = 0.75
	water_mat.albedo_color = Color(1, 1, 1)
	var seg := 0
	var nseg := int(ceil(DB.HALF * 2.0 / 105.0))
	while seg < nseg:
		var k := MeshKit.new()
		var z := -DB.HALF - 2.0 + seg * 105.0
		var z_end := minf(z + 105.0, DB.HALF + 2.0)
		while z < z_end:
			var z2 := minf(z + 4.0, z_end)
			var xa := DB.river_x(z)
			var xb := DB.river_x(z2)
			var w := DB.RIVER_HALF_WIDTH + 1.2
			var y := DB.WATER_LEVEL
			var deep := Color("2f6f7f")
			var edge := Color("5a9aa0")
			# three strips: edge, deep, edge (CCW from above)
			for s in 3:
				var o0: float = [-w, -w * 0.45, w * 0.45][s]
				var o1: float = [-w * 0.45, w * 0.45, w][s]
				var c0: Color = edge if s == 0 else deep
				var c1: Color = edge if s == 2 else deep
				var a := Vector3(xa + o0, y, z)
				var b := Vector3(xa + o1, y, z)
				var c := Vector3(xb + o1, y, z2)
				var d := Vector3(xb + o0, y, z2)
				k.verts.append_array([a, b, d, b, c, d])
				for i in 6:
					k.norms.append(Vector3.UP)
				k.cols.append_array([c0, c1, c0, c1, c1, c0])
			z = z2
		_add_mesh(k.commit(), water_mat, "River%d" % seg)
		seg += 1
	# every pond (the big one plus one pukur per village) goes into its cell's water mesh
	var pkits: Dictionary = {}
	for pv: Vector3 in DB.ponds:
		var ci := cell_index(pv.x, pv.y)
		if not pkits.has(ci):
			pkits[ci] = MeshKit.new()
		var pk: MeshKit = pkits[ci]
		var pc := Vector3(pv.x, DB.WATER_LEVEL + 0.15, pv.y)
		var segs := 28
		for i in segs:
			var a0 := TAU * i / segs
			var a1 := TAU * (i + 1) / segs
			var r := pv.z + 1.0
			var p0 := pc + Vector3(cos(a0) * r, 0, sin(a0) * r)
			var p1 := pc + Vector3(cos(a1) * r, 0, sin(a1) * r)
			pk.verts.append_array([pc, p0, p1])
			pk.norms.append_array([Vector3.UP, Vector3.UP, Vector3.UP])
			pk.cols.append_array([Color("2f6f6a"), Color("5a9a8a"), Color("5a9a8a")])
	for ci in pkits:
		var pm := _add_mesh(pkits[ci].commit(), water_mat, "Ponds%d" % ci)
		pm.visibility_range_end = FAR_RANGE
	var fk := MeshKit.new()
	var fh := DB.HALF - 5.0
	fk.quad(Vector3(-fh, 0, fh), Vector3(fh, 0, fh), Vector3(fh, 0, -fh), Vector3(-fh, 0, -fh), Color("6b8f7a"))
	flood_node = _add_mesh(fk.commit(), water_mat, "Flood")
	flood_node.visible = false


func set_flood(y: float) -> void:
	DB.flood_y = y
	flood_node.visible = y > -50.0
	flood_node.position.y = y


func _add_mesh(m: Mesh, mat: Material, n: String) -> MeshInstance3D:
	var mi := MeshInstance3D.new()
	mi.name = n
	mi.mesh = m
	mi.material_override = mat
	mi.cast_shadow = GeometryInstance3D.SHADOW_CASTING_SETTING_OFF
	add_child(mi)
	return mi


# ---------------------------------------------------------------- roads

static var _road_mat: ShaderMaterial


## Height of the rendered terrain mesh (4 m grid, triangles split like _build_terrain), so
## roads sit on what is drawn instead of the finer 2 m height grid.
func mesh_height(x: float, z: float) -> float:
	var fx := (x - ORIGIN) / GRID_STEP
	var fz := (z - ORIGIN) / GRID_STEP
	var i := floorf(fx)
	var j := floorf(fz)
	var u := fx - i
	var v := fz - j
	var x0 := ORIGIN + i * GRID_STEP
	var z0 := ORIGIN + j * GRID_STEP
	var h00 := DB.height_at(x0, z0)
	var h10 := DB.height_at(x0 + GRID_STEP, z0)
	var h01 := DB.height_at(x0, z0 + GRID_STEP)
	var h11 := DB.height_at(x0 + GRID_STEP, z0 + GRID_STEP)
	if u + v <= 1.0:
		return h00 + (h10 - h00) * u + (h01 - h00) * v
	return h11 + (h01 - h11) * (1.0 - u) + (h10 - h11) * (1.0 - v)


## Road kind per road index: "mud" (kacha), "brick" (soling) or "pitch". The trunk roads are
## brick until the story's road project paves them.
func road_kind(ri: int) -> String:
	var kinds: Array = DB.map.get("road_kinds", [])
	var k: String = kinds[ri] if ri < kinds.size() else ("brick" if ri <= 1 else "mud")
	if ri <= 1 and paved:
		k = "pitch"
	return k


static func road_half_width(kind: String, ri: int) -> float:
	if ri <= 1:
		return 3.0
	var widths := {"pitch": 3.2, "brick": 2.6, "mud": 2.2}
	return float(widths.get(kind, 2.3))


func _build_roads() -> void:
	if _road_mat == null:
		_road_mat = ShaderMaterial.new()
		_road_mat.shader = load("res://shaders/road.gdshader")
	_road_mat.set_shader_parameter("wet", 1.0 if muddy else (0.35 if GS.s.get("rain", 0.0) > 0.3 else 0.0))
	var v := PackedVector3Array()
	var nrm := PackedVector3Array()
	var col := PackedColorArray()
	var uv := PackedVector2Array()
	var uv2 := PackedVector2Array()
	var idx := PackedInt32Array()
	const OFF := [-1.5, -1.0, 0.0, 1.0, 1.5]
	for ri in DB.roads.size():
		var r: PackedVector2Array = DB.roads[ri]
		var kind := road_kind(ri)
		var kid: float = {"mud": 0.0, "brick": 1.0, "pitch": 2.0}[kind]
		var hw := road_half_width(kind, ri)
		var pts := PackedVector2Array()
		for i in r.size() - 1:
			var a := r[i]
			var b := r[i + 1]
			var n := maxi(1, int(a.distance_to(b) / 2.5))
			for q in n:
				pts.append(a.lerp(b, float(q) / n))
		pts.append(r[r.size() - 1])
		var lift := 0.05 + ri * 0.003
		var dist := 0.0
		var open := false
		for i in pts.size():
			var p := pts[i]
			if i > 0:
				dist += p.distance_to(pts[i - 1])
			var skip := DB.on_bridge(p.x, p.y) or DB.in_river(p.x, p.y, -1.0)
			if skip:
				open = false
				continue
			var t := (pts[mini(i + 1, pts.size() - 1)] - pts[maxi(i - 1, 0)]).normalized()
			var nn := Vector2(-t.y, t.x)
			var base := v.size()
			for o: float in OFF:
				var q := p + nn * (o * hw if absf(o) <= 1.0 else signf(o) * (hw + 1.4))
				var gy := maxf(DB.ground_at(q.x, q.y), mesh_height(q.x, q.y))
				v.append(Vector3(q.x, gy + (lift if absf(o) <= 1.0 else 0.04), q.y))
				nrm.append(Vector3.UP)
				col.append(_ground_color(q.x, q.y, gy))
				uv.append(Vector2(o if absf(o) <= 1.0 else signf(o) * (1.0 + 1.4 / hw), dist))
				uv2.append(Vector2(kid, hw))
			if open:
				var prev := base - 5
				for c in 4:
					var a0 := prev + c
					var b0 := base + c
					idx.append_array([a0, b0, a0 + 1, a0 + 1, b0, b0 + 1])
			open = true
	var arr := []
	arr.resize(Mesh.ARRAY_MAX)
	arr[Mesh.ARRAY_VERTEX] = v
	arr[Mesh.ARRAY_NORMAL] = nrm
	arr[Mesh.ARRAY_COLOR] = col
	arr[Mesh.ARRAY_TEX_UV] = uv
	arr[Mesh.ARRAY_TEX_UV2] = uv2
	arr[Mesh.ARRAY_INDEX] = idx
	var m := ArrayMesh.new()
	m.add_surface_from_arrays(Mesh.PRIMITIVE_TRIANGLES, arr)
	if _roads_node:
		_roads_node.queue_free()
	_roads_node = _add_mesh(m, _road_mat, "Roads")
	if _puddles_node:
		_puddles_node.queue_free()
		_puddles_node = null


## Ribbon quad; vertices may be any order around the quad, normal is forced up.
func _flat_quad(k: MeshKit, a: Vector3, b: Vector3, c: Vector3, d: Vector3, col: Color) -> void:
	var n := (b - a).cross(c - a)
	if n.y < 0:
		k.verts.append_array([a, b, c, a, c, d])
	else:
		k.verts.append_array([a, c, b, a, d, c])
	for i in 6:
		k.norms.append(Vector3.UP)
		k.cols.append(col)
	for i in range(k.verts.size() - 6, k.verts.size()):
		k.uvs.append(Vector2(k.verts[i].x, k.verts[i].z) / 3.5)


func set_paved(on: bool) -> void:
	paved = on
	_build_roads()


## Mud speed factor on dirt roads in the monsoon (1.0 elsewhere).
func mud_factor(x: float, z: float) -> float:
	if not muddy or paved:
		return 1.0
	var g := DB.ground_type(x, z)
	return 0.78 if g == DB.G.ROAD or g == DB.G.YARD else 0.9


# ---------------------------------------------------------------- bridges and bazars

func _build_extra_bridges() -> void:
	for b: Dictionary in DB.map.get("extra_bridges", []):
		var length: float = b.x1 - b.x0 + 8.0
		var cx: float = (b.x0 + b.x1) * 0.5
		var hw: float = b.halfWidth
		var k := Builders.road_bridge(length, hw)
		var i := cell_index(cx, b.z)
		_near[i].append(k, Transform3D(Basis.IDENTITY, Vector3(cx, 0, b.z)))
		_far[i].append(k, Transform3D(Basis.IDENTITY, Vector3(cx, 0, b.z)))
		for sd: float in [-1.0, 1.0]:
			obstacles.add_box(cx, b.z + sd * (hw + 0.15), length * 0.5 - 4.0, 0.12, 0.0, true)


## One bazar per village beside its nearest road: a row of shops facing the road on the
## village side, open stalls and a tea stall across the road, a signboard. bazars[i] = {
## "id", "village", "bn", "at" (walkway point), "shops": [keeper spots], "yaw" }.
var bazars: Array = []
const STALL_KINDS := ["veg", "fish", "fruit", "rice", "pots", "cloth"]


func _build_bazar(v: Dictionary) -> void:
	var c := Vector2(v.at[0], v.at[1])
	var best := Vector2.ZERO
	var bt := Vector2.ZERO
	var bd := INF
	var bri := 0
	for ri in DB.roads.size():
		var r: PackedVector2Array = DB.roads[ri]
		for i in r.size() - 1:
			var q := Geometry2D.get_closest_point_to_segment(c, r[i], r[i + 1])
			var d := q.distance_to(c)
			if d < bd and not DB.on_bridge(q.x, q.y):
				bd = d
				best = q
				bt = (r[i + 1] - r[i]).normalized()
				bri = ri
	if bd == INF or bd > 120.0:
		return
	var hw := road_half_width(road_kind(bri), bri)
	var rr := RandomNumberGenerator.new()
	rr.seed = hash(v.id)
	var toward := (c - best).normalized() if bd > 1.0 else Vector2(-bt.y, bt.x)
	var n := rr.randi_range(7, 10) if not v.get("outer", false) or v.get("radius", 34) >= 40 else rr.randi_range(5, 8)
	var setback := hw + 1.6 + 3.1
	# search along the road and both sides for the stretch with the most free shop plots
	var centre := best
	var nrm := Vector2(-bt.y, bt.x)
	var top := -1
	for along: float in [16.0, -16.0, 32.0, -32.0, 48.0, -48.0, 0.0]:
		for sd: float in [1.0, -1.0]:
			var nn := Vector2(-bt.y, bt.x) * sd
			var cc := best + bt * along
			var free := 0
			for i in n:
				var q := cc + bt * (i - (n - 1) * 0.5) * 4.3 + nn * setback
				if DB.dist_to_road(q.x, q.y) >= setback - 0.3 and is_free(q.x, q.y, 2.0, setback - 0.3):
					free += 1
			var score := free * 10 + (3 if nn.dot(toward) > 0.0 else 0)
			if score > top:
				top = score
				centre = cc
				nrm = nn
	var yaw_shop := atan2(-nrm.x, -nrm.y)
	var awn := [Builders.C.poster_red, Builders.C.green_trim, Builders.C.marigold, Color("2f6fb0"), Color("7a2e3a")]
	var shops: Array = []
	for i in n:
		var along := (i - (n - 1) * 0.5) * 4.3
		var q := centre + bt * along + nrm * setback
		if DB.dist_to_road(q.x, q.y) < setback - 0.3 or not is_free(q.x, q.y, 2.0, setback - 0.3):
			continue
		var k := Builders.shop(rr, awn[rr.randi() % awn.size()])
		place(k, q.x, q.y, yaw_shop, far_proxy(k))
		block_kit(k, q.x, q.y, yaw_shop)
		shops.append(q - nrm * 0.2)
		reserve(q.x, q.y, 2.4)
	if shops.size() < 3:
		return
	# open stalls on the other side of the road
	var stall_set := hw + 2.6
	for i in rr.randi_range(3, 6):
		var along := (i - 2.0) * 3.4 + rr.randf_range(-0.3, 0.3)
		var q := centre + bt * along - nrm * stall_set
		if DB.dist_to_road(q.x, q.y) < stall_set - 0.4 or not is_free(q.x, q.y, 1.4, stall_set - 0.4):
			continue
		var cover: Color = [Color("2f6fb0"), Color("c3342b"), Color("e0c060"), Builders.C.tin][rr.randi() % 4]
		var st := Builders.stall(rr, STALL_KINDS[rr.randi() % STALL_KINDS.size()], cover)
		var yaw_st := atan2(nrm.x, nrm.y)
		place(st, q.x, q.y, yaw_st, null, 0.0, false)
		obstacles.add_box(q.x, q.y, 1.2, 0.9, yaw_st)
		shops.append(q - nrm * 0.5)
		reserve(q.x, q.y, 2.0)
	# tea stall with benches at the end of the row
	var tq := centre + bt * ((n * 0.5 + 1.5) * 4.3) + nrm * setback
	if is_free(tq.x, tq.y, 2.0, setback - 0.3):
		var tk := Builders.shop(rr, Builders.C.poster_red)
		tk.cyl(Vector3(0.6, 1.3, 1.1), 0.18, 0.14, 0.32, Color("8a8f94"), 6)
		place(tk, tq.x, tq.y, yaw_shop, far_proxy(tk))
		block_kit(tk, tq.x, tq.y, yaw_shop)
		var bb := Basis(Vector3.UP, yaw_shop)
		for off: Vector3 in [Vector3(-1.8, 0, 3.0), Vector3(1.8, 0, 3.0)]:
			var o: Vector3 = bb * off
			if DB.dist_to_road(tq.x + o.x, tq.y + o.z) > hw + 0.8:
				place(Builders.bench(), tq.x + o.x, tq.y + o.z, yaw_shop + PI * 0.5, null, 0.0, false)
		shops.append(tq)
	var walk := centre + nrm * (hw + 1.0)
	var sg := centre - bt * ((n * 0.5 + 1.2) * 4.3) + nrm * (hw + 2.2)
	if is_free(sg.x, sg.y, 1.2, hw + 1.5):
		signboard(sg, yaw_shop, "%s বাজার" % v.bn, "নাচোল উপজেলা · চাঁপাইনবাবগঞ্জ", Builders.C.marigold, 3.0)
	var y := DB.ground_at(centre.x, centre.y)
	var lb := centre + nrm * setback
	label(Vector3(lb.x, y + 3.4, lb.y) - Vector3(nrm.x, 0, nrm.y) * 1.9, yaw_shop, "%s বাজার" % v.bn, sign_font, 72, Builders.C.poster_red, 55.0)
	bazars.append({"id": v.id + "_bazar", "village": v.id, "bn": "%s বাজার" % v.bn, "en": "%s Bazar" % v.en, "at": walk, "shops": shops, "yaw": yaw_shop})


# ---------------------------------------------------------------- villages

func _build_village(v: Dictionary) -> void:
	var c := Vector2(v.at[0], v.at[1])
	var hamlet: bool = v.id in ["laksmipur", "kendua"]
	var outer: bool = v.get("outer", false)
	var radius: float = v.get("radius", 34.0)
	# dense paras: many homesteads per village, the market town the most
	var count := 14 if hamlet else (int(radius * 0.62) if outer else 22)
	var placed := 0
	var tries := 0
	var palette := [Builders.C.tin_blue, Builders.C.tin_green, Builders.C.tin_red, Builders.C.tin_pink, Builders.C.tin_teal]
	while placed < count and tries < 520:
		tries += 1
		var a := rng.randf() * TAU
		var r := rng.randf_range(11.0, (radius + 4.0) if outer else (36.0 if not hamlet else 24.0))
		var x := c.x + cos(a) * r
		var z := c.y + sin(a) * r
		if not is_free(x, z, 4.6, 6.0):
			continue
		var yaw := atan2(c.x - x, c.y - z) + rng.randf_range(-0.3, 0.3)
		var roll := rng.randf()
		var k: MeshKit
		if roll < 0.3:
			k = Builders.tin_house(Builders.C.tin, Builders.C.rust if rng.randf() < 0.6 else Builders.C.tin, rng)
		elif roll < 0.5:
			var wall: Color = palette[rng.randi() % palette.size()]
			k = Builders.tin_house(wall, Builders.C.rust if rng.randf() < 0.5 else wall.darkened(0.25), rng)
		elif roll < 0.68:
			k = Builders.mud_house(rng, rng.randf() < 0.6)
		elif roll < 0.82:
			k = Builders.dotola(rng)
		elif roll < 0.93:
			k = Builders.bamboo_hut(rng)
		else:
			k = Builders.brick_house(rng)
		place(k, x, z, yaw, far_proxy(k))
		block_kit(k, x, z, yaw)
		_add_door(v.id, k, x, z, yaw)
		placed += 1
		var side := Basis(Vector3.UP, yaw) * Vector3(rng.randf_range(4.0, 5.5) * (1 if rng.randf() < 0.5 else -1), 0, rng.randf_range(-1, 2))
		if rng.randf() < 0.35 and is_free(x + side.x, z + side.z, 1.8, 4.0):
			var hs := Builders.haystack(rng)
			place(hs, x + side.x, z + side.z, 0.0)
			obstacles.add_circle(x + side.x, z + side.z, 1.5)
		elif rng.randf() < 0.45 and is_free(x + side.x, z + side.z, 1.0, 4.0):
			place(Builders.banana(rng), x + side.x, z + side.z, rng.randf() * TAU, null, 0.0, false)
			obstacles.add_circle(x + side.x, z + side.z, 0.5)
		if placed % 4 == 1:
			var tw := Basis(Vector3.UP, yaw) * Vector3(0, 0, 4.2)
			if is_free(x + tw.x, z + tw.z, 0.9, 3.5):
				place(Builders.tubewell(), x + tw.x, z + tw.z, yaw, null, 0.0, false)
				obstacles.add_circle(x + tw.x, z + tw.z, 0.4)
	# grove around the village
	for i in (16 if not hamlet else 10):
		var a := rng.randf() * TAU
		var r := rng.randf_range(radius - 2.0, radius + 16.0) if outer else rng.randf_range(34.0, 50.0)
		_tree(c.x + cos(a) * r, c.y + sin(a) * r, ["mango", "mango", "bamboo", "coconut", "betel", "mango"][rng.randi() % 6])
	_village_sign(v, c)
	_greet_spots(v, c)


func _village_sign(v: Dictionary, c: Vector2) -> void:
	var best := Vector2.ZERO
	var bt := Vector2.RIGHT
	var bd := INF
	var bri := 0
	for ri in DB.roads.size():
		var r: PackedVector2Array = DB.roads[ri]
		for i in r.size() - 1:
			var q := Geometry2D.get_closest_point_to_segment(c, r[i], r[i + 1])
			var d := q.distance_to(c)
			if d < bd:
				bd = d
				best = q
				bt = (r[i + 1] - r[i]).normalized()
				bri = ri
	var ward := GS.digits(str(int(v.ward)))
	var sub := "%s নং ওয়ার্ড" % ward if not v.get("outer", false) else "নাচোল উপজেলা"
	var dir := (best - c).normalized() if bd > 1.0 else Vector2(-bt.y, bt.x)
	if v.id == DB.map.get("home_village", ""):
		Landmarks.gate(self, c + dir * 24.0, atan2(dir.x, dir.y), "%s গ্রামে আপনাকে স্বাগতম" % v.bn, "৯ নং ওয়ার্ড · ৪ নং নিজামপুর ইউনিয়ন")
	# beside the road, on the verge, reading towards the road; try a few spots along it
	var hw := road_half_width(road_kind(bri), bri)
	var nrm := Vector2(-bt.y, bt.x)
	for along: float in [-10.0, 10.0, -22.0, 22.0, -34.0, 34.0]:
		for sd: float in [1.0, -1.0]:
			var at := best + bt * along + nrm * sd * (hw + 2.6)
			if bd > 60.0:
				at = c + Vector2(12, 0)
			if is_free(at.x, at.y, 1.0, hw + 2.0):
				signboard(at, atan2(-nrm.x * sd, -nrm.y * sd), v.bn, sub + " · " + v.en, Builders.C.green_trim)
				return


func _greet_spots(v: Dictionary, c: Vector2) -> void:
	if v.id == DB.map.get("home_village", ""):
		var spots := {}
		for s in DB.map.visit_spots:
			spots[s.kind] = Vector2(s.at[0], s.at[1])
		greet_spots[v.id] = spots
		return
	var offs := [Vector2(4, 0), Vector2(-3, 2.5), Vector2(1.5, 6)]
	var kinds := ["hug", "handshake", "chocolate"]
	var out := {}
	for i in 3:
		var p: Vector2 = c + offs[i]
		for t in 8:
			if not obstacles.blocked(p, 1.2) and DB.water_depth(p.x, p.y) < -0.2:
				break
			p = c + offs[i].rotated(t * 0.8) * (1.0 + t * 0.2)
		out[kinds[i]] = p
	greet_spots[v.id] = out


## Painted tin signboard on two bamboo posts with a Label3D title (Galada) and sub line.
func signboard(at: Vector2, yaw: float, title: String, sub: String, band: Color, w := 3.2) -> void:
	var k := MeshKit.new()
	k.box(Vector3(-w * 0.42, 1.2, 0), Vector3(0.1, 2.4, 0.1), Builders.C.bamboo_dark)
	k.box(Vector3(w * 0.42, 1.2, 0), Vector3(0.1, 2.4, 0.1), Builders.C.bamboo_dark)
	k.box(Vector3(0, 2.35, 0), Vector3(w + 0.16, 1.3, 0.08), Builders.C.ink)
	k.box(Vector3(0, 2.35, 0.02), Vector3(w, 1.16, 0.06), Builders.C.paper)
	k.box(Vector3(0, 1.88, 0.03), Vector3(w, 0.22, 0.06), band)
	place(k, at.x, at.y, yaw, null, 0.0, true)
	obstacles.add_box(at.x, at.y, w * 0.5, 0.2, yaw)
	var y := DB.ground_at(at.x, at.y)
	var b := Basis(Vector3.UP, yaw)
	label(Vector3(at.x, y + 2.55, at.y) + b * Vector3(0, 0, 0.08), yaw, title, sign_font, 92, Builders.C.poster_red)
	label(Vector3(at.x, y + 2.03, at.y) + b * Vector3(0, 0, 0.08), yaw, sub, body_font, 38, Builders.C.ink)


func label(pos: Vector3, yaw: float, text: String, font: Font, size: int, col: Color, range_end := 70.0) -> Label3D:
	var l := Label3D.new()
	l.text = text
	l.font = font
	l.font_size = size
	l.pixel_size = 0.0045
	l.modulate = col
	l.outline_size = 0
	l.position = pos
	l.rotation.y = yaw
	l.double_sided = false
	l.visibility_range_end = range_end
	l.alpha_cut = Label3D.ALPHA_CUT_DISCARD
	add_child(l)
	return l


# ---------------------------------------------------------------- scatter

func _tree(x: float, z: float, kind: String) -> bool:
	if not is_free(x, z, 1.6 if kind == "bamboo" else 0.9, 4.5):
		return false
	var k: MeshKit
	var lod: MeshKit
	var r := 0.45
	var seed_v := rng.randi()
	var r1 := RandomNumberGenerator.new()
	r1.seed = seed_v
	var r2 := RandomNumberGenerator.new()
	r2.seed = seed_v
	match kind:
		"coconut":
			k = Builders.coconut(r1)
			lod = Builders.coconut(r2, true)
			r = 0.35
		"betel":
			k = Builders.betel(r1)
			lod = Builders.betel(r2, true)
			r = 0.25
		"bamboo":
			k = Builders.bamboo_clump(r1)
			lod = Builders.bamboo_clump(r2, true)
			r = 1.5
		"bush":
			k = Builders.bush(r1)
			lod = null
			r = 0.0
		_:
			k = Builders.mango(r1)
			lod = Builders.mango(r2, true)
			r = 0.5
	place(k, x, z, rng.randf() * TAU, lod, 0.0, lod != null)
	if r > 0.0:
		obstacles.add_circle(x, z, r)
	return true


func _scatter() -> void:
	# roadside trees and electric poles
	for ri in DB.roads.size():
		var r: PackedVector2Array = DB.roads[ri]
		for i in r.size() - 1:
			var a := r[i]
			var b := r[i + 1]
			var len := a.distance_to(b)
			var dir := (b - a).normalized()
			var perp := Vector2(-dir.y, dir.x)
			var d := 6.0
			while d < len:
				var p := a + dir * d
				var side := 1.0 if int(d / 14.0) % 2 == 0 else -1.0
				if rng.randf() < 0.42:
					var q := p + perp * side * rng.randf_range(5.8, 8.0)
					_tree(q.x, q.y, ["coconut", "betel", "mango", "bush", "coconut"][rng.randi() % 5])
				if ri <= 1 and int(d) % 40 < 14 and rng.randf() < 0.35:
					var q2 := p - perp * side * 4.2
					if is_free(q2.x, q2.y, 0.4, 3.6):
						place(Builders.pole(), q2.x, q2.y, atan2(dir.x, dir.y))
						obstacles.add_circle(q2.x, q2.y, 0.25)
				d += 14.0
	# lone trees and huts in the paddy, bamboo along the river
	for i in 1700:
		var x := rng.randf_range(-756, 756)
		var z := rng.randf_range(-756, 756)
		if DB.ground_type(x, z) == DB.G.PADDY:
			_tree(x, z, ["coconut", "betel", "mango", "coconut", "bush"][rng.randi() % 5])
	var zz := -770.0
	while zz < 770.0:
		for side: float in [-1.0, 1.0]:
			if rng.randf() < 0.55:
				var x: float = DB.river_x(zz) + side * rng.randf_range(18.0, 26.0)
				_tree(x, zz + rng.randf_range(-3, 3), ["bamboo", "mango", "coconut", "betel"][rng.randi() % 4])
		zz += 9.0
	for i in 3400:
		var x := rng.randf_range(-756, 756)
		var z := rng.randf_range(-756, 756)
		if DB.ground_type(x, z) == DB.G.GRASS:
			_tree(x, z, "bush" if rng.randf() < 0.7 else "banana")
	# campaign poster strings across village roads
	for v in DB.villages:
		var c := Vector2(v.at[0], v.at[1])
		for r in DB.roads:
			for i in r.size() - 1:
				var q := Geometry2D.get_closest_point_to_segment(c, r[i], r[i + 1])
				if q.distance_to(c) < 40.0 and q.distance_to(c) > 8.0:
					var dir := (r[i + 1] - r[i]).normalized()
					var perp := Vector2(-dir.y, dir.x) * 3.6
					var a3 := Vector3(q.x + perp.x, DB.ground_at(q.x + perp.x, q.y + perp.y), q.y + perp.y)
					var b3 := Vector3(q.x - perp.x, DB.ground_at(q.x - perp.x, q.y - perp.y), q.y - perp.y)
					var ps := Builders.poster_string(a3, b3, rng)
					var idx := cell_index(q.x, q.y)
					_near[idx].append(ps, Transform3D.IDENTITY)
					break


# ---------------------------------------------------------------- collectibles and posters

func _build_collectibles() -> void:
	var glass := StandardMaterial3D.new()
	glass.shading_mode = BaseMaterial3D.SHADING_MODE_UNSHADED
	glass.albedo_color = Color("ffd27a")
	var lk := MeshKit.new()
	lk.cyl(Vector3.ZERO, 0.16, 0.16, 0.05, Color("3a3a3a"), 6)
	lk.cyl(Vector3(0, 0.05, 0), 0.12, 0.12, 0.26, Color("ffd27a"), 6)
	lk.cyl(Vector3(0, 0.31, 0), 0.16, 0.05, 0.1, Color("3a3a3a"), 6)
	var lmesh := lk.commit()
	for i in DB.map.kissa_spots.size():
		var p: Array = DB.map.kissa_spots[i]
		var n := Node3D.new()
		n.position = Vector3(p[0], DB.ground_at(p[0], p[1]) + 0.9, p[1])
		var mi := MeshInstance3D.new()
		mi.mesh = lmesh
		mi.material_override = glass
		mi.scale = Vector3.ONE * 1.6
		mi.visibility_range_end = 90.0
		mi.cast_shadow = GeometryInstance3D.SHADOW_CASTING_SETTING_OFF
		n.add_child(mi)
		var pk := MeshKit.new()
		pk.beam(Vector3(0, -0.9, 0), Vector3(0, 0.02, 0), 0.06, Builders.C.bamboo_dark)
		var post := MeshInstance3D.new()
		post.mesh = pk.commit()
		post.material_override = MeshKit.material()
		post.visibility_range_end = 90.0
		n.add_child(post)
		n.visible = not GS.s.collected.has(str(i))
		add_child(n)
		lantern_nodes.append(n)
	var pm := Builders.poster(1.0, 1.35).commit()
	for w in 9:
		var p := DB.poster_spot(w + 1)
		var n := MeshInstance3D.new()
		n.mesh = pm
		n.material_override = MeshKit.material()
		n.position = Vector3(p.x, DB.ground_at(p.x, p.y) + 0.6, p.y)
		n.rotation.y = atan2(DB.ward_hubs[w].x - p.x, DB.ward_hubs[w].y - p.y)
		n.visibility_range_end = 80.0
		n.visible = GS.s.posters_placed.has(w + 1)
		var board := MeshKit.new()
		board.box(Vector3(0, -0.3, -0.05), Vector3(0.12, 1.2, 0.08), Builders.C.bamboo_dark)
		var bmi := MeshInstance3D.new()
		bmi.mesh = board.commit()
		bmi.material_override = MeshKit.material()
		n.add_child(bmi)
		add_child(n)
		poster_nodes.append(n)


func refresh_posters() -> void:
	for w in 9:
		poster_nodes[w].visible = GS.s.posters_placed.has(w + 1)


func refresh_lanterns() -> void:
	for i in lantern_nodes.size():
		lantern_nodes[i].visible = not GS.s.collected.has(str(i))


# ---------------------------------------------------------------- commit

func _commit_cells() -> void:
	var mat := MeshKit.material(GS.settings.quality == "low")
	for i in CELLS * CELLS:
		if not _near[i].is_empty():
			var mi := _add_mesh(_near[i].commit(), mat, "CellNear%d" % i)
			mi.visibility_range_end = NEAR_RANGE
			mi.visibility_range_end_margin = 8.0
			mi.cast_shadow = GeometryInstance3D.SHADOW_CASTING_SETTING_ON if GS.settings.quality == "high" or (GS.settings.quality == "auto" and not GS.is_mobile) else GeometryInstance3D.SHADOW_CASTING_SETTING_OFF
		if not _far[i].is_empty():
			var mf := _add_mesh(_far[i].commit(), mat, "CellFar%d" % i)
			mf.visibility_range_begin = NEAR_RANGE
			mf.visibility_range_begin_margin = 8.0
			mf.visibility_range_end = FAR_RANGE
	_near.clear()
	_far.clear()


## Dynamic pieces that appear with the story (projects, goat, etc.) live in their own nodes.
func add_dynamic(id: String, k: MeshKit, x: float, z: float, yaw := 0.0, visible_now := false) -> MeshInstance3D:
	var mi := _add_mesh(k.commit(), MeshKit.material(), "Dyn_" + id)
	mi.position = Vector3(x, DB.ground_at(x, z), z)
	mi.rotation.y = yaw
	mi.visible = visible_now
	mi.visibility_range_end = 200.0
	dynamic[id] = mi
	return mi


func show_dynamic(id: String, on := true) -> void:
	if dynamic.has(id):
		dynamic[id].visible = on
