class_name Director
extends Node
## Story director, ported from the web version's director.ts: runs the 7 chapters and 63
## objectives from data/story.json (goto, talk, cutscene, fight, interact, drive, escape,
## follow, minigame) with coroutines instead of promises.

const RUMOR_SPOTS := [Vector2(32, 40), Vector2(-4, 0), Vector2(-43, 77)]
const PROJECT_SPOTS := {"road": "constructionRoad", "roadCheap": "constructionRoad", "bridge": "constructionBridge"}

var game: Node
var phase := "idle"
var obj: Dictionary = {}
var remaining: Array = []
var total_spots := 0
var route: Array = []
var route_i := 0
var time_left := 0.0
var stage := 0
var forced := false
var outside := 0.0
var gen := 0


func setup(g: Node) -> void:
	game = g


func chapter() -> Dictionary:
	var n: int = GS.s.chapter
	return DB.story.chapters[n - 1] if n >= 1 and n <= DB.story.chapters.size() else {}


func visit_active() -> bool:
	return phase == "active" and obj.get("kind", "") == "interact" and obj.get("what", "") == "visit"


func chase_active() -> bool:
	return obj.get("kind", "") == "escape" and phase != "idle"


func _place(p: Variant) -> Vector2:
	return DB.place(p)


func begin(fresh: bool) -> void:
	gen += 1
	var g := gen
	if GS.s.chapter > DB.story.chapters.size():
		phase = "ended"
		_objective_changed()
		return
	var ch := chapter()
	if fresh or GS.s.objective == 0:
		GS.s.season = ch.season
		game.set_env({"season": ch.season})
		await game.chapter_card(ch)
		if g != gen:
			return
	await _start_objective()


func jump_to(n: int) -> void:
	GS.s.chapter = n
	GS.s.objective = 0
	GS.s.ending = null
	phase = "busy"
	obj = {}
	await begin(true)


func force_complete() -> void:
	forced = true


func _next_valid(from: int) -> int:
	var ch := chapter()
	var list: Array = ch.get("objectives", [])
	for i in range(from, list.size()):
		var o: Dictionary = list[i]
		if not o.has("when") or GS.eval_when(o.when):
			return i
	return -1


func _start_objective() -> void:
	var g := gen
	var idx := _next_valid(GS.s.objective)
	if idx < 0:
		await _finish_chapter()
		return
	GS.s.objective = idx
	var ch := chapter()
	obj = ch.objectives[idx]
	GS.s.objective_id = obj.id
	phase = "busy"
	stage = 0
	forced = false
	outside = 0.0
	_objective_changed()
	game.hud.set_extra("")
	if obj.has("setup"):
		var su: Dictionary = obj.setup
		if su.has("season"):
			GS.s.season = su.season
		game.set_env(su)
		if su.has("spawnAt"):
			game.teleport(_place(su.spawnAt))
	if obj.has("as") and GS.s.active != obj.as:
		GS.unlock(obj.as)
		await game.switch_to(obj.as)
		if g != gen:
			return
	if obj.has("intro"):
		await _run_dialog(obj.intro)
	if g != gen:
		return
	_activate()
	phase = "active"


func _objective_changed() -> void:
	if obj.is_empty() or phase == "ended":
		game.objective_text = ""
		game.hud.set_objective(0, GS.tt("গল্প শেষ। ইচ্ছেমতো ঘুরে বেড়ান, গ্রাম সফর করুন।", "Story complete. Roam freely and visit the villages."))
		game.mission_markers = []
		return
	game.objective_text = obj.text
	game.hud.set_objective(GS.s.chapter, GS.t(obj.text))


func _progress(done: int, total: int) -> void:
	if total > 1:
		game.hud.set_extra(GS.tt("অগ্রগতি %s/%s", "Progress %s/%s") % [GS.digits(str(done)), GS.digits(str(total))])


