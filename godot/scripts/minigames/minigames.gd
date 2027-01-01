class_name Minigames
extends Node
## Story mini-games (Facebook live, speech, budget, ballot guard, voter line, stealth, vote
## count) and side missions (tea stall, fishing, rickshaw race, football), each 10 levels.

const SIDE_SPOTS := {"tea": Vector2(9, 5), "race": Vector2(12, -14), "fish": Vector2(-88, 18), "football": Vector2(-78, -44)}

var game: Node
var _layer: Control
var _answer := -2


func setup(g: Node) -> void:
	game = g


func _panel(title: String, width := 860.0) -> VBoxContainer:
	_layer = Control.new()
	_layer.set_anchors_and_offsets_preset(Control.PRESET_FULL_RECT)
	game.hud.root.add_child(_layer)
	var back := ColorRect.new()
	back.color = Color(UITheme.INK, 0.45)
	back.set_anchors_and_offsets_preset(Control.PRESET_FULL_RECT)
	_layer.add_child(back)
	var card := UITheme.panel()
	card.set_anchors_and_offsets_preset(Control.PRESET_CENTER)
	card.grow_horizontal = Control.GROW_DIRECTION_BOTH
	card.grow_vertical = Control.GROW_DIRECTION_BOTH
	card.custom_minimum_size = Vector2(width, 0)
	_layer.add_child(card)
	var v := VBoxContainer.new()
	v.add_theme_constant_override("separation", 12)
	card.add_child(v)
	v.add_child(UITheme.label(title, 32, UITheme.RED, UITheme.bold))
	return v


func _close() -> void:
	if _layer:
		_layer.queue_free()
		_layer = null


func _wait_answer(timeout := -1.0, bar: Control = null) -> int:
	_answer = -2
	var t := 0.0
	while _answer == -2:
		await get_tree().process_frame
		t += get_process_delta_time()
		if bar:
			bar.set_meta("p", 1.0 - t / timeout if timeout > 0.0 else 1.0)
			bar.queue_redraw()
		if timeout > 0.0 and t >= timeout:
			return -1
	return _answer


func _timer_bar() -> Control:
	var bar := Control.new()
	bar.custom_minimum_size = Vector2(0, 14)
	bar.set_meta("p", 1.0)
	bar.draw.connect(func() -> void:
		bar.draw_rect(Rect2(0, 0, bar.size.x, 14), Color(UITheme.INK, 0.2))
		bar.draw_rect(Rect2(0, 0, bar.size.x * float(bar.get_meta("p")), 14), UITheme.RED))
	return bar


func _choice_buttons(v: VBoxContainer, options: Array) -> void:
	var first: Button
	for i in options.size():
		var idx := i
		var b := UITheme.button(options[i], func() -> void: _answer = idx, UITheme.PAPER, 22)
		b.autowrap_mode = TextServer.AUTOWRAP_WORD_SMART
		b.custom_minimum_size = Vector2(0, 64)
		v.add_child(b)
		if i == 0:
			first = b
	if first:
		first.grab_focus.call_deferred()


func _begin() -> void:
	game.busy = true
	game.controls.enabled = false
	Audio.duck(true)


func _end() -> void:
	_close()
	game.busy = false
	game.controls.enabled = true
	Audio.duck(false)


func run(id: String, hard: bool) -> Dictionary:
	match id:
		"live":
			return await live(hard)
		"speech":
			return await speech()
		"budget":
			return await budget()
		"ballot":
			return await ballot(hard)
		"line":
			return await voter_line()
		"stealth":
			return await stealth()
	return {"ok": true, "score": 0.5}


# ---------------------------------------------------------------- Facebook live

