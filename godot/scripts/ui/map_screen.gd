class_name MapScreen
extends Control
## Full map of the union: pan (drag), zoom (pinch, wheel, buttons), tap a village or place
## or pick it from the list, then set it as the GPS destination. Shows the road route,
## distance, mission markers and where you are.

signal closed

var game: Node
var view: Control
var list: VBoxContainer
var info: Label
var go_btn: Button
var clear_btn: Button
var zoom := 1.0
var pan := Vector2.ZERO
var selected: Dictionary = {}
var _touches: Dictionary = {}
var _pinch_d := 0.0
var _drag_moved := 0.0


func _init(g: Node) -> void:
	game = g


func _ready() -> void:
	set_anchors_and_offsets_preset(Control.PRESET_FULL_RECT)
	mouse_filter = Control.MOUSE_FILTER_STOP
	var bg := ColorRect.new()
	bg.color = Color(UITheme.INK, 0.92)
	bg.set_anchors_and_offsets_preset(Control.PRESET_FULL_RECT)
	add_child(bg)
	var m := UITheme.safe_margins(get_viewport())
	var row := HBoxContainer.new()
	row.set_anchors_and_offsets_preset(Control.PRESET_FULL_RECT)
	row.offset_left = m.x
	row.offset_top = m.y + 8
	row.offset_right = -m.z
	row.offset_bottom = -m.w - 8
	row.add_theme_constant_override("separation", 18)
	add_child(row)
	view = Control.new()
	view.size_flags_horizontal = Control.SIZE_EXPAND_FILL
	view.size_flags_stretch_ratio = 1.6
	view.clip_contents = true
	view.mouse_filter = Control.MOUSE_FILTER_STOP
	view.draw.connect(_draw_map)
	view.gui_input.connect(_map_input)
	row.add_child(view)
	var side := UITheme.panel()
	side.size_flags_horizontal = Control.SIZE_EXPAND_FILL
	row.add_child(side)
	var col := VBoxContainer.new()
	col.add_theme_constant_override("separation", 10)
	side.add_child(col)
	col.add_child(UITheme.label(GS.t(DB.map.union), 30, UITheme.INK, UITheme.bold))
	col.add_child(UITheme.label(GS.tt("থানা নাচোল · ৯টি ওয়ার্ড · ১১টি গ্রাম", "Nachole thana · 9 wards · 11 villages"), 20, UITheme.GREEN))
	info = UITheme.label(GS.tt("একটা গ্রাম বা জায়গা বেছে নিন, তারপর রাস্তা দেখান।", "Pick a village or place, then set the route."), 22)
	info.autowrap_mode = TextServer.AUTOWRAP_WORD_SMART
	info.custom_minimum_size = Vector2(0, 84)
	col.add_child(info)
	var btns := HBoxContainer.new()
	btns.add_theme_constant_override("separation", 12)
	go_btn = UITheme.button(GS.tt("এখানে যাব", "Set route"), _set_route, UITheme.RED, 24)
	go_btn.disabled = true
	clear_btn = UITheme.button(GS.tt("রুট মুছুন", "Clear route"), _clear_route, UITheme.PAPER, 24)
	clear_btn.disabled = not game.waypoint_set
	btns.add_child(go_btn)
	btns.add_child(clear_btn)
	col.add_child(btns)
	var scroll := ScrollContainer.new()
	scroll.size_flags_vertical = Control.SIZE_EXPAND_FILL
	scroll.horizontal_scroll_mode = ScrollContainer.SCROLL_MODE_DISABLED
	col.add_child(scroll)
	list = VBoxContainer.new()
	list.size_flags_horizontal = Control.SIZE_EXPAND_FILL
	list.add_theme_constant_override("separation", 6)
	scroll.add_child(list)
	_fill_list()
	var bottom := HBoxContainer.new()
	bottom.add_theme_constant_override("separation", 10)
	bottom.add_child(UITheme.button("−", func() -> void: _zoom_by(1.0 / 1.4), UITheme.PAPER, 30, 72))
	bottom.add_child(UITheme.button("+", func() -> void: _zoom_by(1.4), UITheme.PAPER, 30, 72))
	bottom.add_child(UITheme.button(GS.tt("আমি কোথায়", "Find me"), _center_me, UITheme.PAPER, 22))
	var close := UITheme.button(GS.tt("বন্ধ", "Close"), func() -> void: closed.emit(), UITheme.GREEN, 24)
	bottom.add_child(close)
	col.add_child(bottom)
	close.grab_focus.call_deferred()


