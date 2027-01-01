class_name Menus
extends CanvasLayer
## Title (poster over the live village with the chairman in frame), loading screen with
## a village picture and tips, pause, settings, chapter select, chapter cards, notes,
## ending card, meme soundboard and character switch.

signal picked(action: String)

const TIPS := [
	["রহিমের বাড়ি ইসলামপুরে, ৯ নং ওয়ার্ডে। ম্যাপে যেকোনো গ্রাম বেছে নিয়ে হলুদ রাস্তা ধরে চলুন।", "Rahim lives in Islampur, Ward 9. Pick any village on the map and follow the yellow route."],
	["প্রতি গ্রামে মুরুব্বির সাথে কোলাকুলি, কৃষকের সাথে হাত মেলানো আর বাচ্চাদের চকলেট দিলে আস্থা বাড়ে।", "In every village, embrace the elder, shake the farmer's hand and give the children chocolate to earn trust."],
	["দৌড়ালে দম কমে, মিনিম্যাপের চারপাশের সবুজ রিং দেখুন। দম শেষ হলে হাঁপাতে হবে।", "Running uses stamina, watch the green ring around the minimap. Run out and you get winded."],
	["বর্ষায় কাঁচা রাস্তা কাদা হয়ে যায়। জোরে দৌড়ে মোড় নিলে পিছলে পড়বেন।", "In the monsoon dirt roads turn to mud. Sprint into a sharp turn and you will slip."],
	["নদী বা পুকুরে গভীর পানিতে নামলে রহিম সাঁতার কাটে। ঘাট থেকে নৌকায় ওঠা যায়।", "Rahim swims in deep water. Boats board from the ghat."],
	["রিকশা, সিএনজি, সাইকেল, মোটরসাইকেল, ঠেলাগাড়ি, গরুর গাড়ি, সবকিছুতে ওঠা যায়।", "Rickshaws, CNGs, cycles, motorbikes, push carts and bullock carts can all be ridden."],
	["নিরীহ মানুষকে মারলে পুলিশ পিছু নেয়। ধরা পড়লে নাচোল থানায় জামিন।", "Hit innocent people and the police chase you. Get caught and it is bail at Nachole thana."],
	["ঘুষ নিলে বাজেটের হিসাবে গন্ধ থাকে। শেষ বিচারে দুদক সব দেখে।", "Take a bribe and the ledger smells. The ACC checks everything in the end."],
]

var root: Control
var loading: Control
var _load_bar: Control
var _load_p := 0.0
var _tip: Label
var _tip_i := 0
var _modal: Control
var game: Node
var _stack: Array[Control] = []


func setup(g: Node) -> void:
	game = g
	layer = 20
	process_mode = Node.PROCESS_MODE_ALWAYS
	root = Control.new()
	root.set_anchors_and_offsets_preset(Control.PRESET_FULL_RECT)
	root.mouse_filter = Control.MOUSE_FILTER_IGNORE
	root.theme = UITheme.build()
	add_child(root)


## Escape / Android back closes the top dialog (the pause card also resumes the game).
func _unhandled_input(e: InputEvent) -> void:
	if _stack.is_empty() or not (e.is_action_pressed("pause") or e.is_action_pressed("ui_cancel")):
		return
	var top: Control = _stack.back()
	get_viewport().set_input_as_handled()
	if top.has_meta("on_cancel"):
		(top.get_meta("on_cancel") as Callable).call()
	else:
		top.queue_free()


func clear() -> void:
	if _modal:
		_modal.queue_free()
		_modal = null


# ---------------------------------------------------------------- loading