func live(hard: bool) -> Dictionary:
	_begin()
	var qs: Array = DB.mini.live_q.duplicate()
	qs.shuffle()
	var n := 4 if not hard else 5
	var good := 0
	for i in n:
		_close()
		var v := _panel(GS.tt("ফেসবুক লাইভ · প্রশ্ন %s/%s", "Facebook live · question %s/%s") % [GS.digits(str(i + 1)), GS.digits(str(n))])
		var chat: Array = DB.mini.live_chatter.duplicate()
		chat.shuffle()
		v.add_child(UITheme.label("💬 " + GS.t(chat[0]) + "   💬 " + GS.t(chat[1]), 18, UITheme.GREEN))
		var q: Dictionary = qs[i % qs.size()]
		var ql := UITheme.label(GS.t(q.q), 28, UITheme.INK, UITheme.bold)
		ql.autowrap_mode = TextServer.AUTOWRAP_WORD_SMART
		v.add_child(ql)
		var bar := _timer_bar()
		v.add_child(bar)
		var flip := randf() < 0.5
		var opts := [GS.t(q.good), GS.t(q.bad)]
		if flip:
			opts.reverse()
		_choice_buttons(v, opts)
		var a := await _wait_answer(6.0 if hard else 9.0, bar)
		var ok := a >= 0 and ((a == 0) != flip)
		if a >= 0:
			_close()
			var said_good := (a == 0) != flip
			var line: Dictionary = {"bn": q.good[0] if said_good else q.bad[0], "en": q.good[1] if said_good else q.bad[1]}
			var dur := Audio.voice(q.good_v if said_good else q.bad_v)
			game.toast(line, maxf(1.5, dur))
			await get_tree().create_timer(maxf(1.2, dur)).timeout
		if ok:
			good += 1
			Audio.sfx("like", 0.7)
			game.toast({"bn": "লাইক আর শেয়ার বাড়ছে!", "en": "Likes and shares are climbing!"}, )
		else:
			Audio.sfx("boo", 0.5)
	_end()
	return {"ok": true, "score": float(good) / n}


# ---------------------------------------------------------------- speech

func speech() -> Dictionary:
	_begin()
	var rounds: Array = DB.mini.speech_rounds
	var bark := {}
	for b in DB.cast.barks.speech:
		bark[b.id] = b
	var total := 0.0
	var n := mini(5, rounds.size())
	for i in n:
		_close()
		var r: Dictionary = rounds[i]
		var ids: Array = r.good.duplicate()
		ids.append(r.gaffe)
		ids.shuffle()
		var v := _panel(GS.tt("বক্তৃতা · লাইন %s/%s", "Speech · line %s/%s") % [GS.digits(str(i + 1)), GS.digits(str(n))])
		v.add_child(UITheme.label(GS.tt("কোন কথাটা বলবেন?", "Which line do you say?"), 22, UITheme.GREEN, UITheme.bold))
		var opts := []
		for id in ids:
			opts.append(GS.t(bark[id]))
		_choice_buttons(v, opts)
		var a := await _wait_answer()
		var pick: String = ids[maxi(0, a)]
		_close()
		var v2 := _panel(GS.tt("সঠিক সময়ে বলুন!", "Deliver on the beat!"))
		v2.add_child(UITheme.label(GS.t(bark[pick]), 24, UITheme.INK, UITheme.bold))
		var meter := Control.new()
		meter.custom_minimum_size = Vector2(0, 44)
		meter.set_meta("x", 0.0)
		meter.draw.connect(func() -> void:
			var w := meter.size.x
			meter.draw_rect(Rect2(0, 8, w, 28), Color(UITheme.INK, 0.15))
			meter.draw_rect(Rect2(w * 0.42, 8, w * 0.16, 28), UITheme.GREEN)
			meter.draw_rect(Rect2(w * float(meter.get_meta("x")) - 4, 0, 8, 44), UITheme.RED))
		v2.add_child(meter)
		var go := [false]
		var b := UITheme.button(GS.tt("বলুন!", "Say it!"), func() -> void: go[0] = true, UITheme.RED, 28)
		v2.add_child(b)
		b.grab_focus.call_deferred()
		var t := 0.0
		while not go[0] and t < 6.0:
			await get_tree().process_frame
			t += get_process_delta_time()
			meter.set_meta("x", 0.5 + 0.5 * sin(t * 3.2))
			meter.queue_redraw()
		var x: float = meter.get_meta("x")
		var timing := clampf(1.0 - absf(x - 0.5) / 0.35, 0.0, 1.0)
		var gaffe = pick == r.gaffe
		var sc := 0.0 if gaffe else 0.4 + 0.6 * timing
		total += sc
		_close()
		var dur := Audio.voice(pick)
		await get_tree().create_timer(maxf(1.0, dur)).timeout
		Audio.voice("crowd_boo" if gaffe else ("crowd_cheer" if sc > 0.7 else "crowd_chant"), 0.9)
		game.toast({"bn": "ভুয়া ভুয়া! ভুল কথা।" if gaffe else ("হাততালি! দারুণ বলেছেন।" if sc > 0.7 else "মোটামুটি হলো।"), "en": "Boo! A gaffe." if gaffe else ("Applause! Great line." if sc > 0.7 else "Not bad.")})
		await get_tree().create_timer(1.6).timeout
	_end()
	return {"ok": true, "score": total / n}