func _activate() -> void:
	game.story_prompt = ""
	var k: String = obj.kind
	match k:
		"goto", "cutscene", "fight", "minigame":
			game.mission_markers = [_place(obj.at)]
		"talk":
			var at := _place(obj.at)
			game.pop.story_npc(obj.npc, at)
			game.mission_markers = [at]
		"interact":
			remaining = resolve_spots(obj.spots)
			total_spots = remaining.size()
			var what: String = obj.what
			if what == "rumor":
				for p in remaining:
					game.pop.story_npc("villager", p, "phone")
			elif what == "goat":
				game.pop.story_npc("villager", remaining[0], "goat")
			elif what == "relief":
				game.pop.spawn_vehicle("van", Vector2(-52, -46))
			elif what == "visit":
				for s in DB.map.visit_spots:
					var at := Vector2(s.at[0], s.at[1])
					if s.kind == "hug":
						game.pop.story_npc("elder", at, "greet")
					elif s.kind == "handshake":
						game.pop.story_npc("krishok", at, "greet")
					else:
						for o in [Vector2.ZERO, Vector2(1.1, 0.5), Vector2(-1.0, 0.7)]:
							game.pop.story_npc("boy", at + o, "greet")
			game.mission_markers = remaining.duplicate()
			if obj.has("timeLimit"):
				time_left = obj.timeLimit
			_progress(0, total_spots)
		"round":
			remaining = round_spots(obj)
			total_spots = remaining.size() + GS.s.rounds.get(obj.id, []).size()
			round_done = GS.s.rounds.get(obj.id, []).size()
			if "--smoke" in OS.get_cmdline_user_args():
				print("SMOKE round %s stops=%d" % [obj.id, remaining.size()])
			game.mission_markers = remaining.duplicate()
			_progress(round_done, total_spots)
		"drive":
			var st := _place(obj.start)
			game.pop.spawn_vehicle(obj.vehicle, st)
			game.mission_markers = [st]
			route = []
			for p in obj.route:
				route.append(_place(p))
			route_i = 0
		"escape":
			game.pop.start_chase()
			game.mission_markers = [_place(obj.to)]
			time_left = obj.time
			Audio.music("tension")
		"follow":
			route = []
			for p in obj.route:
				route.append(_place(p))
			var pr := PackedVector2Array()
			for p in route:
				pr.append(p)
			game.pop.start_procession(pr)
			game.mission_markers = []


var round_done := 0
var _round_npc_t := 0.0


## Stops of a long round that are not done yet: village bazars by ring, or house doors.
func round_spots(o: Dictionary) -> Array:
	var spec: String = o.spots
	var out: Array = []
	var parts := spec.split(":", true, 1)
	if parts[0] == "bazars":
		var rings := parts[1].split(",")
		for b: Dictionary in DB.bazars:
			var v := DB.village_by_id(b.village)
			var ring := "union" if not v.get("outer", false) else ("ring2" if int(v.get("ring", 1)) == 2 else "ring1")
			if "all" in rings or ring in rings:
				out.append(b.at)
	elif parts[0] == "doors":
		for item in parts[1].split(","):
			var vc := item.split(":")
			var list: Array = game.world.doors.get(vc[0], [])
			var want := mini(int(vc[1]), list.size())
			var step := maxf(1.0, float(list.size()) / maxf(1.0, want))
			for i in want:
				out.append(list[int(i * step)])
	var done: Array = GS.s.rounds.get(o.id, [])
	var left: Array = []
	for p: Vector2 in out:
		if not done.has(_key(p)):
			left.append(p)
	# visit order: nearest-neighbour tour from the player, so the markers read as a route
	var tour: Array = []
	var cur: Vector2 = game.player_pos()
	while not left.is_empty():
		var bi := 0
		for i in left.size():
			if (left[i] as Vector2).distance_to(cur) < (left[bi] as Vector2).distance_to(cur):
				bi = i
		cur = left[bi]
		tour.append(cur)
		left.remove_at(bi)
	return tour


static func _key(p: Vector2) -> String:
	return "%d,%d" % [int(round(p.x)), int(round(p.y))]


