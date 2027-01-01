class_name MiniMap
extends Control
## GTA-style rotating radar: the map turns with the camera, roads and the GPS route are
## clipped to the circle, mission and destination markers stick to the rim when far,
## and the stamina ring wraps the outside. Tap to open the full map.

signal tapped

var game: Node
var scale_px := 1.15
var _circle := PackedVector2Array()


func _ready() -> void:
	custom_minimum_size = Vector2(230, 230)
	mouse_filter = Control.MOUSE_FILTER_STOP
	for i in 48:
		var a := TAU * i / 48.0
		_circle.append(Vector2(cos(a), sin(a)))


func _gui_input(e: InputEvent) -> void:
	if (e is InputEventMouseButton and e.pressed and e.button_index == MOUSE_BUTTON_LEFT) or (e is InputEventScreenTouch and e.pressed):
		tapped.emit()
		accept_event()


func _process(_d: float) -> void:
	if is_visible_in_tree():
		queue_redraw()


func _draw() -> void:
	if game == null or game.player == null:
		return
	var c := size * 0.5
	var R := minf(c.x, c.y) - 16.0
	var pl: Vector2 = game.player.ground_pos() if game.player.vehicle == null else Vector2(game.player.vehicle.position.x, game.player.vehicle.position.z)
	var yaw: float = game.rig.yaw
	var f := Vector2(-sin(yaw), -cos(yaw))
	var th := -PI * 0.5 - f.angle()
	var k := scale_px * (1.0 if game.player.vehicle == null else 0.7)
	var to_screen := func(w: Vector2) -> Vector2: return c + (w - pl).rotated(th) * k
	# ring and stamina
	draw_circle(c, R + 14, UITheme.INK)
	var st: float = game.player.stamina / 100.0
	var st_col := UITheme.GREEN.lightened(0.25) if not game.player.winded else UITheme.RED
	draw_arc(c, R + 8, -PI * 0.5, -PI * 0.5 + TAU * st, 64, st_col, 6.0, true)
	# textured disc
	var pts := PackedVector2Array()
	var uvs := PackedVector2Array()
	for d in _circle:
		var local := d * R
		pts.append(c + local)
		uvs.append(MapArt.uv(pl + local.rotated(-th) / k))
	draw_colored_polygon(pts, Color.WHITE, uvs, MapArt.texture())
	# roads
	for r in DB.roads:
		var sp := PackedVector2Array()
		for p in r:
			sp.append(to_screen.call(p))
		for piece in Geometry2D.intersect_polyline_with_polygon(sp, pts):
			draw_polyline(piece, MapArt.ROAD, 3.0, true)
	# route
	var route: PackedVector2Array = game.gps_route
	if route.size() >= 2:
		var sp := PackedVector2Array()
		for p in route:
			sp.append(to_screen.call(p))
		for piece in Geometry2D.intersect_polyline_with_polygon(sp, pts):
			draw_polyline(piece, UITheme.INK, 8.0, true)
			draw_polyline(piece, MapArt.ROUTE, 5.0, true)
	# markers
	for m in game.mission_markers:
		_marker(to_screen.call(m), c, R, MapArt.MISSION)
	if game.waypoint_set:
		_marker(to_screen.call(game.waypoint), c, R, MapArt.ROUTE)
	# north tick
	var north: Vector2 = c + Vector2(0, -1).rotated(th) * (R + 7)
	draw_circle(north, 12, UITheme.PAPER)
	draw_string(UITheme.bold, north + Vector2(-8, 7), GS.tt("উ", "N"), HORIZONTAL_ALIGNMENT_CENTER, 16, 16, UITheme.INK)
	# player
	var h: float = game.player.heading if game.player.vehicle == null else game.player.vehicle.rotation.y
	MapArt.arrow(self, c, Vector2(sin(h), cos(h)).rotated(th), 12.0, UITheme.PAPER)


func _marker(p: Vector2, c: Vector2, R: float, col: Color) -> void:
	var d := p - c
	if d.length() > R - 10:
		p = c + d.normalized() * (R - 10)
		draw_circle(p, 9, UITheme.INK)
		draw_circle(p, 6.5, col)
	else:
		MapArt.pin(self, p, col, 8.0)
