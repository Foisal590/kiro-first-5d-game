class_name UITheme
extends RefCounted
## Election-poster UI language (see DESIGN.md): ink outlines, paper fills and a hard offset
## "misprint" shadow. Poster red and paddy green are the core colours, marigold is the
## single accent (focus, selection, GPS route, mission marker).

const INK := Color("1b1511")
const PAPER := Color("f2e4c4")
const RED := Color("c3342b")
const GREEN := Color("2e6b3c")
const MARIGOLD := Color("f2b134")
const CHIP := Color(0.105, 0.082, 0.067, 0.8)

static var theme: Theme
static var font: Font
static var bold: Font
static var poster: Font


static func build() -> Theme:
	if theme:
		return theme
	font = load("res://assets/fonts/HindSiliguri-Medium.ttf")
	bold = load("res://assets/fonts/HindSiliguri-Bold.ttf")
	poster = load("res://assets/fonts/Galada-Regular.ttf")
	theme = Theme.new()
	theme.default_font = font
	theme.default_font_size = 26
	for state: String in ["normal", "hover", "pressed", "disabled", "focus"]:
		theme.set_stylebox(state, "Button", button_box(state, PAPER))
	theme.set_color("font_color", "Button", INK)
	theme.set_color("font_hover_color", "Button", INK)
	theme.set_color("font_pressed_color", "Button", INK)
	theme.set_color("font_focus_color", "Button", INK)
	theme.set_color("font_disabled_color", "Button", Color(INK, 0.45))
	theme.set_font("font", "Button", bold)
	theme.set_font_size("font_size", "Button", 28)
	theme.set_stylebox("panel", "PanelContainer", panel_box())
	theme.set_stylebox("panel", "Panel", panel_box())
	theme.set_color("font_color", "Label", INK)
	var grab := StyleBoxFlat.new()
	grab.bg_color = RED
	grab.set_corner_radius_all(4)
	theme.set_stylebox("slider", "HSlider", _flat(Color(INK, 0.25), 4, 0, INK, 6))
	theme.set_stylebox("grabber_area", "HSlider", _flat(RED, 4, 0, INK, 6))
	theme.set_stylebox("grabber_area_highlight", "HSlider", _flat(RED, 4, 0, INK, 6))
	var knob := _circle_tex(34, RED, INK)
	theme.set_icon("grabber", "HSlider", knob)
	theme.set_icon("grabber_highlight", "HSlider", knob)
	theme.set_stylebox("focus", "HSlider", focus_box())
	theme.set_stylebox("scroll", "VScrollBar", _flat(Color(INK, 0.12), 4, 0, INK, 4))
	theme.set_stylebox("grabber", "VScrollBar", _flat(Color(INK, 0.55), 4, 0, INK, 4))
	return theme


static func _flat(bg: Color, radius: int, border: int, border_col: Color, margin: int) -> StyleBoxFlat:
	var s := StyleBoxFlat.new()
	s.bg_color = bg
	s.set_corner_radius_all(radius)
	s.set_border_width_all(border)
	s.border_color = border_col
	s.set_content_margin_all(margin)
	return s


static func button_box(state: String, face: Color) -> StyleBox:
	if state == "focus":
		return focus_box()
	var s := StyleBoxFlat.new()
	s.bg_color = face.lightened(0.06) if state == "hover" else (face.darkened(0.08) if state == "pressed" else face)
	if state == "disabled":
		s.bg_color = Color(face, 0.55)
	s.set_corner_radius_all(6)
	s.set_border_width_all(3)
	s.border_color = INK
	s.shadow_color = INK
	s.shadow_size = 1
	s.shadow_offset = Vector2(2, 2) if state == "pressed" else Vector2(6, 6)
	s.content_margin_left = 26
	s.content_margin_right = 26
	s.content_margin_top = 12 + (4 if state == "pressed" else 0)
	s.content_margin_bottom = 14 - (4 if state == "pressed" else 0)
	return s


static func focus_box() -> StyleBoxFlat:
	var f := StyleBoxFlat.new()
	f.draw_center = false
	f.set_border_width_all(4)
	f.border_color = MARIGOLD
	f.set_corner_radius_all(9)
	f.set_expand_margin_all(6)
	return f


static func panel_box(bg: Color = PAPER, shadow := true) -> StyleBoxFlat:
	var s := _flat(bg, 8, 3, INK, 22)
	if shadow:
		s.shadow_color = INK
		s.shadow_size = 1
		s.shadow_offset = Vector2(8, 8)
	return s