func _round_speaker(i: int) -> Dictionary:
	var pool: Array = obj.local
	return pool[i % pool.size()]


func _tick_round(delta: float) -> void:
	# a speaker waits at the next few stops (spawned near the player only)
	_round_npc_t -= delta
	if _round_npc_t <= 0.0:
		_round_npc_t = 0.8
		game.pop.drop_story(game.player_pos(), 70.0)
		for j in mini(4, remaining.size()):
			var p: Vector2 = remaining[j]
			if _near(p, 45.0):
				var l := _round_speaker(round_done + j)
				game.pop.story_npc(l.s, p)
	var i := -1
	for j in remaining.size():
		if _near(remaining[j], 3.6):
			i = j
			break
	game.story_prompt = GS.t(obj.label) if i >= 0 else ""
	if forced:
		_run(func() -> void:
			for p: Vector2 in remaining:
				_mark_round(p)
			remaining = [])
		return
	if i >= 0 and game.controls.consume("interact"):
		game.story_prompt = ""
		var spot: Vector2 = remaining[i]
		phase = "busy"
		var local := _round_speaker(round_done)
		var reply: Dictionary = obj.reply[round_done % obj.reply.size()]
		await game.lines([local, reply], spot)
		remaining.remove_at(i)
		_mark_round(spot)
		game.pop.drop_story(spot, 1.5, true)
		GS.apply_fx(obj.get("fx", {}))
		game.interact_fx("round", spot)
		game.mission_markers = remaining.duplicate()
		_progress(round_done, total_spots)
		GS.save_game()
		phase = "active"
		if remaining.is_empty():
			_run(func() -> void: pass)


func _mark_round(p: Vector2) -> void:
	if not GS.s.rounds.has(obj.id):
		GS.s.rounds[obj.id] = []
	GS.s.rounds[obj.id].append(_key(p))
	round_done += 1


func resolve_spots(spots: Variant) -> Array:
	var out: Array = []
	if spots is String:
		match spots:
			"posters":
				for w in range(1, 10):
					if not GS.s.posters_placed.has(w):
						out.append(DB.poster_spot(w))
			"rumors":
				out = RUMOR_SPOTS.duplicate()
			"visit":
				for s in DB.map.visit_spots:
					out.append(Vector2(s.at[0], s.at[1]))
			"relief":
				for w in DB.mini.relief_wards:
					out.append(DB.ward_hubs[int(w) - 1] + Vector2(4, 4))
			"projects":
				var seen := {}
				for p in _pending_projects():
					var spot := _project_spot(p)
					var key := "%d,%d" % [int(spot.x), int(spot.y)]
					if not seen.has(key):
						seen[key] = true
						out.append(spot)
				if out.is_empty():
					out.append(DB.loc.upOffice + Vector2(6, 6))
		return out
	for p in spots:
		out.append(_place(p))
	return out


func _project_spot(p: String) -> Vector2:
	if PROJECT_SPOTS.has(p):
		return DB.loc[PROJECT_SPOTS[p]]
	if p == "tubewell":
		return DB.ward_hubs[0] + Vector2(12, 10)
	return DB.loc.school + Vector2(10, 8)


func _pending_projects() -> Array:
	if not GS.s.budget is Dictionary:
		return []
	var out: Array = []
	for p in GS.budget_projects(GS.s.budget):
		if p != "relief" and not GS.s.built.has(p):
			out.append(p)
	return out


func _near(q: Vector2, r: float) -> bool:
	return game.player_pos().distance_to(q) < r