func _fill_list() -> void:
	for c in list.get_children():
		c.queue_free()
	var header := func(t: String) -> void: list.add_child(UITheme.label(t, 20, UITheme.RED, UITheme.bold))
	if not game.mission_markers.is_empty():
		header.call(GS.tt("মিশন", "Mission"))
		var mp: Vector2 = game.mission_markers[0]
		_item({"kind": "mission", "at": mp, "bn": GS.t(game.objective_text), "en": GS.t(game.objective_text)})
	header.call(GS.tt("গ্রাম", "Villages"))
	for v in DB.villages:
		var visited: bool = GS.s.visited.has(v.id)
		var sub := GS.tt("%s নং ওয়ার্ড", "Ward %s") % GS.digits(str(int(v.ward)))
		if visited:
			sub += GS.tt(" · সফর শেষ", " · visited")
		_item({"kind": "village", "id": v.id, "at": Vector2(v.at[0], v.at[1]), "bn": v.bn, "en": v.en, "sub": sub})
	header.call(GS.tt("জায়গা", "Places"))
	for p in DB.places:
		_item({"kind": "place", "id": p.id, "at": Vector2(p.at[0], p.at[1]), "bn": p.bn, "en": p.en, "sub": ""})


func _item(d: Dictionary) -> void:
	var text := GS.t(d)
	if d.get("sub", "") != "":
		text += "  ·  " + d.sub
	var b := UITheme.button(text, func() -> void: _select(d), UITheme.PAPER, 20)
	b.alignment = HORIZONTAL_ALIGNMENT_LEFT
	b.custom_minimum_size = Vector2(0, 56)
	b.clip_text = true
	list.add_child(b)


func _select(d: Dictionary) -> void:
	selected = d
	var me: Vector2 = game.player_pos()
	var route: PackedVector2Array = game.nav.route(me, d.at)
	var dist := RoadNav.length(route)
	var village := DB.village_at(d.at.x, d.at.y)
	var where := GS.tt("%s, %s নং ওয়ার্ড", "%s, ward %s") % [GS.t(village), GS.digits(str(int(village.ward)))]
	info.text = "%s\n%s · %s %s" % [GS.t(d), where, GS.tt("রাস্তায়", "by road"), GS.meters_text(dist)]
	go_btn.disabled = false
	zoom = maxf(zoom, 1.8)
	var r := _base_rect()
	r.size *= zoom
	pan = view.size * 0.5 - MapArt.uv(d.at) * r.size - r.position
	view.queue_redraw()


func _set_route() -> void:
	if selected.is_empty():
		return
	game.set_waypoint(selected.at, GS.t(selected))
	clear_btn.disabled = false
	info.text += GS.tt("\nরুট সেট হয়েছে। হলুদ দাগ ধরে চলুন।", "\nRoute set. Follow the yellow line.")
	view.queue_redraw()


func _clear_route() -> void:
	game.clear_waypoint()
	clear_btn.disabled = true
	view.queue_redraw()


func _zoom_by(f: float) -> void:
	var rect := _map_rect()
	var centre := view.size * 0.5
	var world_uv := (centre - rect.position) / rect.size
	zoom = clampf(zoom * f, 1.0, 12.0)
	var r2 := _base_rect()
	r2.size *= zoom
	pan = centre - world_uv * r2.size - r2.position
	view.queue_redraw()


func _center_me() -> void:
	zoom = maxf(zoom, 2.5)
	var r := _base_rect()
	r.size *= zoom
	pan = view.size * 0.5 - MapArt.uv(game.player_pos()) * r.size - r.position
	view.queue_redraw()


func _base_rect() -> Rect2:
	var s := minf(view.size.x, view.size.y)
	return Rect2((view.size - Vector2(s, s)) * 0.5, Vector2(s, s))


func _map_rect() -> Rect2:
	var r := _base_rect()
	r.size *= zoom
	r.position += pan
	return r


func _to_view(w: Vector2) -> Vector2:
	var r := _map_rect()
	return r.position + MapArt.uv(w) * r.size


func _unhandled_input(e: InputEvent) -> void:
	if e.is_action_pressed("pause") or e.is_action_pressed("map"):
		closed.emit()
		get_viewport().set_input_as_handled()


func _map_input(e: InputEvent) -> void:
	if e is InputEventMouseButton:
		if e.button_index == MOUSE_BUTTON_WHEEL_UP and e.pressed:
			_zoom_by(1.15)
		elif e.button_index == MOUSE_BUTTON_WHEEL_DOWN and e.pressed:
			_zoom_by(1.0 / 1.15)
		elif e.button_index == MOUSE_BUTTON_LEFT:
			if e.pressed:
				_drag_moved = 0.0
			elif _drag_moved < 12.0:
				_tap(e.position)
	elif e is InputEventMouseMotion and (e.button_mask & MOUSE_BUTTON_MASK_LEFT):
		pan += e.relative
		_drag_moved += e.relative.length()
		view.queue_redraw()
	elif e is InputEventScreenTouch:
		if e.pressed:
			_touches[e.index] = e.position
			_drag_moved = 0.0
		else:
			_touches.erase(e.index)
			if _touches.is_empty() and _drag_moved < 12.0:
				_tap(e.position)
		_pinch_d = 0.0
	elif e is InputEventScreenDrag:
		_touches[e.index] = e.position
		if _touches.size() >= 2:
			var k: Array = _touches.keys()
			var d: float = (_touches[k[0]] as Vector2).distance_to(_touches[k[1]])
			if _pinch_d > 0.0:
				_zoom_by(d / _pinch_d)
			_pinch_d = d
		else:
			pan += e.relative
		_drag_moved += e.relative.length()
		view.queue_redraw()