# ---------------------------------------------------------------- budget

func budget() -> Dictionary:
	_begin()
	var v := _panel(GS.tt("বাজেট ভাগ করুন · মোট ১ কোটি টাকা", "Split the budget · 1 crore taka total"), 900)
	var keys := [["road", "রাস্তা", "Roads"], ["bridge", "সেতু", "Bridge"], ["tubewell", "নলকূপ", "Tube-wells"], ["school", "স্কুল", "School"], ["relief", "ত্রাণ", "Relief"], ["pocket", "নিজের পকেট", "Own pocket"]]
	var vals := {"road": 2000000, "bridge": 2500000, "tubewell": 1000000, "school": 1500000, "relief": 2000000, "pocket": 1000000}
	var left := UITheme.label("", 24, UITheme.GREEN, UITheme.bold)
	var ok_btn: Button
	var refresh := func() -> void:
		var sum := 0
		for k in vals:
			sum += vals[k]
		var rem := GS.BUDGET_TOTAL - sum
		left.text = GS.tt("বাকি: %s", "Left: %s") % GS.taka(absf(rem)) if rem >= 0 else GS.tt("বেশি হয়ে গেছে: %s", "Over by: %s") % GS.taka(-rem)
		left.add_theme_color_override("font_color", UITheme.GREEN if rem == 0 else UITheme.RED)
		if ok_btn:
			ok_btn.disabled = rem != 0
	for k in keys:
		var row := HBoxContainer.new()
		row.add_theme_constant_override("separation", 12)
		var name_l := UITheme.label(GS.tt(k[1], k[2]), 22, UITheme.INK, UITheme.bold)
		name_l.custom_minimum_size = Vector2(170, 0)
		row.add_child(name_l)
		var s := HSlider.new()
		s.min_value = 0
		s.max_value = 5000000
		s.step = 100000
		s.value = vals[k[0]]
		s.custom_minimum_size = Vector2(440, 44)
		s.size_flags_horizontal = Control.SIZE_EXPAND_FILL
		var amount := UITheme.label(GS.taka(s.value), 20)
		amount.custom_minimum_size = Vector2(150, 0)
		var key: String = k[0]
		s.value_changed.connect(func(x: float) -> void:
			vals[key] = int(x)
			amount.text = GS.taka(x)
			refresh.call())
		row.add_child(s)
		row.add_child(amount)
		v.add_child(row)
	v.add_child(left)
	var done := [false]
	ok_btn = UITheme.button(GS.tt("বাজেট পাশ করুন", "Pass the budget"), func() -> void: done[0] = true, UITheme.RED, 26)
	v.add_child(ok_btn)
	refresh.call()
	while not done[0]:
		await get_tree().process_frame
	_end()
	return {"ok": true, "budget": vals.duplicate()}


# ---------------------------------------------------------------- ballot guard (3D)