func _process(delta: float) -> void:
	if phase != "active" or obj.is_empty() or not game.playing:
		return
	match obj.kind:
		"goto":
			if forced or _near(_place(obj.at), obj.get("r", 6.0)):
				_run(_arrive)
		"cutscene":
			if forced or _near(_place(obj.at), 14.0):
				_run(_cutscene)
		"talk":
			var close := _near(_place(obj.at), 3.6)
			game.story_prompt = GS.tt("কথা বলুন", "Talk") if close else ""
			if forced or (close and game.controls.consume("interact")):
				game.story_prompt = ""
				_run(_talk)
		"fight":
			var at := _place(obj.at)
			var boss: bool = obj.get("boss", false)
			var total: int = int(obj.enemies) + (1 if boss else 0)
			if stage == 0 and (forced or _near(at, 16.0)):
				stage = 1
				phase = "busy"
				_fight_start(at, boss)
			elif stage == 2:
				_progress(total - game.pop.enemies_left(), total)
				if forced or game.pop.enemies_left() == 0:
					_run(_fight_end)
		"interact":
			_tick_interact(delta)
		"round":
			_tick_round(delta)
		"drive":
			_tick_drive()
		"escape":
			time_left -= delta
			game.hud.set_extra(GS.tt("সময় %s সেকেন্ড", "Time %s s") % GS.digits(str(int(ceil(time_left)))))
			var got: bool = game.pop.caught_flag or time_left <= 0.0
			if forced or _near(_place(obj.to), 9.0):
				_run(_escaped)
			elif got:
				_run(_caught)
		"follow":
			var lp: Variant = game.pop.leader_pos()
			if lp is Vector2 and not _near(lp, obj.radius):
				outside += delta
				if outside > 0.2:
					game.story_prompt = ""
					game.hud.set_extra(GS.tt("মিছিলের কাছে থাকুন!", "Stay with the procession!"))
			else:
				outside = 0.0
				game.hud.set_extra("")
			if lp is Vector2:
				game.mission_markers = [lp]
			if forced or game.pop.procession_done():
				_run(func() -> void: game.pop.stop_procession())
		"minigame":
			var close := _near(_place(obj.at), 5.0)
			game.story_prompt = GS.tt("শুরু করুন", "Start") if close else ""
			if forced or (close and game.controls.consume("interact")):
				game.story_prompt = ""
				game.mission_markers = []
				_run(func() -> void: await _run_minigame(obj.game, obj.get("hard", false)))


func _arrive() -> void:
	if obj.has("arrive"):
		await _run_dialog(obj.arrive)


func _cutscene() -> void:
	await _run_dialog(obj.dialog, _place(obj.at))
	if obj.id == "c7_verdict":
		await _verdict()


func _talk() -> void:
	if obj.id == "c6_promises":
		await _promise_review()
	else:
		await _run_dialog(obj.dialog, _place(obj.at))


func _fight_start(at: Vector2, boss: bool) -> void:
	if obj.has("arrive"):
		await _run_dialog(obj.arrive, at)
	game.pop.spawn_fight(at, int(obj.enemies), int(obj.get("allies", 0)), boss)
	Audio.music("tension")
	game.mission_markers = []
	phase = "active"
	stage = 2


func _fight_end() -> void:
	game.pop.end_fight()
	Audio.music("explore")


func _escaped() -> void:
	game.pop.stop_chase()
	Audio.music("explore")
	GS.set_flag("escaped")
	game.toast({"bn": "পালাতে পেরেছো! কিন্তু সুমনের দলের কয়েকজন ধরা পড়েছে।", "en": "You got away! But some of Sumon's boys were caught."})


func _caught() -> void:
	game.pop.stop_chase()
	Audio.music("explore")
	GS.set_flag("caught")
	GS.s.arrests += 1
	await game.caught_sequence()


func _tick_drive() -> void:
	var in_v: bool = game.player.vehicle != null and game.player.vehicle.kind == obj.vehicle
	if stage == 0:
		if in_v or forced:
			stage = 1
			if obj.has("music"):
				Audio.set_vehicle_song(true)
			game.mission_markers = [route[0]]
	else:
		if forced:
			route_i = route.size()
		elif _near(route[route_i], 8.0):
			route_i += 1
			Audio.sfx("checkpoint", 0.7)
			if route_i < route.size():
				game.mission_markers = [route[route_i]]
		_progress(route_i, route.size())
		if route_i >= route.size():
			_run(func() -> void: pass)


