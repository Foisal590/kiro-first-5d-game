class_name GroundCover
extends Node3D
## Grass tufts and paddy clumps around the camera. Two MultiMeshes (one draw call each)
## laid on a grid that wraps with the camera, so the ground looks alive without placing
## hundreds of thousands of plants across the map.

var CELL := 0.9
var RADIUS_CELLS := 24

var grass: MultiMeshInstance3D
var paddy: MultiMeshInstance3D
var _anchor := Vector2i(999999, 999999)
var _season := ""


func _ready() -> void:
	if GS.is_mobile or GS.settings.quality == "medium":
		CELL = 1.05
		RADIUS_CELLS = 19
	grass = _make(_tuft_mesh(false), "Grass")
	paddy = _make(_tuft_mesh(true), "Paddy")


func _make(mesh: Mesh, n: String) -> MultiMeshInstance3D:
	var mm := MultiMesh.new()
	mm.transform_format = MultiMesh.TRANSFORM_3D
	mm.use_colors = true
	mm.mesh = mesh
	var side := RADIUS_CELLS * 2 + 1
	mm.instance_count = side * side
	mm.visible_instance_count = 0
	var mi := MultiMeshInstance3D.new()
	mi.name = n
	mi.multimesh = mm
	var m := StandardMaterial3D.new()
	m.vertex_color_use_as_albedo = true
	m.roughness = 0.95
	m.cull_mode = BaseMaterial3D.CULL_DISABLED
	mi.material_override = m
	mi.cast_shadow = GeometryInstance3D.SHADOW_CASTING_SETTING_OFF
	add_child(mi)
	return mi


func _tuft_mesh(is_paddy: bool) -> ArrayMesh:
	var k := MeshKit.new()
	var blades := 8 if is_paddy else 7
	for i in blades:
		var a := TAU * i / blades + 0.3
		var lean := Vector3(cos(a), 0, sin(a)) * (0.16 if is_paddy else 0.12)
		var h := (0.55 if is_paddy else 0.24) * (0.8 + 0.4 * fmod(i * 0.37, 1.0))
		var base := Vector3(cos(a), 0, sin(a)) * 0.05
		var side := Vector3(-sin(a), 0, cos(a)) * (0.035 if is_paddy else 0.045)
		var tip := base + lean + Vector3(0, h, 0)
		var dark := Color(0.5, 0.52, 0.46)
		var mid := base.lerp(tip, 0.5) + lean * 0.2
		k.verts.append_array([base - side, base + side, mid, base - side, mid, mid - side * 0.6, mid - side * 0.6, mid, tip])
		for q in 9:
			k.norms.append(Vector3.UP)
		k.cols.append_array([dark, dark, Color(0.8, 0.82, 0.76), dark, Color(0.8, 0.82, 0.76), Color(0.8, 0.82, 0.76), Color(0.8, 0.82, 0.76), Color(0.8, 0.82, 0.76), Color(1.08, 1.1, 1.0)])
	return k.commit()


func _process(_delta: float) -> void:
	var cam := get_viewport().get_camera_3d()
	if cam == null or GS.settings.quality == "low" or GS.perf_level == 0:
		grass.visible = false
		paddy.visible = false
		return
	grass.visible = true
	paddy.visible = true
	var p := cam.global_position
	var a := Vector2i(floori(p.x / CELL), floori(p.z / CELL))
	var season: String = GS.s.season
	if a.distance_squared_to(_anchor) < 16 and season == _season:
		return
	_anchor = a
	_season = season
	_fill(a, season)


func _fill(a: Vector2i, season: String) -> void:
	var gm := grass.multimesh
	var pm := paddy.multimesh
	var gi := 0
	var pi := 0
	var paddy_col: Color = World.PADDY.get(season, Color("c9ac4c")).lightened(0.08)
	var r2 := RADIUS_CELLS * RADIUS_CELLS
	var flood := DB.flood_y
	for j in range(-RADIUS_CELLS, RADIUS_CELLS + 1):
		for i in range(-RADIUS_CELLS, RADIUS_CELLS + 1):
			if i * i + j * j > r2:
				continue
			var cx := a.x + i
			var cz := a.y + j
			var h := World.hash2(cx * 1.7, cz * 2.3)
			var x := (cx + h) * CELL
			var z := (cz + World.hash2(cz * 3.1, cx * 0.7)) * CELL
			var g := DB.ground_type(x, z)
			if g == DB.G.WATER or g == DB.G.ROAD:
				continue
			var y := DB.ground_at(x, z)
			if y < flood:
				continue
			var s := 0.75 + h * 0.6
			var xf := Transform3D(Basis(Vector3.UP, h * TAU).scaled(Vector3(s, s * (0.8 + h * 0.5), s)), Vector3(x, y - 0.02, z))
			if g == DB.G.PADDY:
				pm.set_instance_transform(pi, xf)
				pm.set_instance_color(pi, paddy_col.darkened(h * 0.18))
				pi += 1
			elif g != DB.G.YARD or h > 0.72:
				gm.set_instance_transform(gi, xf)
				gm.set_instance_color(gi, Color("6f9d45").lerp(Color("8fb35a"), h).darkened(0.1 if g == DB.G.YARD else 0.0))
				gi += 1
	gm.visible_instance_count = gi
	pm.visible_instance_count = pi