func show_loading() -> void:
	loading = Control.new()
	loading.set_anchors_and_offsets_preset(Control.PRESET_FULL_RECT)
	root.add_child(loading)
	var bg := ColorRect.new()
	bg.color = UITheme.INK
	bg.set_anchors_and_offsets_preset(Control.PRESET_FULL_RECT)
	loading.add_child(bg)
	if ResourceLoader.exists("res://assets/ui/loading_village.jpg"):
		var pic := TextureRect.new()
		pic.texture = load("res://assets/ui/loading_village.jpg")
		pic.expand_mode = TextureRect.EXPAND_IGNORE_SIZE
		pic.stretch_mode = TextureRect.STRETCH_KEEP_ASPECT_COVERED
		pic.set_anchors_and_offsets_preset(Control.PRESET_FULL_RECT)
		loading.add_child(pic)
		var tw := pic.create_tween().set_loops()
		pic.pivot_offset = Vector2(640, 360)
		tw.tween_property(pic, "scale", Vector2(1.06, 1.06), 14.0)
		tw.tween_property(pic, "scale", Vector2(1.0, 1.0), 14.0)
	loading.add_child(_shade(0.15, 0.92, true))
	var m := UITheme.safe_margins(root.get_viewport())
	var col := VBoxContainer.new()
	col.set_anchors_and_offsets_preset(Control.PRESET_BOTTOM_WIDE)
	col.offset_left = m.x + 20
	col.offset_right = -m.z - 20
	col.offset_bottom = -m.w - 24
	col.grow_vertical = Control.GROW_DIRECTION_BEGIN
	col.add_theme_constant_override("separation", 10)
	loading.add_child(col)
	col.add_child(UITheme.poster_title("ইউপি চেয়ারম্যান", 76))
	col.add_child(UITheme.label(GS.tt("৪ নং নিজামপুর ইউনিয়ন, নাচোল। গ্রাম সাজানো হচ্ছে...", "No. 4 Nijampur Union, Nachole. Setting up the village..."), 22, UITheme.MARIGOLD, UITheme.bold))
	_tip = UITheme.label("", 24, UITheme.PAPER)
	_tip.autowrap_mode = TextServer.AUTOWRAP_WORD_SMART
	_tip.custom_minimum_size = Vector2(700, 64)
	col.add_child(_tip)
	_load_bar = Control.new()
	_load_bar.custom_minimum_size = Vector2(0, 22)
	_load_bar.draw.connect(func() -> void:
		var w := _load_bar.size.x
		_load_bar.draw_rect(Rect2(4, 4, w, 18), UITheme.INK)
		_load_bar.draw_rect(Rect2(0, 0, w, 18), Color(UITheme.PAPER, 0.25))
		_load_bar.draw_rect(Rect2(0, 0, w * _load_p, 18), UITheme.RED)
		_load_bar.draw_rect(Rect2(0, 0, w, 18), UITheme.INK, false, 3.0))
	col.add_child(_load_bar)
	_next_tip()


func _next_tip() -> void:
	if loading == null or not is_instance_valid(loading):
		return
	_tip.text = GS.t(TIPS[_tip_i % TIPS.size()])
	_tip_i += 1
	get_tree().create_timer(4.0).timeout.connect(_next_tip)


func set_loading(p: float) -> void:
	_load_p = p
	if _load_bar:
		_load_bar.queue_redraw()


func hide_loading() -> void:
	if loading:
		var tw := loading.create_tween()
		tw.tween_property(loading, "modulate:a", 0.0, 0.5)
		tw.tween_callback(loading.queue_free)
		loading = null


func _shade(from_a: float, to_a: float, vertical := false) -> TextureRect:
	var g := GradientTexture2D.new()
	var gr := Gradient.new()
	gr.set_color(0, Color(UITheme.INK, from_a))
	gr.set_color(1, Color(UITheme.INK, to_a))
	g.gradient = gr
	g.width = 16
	g.height = 16
	if vertical:
		g.fill_from = Vector2(0, 0)
		g.fill_to = Vector2(0, 1)
	else:
		g.fill_from = Vector2(1, 0)
		g.fill_to = Vector2(0, 0)
	var t := TextureRect.new()
	t.texture = g
	t.expand_mode = TextureRect.EXPAND_IGNORE_SIZE
	t.stretch_mode = TextureRect.STRETCH_SCALE
	t.set_anchors_and_offsets_preset(Control.PRESET_FULL_RECT)
	t.mouse_filter = Control.MOUSE_FILTER_IGNORE
	return t