func _tick_interact(delta: float) -> void:
	var what: String = obj.what
	if obj.has("timeLimit"):
		time_left -= delta
		game.hud.set_extra(GS.tt("সময় %s সেকেন্ড · বাকি %s", "Time %s s · %s left") % [GS.digits(str(int(ceil(time_left)))), GS.digits(str(remaining.size()))])
		if time_left <= 0.0:
			game.toast({"bn": "সময় শেষ! আবার চেষ্টা করো।", "en": "Out of time! Try again."})
			remaining = resolve_spots(obj.spots)
			time_left = obj.timeLimit
			game.mission_markers = remaining.duplicate()
			return
	if forced:
		while not remaining.is_empty():
			_complete_spot(0)
	else:
		var i := -1
		for j in remaining.size():
			if _near(remaining[j], 6.0 if what == "relief" else 3.4):
				i = j
				break
		var visit_kind := ""
		if what == "visit" and i >= 0:
			for s in DB.map.visit_spots:
				if Vector2(s.at[0], s.at[1]).distance_to(remaining[i]) < 0.1:
					visit_kind = s.kind
		var labels := {"poster": GS.tt("পোস্টার লাগাও", "Put up poster"), "rumor": GS.tt("গুজব যাচাই", "Check the rumour"), "file": GS.tt("ফাইল নাও", "Take file"),
			"receipt": GS.tt("রসিদ নাও", "Take receipt"), "relief": GS.tt("ত্রাণ দাও", "Hand out relief"), "nomination": GS.tt("মনোনয়ন জমা দাও", "File nomination"),
			"bed": GS.tt("ঘুমাও", "Sleep"), "inaugurate": GS.tt("উদ্বোধন করো", "Inaugurate"), "goat": GS.tt("ছাগল ধরো", "Catch the goat"),
			"hug": GS.tt("কোলাকুলি", "Embrace"), "handshake": GS.tt("হাত মেলাও", "Shake hands"), "chocolate": GS.tt("চকলেট দাও", "Give chocolate")}
		game.story_prompt = labels.get(visit_kind if visit_kind != "" else what, GS.tt("করুন", "Do it")) if i >= 0 else ""
		if i >= 0 and game.controls.consume("interact"):
			game.story_prompt = ""
			if what == "visit" and visit_kind != "":
				var spot: Vector2 = remaining[i]
				_complete_spot(i)
				phase = "busy"
				await _story_greet(visit_kind, spot)
				phase = "active"
				if remaining.is_empty():
					_finish_interact()
				return
			if what == "rumor":
				var spot: Vector2 = remaining[i]
				var ri := 0
				for j in RUMOR_SPOTS.size():
					if RUMOR_SPOTS[j].distance_to(spot) < 0.1:
						ri = j
				_complete_spot(i)
				phase = "busy"
				await game.lines(DB.mini.rumor_talk[ri], spot)
				phase = "active"
				if remaining.is_empty():
					_finish_interact()
				return
			_complete_spot(i)
	if remaining.is_empty():
		_finish_interact()


func _story_greet(kind: String, spot: Vector2) -> void:
	var partners: Array = []
	for k in game.pop.story:
		var n: NPC = game.pop.story[k]
		if is_instance_valid(n) and n.ground_pos().distance_to(spot) < (2.5 if kind == "chocolate" else 0.6):
			partners.append(n)
	if partners.is_empty():
		return
	await game.pop.greet(kind, partners[0], partners)


func _finish_interact() -> void:
	_run(func() -> void:
		if obj.what == "bed":
			await game.sleep_fx())