func ballot(hard: bool) -> Dictionary:
	var box: Vector2 = DB.loc.ballotRoom
	var n := 9 if hard else 6
	var stuffed := 0
	var stopped := 0
	game.toast({"bn": "ব্যালট বাক্স পাহারা দিন! কালুর লোকদের ঘুষি বা ধাক্কা দিয়ে থামান।", "en": "Guard the ballot box! Punch or push Kalu's men away."}, 4.0)
	var spawned := 0
	var t := 0.0
	var men: Array[NPC] = []
	while stopped + stuffed < n:
		await get_tree().process_frame
		var dt := get_process_delta_time()
		t += dt
		if spawned < n and t > spawned * (2.2 if not hard else 1.5):
			var a := randf() * TAU
			var m: NPC = game.pop.make_npc("man", "bolta", box + Vector2(cos(a), sin(a)) * 16.0)
			m.model.set_tints({"top_tint": Color("3a3a3a"), "bottom_tint": Color("5a1f2a")})
			m.role = "enemy"
			m.hp = 14.0
			m.route = PackedVector2Array([box])
			m.state = "walk"
			m.walk_speed = 1.6 if not hard else 2.2
			men.append(m)
			game.pop.fighters.append(m)
			spawned += 1
		for m in men.duplicate():
			if not is_instance_valid(m):
				men.erase(m)
				continue
			if m.state == "down" or m.state == "stagger":
				stopped += 1
				men.erase(m)
				var mm = m
				get_tree().create_timer(2.0).timeout.connect(func() -> void: if is_instance_valid(mm): mm.queue_free())
			elif m.ground_pos().distance_to(box) < 1.6:
				stuffed += 1
				men.erase(m)
				game.toast({"bn": "একজন ব্যালট ঢুকিয়ে দিলো!", "en": "One of them stuffed ballots!"})
				m.queue_free()
		game.hud.set_extra(GS.tt("থামানো %s · ঢুকেছে %s", "Stopped %s · got through %s") % [GS.digits(str(stopped)), GS.digits(str(stuffed))])
	game.pop.fighters.clear()
	if stuffed >= 3:
		GS.set_flag("ballotStuffed")
	return {"ok": stuffed < 3, "score": float(stopped) / n}


# ---------------------------------------------------------------- voter line

func voter_line() -> Dictionary:
	_begin()
	var people := []
	for i in 9:
		people.append(["elder", "normal", "cutter"][i % 3])
	people.shuffle()
	var good := 0
	var labels := {"elder": ["লাঠি হাতে এক বৃদ্ধ দাদু কাঁপতে কাঁপতে আসছেন।", "An old man with a walking stick shuffles up."],
		"normal": ["এক ভোটার চুপচাপ লাইনে দাঁড়ালেন।", "A voter quietly joins the queue."],
		"cutter": ["কালুর এক লোক লাইন ভেঙে সামনে ঢুকছে!", "One of Kalu's men is cutting the queue!"]}
	for i in people.size():
		_close()
		var v := _panel(GS.tt("ভোটের লাইন · %s/%s", "Voter queue · %s/%s") % [GS.digits(str(i + 1)), GS.digits(str(people.size()))])
		var who: String = people[i]
		var l := UITheme.label(GS.t(labels[who]), 26, UITheme.INK, UITheme.bold)
		l.autowrap_mode = TextServer.AUTOWRAP_WORD_SMART
		v.add_child(l)
		var bar := _timer_bar()
		v.add_child(bar)
		_choice_buttons(v, [GS.tt("হাত ধরে সামনে আনুন", "Help them to the front"), GS.tt("লাইনে থাকতে দিন", "Let them queue"), GS.tt("ধাক্কা দিয়ে বের করুন", "Push them out")])
		var a := await _wait_answer(6.0, bar)
		var right = {"elder": 0, "normal": 1, "cutter": 2}[who]
		if a == right:
			good += 1
			Audio.sfx("click", 0.6)
		else:
			Audio.sfx("boo", 0.4)
	_end()
	var sc := float(good) / people.size()
	if sc >= 0.6:
		GS.set_flag("lineHelped")
	return {"ok": true, "score": sc}


# ---------------------------------------------------------------- stealth (3D)