# ---------------------------------------------------------------- title

func title() -> void:
	clear()
	_modal = Control.new()
	_modal.set_anchors_and_offsets_preset(Control.PRESET_FULL_RECT)
	root.add_child(_modal)
	var shade := _shade(0.0, 0.88)
	shade.anchor_right = 0.62
	_modal.add_child(shade)
	var m := UITheme.safe_margins(root.get_viewport())
	var col := VBoxContainer.new()
	col.position = Vector2(m.x + 36, m.y + 26)
	col.add_theme_constant_override("separation", 6)
	_modal.add_child(col)
	col.add_child(UITheme.label(GS.tt("৪ নং নিজামপুর ইউনিয়ন পরিষদ · নাচোল", "No. 4 Nijampur Union Parishad · Nachole"), 22, UITheme.MARIGOLD, UITheme.bold))
	var t := UITheme.poster_title("ইউপি চেয়ারম্যান", 104)
	col.add_child(t)
	var sub := UITheme.label("UP Chairman", 34, UITheme.PAPER, UITheme.bold)
	col.add_child(sub)
	var tag := UITheme.label(GS.tt("চায়ের কাপ মার্কায় রহিম ভাই।\nবারো বছর পর গ্রামে ফিরে চেয়ারম্যান হওয়ার লড়াই।", "Rahim bhai, the tea cup candidate.\nBack home after twelve years to fight for the chair."), 22, Color("eadcc0"))
	col.add_child(tag)
	var gap := Control.new()
	gap.custom_minimum_size = Vector2(0, 14)
	col.add_child(gap)
	var btns := VBoxContainer.new()
	btns.add_theme_constant_override("separation", 14)
	btns.size_flags_horizontal = Control.SIZE_SHRINK_BEGIN
	btns.custom_minimum_size = Vector2(430, 0)
	col.add_child(btns)
	var first: Button
	if GS.has_save():
		var ch := _saved_chapter()
		first = UITheme.button(GS.tt("চালিয়ে যান · অধ্যায় %s", "Continue · Chapter %s") % GS.digits(str(mini(ch, 7))), func() -> void: picked.emit("continue"), UITheme.RED, 30, 420)
		btns.add_child(first)
		btns.add_child(UITheme.button(GS.tt("নতুন খেলা", "New game"), func() -> void: _confirm_new(), UITheme.PAPER, 26, 420))
	else:
		first = UITheme.button(GS.tt("নতুন খেলা শুরু", "Start a new game"), func() -> void: picked.emit("new"), UITheme.RED, 30, 420)
		btns.add_child(first)
	var row := HBoxContainer.new()
	row.add_theme_constant_override("separation", 14)
	row.add_child(UITheme.button(GS.tt("অধ্যায়", "Chapters"), func() -> void: chapters(true), UITheme.PAPER, 24, 200))
	row.add_child(UITheme.button(GS.tt("সেটিংস", "Settings"), func() -> void: settings(true), UITheme.PAPER, 24, 200))
	btns.add_child(row)
	var lang := UITheme.button("English" if GS.bn() else "বাংলা", func() -> void:
		GS.set_lang("en" if GS.bn() else "bn")
		title(), UITheme.GREEN, 22, 200)
	lang.size_flags_horizontal = Control.SIZE_SHRINK_BEGIN
	btns.add_child(lang)
	var marka := Control.new()
	marka.custom_minimum_size = Vector2(150, 150)
	marka.position = Vector2(m.x + 500, root.get_viewport().get_visible_rect().size.y - m.w - 236)
	marka.draw.connect(func() -> void: _draw_marka(marka))
	marka.rotation = -0.12
	_modal.add_child(marka)
	var foot := UITheme.label(GS.tt("চরিত্র ও ঘটনা কাল্পনিক · FS FOISAL IQBAL · Developers House", "Characters and events are fictional · FS FOISAL IQBAL · Developers House"), 16, Color(UITheme.PAPER, 0.8))
	foot.position = Vector2(m.x + 36, root.get_viewport().get_visible_rect().size.y - m.w - 34)
	_modal.add_child(foot)
	first.grab_focus.call_deferred()
	_modal.modulate.a = 0.0
	_modal.create_tween().tween_property(_modal, "modulate:a", 1.0, 0.6)


