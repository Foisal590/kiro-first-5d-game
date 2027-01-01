class_name HUD
extends CanvasLayer
## In-game HUD: objective poster strip, GPS strip with arrow and distance, rotating
## minimap with stamina ring, meters, police heat, prompt, toasts, village banner,
## cinematic letterbox, touch controls and the top icon buttons.

var game: Node
var root: Control
var touch: TouchControls
var minimap: MiniMap
var obj_chip: Label
var obj_text: Label
var obj_extra: Label
var obj_box: PanelContainer
var gps_box: PanelContainer
var gps_label: Label
var gps_arrow: Control
var gps_angle := 0.0
var meters_box: HBoxContainer
var money: Label
var heat_box: Control
var prompt_box: PanelContainer
var prompt_label: Label
var toast_box: VBoxContainer
var banner: Control
var banner_name: Label
var banner_sub: Label
var bars: Array[ColorRect] = []
var fps: Label
var icons: VBoxContainer
var _toast_q: Array = []
var _banner_tw: Tween


func setup(g: Node) -> void:
	game = g
	layer = 5
	root = Control.new()
	root.set_anchors_and_offsets_preset(Control.PRESET_FULL_RECT)
	root.mouse_filter = Control.MOUSE_FILTER_IGNORE
	root.theme = UITheme.build()
	add_child(root)
	var m := UITheme.safe_margins(root.get_viewport())
	for i in 2:
		var b := ColorRect.new()
		b.color = Color.BLACK
		b.mouse_filter = Control.MOUSE_FILTER_IGNORE
		root.add_child(b)
		b.set_anchors_and_offsets_preset(Control.PRESET_TOP_WIDE if i == 0 else Control.PRESET_BOTTOM_WIDE)
		b.anchor_bottom = b.anchor_top
		b.offset_top = 0
		b.offset_bottom = 0
		bars.append(b)
	touch = TouchControls.new()
	touch.game = g
	touch.controls = g.controls
	root.add_child(touch)
	touch.visible = GS.is_mobile or DisplayServer.is_touchscreen_available()
	# objective strip (top-left)
	obj_box = PanelContainer.new()
	obj_box.add_theme_stylebox_override("panel", UITheme.chip_box(UITheme.CHIP, 12))
	obj_box.position = Vector2(m.x, m.y)
	obj_box.custom_minimum_size = Vector2(300, 0)
	obj_box.mouse_filter = Control.MOUSE_FILTER_IGNORE
	root.add_child(obj_box)
	var ov := VBoxContainer.new()
	ov.add_theme_constant_override("separation", 2)
	obj_box.add_child(ov)
	obj_chip = UITheme.label("", 18, UITheme.MARIGOLD, UITheme.bold)
	obj_text = UITheme.label("", 24, UITheme.PAPER, UITheme.bold)
	obj_text.autowrap_mode = TextServer.AUTOWRAP_WORD_SMART
	obj_text.custom_minimum_size = Vector2(420, 0)
	obj_extra = UITheme.label("", 20, Color("e8d9b5"))
	ov.add_child(obj_chip)
	ov.add_child(obj_text)
	ov.add_child(obj_extra)
	# gps strip (top-centre)
	gps_box = PanelContainer.new()
	gps_box.add_theme_stylebox_override("panel", UITheme.chip_box(UITheme.CHIP, 8))
	gps_box.set_anchors_and_offsets_preset(Control.PRESET_CENTER_TOP)
	gps_box.position.y = m.y
	gps_box.mouse_filter = Control.MOUSE_FILTER_IGNORE
	root.add_child(gps_box)
	var gh := HBoxContainer.new()
	gh.add_theme_constant_override("separation", 10)
	gps_box.add_child(gh)
	gps_arrow = Control.new()
	gps_arrow.custom_minimum_size = Vector2(40, 40)
	gps_arrow.draw.connect(func() -> void:
		MapArt.arrow(gps_arrow, Vector2(20, 20), Vector2(0, -1).rotated(gps_angle), 14.0, UITheme.MARIGOLD))
	gh.add_child(gps_arrow)
	gps_label = UITheme.label("", 22, UITheme.PAPER, UITheme.bold)
	gh.add_child(gps_label)
	gps_box.visible = false
	# minimap + meters (top-right)
	var right := VBoxContainer.new()
	right.set_anchors_and_offsets_preset(Control.PRESET_TOP_RIGHT)
	right.grow_horizontal = Control.GROW_DIRECTION_BEGIN
	right.position = Vector2(-m.z, m.y)
	right.alignment = BoxContainer.ALIGNMENT_END
	right.mouse_filter = Control.MOUSE_FILTER_IGNORE
	right.add_theme_constant_override("separation", 6)
	root.add_child(right)
	var top_row := HBoxContainer.new()
	top_row.alignment = BoxContainer.ALIGNMENT_END
	top_row.mouse_filter = Control.MOUSE_FILTER_IGNORE
	right.add_child(top_row)
	icons = VBoxContainer.new()
	icons.add_theme_constant_override("separation", 8)
	top_row.add_child(icons)
	icons.add_child(_icon_btn("pause", func() -> void: game.open_pause()))
	icons.add_child(_icon_btn("memes", func() -> void: game.open_memes()))
	icons.add_child(_icon_btn("switch", func() -> void: game.open_switch()))
	minimap = MiniMap.new()
	minimap.game = g
	minimap.tapped.connect(func() -> void: game.open_map())
	top_row.add_child(minimap)
	money = UITheme.label("", 22, UITheme.PAPER, UITheme.bold)
	var money_box := PanelContainer.new()
	money_box.add_theme_stylebox_override("panel", UITheme.chip_box(UITheme.CHIP, 6))
	money_box.add_child(money)
	money_box.size_flags_horizontal = Control.SIZE_SHRINK_END
	right.add_child(money_box)
	meters_box = HBoxContainer.new()
	meters_box.alignment = BoxContainer.ALIGNMENT_END
	meters_box.add_theme_constant_override("separation", 6)
	right.add_child(meters_box)
	heat_box = Control.new()
	heat_box.custom_minimum_size = Vector2(150, 26)
	heat_box.size_flags_horizontal = Control.SIZE_SHRINK_END
	heat_box.draw.connect(_draw_heat)
	right.add_child(heat_box)
	# prompt (bottom-centre)
	prompt_box = PanelContainer.new()
	prompt_box.add_theme_stylebox_override("panel", UITheme.chip_box(Color(UITheme.INK, 0.85), 10))
	prompt_box.set_anchors_and_offsets_preset(Control.PRESET_CENTER_BOTTOM)
	prompt_box.position.y = -m.w - 150
	prompt_box.mouse_filter = Control.MOUSE_FILTER_IGNORE
	prompt_label = UITheme.label("", 24, UITheme.PAPER, UITheme.bold)
	prompt_box.add_child(prompt_label)
	prompt_box.visible = false
	root.add_child(prompt_box)
	# toasts
	toast_box = VBoxContainer.new()
	toast_box.set_anchors_and_offsets_preset(Control.PRESET_CENTER_TOP)
	toast_box.position.y = m.y + 64
	toast_box.mouse_filter = Control.MOUSE_FILTER_IGNORE
	toast_box.add_theme_constant_override("separation", 6)
	root.add_child(toast_box)
	# village banner
	banner = VBoxContainer.new()
	banner.set_anchors_and_offsets_preset(Control.PRESET_CENTER)
	banner.mouse_filter = Control.MOUSE_FILTER_IGNORE
	banner.modulate.a = 0.0
	root.add_child(banner)
	fps = UITheme.label("", 16, UITheme.PAPER)
	fps.position = Vector2(m.x, root.get_viewport().get_visible_rect().size.y - 30)
	root.add_child(fps)
	GS.changed.connect(update_meters)
	update_meters()