func stealth() -> Dictionary:
	var office: Vector2 = DB.loc.upOffice
	var file_spot := office + Vector2(-5.5, 5.2)
	var exit_spot := office + Vector2(0, 14)
	game.teleport(exit_spot + Vector2(6, 2))
	GS.s.time_of_day = 22.5
	var guard: NPC = game.pop.make_npc("man", "dudok", office + Vector2(6, 8))
	guard.model.set_tints({"top_tint": Color("f3efe4"), "bottom_tint": Color("3a3f4a")})
	guard.model.play("phone", 9999.0)
	guard.role = "story"
	var pts := PackedVector2Array([office + Vector2(6, 8), office + Vector2(-7, 8), office + Vector2(-7, 12), office + Vector2(6, 12)])
	var torch := SpotLight3D.new()
	torch.spot_range = 10.0
	torch.spot_angle = 28.0
	torch.light_energy = 3.0
	torch.light_color = Color("fff2c0")
	torch.position = Vector3(0, 1.4, 0.3)
	torch.rotation.x = -0.25
	torch.rotation.y = PI
	guard.add_child(torch)
	game.mission_markers = [file_spot]
	game.toast({"bn": "টর্চের আলো এড়িয়ে ফাইল নিন, তারপর বের হয়ে আসুন।", "en": "Avoid the torch beam, grab the file, then get out."}, 4.0)
	var seen := 0.0
	var have := false
	var pi := 0
	while true:
		await get_tree().process_frame
		var dt := get_process_delta_time()
		var gp := guard.ground_pos()
		var tgt := pts[pi]
		if gp.distance_to(tgt) < 0.8:
			pi = (pi + 1) % pts.size()
		else:
			var d := (tgt - gp).normalized()
			var np := gp + d * 1.1 * dt
			guard.position = Vector3(np.x, DB.ground_at(np.x, np.y), np.y)
			guard.heading = lerp_angle(guard.heading, atan2(d.x, d.y), 0.1)
			guard.rotation.y = guard.heading
		var me: Vector2 = game.player_pos()
		var to_me := me - gp
		var fwd := Vector2(sin(guard.heading), cos(guard.heading))
		var in_cone = to_me.length() < 9.0 and to_me.normalized().dot(fwd) > cos(deg_to_rad(28.0)) and game.player.speed > 0.3 or to_me.length() < 2.0
		seen = seen + dt if in_cone else maxf(0.0, seen - dt)
		if seen > 0.6:
			guard.queue_free()
			game.mission_markers = []
			game.toast({"bn": "ধরা পড়ে গেলেন! দুদক কাগজ দেখে ফেলেছে।", "en": "Caught! The ACC saw the papers."})
			return {"ok": false, "caught": true}
		if not have and me.distance_to(file_spot) < 1.8:
			have = true
			game.mission_markers = [exit_spot]
			Audio.sfx("paper", 0.7)
			game.toast({"bn": "ফাইল পেয়েছেন। এবার চুপচাপ বের হোন।", "en": "Got the file. Now sneak out."})
		if have and me.distance_to(exit_spot) < 3.0:
			guard.queue_free()
			game.mission_markers = []
			return {"ok": true, "caught": false}
	return {"ok": true, "caught": false}


# ---------------------------------------------------------------- vote count

func show_count(v: Dictionary, recount: bool) -> void:
	if GS.auto:
		await get_tree().process_frame
		return
	_begin()
	var p := _panel(GS.tt("পুনর্গণনার ফলাফল" if recount else "ভোট গণনা · ওয়ার্ড ভিত্তিক", "Recount result" if recount else "Vote count · ward by ward"), 900)
	var bars := Control.new()
	bars.custom_minimum_size = Vector2(0, 300)
	bars.set_meta("t", 0.0)
	var by: Array = v.by_ward
	bars.draw.connect(func() -> void:
		var t: float = bars.get_meta("t")
		var w := bars.size.x / 9.0
		for i in 9:
			var voters: float = GS.WARD_VOTERS[i]
			var r: float = float(by[i]) / voters
			var h := 240.0 * r * clampf(t * 9.0 - i, 0.0, 1.0)
			bars.draw_rect(Rect2(i * w + 8, 260 - 240, w - 16, 240), Color(UITheme.INK, 0.12))
			bars.draw_rect(Rect2(i * w + 8, 260 - h, w - 16, h), UITheme.RED)
			bars.draw_string(UITheme.bold, Vector2(i * w + w * 0.35, 290), GS.digits(str(i + 1)), HORIZONTAL_ALIGNMENT_LEFT, -1, 20, UITheme.INK))
	p.add_child(bars)
	var res := UITheme.label("", 30, UITheme.INK, UITheme.bold)
	p.add_child(res)
	var t := 0.0
	while t < 1.4:
		await get_tree().process_frame
		t += get_process_delta_time() * 0.6
		bars.set_meta("t", t)
		bars.queue_redraw()
	var win: bool = v.rahim > v.kalu
	res.text = GS.tt("রহিম %s · কালু %s", "Rahim %s · Kalu %s") % [GS.num(v.rahim), GS.num(v.kalu)]
	res.text += "\n" + (GS.tt("রহিম ভাই জিতেছেন!", "Rahim bhai wins!") if win else GS.tt("কালু এগিয়ে! কিছু একটা গোলমাল আছে...", "Kalu leads! Something smells fishy..."))
	Audio.voice("crowd_chant" if win else "crowd_boo", 0.9)
	var done := [false]
	var b := UITheme.button(GS.tt("চলুন", "Continue"), func() -> void: done[0] = true, UITheme.RED, 24)
	p.add_child(b)
	b.grab_focus.call_deferred()
	while not done[0]:
		await get_tree().process_frame
	_end()