func _saved_chapter() -> int:
	var d: Variant = JSON.parse_string(FileAccess.get_file_as_string(GS.SAVE_PATH))
	return int(d.get("chapter", 1)) if d is Dictionary else 1


func _draw_marka(c: Control) -> void:
	var p := Vector2(75, 75)
	c.draw_circle(p + Vector2(5, 6), 66, UITheme.INK)
	c.draw_circle(p, 66, UITheme.PAPER)
	c.draw_arc(p, 60, 0, TAU, 48, UITheme.RED, 5.0, true)
	var cup := PackedVector2Array([p + Vector2(-26, -8), p + Vector2(22, -8), p + Vector2(16, 20), p + Vector2(-20, 20)])
	c.draw_colored_polygon(cup, UITheme.RED)
	c.draw_arc(p + Vector2(24, 4), 10, -1.4, 1.4, 12, UITheme.RED, 5.0)
	c.draw_rect(Rect2(p + Vector2(-32, 22), Vector2(60, 5)), UITheme.INK)
	for i in 3:
		c.draw_arc(p + Vector2(-12 + i * 12, -20), 6, PI * 0.6, PI * 1.6, 8, UITheme.INK, 3.0)
	var f := UITheme.bold
	var s := GS.tt("চায়ের কাপ মার্কা", "Tea cup symbol")
	var w := f.get_string_size(s, HORIZONTAL_ALIGNMENT_LEFT, -1, 15).x
	c.draw_string(f, p + Vector2(-w * 0.5, 46), s, HORIZONTAL_ALIGNMENT_LEFT, -1, 15, UITheme.INK)


func _confirm_new() -> void:
	var p := _dialog(GS.tt("নতুন খেলা?", "New game?"), GS.tt("আগের সেভ মুছে যাবে।", "Your saved progress will be replaced."))
	var row := HBoxContainer.new()
	row.add_theme_constant_override("separation", 14)
	row.add_child(UITheme.button(GS.tt("হ্যাঁ, নতুন শুরু", "Yes, start over"), func() -> void:
		p.queue_free()
		picked.emit("new"), UITheme.RED, 24))
	var no := UITheme.button(GS.tt("না", "No"), func() -> void: p.queue_free(), UITheme.PAPER, 24)
	row.add_child(no)
	p.get_child(0).get_child(0).add_child(row)
	no.grab_focus.call_deferred()


## Centred paper card on a dimmed backdrop. Returns the backdrop; content goes in child(0).child(0).
func _dialog(head: String, body: String, width := 640.0) -> Control:
	var back := ColorRect.new()
	back.color = Color(UITheme.INK, 0.6)
	root.add_child(back)
	back.set_anchors_and_offsets_preset(Control.PRESET_FULL_RECT)
	_stack.append(back)
	back.tree_exiting.connect(func() -> void: _stack.erase(back))
	var card := UITheme.panel()
	card.set_anchors_and_offsets_preset(Control.PRESET_CENTER)
	card.custom_minimum_size = Vector2(width, 0)
	card.grow_horizontal = Control.GROW_DIRECTION_BOTH
	card.grow_vertical = Control.GROW_DIRECTION_BOTH
	back.add_child(card)
	var v := VBoxContainer.new()
	v.add_theme_constant_override("separation", 14)
	card.add_child(v)
	if head != "":
		v.add_child(UITheme.label(head, 34, UITheme.RED, UITheme.bold))
	if body != "":
		var b := UITheme.label(body, 24)
		b.autowrap_mode = TextServer.AUTOWRAP_WORD_SMART
		b.custom_minimum_size = Vector2(width - 60, 0)
		v.add_child(b)
	return back