func _tap(p: Vector2) -> void:
	var best: Dictionary = {}
	var bd := 40.0
	for v in DB.villages:
		var d := _to_view(Vector2(v.at[0], v.at[1])).distance_to(p)
		if d < bd:
			bd = d
			best = {"kind": "village", "id": v.id, "at": Vector2(v.at[0], v.at[1]), "bn": v.bn, "en": v.en}
	for q in DB.places:
		var d := _to_view(Vector2(q.at[0], q.at[1])).distance_to(p)
		if d < bd:
			bd = d
			best = {"kind": "place", "id": q.id, "at": Vector2(q.at[0], q.at[1]), "bn": q.bn, "en": q.en}
	if not best.is_empty():
		_select(best)


func _draw_map() -> void:
	var r := _map_rect()
	view.draw_rect(Rect2(Vector2.ZERO, view.size), Color("3b332b"))
	view.draw_texture_rect(MapArt.texture(), r, false)
	var lw := 2.0 + zoom
	for road in DB.roads:
		var pts := PackedVector2Array()
		for p in road:
			pts.append(_to_view(p))
		view.draw_polyline(pts, MapArt.ROAD, lw, true)
	var route: PackedVector2Array = game.gps_route
	if route.size() >= 2 and game.waypoint_set:
		var pts := PackedVector2Array()
		for p in route:
			pts.append(_to_view(p))
		view.draw_polyline(pts, UITheme.INK, lw + 6.0, true)
		view.draw_polyline(pts, MapArt.ROUTE, lw + 3.0, true)
	if not selected.is_empty() and selected.kind != "mission":
		var sr := game.nav.route(game.player_pos(), selected.at) as PackedVector2Array
		var pts := PackedVector2Array()
		for p in sr:
			pts.append(_to_view(p))
		if pts.size() >= 2:
			view.draw_polyline(pts, Color(MapArt.ROUTE, 0.55), lw + 1.0, true)
	var f := UITheme.bold
	for q in DB.places:
		var p := _to_view(Vector2(q.at[0], q.at[1]))
		view.draw_circle(p, 6.0, UITheme.INK)
		view.draw_circle(p, 4.0, UITheme.PAPER)
		if zoom >= 1.6:
			view.draw_string_outline(f, p + Vector2(9, 6), GS.t(q), HORIZONTAL_ALIGNMENT_LEFT, -1, 15, 5, UITheme.PAPER)
			view.draw_string(f, p + Vector2(9, 6), GS.t(q), HORIZONTAL_ALIGNMENT_LEFT, -1, 15, UITheme.INK)
	for v in DB.villages:
		var p := _to_view(Vector2(v.at[0], v.at[1]))
		var name := GS.t(v)
		var fs := 22 if zoom < 2.0 else 26
		var w := f.get_string_size(name, HORIZONTAL_ALIGNMENT_LEFT, -1, fs).x
		var home: bool = v.id == DB.map.home_village
		view.draw_circle(p, 8.0, UITheme.INK)
		view.draw_circle(p, 6.0, UITheme.RED if home else UITheme.GREEN)
		view.draw_string_outline(f, p + Vector2(-w * 0.5, -14), name, HORIZONTAL_ALIGNMENT_LEFT, -1, fs, 6, UITheme.INK)
		view.draw_string(f, p + Vector2(-w * 0.5, -14), name, HORIZONTAL_ALIGNMENT_LEFT, -1, fs, UITheme.PAPER)
		var ward := GS.tt("ওয়ার্ড %s", "Ward %s") % GS.digits(str(int(v.ward)))
		view.draw_string_outline(f, p + Vector2(-20, 26), ward, HORIZONTAL_ALIGNMENT_LEFT, -1, 14, 4, UITheme.PAPER)
		view.draw_string(f, p + Vector2(-20, 26), ward, HORIZONTAL_ALIGNMENT_LEFT, -1, 14, UITheme.INK)
	for m in game.mission_markers:
		MapArt.pin(view, _to_view(m), MapArt.MISSION, 10.0 + zoom)
	if game.waypoint_set:
		MapArt.pin(view, _to_view(game.waypoint), MapArt.ROUTE, 11.0 + zoom)
	if not selected.is_empty():
		view.draw_arc(_to_view(selected.at), 18.0 + zoom * 2.0, 0, TAU, 32, UITheme.MARIGOLD, 4.0, true)
	var h: float = game.player_heading()
	MapArt.arrow(view, _to_view(game.player_pos()), Vector2(sin(h), cos(h)), 11.0 + zoom * 1.5, UITheme.PAPER)