# ---------------------------------------------------------------- side missions

func side_near(me: Vector2) -> Array:
	if GS.s.chapter < 2 or game.busy:
		return []
	for id in SIDE_SPOTS:
		if me.distance_to(SIDE_SPOTS[id]) < 2.8:
			var lvl: int = int(GS.s.side[id])
			var nm: Array = DB.mini.side_names[id]
			var sid: String = id
			return ["%s · %s %s" % [GS.t(nm), GS.tt("লেভেল", "Level"), GS.digits(str(mini(10, lvl + 1)))], func() -> void: _side(sid)]
	return []


func _side(id: String) -> void:
	var lvl: int = mini(10, int(GS.s.side[id]) + 1)
	var won := false
	match id:
		"tea":
			won = await _tea(lvl)
		"fish":
			won = await _fish(lvl)
		"football":
			won = await _football(lvl)
		"race":
			won = await _race(lvl)
	if won:
		GS.s.side[id] = mini(10, int(GS.s.side[id]) + 1)
		GS.apply_fx({"astha": 1, "taka": 200 * lvl})
		game.toast({"bn": "জিতেছেন! লেভেল %s শেষ।" % GS.digits(str(lvl)), "en": "You won! Level %d done." % lvl})
	else:
		game.toast({"bn": "এবার হলো না, আবার চেষ্টা করুন।", "en": "Not this time, try again."})
	GS.save_game()


func _tea(lvl: int) -> bool:
	_begin()
	var teas: Array = DB.mini.teas
	var good := 0
	var n := 3 + lvl / 3
	for i in n:
		_close()
		var order: Dictionary = teas[randi() % teas.size()]
		var v := _panel(GS.tt("হাশেম মামার চা স্টল · অর্ডার %s/%s", "Tea stall · order %s/%s") % [GS.digits(str(i + 1)), GS.digits(str(n))])
		var bark: Dictionary = DB.line(order.v)
		v.add_child(UITheme.label("“%s”" % GS.t(bark), 26, UITheme.INK, UITheme.bold))
		Audio.voice(order.v)
		var bar := _timer_bar()
		v.add_child(bar)
		var opts := []
		for t in teas:
			opts.append(GS.t(t))
		_choice_buttons(v, opts)
		var a := await _wait_answer(maxf(3.0, 8.0 - lvl * 0.45), bar)
		if a >= 0 and teas[a].id == order.id:
			good += 1
			Audio.sfx("pour", 0.7)
	_end()
	return good >= ceili(n * 0.75)