# ---------------------------------------------------------------- pause and settings

func pause_menu() -> void:
	var p := _dialog(GS.tt("বিরতি", "Paused"), "", 520)
	var v: VBoxContainer = p.get_child(0).get_child(0)
	var resume := UITheme.button(GS.tt("খেলায় ফিরুন", "Resume"), func() -> void:
		p.queue_free()
		game.resume(), UITheme.RED, 26)
	p.set_meta("on_cancel", func() -> void:
		p.queue_free()
		game.resume())
	v.add_child(resume)
	v.add_child(UITheme.button(GS.tt("সেভ করুন", "Save"), func() -> void:
		GS.save_game()
		game.toast({"bn": "সেভ হয়েছে।", "en": "Saved."}), UITheme.PAPER, 24))
	v.add_child(UITheme.button(GS.tt("অধ্যায় বেছে নিন", "Chapter select"), func() -> void: chapters(false), UITheme.PAPER, 24))
	v.add_child(UITheme.button(GS.tt("সেটিংস", "Settings"), func() -> void: settings(false), UITheme.PAPER, 24))
	v.add_child(UITheme.button(GS.tt("নিয়ন্ত্রণ", "Controls"), func() -> void: controls_help(), UITheme.PAPER, 24))
	v.add_child(UITheme.button(GS.tt("মূল মেনু", "Main menu"), func() -> void:
		p.queue_free()
		game.to_title(), UITheme.GREEN, 24))
	resume.grab_focus.call_deferred()


func controls_help() -> void:
	var p := _dialog(GS.tt("নিয়ন্ত্রণ", "Controls"), GS.tt(
		"ফোন: বাম দিকে আঙুল রেখে চলুন, ডান দিকে টেনে ক্যামেরা ঘোরান। দৌড়, ঘুষি, লাফ, ধাক্কা বাটন ডানে। কাজের বাটন (হলুদ) কথা, কোলাকুলি, হাত মেলানো, চকলেট। ওঠো বাটনে গাড়িতে ওঠা-নামা। মিনিম্যাপে চাপ দিলে পুরো ম্যাপ।\n\nকিবোর্ড: WASD চলা, Shift দৌড়, Space লাফ, J ঘুষি, K ধাক্কা, E কাজ, F গাড়ি, H হর্ন, N ম্যাপ, M মিম, Tab চরিত্র বদল, Esc বিরতি।",
		"Phone: drag on the left to move, drag on the right to look. Run, punch, jump and push on the right. The yellow action button talks, hugs, shakes hands and gives chocolate. Ride gets on and off vehicles. Tap the minimap for the full map.\n\nKeyboard: WASD move, Shift run, Space jump, J punch, K push, E act, F ride, H horn, N map, M memes, Tab switch, Esc pause."), 760)
	var ok := UITheme.button(GS.tt("ঠিক আছে", "OK"), func() -> void: p.queue_free(), UITheme.GREEN, 24)
	p.get_child(0).get_child(0).add_child(ok)
	ok.grab_focus.call_deferred()