func _complete_spot(i: int) -> void:
	var spot: Vector2 = remaining[i]
	remaining.remove_at(i)
	var what: String = obj.what
	if what == "poster":
		for w in range(1, 10):
			if DB.poster_spot(w).distance_to(spot) < 0.1 and not GS.s.posters_placed.has(w):
				GS.s.posters_placed.append(w)
		game.world.refresh_posters()
	elif what == "inaugurate":
		var projects := _pending_projects()
		var any := false
		for p in projects:
			if _project_spot(p).distance_to(spot) < 0.1:
				GS.s.built.append(p)
				game.build(p)
				any = true
		if not any and projects.is_empty():
			GS.set_flag("emptyPlaque")
			GS.apply_fx({"sotota": -4, "astha": -4})
			game.toast({"bn": "প্রকল্প নেই, শুধু ফলক উন্মোচন! মানুষ হাসছে।", "en": "No project, just a plaque unveiled! People are laughing."})
	elif what == "goat":
		game.build("goatSaved")
	game.interact_fx(what, spot)
	game.mission_markers = remaining.duplicate()
	_progress(total_spots - remaining.size(), total_spots)


func _run_minigame(id: String, hard: bool) -> void:
	if id == "count":
		var recount := GS.flag("needRecount") and not GS.flag("recountDone")
		var v := GS.compute_votes()
		if recount:
			var fake := maxi(600, v.kalu - v.rahim + 120)
			v.kalu = maxi(0, v.kalu - fake)
			GS.set_flag("recountDone")
			GS.set_flag("needRecount", false)
		GS.s.votes = v
		await game.mini.show_count(v, recount)
		if not recount and v.rahim <= v.kalu:
			GS.set_flag("needRecount")
		else:
			GS.set_flag("won")
		return
	var r: Dictionary = _fake(id) if forced else await game.mini.run(id, hard)
	match id:
		"speech":
			var sc: float = r.get("score", 0.5)
			GS.apply_fx({"astha": int(round(sc * 14)) - 2})
			if sc >= 0.7:
				GS.set_flag("speechGreat")
		"live":
			GS.apply_fx({"astha": int(round(r.get("score", 0.5) * 6))})
		"budget":
			if r.has("budget"):
				GS.s.budget = r.budget
				GS.apply_fx(GS.budget_fx(r.budget))
				for p in GS.budget_projects(r.budget):
					if p != "relief":
						game.build("site_" + p)
		"stealth":
			GS.set_flag("docsCaught" if r.get("caught", false) else "docsHidden")


func _fake(id: String) -> Dictionary:
	if id == "budget":
		return {"ok": true, "budget": {"road": 2500000, "bridge": 3000000, "tubewell": 1000000, "school": 1500000, "relief": 2000000, "pocket": 0}}
	if id == "stealth":
		return {"ok": true, "caught": false}
	return {"ok": true, "score": 0.8}


func _promise_review() -> void:
	var ls: Array = [{"s": "krishok", "bn": "চেয়ারম্যান সাহেব, ভোটের আগে যা কইছিলেন, সব মনে আছে তো?", "en": "Chairman Saheb, you remember everything you said before the vote, right?", "v": "c6_promises_0"}]
	var names := {"road": ["পাকা রাস্তা", "the paved road", "krishok"], "school": ["স্কুলের চাল", "the school roof", "nani"], "bridge": ["নতুন সেতু", "the new bridge", "jele"], "tubewell": ["নিরাপদ নলকূপ", "safe tube-wells", "teacher"]}
	var kept := 0
	var broken := 0
	for p in GS.s.promises:
		if not names.has(p):
			continue
		var n: Array = names[p]
		var ok: bool = GS.s.built.has(p) or (p == "road" and GS.s.built.has("roadCheap"))
		if ok:
			kept += 1
			ls.append({"s": n[2], "bn": "%s হইছে! কথা রাখছেন, চেয়ারম্যান সাহেব।" % n[0], "en": "%s is done! You kept your word, Chairman Saheb." % n[1].capitalize()})
		else:
			broken += 1
			ls.append({"s": n[2], "bn": "%s কই গেলো? ভোটের আগে তো কথা দিছিলেন!" % n[0], "en": "Where is %s? You promised before the vote!" % n[1]})
	if GS.s.promises.is_empty():
		ls.append({"s": "hashem", "bn": "আপনে তো বেশি কথা দেন নাই, তাই কেউ রাগও করে নাই। চালাক মানুষ!", "en": "You didn't promise much, so nobody's angry. Clever man!"})
	if GS.s.built.has("roadCheap"):
		ls.append({"s": "krishok", "bn": "রাস্তা তো হইলো, কিন্তু এক বর্ষাতেই গর্ত! মাছ চাষ করা যাইবো।", "en": "The road came, but one monsoon and it's full of potholes! We can farm fish in it."})
	ls.append({"s": "rahim", "bn": "যা বলেছি, চেষ্টা করেছি। বাকিটাও হবে, হিসাব দেয়ালে টাঙানো আছে।" if kept >= broken else "আমি দুঃখিত। কথা বেশি দিয়েছি, কাজ কম করেছি। সামনে শুধরে নিবো।",
		"en": "I tried to do what I said. The rest will come, the accounts are on the wall." if kept >= broken else "I'm sorry. I promised too much and did too little. I'll do better."})
	GS.apply_fx({"astha": kept * 5 - broken * 6, "sotota": 2 if broken > kept else 3})
	await game.lines(ls, Vector2(0, 10))