func _fish(lvl: int) -> bool:
	_begin()
	var v := _panel(GS.tt("পুকুরে মাছ ধরা · লেভেল %s", "Fishing · level %s") % GS.digits(str(lvl)))
	var info := UITheme.label(GS.tt("ফাতনা ডুবলেই টান দিন!", "Strike when the float dips!"), 24)
	v.add_child(info)
	var bob := Control.new()
	bob.custom_minimum_size = Vector2(0, 120)
	bob.set_meta("dip", 0.0)
	bob.draw.connect(func() -> void:
		var c := Vector2(bob.size.x * 0.5, 60 + 30 * float(bob.get_meta("dip")))
		bob.draw_rect(Rect2(0, 60, bob.size.x, 60), Color("6f9fb2"))
		bob.draw_circle(c, 14, UITheme.RED)
		bob.draw_circle(c + Vector2(0, -10), 6, UITheme.PAPER))
	v.add_child(bob)
	var pull := [false]
	var b := UITheme.button(GS.tt("টান দিন!", "Strike!"), func() -> void: pull[0] = true, UITheme.RED, 28)
	v.add_child(b)
	b.grab_focus.call_deferred()
	var caught := 0
	var miss := 0
	while caught < 3 and miss < 3:
		var wait := randf_range(1.5, 4.0)
		var t := 0.0
		pull[0] = false
		while t < wait and not pull[0]:
			await get_tree().process_frame
			t += get_process_delta_time()
			bob.set_meta("dip", 0.1 * sin(t * 6.0))
			bob.queue_redraw()
		if pull[0]:
			miss += 1
			info.text = GS.tt("তাড়াহুড়া! মাছ পালালো।", "Too early! It got away.")
			continue
		var window := maxf(0.35, 1.0 - lvl * 0.06)
		t = 0.0
		bob.set_meta("dip", 1.0)
		bob.queue_redraw()
		Audio.sfx("splash", 0.6)
		while t < window and not pull[0]:
			await get_tree().process_frame
			t += get_process_delta_time()
		if pull[0]:
			caught += 1
			Audio.voice("fish_catch")
			info.text = GS.tt("ধরছে! %s টা মাছ।", "Got one! %s fish.") % GS.digits(str(caught))
		else:
			miss += 1
			info.text = GS.tt("দেরি হয়ে গেলো!", "Too late!")
		bob.set_meta("dip", 0.0)
	_end()
	return caught >= 3


func _football(lvl: int) -> bool:
	_begin()
	var goals := 0
	for i in 5:
		_close()
		var v := _panel(GS.tt("পেনাল্টি · শট %s/৫ · গোল %s", "Penalty · shot %s/5 · goals %s") % [GS.digits(str(i + 1)), GS.digits(str(goals))])
		v.add_child(UITheme.label(GS.tt("কোন দিকে মারবেন?", "Where do you shoot?"), 24))
		_choice_buttons(v, [GS.tt("বামে", "Left"), GS.tt("মাঝে", "Centre"), GS.tt("ডানে", "Right")])
		var a := await _wait_answer()
		var keeper := randi() % 3
		if randf() < 0.25 + lvl * 0.04:
			keeper = a
		if a != keeper:
			goals += 1
			Audio.voice("goal")
			game.toast({"bn": "গোওওল!", "en": "Gooooal!"})
		else:
			Audio.sfx("boo", 0.5)
			game.toast({"bn": "গোলকিপার ধরে ফেললো!", "en": "The keeper saved it!"})
		await get_tree().create_timer(1.0).timeout
	_end()
	return goals >= 3


func _race(lvl: int) -> bool:
	var r: PackedVector2Array = DB.roads[[0, 1, 9][lvl % 3]]
	var start: Vector2 = r[0] if r[0].distance_to(game.player_pos()) < r[r.size() - 1].distance_to(game.player_pos()) else r[r.size() - 1]
	var v: Vehicle = game.pop.spawn_vehicle("rickshaw", game.player_pos() + Vector2(2, 0))
	if game.player.vehicle == null:
		v.enter_player(game.player)
	Audio.voice("race_go")
	var pts: Array = []
	for i in range(0, r.size(), maxi(1, r.size() / 4)):
		pts.append(r[i])
	if start == r[r.size() - 1]:
		pts.reverse()
	var limit := 95.0 - lvl * 4.0
	var t := 0.0
	var idx := 0
	game.mission_markers = [pts[0]]
	while idx < pts.size() and t < limit:
		await get_tree().process_frame
		t += get_process_delta_time()
		game.hud.set_extra(GS.tt("রিকশা রেস · সময় %s", "Rickshaw race · time %s") % GS.digits(str(int(limit - t))))
		if game.player_pos().distance_to(pts[idx]) < 9.0:
			idx += 1
			Audio.sfx("checkpoint", 0.7)
			if idx < pts.size():
				game.mission_markers = [pts[idx]]
	game.mission_markers = []
	game.hud.set_extra("")
	return idx >= pts.size()