func settings(from_title: bool) -> void:
	var p := _dialog(GS.tt("সেটিংস", "Settings"), "", 760)
	var v: VBoxContainer = p.get_child(0).get_child(0)
	var S: Dictionary = GS.settings
	_choice_row(v, GS.tt("গ্রাফিক্স", "Graphics"), ["low", "medium", "high", "auto"], [GS.tt("নিম্ন", "Low"), GS.tt("মাঝারি", "Medium"), GS.tt("উচ্চ", "High"), GS.tt("স্বয়ংক্রিয়", "Auto")], S.quality, func(x: String) -> void:
		S.quality = x
		GS.save_settings()
		game.apply_quality())
	_choice_row(v, GS.tt("ভাষা", "Language"), ["bn", "en"], ["বাংলা", "English"], S.lang, func(x: String) -> void:
		GS.set_lang(x)
		p.queue_free()
		settings(from_title)
		if from_title:
			title())
	_choice_row(v, GS.tt("ক্যামেরা নড়াচড়া", "Camera motion"), ["full", "reduced"], [GS.tt("পূর্ণ", "Full"), GS.tt("কম", "Reduced")], S.camera_motion, func(x: String) -> void:
		S.camera_motion = x
		GS.save_settings())
	_choice_row(v, GS.tt("কাঁপুনি", "Vibration"), ["on", "off"], [GS.tt("চালু", "On"), GS.tt("বন্ধ", "Off")], "on" if S.vibration else "off", func(x: String) -> void:
		S.vibration = x == "on"
		GS.save_settings())
	_choice_row(v, GS.tt("গাড়িতে নির্বাচনী গান", "Election song in vehicles"), ["on", "off"], [GS.tt("চালু", "On"), GS.tt("বন্ধ", "Off")], "on" if S.vehicle_song else "off", func(x: String) -> void:
		S.vehicle_song = x == "on"
		GS.save_settings()
		Audio.set_vehicle_song(x == "on" and game.player != null and game.player.vehicle != null and game.player.vehicle.kind != "nouka"))
	_choice_row(v, GS.tt("FPS দেখাও", "Show FPS"), ["on", "off"], [GS.tt("চালু", "On"), GS.tt("বন্ধ", "Off")], "on" if S.show_fps else "off", func(x: String) -> void:
		S.show_fps = x == "on"
		GS.save_settings())
	for k in [["music", "গান ও মিউজিক", "Music"], ["voice", "কণ্ঠ", "Voices"], ["sfx", "শব্দ", "Sound effects"], ["sensitivity", "ক্যামেরা গতি", "Look speed"]]:
		var row := HBoxContainer.new()
		row.add_theme_constant_override("separation", 14)
		var l := UITheme.label(GS.tt(k[1], k[2]), 22, UITheme.INK, UITheme.bold)
		l.custom_minimum_size = Vector2(210, 0)
		row.add_child(l)
		var s := HSlider.new()
		s.min_value = 0.0 if k[0] != "sensitivity" else 0.4
		s.max_value = 1.0 if k[0] != "sensitivity" else 2.0
		s.step = 0.05
		s.value = S[k[0]]
		s.custom_minimum_size = Vector2(380, 44)
		s.size_flags_horizontal = Control.SIZE_EXPAND_FILL
		var key: String = k[0]
		s.value_changed.connect(func(val: float) -> void:
			S[key] = val
			GS.save_settings())
		row.add_child(s)
		v.add_child(row)
	var done := UITheme.button(GS.tt("ঠিক আছে", "Done"), func() -> void: p.queue_free(), UITheme.GREEN, 24)
	v.add_child(done)
	done.grab_focus.call_deferred()


func _choice_row(v: VBoxContainer, title_text: String, ids: Array, labels: Array, current: String, cb: Callable) -> void:
	var row := HBoxContainer.new()
	row.add_theme_constant_override("separation", 10)
	var l := UITheme.label(title_text, 22, UITheme.INK, UITheme.bold)
	l.custom_minimum_size = Vector2(210, 0)
	row.add_child(l)
	var btns: Array[Button] = []
	for i in ids.size():
		var id: String = ids[i]
		var b := UITheme.button(labels[i], func() -> void: pass, UITheme.MARIGOLD if id == current else UITheme.PAPER, 20)
		b.custom_minimum_size = Vector2(0, 56)
		b.pressed.connect(func() -> void:
			for o in btns:
				for st: String in ["normal", "hover", "pressed", "disabled"]:
					o.add_theme_stylebox_override(st, UITheme.button_box(st, UITheme.MARIGOLD if o == b else UITheme.PAPER))
			cb.call(id))
		btns.append(b)
		row.add_child(b)
	v.add_child(row)