func _icon_btn(kind: String, cb: Callable) -> Button:
	var b := Button.new()
	b.custom_minimum_size = Vector2(64, 64)
	b.focus_mode = Control.FOCUS_NONE
	b.tooltip_text = {"pause": GS.tt("বিরতি", "Pause"), "memes": GS.tt("মিম সাউন্ডবোর্ড", "Meme soundboard"), "switch": GS.tt("চরিত্র বদল", "Switch character")}[kind]
	for st: String in ["normal", "hover", "pressed"]:
		var sb := UITheme.chip_box(Color(UITheme.INK, 0.78 if st != "pressed" else 0.95), 4)
		sb.set_corner_radius_all(32)
		b.add_theme_stylebox_override(st, sb)
	b.pressed.connect(func() -> void:
		Audio.sfx("click", 0.5)
		cb.call())
	b.draw.connect(func() -> void: _draw_icon(b, kind))
	return b


func _draw_icon(b: Control, kind: String) -> void:
	var c := b.size * 0.5
	var col := UITheme.PAPER
	match kind:
		"pause":
			b.draw_rect(Rect2(c + Vector2(-10, -12), Vector2(7, 24)), col)
			b.draw_rect(Rect2(c + Vector2(3, -12), Vector2(7, 24)), col)
		"memes":
			b.draw_colored_polygon(PackedVector2Array([c + Vector2(-13, -5), c + Vector2(-5, -5), c + Vector2(6, -14), c + Vector2(6, 14), c + Vector2(-5, 5), c + Vector2(-13, 5)]), col)
			b.draw_arc(c + Vector2(6, 0), 9, -0.9, 0.9, 10, col, 3.0)
			b.draw_arc(c + Vector2(6, 0), 15, -0.8, 0.8, 10, col, 3.0)
		"switch":
			b.draw_circle(c + Vector2(-7, -6), 6, col)
			b.draw_circle(c + Vector2(8, -6), 6, UITheme.MARIGOLD)
			b.draw_rect(Rect2(c + Vector2(-14, 3), Vector2(14, 10)), col)
			b.draw_rect(Rect2(c + Vector2(1, 3), Vector2(14, 10)), UITheme.MARIGOLD)