func _verdict() -> void:
	var id := GS.decide_ending()
	GS.s.ending = id
	await game.ending(id, DB.story.endings[id])


func _run_dialog(d: Dictionary, at: Variant = null) -> void:
	var choice: int = await game.dialog_ui(d, at)
	if d.has("choices") and choice >= 0:
		var c: Dictionary = d.choices[choice]
		GS.apply_fx(c.get("fx", {}))
		for f in c.get("flags", []):
			GS.set_flag(f)
		if c.has("promise") and not GS.s.promises.has(c.promise):
			GS.s.promises.append(c.promise)
		if c.has("reply"):
			await game.lines(c.reply, at)
	if d.has("after"):
		await game.lines(d.after, at)


func _run(fn: Callable) -> void:
	if phase != "active":
		return
	phase = "busy"
	var o := obj
	var g := gen
	await fn.call()
	if g == gen:
		await _complete(o)


func _complete(o: Dictionary) -> void:
	var g := gen
	game.mission_markers = []
	game.story_prompt = ""
	Audio.set_vehicle_song(game.player.vehicle != null and game.player.vehicle.kind != "nouka")
	if o.has("outro"):
		await _run_dialog(o.outro)
	if g != gen:
		return
	if o.has("done"):
		var d: Dictionary = o.done
		GS.apply_fx(d.get("fx", {}))
		for f in d.get("flags", []):
			GS.set_flag(f)
		for c in d.get("unlock", []):
			GS.unlock(c)
		for b in d.get("build", []):
			game.build(b)
		if d.has("time"):
			if d.time < GS.s.time_of_day:
				GS.s.day += 1
			GS.s.time_of_day = d.time
		if d.has("note") and not GS.s.notes_seen.has(d.note):
			GS.s.notes_seen.append(d.note)
			await game.show_note(d.note)
			if g != gen:
				return
	if o.has("as"):
		GS.unlock(o.as)
	game.pop.clear_story()
	GS.s.objective += 1
	GS.save_game()
	GS.changed.emit()
	if GS.s.ending != null:
		GS.s.chapter = DB.story.chapters.size() + 1
		GS.s.objective = 0
		phase = "ended"
		obj = {}
		_objective_changed()
		GS.save_game()
		return
	await _start_objective()


func _finish_chapter() -> void:
	var g := gen
	GS.s.chapter += 1
	GS.s.objective = 0
	GS.s.day += 1
	GS.save_game()
	if GS.s.chapter > DB.story.chapters.size():
		phase = "ended"
		obj = {}
		_objective_changed()
		return
	var ch := chapter()
	GS.s.season = ch.season
	game.set_env({"season": ch.season})
	await game.chapter_card(ch)
	if g != gen:
		return
	await _start_objective()