func chapters(from_title: bool) -> void:
	var p := _dialog(GS.tt("অধ্যায় বেছে নিন", "Choose a chapter"), "", 720)
	var v: VBoxContainer = p.get_child(0).get_child(0)
	var reached := _saved_chapter() if from_title else int(GS.s.chapter)
	for ch in DB.story.chapters:
		var n: int = int(ch.n)
		var b := UITheme.button("%s · %s" % [GS.digits(str(n)), GS.t(ch.title)], func() -> void:
			p.queue_free()
			picked.emit("chapter:%d" % n), UITheme.PAPER, 22)
		b.alignment = HORIZONTAL_ALIGNMENT_LEFT
		b.disabled = n > reached
		if b.disabled:
			b.text += GS.tt("  (তালাবদ্ধ)", "  (locked)")
		v.add_child(b)
	v.add_child(UITheme.button(GS.tt("ফিরে যান", "Back"), func() -> void: p.queue_free(), UITheme.GREEN, 22))


# ---------------------------------------------------------------- story cards

func chapter_card(ch: Dictionary) -> void:
	if GS.auto:
		await get_tree().process_frame
		return
	var back := ColorRect.new()
	back.color = Color(UITheme.INK, 0.45)
	back.set_anchors_and_offsets_preset(Control.PRESET_FULL_RECT)
	root.add_child(back)
	var v := VBoxContainer.new()
	v.set_anchors_and_offsets_preset(Control.PRESET_CENTER)
	v.grow_horizontal = Control.GROW_DIRECTION_BOTH
	v.grow_vertical = Control.GROW_DIRECTION_BOTH
	v.alignment = BoxContainer.ALIGNMENT_CENTER
	back.add_child(v)
	var n := UITheme.label(GS.tt("অধ্যায় %s", "Chapter %s") % GS.digits(str(int(ch.n))), 30, UITheme.MARIGOLD, UITheme.bold)
	n.horizontal_alignment = HORIZONTAL_ALIGNMENT_CENTER
	v.add_child(n)
	var t := UITheme.poster_title(GS.t(ch.title), 110, UITheme.PAPER, UITheme.RED)
	var center := CenterContainer.new()
	center.add_child(t)
	v.add_child(center)
	var tag := UITheme.label(GS.t(ch.tagline), 28, UITheme.PAPER)
	tag.horizontal_alignment = HORIZONTAL_ALIGNMENT_CENTER
	tag.add_theme_constant_override("outline_size", 6)
	tag.add_theme_color_override("font_outline_color", UITheme.INK)
	v.add_child(tag)
	back.modulate.a = 0.0
	var tw := back.create_tween()
	tw.tween_property(back, "modulate:a", 1.0, 0.5)
	await tw.finished
	var t0 := 0.0
	var tap := [false]
	back.gui_input.connect(func(e: InputEvent) -> void:
		if (e is InputEventMouseButton and e.pressed) or (e is InputEventScreenTouch and e.pressed):
			tap[0] = true)
	while t0 < 4.2 and not tap[0] and not Input.is_action_just_pressed("skip"):
		await get_tree().process_frame
		t0 += get_process_delta_time()
	var tw2 := back.create_tween()
	tw2.tween_property(back, "modulate:a", 0.0, 0.5)
	await tw2.finished
	back.queue_free()


func note(n: Dictionary) -> void:
	if GS.auto:
		await get_tree().process_frame
		return
	var p := _dialog(GS.t(n.title), GS.t(n.body), 760)
	var v: VBoxContainer = p.get_child(0).get_child(0)
	v.add_child(UITheme.label(GS.tt("শিক্ষণীয় তথ্য · নিয়ম বদলায়, সরকারি সূত্র দেখে নিন।", "Learning note · rules change, check official sources."), 18, UITheme.GREEN))
	var done := [false]
	p.set_meta("on_cancel", func() -> void: done[0] = true)
	var ok := UITheme.button(GS.tt("বুঝেছি", "Got it"), func() -> void: done[0] = true, UITheme.GREEN, 24)
	v.add_child(ok)
	ok.grab_focus.call_deferred()
	while not done[0]:
		await get_tree().process_frame
	p.queue_free()