func update_meters() -> void:
	var m: Dictionary = GS.s.meters
	money.text = GS.taka(m.taka)
	for c in meters_box.get_children():
		c.queue_free()
	for k in [["astha", "আস্থা", "Trust", UITheme.GREEN.lightened(0.2)], ["sotota", "সততা", "Honesty", Color("7fb3d5")], ["bhoy", "ভয়", "Fear", UITheme.RED.lightened(0.15)]]:
		var chip := PanelContainer.new()
		chip.add_theme_stylebox_override("panel", UITheme.chip_box(UITheme.CHIP, 5))
		var h := HBoxContainer.new()
		h.add_theme_constant_override("separation", 6)
		var bar := Control.new()
		bar.custom_minimum_size = Vector2(6, 22)
		var val: float = m[k[0]]
		var colr: Color = k[3]
		bar.draw.connect(func() -> void:
			bar.draw_rect(Rect2(0, 0, 6, 22), Color(1, 1, 1, 0.18))
			bar.draw_rect(Rect2(0, 22 - 22 * val / 100.0, 6, 22 * val / 100.0), colr))
		h.add_child(bar)
		h.add_child(UITheme.label("%s %s" % [GS.tt(k[1], k[2]), GS.num(val)], 18, UITheme.PAPER, UITheme.bold))
		chip.add_child(h)
		meters_box.add_child(chip)
	heat_box.queue_redraw()


func _draw_heat() -> void:
	var heat: int = GS.s.heat
	if heat <= 0:
		return
	for i in 5:
		var p := Vector2(heat_box.size.x - 14 - i * 28, 13)
		var on := i < heat
		var col := (UITheme.RED if i % 2 == 0 else Color("3b6fd1")) if on else Color(1, 1, 1, 0.15)
		heat_box.draw_circle(p, 11, UITheme.INK)
		heat_box.draw_colored_polygon(PackedVector2Array([p + Vector2(-8, 6), p + Vector2(8, 6), p + Vector2(6, -4), p + Vector2(0, -8), p + Vector2(-6, -4)]), col)


func set_objective(chapter: int, text: String, extra := "") -> void:
	obj_box.visible = text != ""
	obj_chip.text = GS.tt("অধ্যায় %s", "Chapter %s") % GS.digits(str(chapter)) if chapter > 0 else GS.tt("মুক্ত ঘোরাঘুরি", "Free roam")
	obj_text.text = text
	obj_extra.text = extra
	obj_extra.visible = extra != ""


