class_name DialogueBox
extends Control
## Cinematic subtitles: speaker chip, typewriter text synced to the voice clip, tap to
## skip, and numbered choice buttons (1 2 3 on keyboard).

signal advanced
signal chose(i: int)

const NAMES := {
	"rahim": ["রহিম", "Rahim"], "sumon": ["সুমন", "Sumon"], "mitu": ["মিতু", "Mitu"], "kalu": ["কালু ভাই", "Kalu Bhai"],
	"oc": ["ওসি সাহেব", "OC Saheb"], "murobbi": ["মুরুব্বি চাচা", "Murobbi Chacha"], "nani": ["নানি", "Nani"],
	"krishok": ["কৃষক", "Farmer"], "jele": ["জেলে", "Fisherman"], "contractor": ["ঠিকাদার", "Contractor"],
	"dudok": ["দুদক কর্মকর্তা", "ACC officer"], "bolta": ["বল্টা", "Bolta"], "hashem": ["হাশেম মামা", "Hashem Mama"],
	"villager": ["গ্রামবাসী", "Villager"], "presiding": ["প্রিসাইডিং অফিসার", "Presiding officer"], "narrator": ["", ""],
	"teacher": ["মাস্টার সাহেব", "Teacher"], "kerani": ["কেরানি", "Clerk"], "boy": ["পোলাপান", "Kid"], "elder": ["মুরুব্বি", "Elder"],
	"dokandar": ["দোকানদার", "Shopkeeper"], "woman": ["খালা", "Auntie"],
}
const COLORS := {
	"rahim": Color("c3342b"), "sumon": Color("2e6b3c"), "mitu": Color("c2416f"), "kalu": Color("4a2c5a"),
	"oc": Color("2b3a55"), "murobbi": Color("8a6a2c"), "dudok": Color("14213d"),
}

var panel: PanelContainer
var name_chip: PanelContainer
var name_label: Label
var text_label: Label
var choices_box: VBoxContainer
var _skip := false
var _full := ""


func _ready() -> void:
	set_anchors_and_offsets_preset(Control.PRESET_FULL_RECT)
	mouse_filter = Control.MOUSE_FILTER_IGNORE
	var m := UITheme.safe_margins(get_viewport())
	panel = UITheme.panel(UITheme.PAPER, true)
	panel.set_anchors_and_offsets_preset(Control.PRESET_CENTER_BOTTOM)
	panel.custom_minimum_size = Vector2(minf(980.0, get_viewport().get_visible_rect().size.x - m.x - m.z - 40), 0)
	panel.grow_vertical = Control.GROW_DIRECTION_BEGIN
	panel.grow_horizontal = Control.GROW_DIRECTION_BOTH
	panel.position.y = -m.w - 22
	panel.mouse_filter = Control.MOUSE_FILTER_STOP
	panel.gui_input.connect(_tap)
	add_child(panel)
	var v := VBoxContainer.new()
	v.add_theme_constant_override("separation", 8)
	panel.add_child(v)
	name_chip = PanelContainer.new()
	name_chip.size_flags_horizontal = Control.SIZE_SHRINK_BEGIN
	name_label = UITheme.label("", 22, UITheme.PAPER, UITheme.bold)
	name_chip.add_child(name_label)
	v.add_child(name_chip)
	text_label = UITheme.label("", 28, UITheme.INK, UITheme.font)
	text_label.autowrap_mode = TextServer.AUTOWRAP_WORD_SMART
	text_label.custom_minimum_size = Vector2(panel.custom_minimum_size.x - 50, 76)
	v.add_child(text_label)
	choices_box = VBoxContainer.new()
	choices_box.add_theme_constant_override("separation", 10)
	v.add_child(choices_box)
	visible = false


func _tap(e: InputEvent) -> void:
	if (e is InputEventMouseButton and e.pressed and e.button_index == MOUSE_BUTTON_LEFT) or (e is InputEventScreenTouch and e.pressed):
		_skip = true
		accept_event()


func _unhandled_input(e: InputEvent) -> void:
	if not visible:
		return
	if e.is_action_pressed("skip") or e.is_action_pressed("interact") or e.is_action_pressed("jump"):
		_skip = true
		get_viewport().set_input_as_handled()
	for i in 3:
		if e.is_action_pressed("choice_%d" % (i + 1)) and i < choices_box.get_child_count():
			chose.emit(i)
			get_viewport().set_input_as_handled()


## Shows one line; returns when the voice and text are done or the player taps.
func say(speaker: String, text: String, voice_id := "") -> void:
	visible = true
	choices_box.visible = false
	var nm: Array = NAMES.get(speaker, ["", ""])
	var display_name := GS.tt(nm[0], nm[1])
	name_chip.visible = display_name != ""
	name_label.text = display_name
	var chip := UITheme.chip_box(COLORS.get(speaker, UITheme.INK), 6)
	name_chip.add_theme_stylebox_override("panel", chip)
	text_label.add_theme_font_override("font", UITheme.font if speaker != "narrator" else UITheme.bold)
	text_label.add_theme_color_override("font_color", UITheme.INK if speaker != "narrator" else UITheme.GREEN)
	_full = text
	text_label.text = text
	text_label.visible_ratio = 0.0
	_skip = false
	if GS.auto:
		await get_tree().process_frame
		return
	var dur := Audio.voice(voice_id) if voice_id != "" else 0.0
	var reveal := maxf(0.6, minf(dur * 0.85, text.length() / 38.0)) if dur > 0.0 else text.length() / 40.0
	var hold := dur + 0.45 if dur > 0.0 else 1.1 + text.length() / 16.0
	var t := 0.0
	while t < hold:
		await get_tree().process_frame
		t += get_process_delta_time()
		text_label.visible_ratio = minf(1.0, t / maxf(reveal, 0.01))
		if _skip:
			if text_label.visible_ratio < 1.0:
				text_label.visible_ratio = 1.0
				_skip = false
				t = maxf(t, reveal)
				hold = minf(hold, t + 0.8)
			else:
				break
	Audio.stop_voice()
	text_label.visible_ratio = 1.0


func ask(options: Array) -> int:
	if GS.auto:
		await get_tree().process_frame
		return 0
	visible = true
	choices_box.visible = true
	for c in choices_box.get_children():
		c.queue_free()
	var picked := [-1]
	for i in options.size():
		var idx := i
		var b := UITheme.button("%s.  %s" % [GS.digits(str(i + 1)), options[i]], func() -> void: chose.emit(idx), UITheme.PAPER if i > 0 else UITheme.MARIGOLD, 24)
		b.alignment = HORIZONTAL_ALIGNMENT_LEFT
		b.autowrap_mode = TextServer.AUTOWRAP_WORD_SMART
		b.custom_minimum_size = Vector2(0, 64)
		choices_box.add_child(b)
	(choices_box.get_child(0) as Button).grab_focus.call_deferred()
	var i: int = await chose
	picked[0] = i
	choices_box.visible = false
	return picked[0]


func close() -> void:
	visible = false
	Audio.stop_voice()