func ending_card(id: String, votes: Variant) -> String:
	if GS.auto:
		await get_tree().process_frame
		return "roam"
	var titles := {"soth": ["সৎ চেয়ারম্যান", "The Honest Chairman"], "takamara": ["টাকা মারা চেয়ারম্যান", "The Money-Grabbing Chairman"], "jail": ["জেল", "Jail"]}
	var p := _dialog("", "", 820)
	var v: VBoxContainer = p.get_child(0).get_child(0)
	v.add_child(UITheme.label(GS.tt("শেষ বিচার", "The verdict"), 24, UITheme.GREEN, UITheme.bold))
	v.add_child(UITheme.poster_title(GS.t(titles[id]), 88))
	var m: Dictionary = GS.s.meters
	var stats := GS.tt("আস্থা %s · সততা %s · ভয় %s · টাকা %s", "Trust %s · Honesty %s · Fear %s · Money %s") % [GS.num(m.astha), GS.num(m.sotota), GS.num(m.bhoy), GS.taka(m.taka)]
	if votes is Dictionary:
		stats += "\n" + GS.tt("ভোট: রহিম %s, কালু %s", "Votes: Rahim %s, Kalu %s") % [GS.num(votes.rahim), GS.num(votes.kalu)]
	var s := UITheme.label(stats, 22)
	v.add_child(s)
	var res := [""]
	p.set_meta("on_cancel", func() -> void: res[0] = "roam")
	var row := HBoxContainer.new()
	row.add_theme_constant_override("separation", 14)
	var go := UITheme.button(GS.tt("ঘোরাঘুরি চালিয়ে যান", "Keep roaming"), func() -> void: res[0] = "roam", UITheme.RED, 24)
	row.add_child(go)
	row.add_child(UITheme.button(GS.tt("মূল মেনু", "Main menu"), func() -> void: res[0] = "title", UITheme.PAPER, 24))
	v.add_child(row)
	go.grab_focus.call_deferred()
	while res[0] == "":
		await get_tree().process_frame
	p.queue_free()
	return res[0]


# ---------------------------------------------------------------- memes and switch

func memes() -> void:
	var p := _dialog(GS.tt("মিম সাউন্ডবোর্ড", "Meme soundboard"), "", 820)
	var v: VBoxContainer = p.get_child(0).get_child(0)
	var grid := GridContainer.new()
	grid.columns = 2
	grid.add_theme_constant_override("h_separation", 12)
	grid.add_theme_constant_override("v_separation", 12)
	v.add_child(grid)
	for b in DB.cast.barks.memes:
		var id: String = b.id
		var text := GS.t(b)
		var btn := UITheme.button(text, func() -> void:
			Audio.voice(id)
			game.toast(b), UITheme.PAPER, 18)
		btn.autowrap_mode = TextServer.AUTOWRAP_WORD_SMART
		btn.custom_minimum_size = Vector2(370, 72)
		grid.add_child(btn)
	var close := UITheme.button(GS.tt("বন্ধ", "Close"), func() -> void: p.queue_free(), UITheme.GREEN, 22)
	v.add_child(close)
	close.grab_focus.call_deferred()


func switch_menu() -> void:
	var p := _dialog(GS.tt("চরিত্র বদল", "Switch character"), GS.tt("গল্পে যাদের আনলক করেছেন, তাদের হয়ে ঘুরে দেখুন।", "Roam as anyone you have unlocked in the story."), 620)
	var v: VBoxContainer = p.get_child(0).get_child(0)
	for c in GS.ALL_CHARS:
		var id: String = c
		var nm: Array = DialogueBox.NAMES[c]
		var b := UITheme.button(GS.tt(nm[0], nm[1]), func() -> void:
			p.queue_free()
			game.switch_to(id), UITheme.MARIGOLD if GS.s.active == c else UITheme.PAPER, 24)
		b.disabled = not GS.s.unlocked.has(c)
		v.add_child(b)
	v.add_child(UITheme.button(GS.tt("বন্ধ", "Close"), func() -> void: p.queue_free(), UITheme.GREEN, 22))
