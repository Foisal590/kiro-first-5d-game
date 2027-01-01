class_name TouchControls
extends Control
## Landscape phone controls: floating joystick on the left, camera drag on the right and a
## thumb-arc of action buttons. Multi-touch aware; every press writes into Controls.

var game: Node
var controls: Controls
var act_label := ""
var ride_label := ""
var in_vehicle := false
var _stick_id := -1
var _stick_origin := Vector2.ZERO
var _stick_pos := Vector2.ZERO
var _look_id := -1
var _look_last := Vector2.ZERO
var _btn_touch: Dictionary = {}
var _buttons: Array[Dictionary] = []
const STICK_R := 96.0


func _ready() -> void:
	set_anchors_and_offsets_preset(Control.PRESET_FULL_RECT)
	mouse_filter = Control.MOUSE_FILTER_IGNORE
	resized.connect(_layout)
	_layout()


func _layout() -> void:
	var m := UITheme.safe_margins(get_viewport())
	var W := size.x - m.z
	var H := size.y - m.w
	_buttons = [
		{"id": "sprint", "p": Vector2(W - 104, H - 104), "r": 66.0, "bn": "দৌড়", "en": "Run", "hold": true},
		{"id": "punch", "p": Vector2(W - 262, H - 86), "r": 54.0, "bn": "ঘুষি", "en": "Punch"},
		{"id": "jump", "p": Vector2(W - 96, H - 272), "r": 48.0, "bn": "লাফ", "en": "Jump"},
		{"id": "push", "p": Vector2(W - 242, H - 236), "r": 42.0, "bn": "ধাক্কা", "en": "Push"},
		{"id": "interact", "p": Vector2(W - 410, H - 104), "r": 58.0, "bn": "", "en": "", "accent": true},
		{"id": "ride", "p": Vector2(W - 392, H - 262), "r": 46.0, "bn": "", "en": ""},
	]


func _button_visible(b: Dictionary) -> bool:
	match b.id:
		"interact":
			return act_label != ""
		"ride":
			return ride_label != ""
		"jump":
			return not in_vehicle
	return true


func _label(b: Dictionary) -> String:
	match b.id:
		"interact":
			return act_label
		"ride":
			return ride_label
		"sprint":
			return GS.tt("জোরে", "Boost") if in_vehicle else GS.tt(b.bn, b.en)
		"push":
			return GS.tt("হর্ন", "Horn") if in_vehicle else GS.tt(b.bn, b.en)
	return GS.tt(b.bn, b.en)


func _hit(p: Vector2) -> Dictionary:
	for b in _buttons:
		if _button_visible(b) and p.distance_to(b.p) <= b.r + 14.0:
			return b
	return {}


func _input(e: InputEvent) -> void:
	if not is_visible_in_tree() or controls == null:
		return
	if e is InputEventScreenTouch:
		var p: Vector2 = get_global_transform_with_canvas().affine_inverse() * e.position
		if e.pressed:
			var b := _hit(p)
			if not b.is_empty():
				var id: String = b.id
				if in_vehicle and id == "push":
					id = "horn"
				_btn_touch[e.index] = id
				controls.held[id] = true
				controls.tap(id)
				if GS.settings.vibration and GS.is_mobile:
					Input.vibrate_handheld(12)
				get_viewport().set_input_as_handled()
			elif p.x < size.x * 0.42 and p.y > size.y * 0.3 and _stick_id < 0:
				_stick_id = e.index
				_stick_origin = p
				_stick_pos = p
				get_viewport().set_input_as_handled()
			elif p.x >= size.x * 0.42 and _look_id < 0 and p.y > 150:
				_look_id = e.index
				_look_last = p
		else:
			if _btn_touch.has(e.index):
				controls.held[_btn_touch[e.index]] = false
				_btn_touch.erase(e.index)
			if e.index == _stick_id:
				_stick_id = -1
				controls.touch_move = Vector2.ZERO
			if e.index == _look_id:
				_look_id = -1
		queue_redraw()
	elif e is InputEventScreenDrag:
		var p: Vector2 = get_global_transform_with_canvas().affine_inverse() * e.position
		if e.index == _stick_id:
			_stick_pos = p
			var d := (p - _stick_origin)
			if d.length() > STICK_R:
				_stick_origin = p - d.normalized() * STICK_R
				d = p - _stick_origin
			controls.touch_move = Vector2(d.x, -d.y) / STICK_R
			get_viewport().set_input_as_handled()
			queue_redraw()
		elif e.index == _look_id:
			game.rig.look((p - _look_last) * 1.5)
			_look_last = p


func _draw() -> void:
	var f := UITheme.bold
	if _stick_id >= 0:
		draw_circle(_stick_origin, STICK_R + 6, Color(UITheme.INK, 0.35))
		draw_arc(_stick_origin, STICK_R, 0, TAU, 48, Color(UITheme.PAPER, 0.8), 3.0, true)
		var k := _stick_origin + (_stick_pos - _stick_origin).limit_length(STICK_R)
		draw_circle(k, 44, Color(UITheme.INK, 0.6))
		draw_circle(k, 40, Color(UITheme.PAPER, 0.92))
	else:
		var hint := Vector2(size.x * 0.14, size.y - 150)
		draw_arc(hint, STICK_R * 0.8, 0, TAU, 48, Color(UITheme.PAPER, 0.35), 3.0, true)
		draw_circle(hint, 30, Color(UITheme.PAPER, 0.25))
	for b in _buttons:
		if not _button_visible(b):
			continue
		var down := false
		for id in _btn_touch.values():
			if id == b.id or (id == "horn" and b.id == "push"):
				down = true
		var r: float = b.r * (0.94 if down else 1.0)
		var accent: bool = b.get("accent", false)
		var face := UITheme.MARIGOLD if accent else Color(UITheme.INK, 0.72)
		var txt := UITheme.INK if accent else UITheme.PAPER
		draw_circle(b.p + Vector2(4, 5), r, Color(UITheme.INK, 0.55))
		draw_circle(b.p, r, face)
		draw_arc(b.p, r - 2, 0, TAU, 48, UITheme.MARIGOLD if down else Color(UITheme.PAPER, 0.85), 3.0, true)
		var label := _label(b)
		var fs := 24 if r > 50 else 20
		var w := f.get_string_size(label, HORIZONTAL_ALIGNMENT_CENTER, -1, fs).x
		if w > r * 1.8:
			fs = int(fs * r * 1.8 / w)
			w = f.get_string_size(label, HORIZONTAL_ALIGNMENT_CENTER, -1, fs).x
		draw_string(f, b.p + Vector2(-w * 0.5, fs * 0.36), label, HORIZONTAL_ALIGNMENT_LEFT, -1, fs, txt)


func _process(_d: float) -> void:
	if is_visible_in_tree():
		queue_redraw()