static func chip_box(bg: Color = CHIP, margin := 10) -> StyleBoxFlat:
	var s := _flat(bg, 6, 0, INK, margin)
	s.content_margin_left = margin + 4
	s.content_margin_right = margin + 4
	return s


static func _circle_tex(size: int, fill: Color, ring: Color) -> ImageTexture:
	var img := Image.create(size, size, false, Image.FORMAT_RGBA8)
	var c := Vector2(size, size) * 0.5
	for y in size:
		for x in size:
			var d := Vector2(x + 0.5, y + 0.5).distance_to(c)
			var col := Color(0, 0, 0, 0)
			if d < size * 0.5 - 0.5:
				col = ring if d > size * 0.5 - 4.5 else fill
			elif d < size * 0.5 + 0.5:
				col = Color(ring, size * 0.5 + 0.5 - d)
			img.set_pixel(x, y, col)
	return ImageTexture.create_from_image(img)


static func label(text: String, size := 26, col: Color = INK, f: Font = null) -> Label:
	var l := Label.new()
	l.text = text
	l.add_theme_font_size_override("font_size", size)
	l.add_theme_color_override("font_color", col)
	if f:
		l.add_theme_font_override("font", f)
	return l


## Poster button: face colour, press animation (scale) and a real callback.
static func button(text: String, cb: Callable, face: Color = PAPER, size := 28, min_w := 0) -> Button:
	var b := Button.new()
	b.text = text
	b.focus_mode = Control.FOCUS_ALL
	b.add_theme_font_size_override("font_size", size)
	if face != PAPER:
		for state: String in ["normal", "hover", "pressed", "disabled"]:
			b.add_theme_stylebox_override(state, button_box(state, face))
		var fc := PAPER if face.get_luminance() < 0.5 else INK
		for k: String in ["font_color", "font_hover_color", "font_pressed_color", "font_focus_color"]:
			b.add_theme_color_override(k, fc)
	b.custom_minimum_size = Vector2(min_w, 72)
	b.mouse_default_cursor_shape = Control.CURSOR_POINTING_HAND
	b.pressed.connect(func() -> void:
		Audio.sfx("click", 0.6, 0.04)
		cb.call())
	b.button_down.connect(func() -> void:
		b.pivot_offset = b.size * 0.5
		b.create_tween().tween_property(b, "scale", Vector2(0.97, 0.97), 0.06))
	b.button_up.connect(func() -> void:
		b.create_tween().tween_property(b, "scale", Vector2.ONE, 0.09))
	return b


static func panel(bg: Color = PAPER, shadow := true) -> PanelContainer:
	var p := PanelContainer.new()
	p.add_theme_stylebox_override("panel", panel_box(bg, shadow))
	return p


## Title text with a hard offset shadow plate, the poster misprint look.
static func poster_title(text: String, size: int, col: Color = RED, shadow: Color = INK) -> Control:
	var box := Control.new()
	var back := label(text, size, shadow, poster)
	var front := label(text, size, col, poster)
	front.add_theme_constant_override("outline_size", maxi(4, size / 14))
	front.add_theme_color_override("font_outline_color", INK)
	back.add_theme_constant_override("outline_size", maxi(4, size / 14))
	back.add_theme_color_override("font_outline_color", shadow)
	back.position = Vector2(size * 0.06, size * 0.06)
	box.add_child(back)
	box.add_child(front)
	var w := poster.get_string_size(text, HORIZONTAL_ALIGNMENT_LEFT, -1, size).x
	box.custom_minimum_size = Vector2(w + size * 0.2, size * 1.42)
	return box


## Safe-area margins in canvas pixels (notches, rounded corners).
static func safe_margins(vp: Viewport) -> Vector4:
	var win := DisplayServer.window_get_size()
	var safe := DisplayServer.get_display_safe_area()
	if win.x <= 0 or safe.size.x <= 0:
		return Vector4(24, 16, 24, 16)
	var scale := vp.get_visible_rect().size.x / float(win.x)
	var l := maxf(24.0, safe.position.x * scale)
	var t := maxf(16.0, safe.position.y * scale)
	var r := maxf(24.0, (win.x - safe.end.x) * scale)
	var b := maxf(16.0, (win.y - safe.end.y) * scale)
	return Vector4(l, t, r, b)