func set_extra(extra: String) -> void:
	obj_extra.text = extra
	obj_extra.visible = extra != ""


func set_gps(text: String, angle: float) -> void:
	gps_box.visible = text != ""
	gps_label.text = text
	gps_angle = angle
	gps_arrow.queue_redraw()
	gps_box.position.x = (root.size.x - gps_box.size.x) * 0.5


func prompt(text: String, key := "E") -> void:
	var touch_on := touch.visible
	touch.act_label = text
	prompt_box.visible = text != "" and not touch_on
	prompt_label.text = ("%s  ·  %s" % [key, text]) if key != "" else text
	prompt_box.position.x = (root.size.x - prompt_box.size.x) * 0.5


func ride_prompt(text: String) -> void:
	touch.ride_label = text
	if text != "" and not touch.visible:
		prompt(text, "F")


func toast(text: String, secs := 3.2) -> void:
	var p := PanelContainer.new()
	p.add_theme_stylebox_override("panel", UITheme.chip_box(Color(UITheme.INK, 0.88), 10))
	var l := UITheme.label(text, 22, UITheme.PAPER, UITheme.bold)
	l.autowrap_mode = TextServer.AUTOWRAP_WORD_SMART
	l.custom_minimum_size = Vector2(min(640.0, 18.0 * text.length() + 40.0), 0)
	l.horizontal_alignment = HORIZONTAL_ALIGNMENT_CENTER
	p.add_child(l)
	toast_box.add_child(p)
	while toast_box.get_child_count() > 3:
		toast_box.get_child(0).free()
	toast_box.position.x = (root.size.x - toast_box.size.x) * 0.5
	var tw := p.create_tween()
	p.modulate.a = 0.0
	tw.tween_property(p, "modulate:a", 1.0, 0.18)
	tw.tween_interval(secs)
	tw.tween_property(p, "modulate:a", 0.0, 0.35)
	tw.tween_callback(p.queue_free)


func village_banner(v: Dictionary) -> void:
	for c in banner.get_children():
		c.queue_free()
	var title := UITheme.poster_title(GS.t(v), 84, UITheme.PAPER, UITheme.RED)
	banner.add_child(title)
	var sub := UITheme.label(GS.tt("%s নং ওয়ার্ড · %s", "Ward %s · %s") % [GS.digits(str(int(v.ward))), GS.t(DB.map.union)], 24, UITheme.PAPER, UITheme.bold)
	sub.add_theme_constant_override("outline_size", 6)
	sub.add_theme_color_override("font_outline_color", UITheme.INK)
	sub.horizontal_alignment = HORIZONTAL_ALIGNMENT_CENTER
	banner.add_child(sub)
	await get_tree().process_frame
	banner.position = Vector2((root.size.x - banner.size.x) * 0.5, root.size.y * 0.24)
	if _banner_tw:
		_banner_tw.kill()
	_banner_tw = create_tween()
	banner.modulate.a = 0.0
	_banner_tw.tween_property(banner, "modulate:a", 1.0, 0.35)
	_banner_tw.tween_interval(2.6)
	_banner_tw.tween_property(banner, "modulate:a", 0.0, 0.6)


func letterbox(on: bool) -> void:
	var h := root.size.y * 0.11 if on else 0.0
	var t0 := create_tween().set_parallel()
	t0.tween_property(bars[0], "offset_bottom", h, 0.45).set_trans(Tween.TRANS_CUBIC)
	t0.tween_property(bars[1], "offset_top", -h, 0.45).set_trans(Tween.TRANS_CUBIC)
	obj_box.visible = not on and obj_text.text != ""
	touch.visible = not on and (GS.is_mobile or DisplayServer.is_touchscreen_available())
	minimap.get_parent().get_parent().visible = not on


func _process(_d: float) -> void:
	if GS.settings.show_fps:
		fps.text = "%d fps" % Engine.get_frames_per_second()
	fps.visible = GS.settings.show_fps
