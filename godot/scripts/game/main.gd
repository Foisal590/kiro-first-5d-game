extends Node3D
## Game hub: loading, title, world, player, camera, HUD, population, GPS, prompts, story
## director and mini-games. Implements the story API the Director calls.

var controls := Controls.new()
var world: World
var sky: SkyRig
var rig: CameraRig
var player: Player
var hud: HUD
var menus: Menus
var dialog: DialogueBox
var pop: Population
var director: Director
var mini: Minigames
var nav := RoadNav.new()
var shot := ""
var ready_done := false
var playing := false
var busy := false
var waypoint_set := false
var waypoint := Vector2.ZERO
var waypoint_name := ""
var mission_markers: Array = []
var gps_route := PackedVector2Array()
var objective_text: Variant = ""
var story_prompt := ""
var _hitstop := 0.0
var _gps_t := 0.0
var _village_t := 0.0
var _last_village := ""
var _beacon: MeshInstance3D
var _mission_beacon: MeshInstance3D
var _arrow3d: MeshInstance3D
var _title_rahim: Humanoid
var _title_light: OmniLight3D
var _lantern: OmniLight3D
var _interact_cb: Callable
var _auto_q := 0.0
var _fps_t := 0.0
var _fps_n := 0
var _up_block := 10.0
var _drops := 0
var _scale_base := 1.0


func _ready() -> void:
	process_priority = 100
	shot = _query("shot")
	UITheme.build()
	menus = Menus.new()
	add_child(menus)
	menus.setup(self)
	menus.show_loading()
	rig = CameraRig.new()
	add_child(rig)
	sky = SkyRig.new()
	add_child(sky)
	world = World.new()
	world.progress.connect(func(p: float, _l: String) -> void: menus.set_loading(p))
	add_child(world)
	await world.build()
	add_child(GroundCover.new())
	nav.build()
	player = Player.new()
	add_child(player)
	player.setup(self, "rahim")
	rig.target = player
	sky.follow = rig.cam
	pop = Population.new()
	add_child(pop)
	pop.setup(self)
	hud = HUD.new()
	add_child(hud)
	hud.setup(self)
	dialog = DialogueBox.new()
	hud.root.add_child(dialog)
	director = Director.new()
	add_child(director)
	director.setup(self)
	mini = Minigames.new()
	add_child(mini)
	mini.setup(self)
	_make_markers()
	_lantern = OmniLight3D.new()
	_lantern.light_color = Color("ffd9a0")
	_lantern.omni_range = 16.0
	_lantern.omni_attenuation = 1.4
	_lantern.light_energy = 0.0
	add_child(_lantern)
	apply_quality()
	menus.set_loading(1.0)
	ready_done = true
	if "--smoke" in OS.get_cmdline_user_args():
		await _smoke()
		return
	if "--roadcheck" in OS.get_cmdline_user_args():
		_roadcheck()
		get_tree().quit()
		return
	if "--songcheck" in OS.get_cmdline_user_args():
		await _songcheck()
		return
	if shot != "":
		await _shot_setup()
		return
	to_title()


func _query(key: String) -> String:
	if OS.has_feature("web"):
		return str(JavaScriptBridge.eval("new URLSearchParams(location.search).get('%s') || ''" % key))
	for a in OS.get_cmdline_user_args():
		if a.begins_with("--%s=" % key):
			return a.split("=", true, 1)[1]
	return ""


func _signal_ready() -> void:
	if OS.has_feature("web"):
		JavaScriptBridge.eval("document.title = 'ready'")


# ---------------------------------------------------------------- title and flow

func to_title() -> void:
	playing = false
	get_tree().paused = false
	dialog.close()
	hud.root.visible = false
	controls.enabled = false
	Audio.set_campaign(false)
	Audio.music("title")
	sky.set_hour(17.1)
	var at: Vector2 = DB.loc.upOffice + Vector2(2.5, 9.5)
	player.visible = false
	if _title_rahim == null:
		_title_rahim = Humanoid.create("rahim")
		add_child(_title_rahim)
	_title_rahim.visible = true
	_title_rahim.position = Vector3(at.x, DB.ground_at(at.x, at.y), at.y)
	_title_rahim.rotation.y = -0.45
	_title_rahim.play("wave", 2.2)
	var head := _title_rahim.position + Vector3(0, 1.45, 0)
	if _title_light == null:
		_title_light = OmniLight3D.new()
		add_child(_title_light)
	_title_light.visible = true
	_title_light.omni_range = 7.0
	_title_light.light_energy = 1.6
	_title_light.light_color = Color("fff1dc")
	_title_light.position = head + Vector3(-1.4, 0.8, 2.6)
	rig.target = _title_rahim
	rig.cine(head + Vector3(-1.05, 0.05, 2.35), head + Vector3(-0.62, -0.18, 0))
	rig.snap()
	menus.hide_loading()
	menus.title()
	var action: String = await menus.picked
	menus.clear()
	_title_rahim.visible = false
	_title_light.visible = false
	rig.target = player
	player.visible = true
	rig.release()
	if action == "continue" and GS.load_game():
		start_game(false)
	elif action.begins_with("chapter:"):
		GS.load_game()
		GS.s.chapter = int(action.split(":")[1])
		GS.s.objective = 0
		GS.s.ending = null
		start_game(true)
	else:
		GS.new_game()
		start_game(true)


func start_game(fresh: bool) -> void:
	playing = true
	hud.root.visible = true
	controls.enabled = true
	world.set_season(GS.s.season)
	world.refresh_posters()
	world.refresh_lanterns()
	for b in GS.s.built:
		build(b)
	switch_to(GS.s.active, true)
	var spawn: Vector2 = DB.loc.rahimHouse + Vector2(6, 2)
	player.teleport(spawn, 0.0)
	rig.set_heading(player.heading)
	rig.snap()
	Audio.music("explore")
	hud.update_meters()
	director.begin(fresh or GS.s.objective == 0)


func resume() -> void:
	get_tree().paused = false


func open_pause() -> void:
	if not playing:
		return
	get_tree().paused = true
	menus.pause_menu()


func open_map() -> void:
	if not playing:
		return
	get_tree().paused = true
	var ms := MapScreen.new(self)
	ms.process_mode = Node.PROCESS_MODE_ALWAYS
	menus.root.add_child(ms)
	await ms.closed
	ms.queue_free()
	get_tree().paused = false


func open_memes() -> void:
	if playing:
		menus.memes()


func open_switch() -> void:
	if playing and not busy:
		menus.switch_menu()


func switch_to(id: String, instant := false) -> void:
	if not GS.s.unlocked.has(id):
		return
	if player.vehicle:
		player.vehicle.exit_player()
	GS.s.active = id
	if player.char_id != id:
		if not instant and GS.settings.camera_motion == "full":
			var up := player.position + Vector3(0, 40, 0)
			rig.cine(up + Vector3(0, 0, 12), player.position)
			await get_tree().create_timer(0.8).timeout
		player.set_character(id)
		rig.release()


func apply_quality() -> void:
	var q: String = GS.settings.quality
	if q == "auto":
		q = "medium" if GS.is_mobile else "high"
	var vp := get_viewport()
	# Phones (native or browser) render 3D near 1400 px wide; the HUD stays sharp at full DPI.
	var base := 1.0
	if GS.is_mobile:
		var w := float(DisplayServer.window_get_size().x)
		base = clampf(1400.0 / maxf(w, 1.0), 0.5, 1.0) * (0.85 if q == "low" else 1.0)
	_scale_base = base
	vp.scaling_3d_scale = base * [0.7, 0.85, 1.0][GS.perf_level]
	vp.msaa_3d = Viewport.MSAA_2X if q == "high" else Viewport.MSAA_DISABLED
	sky.apply_quality()
	Engine.max_fps = 60 if GS.is_mobile else 0


# ---------------------------------------------------------------- GPS and markers

func player_pos() -> Vector2:
	if player.vehicle:
		return Vector2(player.vehicle.position.x, player.vehicle.position.z)
	return player.ground_pos()


func player_heading() -> float:
	return player.vehicle.rotation.y if player.vehicle else player.heading


func set_waypoint(p: Vector2, name_text: String) -> void:
	waypoint_set = true
	waypoint = p
	waypoint_name = name_text
	gps_route = nav.route(player_pos(), p)
	_gps_t = 1.0
	toast({"bn": "রুট সেট: " + name_text, "en": "Route set: " + name_text})


func clear_waypoint() -> void:
	waypoint_set = false
	_gps_t = 0.0


func _make_markers() -> void:
	var bm := StandardMaterial3D.new()
	bm.shading_mode = BaseMaterial3D.SHADING_MODE_UNSHADED
	bm.transparency = BaseMaterial3D.TRANSPARENCY_ALPHA
	bm.albedo_color = Color(UITheme.MARIGOLD, 0.32)
	bm.disable_fog = true
	bm.cull_mode = BaseMaterial3D.CULL_DISABLED
	var cyl := CylinderMesh.new()
	cyl.top_radius = 0.9
	cyl.bottom_radius = 0.9
	cyl.height = 70.0
	cyl.radial_segments = 12
	cyl.cap_top = false
	cyl.cap_bottom = false
	_beacon = MeshInstance3D.new()
	_beacon.mesh = cyl
	_beacon.material_override = bm
	_beacon.cast_shadow = GeometryInstance3D.SHADOW_CASTING_SETTING_OFF
	_beacon.visible = false
	add_child(_beacon)
	var mm := bm.duplicate() as StandardMaterial3D
	mm.albedo_color = Color(UITheme.RED, 0.38)
	_mission_beacon = MeshInstance3D.new()
	_mission_beacon.mesh = cyl
	_mission_beacon.material_override = mm
	_mission_beacon.cast_shadow = GeometryInstance3D.SHADOW_CASTING_SETTING_OFF
	_mission_beacon.visible = false
	add_child(_mission_beacon)
	var k := MeshKit.new()
	k.tri(Vector3(0, 0, 0.9), Vector3(-0.55, 0, -0.3), Vector3(0, 0.12, -0.05), UITheme.MARIGOLD)
	k.tri(Vector3(0, 0, 0.9), Vector3(0, 0.12, -0.05), Vector3(0.55, 0, -0.3), UITheme.MARIGOLD.darkened(0.15))
	k.tri(Vector3(0, 0, 0.9), Vector3(0.55, 0, -0.3), Vector3(-0.55, 0, -0.3), UITheme.INK)
	var am := StandardMaterial3D.new()
	am.vertex_color_use_as_albedo = true
	am.shading_mode = BaseMaterial3D.SHADING_MODE_UNSHADED
	am.disable_fog = true
	am.cull_mode = BaseMaterial3D.CULL_DISABLED
	_arrow3d = MeshInstance3D.new()
	_arrow3d.mesh = k.commit()
	_arrow3d.material_override = am
	_arrow3d.cast_shadow = GeometryInstance3D.SHADOW_CASTING_SETTING_OFF
	_arrow3d.visible = false
	add_child(_arrow3d)


func _update_gps(delta: float) -> void:
	_gps_t -= delta
	var me := player_pos()
	var target := Vector2.INF
	var tname := ""
	if waypoint_set:
		target = waypoint
		tname = waypoint_name
		if me.distance_to(waypoint) < 10.0:
			toast({"bn": "গন্তব্যে পৌঁছেছেন: " + waypoint_name, "en": "Arrived: " + waypoint_name})
			clear_waypoint()
			target = Vector2.INF
	if target == Vector2.INF and not mission_markers.is_empty():
		var best := INF
		for m in mission_markers:
			var d := me.distance_to(m)
			if d < best:
				best = d
				target = m
		tname = GS.t(objective_text)
	if target == Vector2.INF:
		gps_route = PackedVector2Array()
		hud.set_gps("", 0.0)
		_arrow3d.visible = false
	else:
		if _gps_t <= 0.0:
			_gps_t = 1.0
			gps_route = nav.route(me, target)
		if gps_route.size() >= 2:
			gps_route[0] = me
		var dist := RoadNav.length(gps_route)
		var next := gps_route[1] if gps_route.size() > 1 else target
		for i in range(1, gps_route.size()):
			if me.distance_to(gps_route[i]) > 7.0:
				next = gps_route[i]
				break
		var dirw := (next - me).normalized()
		var f := Vector2(-sin(rig.yaw), -cos(rig.yaw))
		var th := -PI * 0.5 - f.angle()
		var sd := dirw.rotated(th)
		var short_name := tname if tname.length() < 34 else tname.substr(0, 32) + "…"
		hud.set_gps("%s  ·  %s" % [short_name, GS.meters_text(dist)], Vector2(0, -1).angle_to(sd))
		_arrow3d.visible = dist > 14.0 and not busy
		var base := player.position if player.vehicle == null else player.vehicle.position
		_arrow3d.position = base + Vector3(0, 2.6 if player.vehicle == null else 3.2, 0) + Vector3(dirw.x, 0, dirw.y) * 1.2
		_arrow3d.rotation.y = atan2(dirw.x, dirw.y)
	_beacon.visible = waypoint_set
	if waypoint_set:
		_beacon.position = Vector3(waypoint.x, DB.ground_at(waypoint.x, waypoint.y) + 35.0, waypoint.y)
	_mission_beacon.visible = not mission_markers.is_empty() and not busy
	if _mission_beacon.visible:
		var m0: Vector2 = mission_markers[0]
		for m in mission_markers:
			if me.distance_to(m) < me.distance_to(m0):
				m0 = m
		_mission_beacon.position = Vector3(m0.x, DB.ground_at(m0.x, m0.y) + 35.0, m0.y)


func _update_village(delta: float) -> void:
	_village_t -= delta
	if _village_t > 0.0:
		return
	_village_t = 0.5
	var me := player_pos()
	var v := DB.village_at(me.x, me.y)
	var r := 36.0 if v.id in ["laksmipur", "kendua"] else 48.0
	if Vector2(v.at[0], v.at[1]).distance_to(me) < r:
		if v.id != _last_village:
			_last_village = v.id
			hud.village_banner(v)
	elif Vector2(v.at[0], v.at[1]).distance_to(me) > r + 25.0:
		_last_village = ""


# ---------------------------------------------------------------- frame

func _unhandled_input(e: InputEvent) -> void:
	if not playing:
		return
	if e is InputEventMouseButton and e.pressed and not (GS.is_mobile or DisplayServer.is_touchscreen_available()):
		if Input.mouse_mode != Input.MOUSE_MODE_CAPTURED and not get_tree().paused:
			Input.mouse_mode = Input.MOUSE_MODE_CAPTURED
	elif e is InputEventMouseMotion and Input.mouse_mode == Input.MOUSE_MODE_CAPTURED:
		rig.look(e.relative)
	if e.is_action_pressed("pause") or e.is_action_pressed("ui_cancel"):
		Input.mouse_mode = Input.MOUSE_MODE_VISIBLE
		open_pause()
	elif e.is_action_pressed("map"):
		Input.mouse_mode = Input.MOUSE_MODE_VISIBLE
		open_map()
	elif e.is_action_pressed("memes"):
		open_memes()
	elif e.is_action_pressed("switch_char"):
		open_switch()


var _perf_t := 0.0


func _process(delta: float) -> void:
	if shot != "" or OS.has_feature("perflog"):
		_perf_t += delta
		if _perf_t > 3.0:
			_perf_t = 0.0
			print("PERF fps=%d draw=%d prims=%d npcs=%d vehicles=%d animals=%d" % [Engine.get_frames_per_second(),
				RenderingServer.get_rendering_info(RenderingServer.RENDERING_INFO_TOTAL_DRAW_CALLS_IN_FRAME),
				RenderingServer.get_rendering_info(RenderingServer.RENDERING_INFO_TOTAL_PRIMITIVES_IN_FRAME),
				pop.ambient.size(), pop.vehicles.size(), pop.animals.size()])
	if _hitstop > 0.0:
		_hitstop -= delta / maxf(Engine.time_scale, 0.01)
		if _hitstop <= 0.0:
			Engine.time_scale = 1.0
	if ready_done:
		GS.s.time_of_day = fposmod(GS.s.time_of_day + delta / 60.0, 24.0)
		if playing:
			sky.set_hour(GS.s.time_of_day)
			GS.s.play_seconds += delta
		sky.rain_level = move_toward(sky.rain_level, GS.s.rain, delta * 0.2)
		var night := 1.0 if sky.is_night() else 0.0
		_lantern.light_energy = move_toward(_lantern.light_energy, 1.5 * night, delta)
		_lantern.visible = _lantern.light_energy > 0.02
		var lp := player.global_position if player else Vector3.ZERO
		_lantern.global_position = lp + Vector3(0.4, 2.6, 0.6)
		if playing:
			_update_gps(delta)
			_update_village(delta)
			_update_prompts()
			Audio.set_campaign(GS.campaign_on() and not busy)
			_adapt(delta)
			_auto_q -= delta
			if _auto_q <= 0.0:
				_auto_q = 30.0
				GS.save_game()
	controls.end_frame()


## Prompt priority: story > vehicle > greetings and world interactions.
func _update_prompts() -> void:
	if busy or dialog.visible:
		hud.prompt("")
		hud.ride_prompt("")
		return
	var act := story_prompt
	_interact_cb = Callable()
	if controls.consume("camera"):
		rig.cycle_view()
	var ride := ""
	if player.vehicle:
		ride = GS.tt("নামো", "Get off")
		hud.touch.in_vehicle = true
		if player.vehicle.boarding():
			controls.consume("ride")
		elif controls.consume("ride"):
			player.vehicle.exit_player(true)
		elif controls.consume("horn"):
			player.vehicle.honk()
	else:
		hud.touch.in_vehicle = false
		var v: Vehicle = pop.nearest_vehicle(player.ground_pos(), 3.2, player.swimming)
		if v:
			ride = GS.tt("ওঠো: ", "Ride: ") + v.display_name()
			if controls.consume("ride"):
				v.enter_player(player, true)
	if act == "":
		var it: Array = pop.interaction(player)
		if not it.is_empty():
			act = it[0]
			_interact_cb = it[1]
	hud.prompt(act)
	hud.ride_prompt(ride)
	if _interact_cb.is_valid() and controls.consume("interact"):
		_interact_cb.call()


## Auto quality: drop render scale and crowd size when frames fall under 42 fps, climb back
## above 57 fps, and stop climbing after two drops so the game does not keep flapping.
func _adapt(delta: float) -> void:
	if GS.settings.quality != "auto" or Engine.time_scale < 1.0:
		return
	_fps_t += delta
	_fps_n += 1
	_up_block -= delta
	if _fps_t < 3.0:
		return
	var fps := _fps_n / _fps_t
	_fps_t = 0.0
	_fps_n = 0
	if fps < 42.0 and GS.perf_level > 0:
		GS.perf_level -= 1
		_drops += 1
		_up_block = 25.0
		_apply_perf()
	elif fps > 57.0 and GS.perf_level < 2 and _up_block <= 0.0 and _drops < 2:
		GS.perf_level += 1
		_up_block = 30.0
		_apply_perf()


func _apply_perf() -> void:
	get_viewport().scaling_3d_scale = _scale_base * [0.7, 0.85, 1.0][GS.perf_level]


func hitstop(s: float) -> void:
	_hitstop = s
	Engine.time_scale = 0.06


func melee(who: Node3D, reach: float, dmg: float, knock: bool, push: bool) -> bool:
	var hit := pop.melee(who, reach, dmg, knock, push)
	if hit:
		Audio.sfx("punch" if not push else "shove", 0.9)
		rig.shake(0.22 if not knock else 0.45)
		hitstop(0.05 if not knock else 0.09)
		if GS.settings.vibration and GS.is_mobile:
			Input.vibrate_handheld(25 if not knock else 45)
	return hit


func fx_splash(p: Vector3, c: Color) -> void:
	pop.fx_burst(p, c, 14)


func toast(t: Variant) -> void:
	hud.toast(GS.t(t))


## Say lines with the cinematic letterbox; optional look-at point for the camera.
func lines(ls: Array, at: Variant = null) -> void:
	busy = true
	hud.letterbox(true)
	Audio.duck(true)
	for l in ls:
		var spk: String = l.get("s", "narrator")
		_frame_speaker(spk, at)
		var who: Node3D = pop.speaker_node(spk) if spk != "narrator" else null
		var hm: Humanoid = who.get("model") if who else null
		if hm and not hm.busy():
			hm.play("talk", 99.0)
		await dialog.say(spk, GS.t(l), l.get("v", ""))
		if hm and is_instance_valid(hm) and hm.action == "talk":
			hm.stop_action()
	dialog.close()
	hud.letterbox(false)
	Audio.duck(false)
	rig.release()
	busy = false


func _frame_speaker(spk: String, at: Variant) -> void:
	var n: Node3D = pop.speaker_node(spk) if spk != "narrator" else null
	var p := player.global_position
	if n == null and at is Vector2:
		n = player
	if n == null:
		return
	var head := n.global_position + Vector3(0, 1.5, 0)
	var side := Vector3(-(head - p).z, 0, (head - p).x).normalized() if head.distance_to(p + Vector3(0, 1.5, 0)) > 0.5 else Vector3(1, 0, 0)
	var face := Vector3(sin(n.rotation.y), 0, cos(n.rotation.y))
	rig.cine(head + face * 2.3 + side * 0.9 + Vector3(0, 0.15, 0), head + Vector3(0, -0.05, 0))


# ---------------------------------------------------------------- story API

func set_env(su: Dictionary) -> void:
	if su.has("time"):
		GS.s.time_of_day = su.time
		sky.set_hour(su.time)
	if su.has("season"):
		GS.s.season = su.season
		world.set_season(su.season)
	if su.has("rain"):
		GS.s.rain = su.rain
	if su.has("fog"):
		sky.fog_level = su.fog
	if su.has("flood"):
		world.set_flood(DB.WATER_LEVEL + 0.6 + su.flood * 0.9 if su.flood > 0.0 else -99.0)
	if su.has("crowd"):
		pop.crowd(su.crowd)


func teleport(p: Vector2) -> void:
	if player.vehicle:
		player.vehicle.exit_player()
	player.teleport(p)
	rig.set_heading(player.heading)
	rig.snap()


func chapter_card(ch: Dictionary) -> void:
	busy = true
	hud.letterbox(true)
	var c := player.position
	rig.cine(c + Vector3(-14, 18, 16), c + Vector3(0, 1.5, 0))
	Audio.sfx("dhol_hit", 0.8)
	await menus.chapter_card(ch)
	rig.release()
	hud.letterbox(false)
	busy = false


## Runs a story dialog: lines, then choices (returns the index, -1 when none).
func dialog_ui(d: Dictionary, at: Variant = null) -> int:
	await lines(d.get("lines", []), at)
	if not d.has("choices"):
		return -1
	busy = true
	hud.letterbox(true)
	var opts: Array = []
	for c in d.choices:
		opts.append(GS.t(c))
	var i: int = await dialog.ask(opts)
	dialog.close()
	hud.letterbox(false)
	busy = false
	var c: Dictionary = d.choices[i]
	if c.has("v"):
		await lines([{"s": c.get("s", GS.s.active), "bn": c.bn, "en": c.en, "v": c.v}], at)
	return i


func show_note(id: String) -> void:
	if not DB.notes.notes.has(id):
		return
	busy = true
	await menus.note(DB.notes.notes[id])
	busy = false


func build(project: String) -> void:
	if not GS.s.built.has(project) and not project.begins_with("site_") and project != "goatSaved":
		GS.s.built.append(project)
	match project:
		"road":
			world.set_paved(true)
		"roadCheap":
			world.set_paved(true)
		"bridge":
			world.show_dynamic("bridge", true)
			world.show_dynamic("bamboo_bridge", false)
		"tubewell", "school":
			world.show_dynamic(project, true)
			world.show_dynamic("site_" + project, false)
		_:
			if project.begins_with("site_"):
				world.show_dynamic(project, true)


func interact_fx(what: String, spot: Vector2) -> void:
	var p := Vector3(spot.x, DB.ground_at(spot.x, spot.y) + 1.2, spot.y)
	match what:
		"poster":
			Audio.sfx("paper", 0.8)
			pop.fx_burst(p, UITheme.PAPER, 10)
		"relief":
			Audio.sfx("cheer", 0.6)
			pop.fx_burst(p, UITheme.MARIGOLD, 18)
		"inaugurate":
			Audio.voice("crowd_cheer", 0.9)
			pop.fx_burst(p, UITheme.RED, 30)
		_:
			Audio.sfx("click", 0.6)


func caught_sequence() -> void:
	busy = true
	Audio.voice("caught")
	hud.letterbox(true)
	await get_tree().create_timer(1.6).timeout
	teleport(DB.loc.thana + Vector2(-6, 0))
	hud.letterbox(false)
	busy = false


func free_roam_caught() -> void:
	await caught_sequence()
	pop.stop_chase()
	GS.s.heat = 0
	GS.s.arrests += 1
	GS.apply_fx({"taka": -2000, "astha": -2})
	toast({"bn": "নাচোল থানায় ২০০০ টাকা জরিমানা দিয়ে ছাড়া পেলেন।", "en": "Released from Nachole thana after a Tk 2,000 fine."})


func sleep_fx() -> void:
	busy = true
	hud.letterbox(true)
	var tw := create_tween()
	var shade := ColorRect.new()
	shade.color = Color(0, 0, 0, 0)
	shade.set_anchors_and_offsets_preset(Control.PRESET_FULL_RECT)
	hud.root.add_child(shade)
	tw.tween_property(shade, "color:a", 1.0, 0.8)
	await tw.finished
	GS.s.day += 1
	await get_tree().create_timer(0.8).timeout
	var tw2 := create_tween()
	tw2.tween_property(shade, "color:a", 0.0, 0.8)
	await tw2.finished
	shade.queue_free()
	hud.letterbox(false)
	busy = false


func ending(id: String, ls: Array) -> void:
	await lines(ls, null)
	Audio.voice("end_%s_0" % id)
	var r: String = await menus.ending_card(id, GS.s.votes)
	if r == "title":
		to_title()


func collect_lantern(i: int) -> void:
	if GS.s.collected.has(str(i)):
		return
	GS.s.collected.append(str(i))
	world.refresh_lanterns()
	Audio.sfx("pickup", 0.8)
	var k: Dictionary = DB.notes.kissa[i % DB.notes.kissa.size()]
	busy = true
	await menus.note({"title": {"bn": "গ্রামের গল্প %s/২৭" % GS.digits(str(GS.s.collected.size())), "en": "Village story %d/27" % GS.s.collected.size()}, "body": k})
	busy = false
	GS.save_game()


func dev_house() -> void:
	Audio.voice("meme_salam")
	busy = true
	await menus.note({"title": {"bn": "FS FOISAL IQBAL · Developers House", "en": "FS FOISAL IQBAL · Developers House"},
		"body": {"bn": "স্বাগতম! এই ঘরেই নিজামপুর ইউনিয়নের প্রতিটা রাস্তা, বাঁশ আর কাদা কোড করা হয়েছে। মনিটরে এখনো একটা বাগ জ্বলছে, কিন্তু চা ঠান্ডা হয়ে গেছে। (ডেভেলপারের দোয়া: আস্থা +৩)",
			"en": "Welcome! Every road, bamboo pole and puddle of Nijampur Union was coded in this room. One bug still glows on the monitor, but the tea has gone cold. (Developer's blessing: trust +3)"}})
	busy = false
	if not GS.flag("devVisited"):
		GS.set_flag("devVisited")
		GS.apply_fx({"astha": 3})


func greet_done(_kind: String, _a: Node3D) -> void:
	hud.update_meters()


## Walks every road and reports static obstacles on the carriageway (houses, shops, trees).
func _roadcheck() -> void:
	var bad := 0
	var shown := 0
	for ri in DB.roads.size():
		var r: PackedVector2Array = DB.roads[ri]
		var hw := World.road_half_width(world.road_kind(ri), ri)
		for i in r.size() - 1:
			var L := r[i].distance_to(r[i + 1])
			var t := (r[i + 1] - r[i]).normalized()
			var nn := Vector2(-t.y, t.x)
			var d := 0.0
			while d < L:
				var p := r[i] + t * d
				if not DB.on_bridge(p.x, p.y) and not DB.in_river(p.x, p.y, 2.0):
					for o: float in [-0.75, 0.0, 0.75]:
						var q := p + nn * o * hw
						if world.obstacles.blocked(q, 0.3):
							bad += 1
							if shown < 25:
								shown += 1
								print("ROADCHECK blocked road %d at (%.1f, %.1f) by %s" % [ri, q.x, q.y, str(world.obstacles.shape_at(q, 0.3))])
							break
				d += 2.0
	print("ROADCHECK bazars=%d doors=%d blocked_points=%d" % [DB.bazars.size(), world.doors.values().reduce(func(a, b): return a + b.size(), 0), bad])


## Plays the whole campaign with forced objectives and prints each step (CI smoke test).
func _smoke() -> void:
	GS.auto = true
	GS.new_game()
	menus.hide_loading()
	start_game(true)
	var last := ""
	var frames := 0
	while frames < 60000:
		await get_tree().process_frame
		frames += 1
		var key := "%d:%d:%s" % [GS.s.chapter, GS.s.objective, director.phase]
		if key != last:
			last = key
			print("SMOKE ch%d obj%d %s %s" % [GS.s.chapter, GS.s.objective, director.phase, director.obj.get("id", "")])
		if director.phase == "active":
			director.force_complete()
		if director.phase == "ended":
			break
	var v: Variant = GS.s.votes
	print("SMOKE DONE frames=%d chapter=%d ending=%s votes=%s meters=%s built=%s" % [frames, GS.s.chapter, str(GS.s.ending), str(v), str(GS.s.meters), str(GS.s.built)])
	get_tree().quit()


## Rides a parked cycle and checks that the election song starts, loops and stops.
func _songcheck() -> void:
	GS.auto = true
	GS.new_game()
	menus.hide_loading()
	start_game(true)
	for i in 10:
		await get_tree().process_frame
	var v: Vehicle = pop.nearest_vehicle(player.ground_pos(), 60.0, false)
	for c in pop.vehicles:
		if c.kind == "cycle" and (v == null or c.position.distance_to(player.position) < v.position.distance_to(player.position)):
			v = c
	print("SONGCHECK before: ", Audio.music_state())
	v.enter_player(player)
	for i in 30:
		await get_tree().process_frame
	print("SONGCHECK riding %s: %s" % [v.kind, Audio.music_state()])
	v.exit_player()
	for i in 90:
		await get_tree().process_frame
	print("SONGCHECK after: ", Audio.music_state())
	get_tree().quit()


func _shot_setup() -> void:
	GS.new_game()
	playing = true
	hud.root.visible = true
	menus.hide_loading()
	var views := {
		"ghat": [DB.loc.ghat + Vector2(-4, 0), 1.2, 16.8], "village": [DB.village_by_id("islampur").at, -0.6, 10.0],
		"bazar": [DB.loc.bazar + Vector2(0, 10), PI, 11.0], "office": [DB.loc.upOffice + Vector2(0, 14), PI, 9.0],
		"home": [DB.loc.rahimHouse + Vector2(4, 4), 2.4, 17.5], "dev": [DB.loc.devHouse + Vector2(0, 11), PI, 12.0],
		"nachol": [DB._v2(DB.village_by_id("nachol").at) + Vector2(-6, 30), PI, 9.5],
	}
	if shot == "pic":
		hud.root.visible = false
		player.visible = false
		GS.s.time_of_day = 17.2
		sky.set_hour(17.2)
		var c := DB.place(DB.village_by_id("islampur").at)
		var look := Vector3(c.x + 20, DB.ground_at(c.x, c.y) + 2.0, c.y - 18)
		rig.target = player
		player.teleport(c + Vector2(40, -10), 0.0)
		rig.cine(look + Vector3(-34, 11, 30), look)
		rig.snap()
		for i in 120:
			await get_tree().process_frame
		_signal_ready()
		return
	if shot == "title":
		playing = false
		to_title()
		for i in 120:
			await get_tree().process_frame
		_signal_ready()
		return
	if shot.begins_with("board"):
		var vk := "cycle" if shot == "board" else shot.split("_")[1]
		var at: Vector2 = DB.loc.rickshawStand + Vector2(-14, -6)
		player.teleport(at + Vector2(0, -0.2), 0.0)
		var veh: Vehicle = pop.spawn_vehicle(vk, at + Vector2(-2.2, 0.6))
		veh.position = Vector3(at.x - 2.2, DB.ground_at(at.x - 2.2, at.y + 0.6), at.y + 0.6)
		veh.rotation.y = PI * 0.5
		GS.s.time_of_day = 9.5
		sky.set_hour(9.5)
		hud.root.visible = false
		for i in 40:
			await get_tree().process_frame
		veh.enter_player(player, true)
		var frames := 52 if vk in ["cycle", "bike"] else 60
		for i in frames:
			await get_tree().process_frame
			var c := veh.position + Vector3(0, 0.9, 0)
			rig.cine(c + Basis(Vector3.UP, veh.rotation.y) * Vector3(3.6, 0.5, -1.2), c)
		_signal_ready()
		return
	if shot in ["bazarview", "brick", "pitch", "mudroad"]:
		hud.root.visible = false
		GS.s.time_of_day = 10.0
		sky.set_hour(10.0)
		var p0 := Vector2.ZERO
		var look := Vector2.ZERO
		match shot:
			"bazarview":
				var b: Dictionary = DB.bazars[9]
				for bz: Dictionary in DB.bazars:
					if bz.village == "islampur":
						b = bz
				var along := Vector2(cos(b.yaw), -sin(b.yaw))
				p0 = b.at + along * 16.0
				look = b.at - along * 4.0
			"brick":
				p0 = Vector2(-90, -16)
				look = Vector2(-60, -14.5)
			"pitch":
				p0 = Vector2(-529, 520)
				look = Vector2(-440, 583)
			_:
				p0 = Vector2(-141, -139)
				look = Vector2(-110, -102)
		player.teleport(p0, atan2(look.x - p0.x, look.y - p0.y))
		for i in 110:
			await get_tree().process_frame
			var e := Vector3(p0.x, DB.ground_at(p0.x, p0.y) + 1.7, p0.y)
			rig.cine(e, Vector3(look.x, DB.ground_at(look.x, look.y) + 1.0, look.y))
		_signal_ready()
		return
	if shot in ["cast", "face", "faceside"]:
		hud.root.visible = false
		GS.s.time_of_day = 9.5
		sky.set_hour(9.5)
		var base: Vector2 = DB.loc.rahimHouse + Vector2(6, 10)
		player.teleport(base + Vector2(0, -25), 0.0)
		player.visible = false
		var kinds: Array = ["rahim", "sumon", "mitu", "kalu", "oc", "murobbi", "man", "woman", "boy"] if shot == "cast" else ["rahim"]
		var g := DB.ground_at(base.x, base.y)
		for i in kinds.size():
			var h := Humanoid.create(kinds[i], {}, kinds[i] in ["man", "farmer", "elder", "woman", "boy"])
			add_child(h)
			var q := base + Vector2((i - (kinds.size() - 1) * 0.5) * 0.85, 0)
			h.position = Vector3(q.x, DB.ground_at(q.x, q.y), q.y)
		var c := Vector3(base.x, g, base.y)
		for i in 90:
			await get_tree().process_frame
			match shot:
				"cast":
					rig.cine(c + Vector3(0, 1.3, 6.2), c + Vector3(0, 0.95, 0))
				"face":
					rig.cine(c + Vector3(0.15, 1.58, 0.85), c + Vector3(0, 1.52, 0))
				_:
					rig.cine(c + Vector3(1.6, 1.3, 1.9), c + Vector3(0, 1.0, 0))
		_signal_ready()
		return
	var v: Array = views.get(shot, views.ghat)
	var p: Vector2 = v[0] if v[0] is Vector2 else Vector2(v[0][0], v[0][1])
	player.teleport(p, v[1])
	GS.s.time_of_day = v[2]
	sky.set_hour(v[2])
	rig.set_heading(player.heading)
	rig.snap()
	hud.set_objective(1, GS.t(DB.story.chapters[0].objectives[1].text))
	if shot == "night":
		GS.s.time_of_day = 21.0
		sky.set_hour(21.0)
	if shot in ["cycle", "rickshaw", "bike", "nouka", "thela", "cng", "gorur", "tomtom", "van"]:
		var at: Vector2 = DB.loc.ghat + Vector2(8, 0) if shot == "nouka" else DB.loc.rickshawStand + Vector2(-14, -6)
		if shot == "nouka":
			at = Vector2(DB.river_x(30.0), 30.0)
		var veh: Vehicle = pop.spawn_vehicle(shot, at)
		veh.position = Vector3(at.x, DB.ground_at(at.x, at.y) if shot != "nouka" else DB.WATER_LEVEL - 0.1, at.y)
		veh.rotation.y = PI * 0.5 if shot != "nouka" else 0.0
		veh.enter_player(player)
		controls.touch_move = Vector2(0.15, 0.22 if shot == "bike" else 0.5)
		for i in 70:
			await get_tree().process_frame
			var side := Basis(Vector3.UP, veh.rotation.y) * Vector3(1, 0, 0)
			var c := veh.position + Vector3(0, 1.0, 0)
			var dist := 3.1 if shot in ["cycle", "bike"] else 5.2
			rig.cine(c + side * dist + Vector3(0, 0.6, 0) + Basis(Vector3.UP, veh.rotation.y) * Vector3(0, 0, 1.4), c)
		controls.touch_move = Vector2.ZERO
		_signal_ready()
		return
	if shot == "choice":
		var n: NPC = pop.story_npc("murobbi", player.ground_pos() + Vector2(1.4, 1.4))
		var d: Dictionary = DB.story.chapters[0].objectives[3].dialog
		var dd := {"id": d.id, "lines": [], "choices": d.get("choices", [])}
		hud.letterbox(true)
		var opts: Array = []
		for c in dd.choices:
			opts.append(GS.t(c))
		dialog.say("murobbi", GS.t(d.lines[d.lines.size() - 1]), "")
		dialog.ask(opts)
		for i in 20:
			await get_tree().process_frame
		_signal_ready()
		return
	if shot == "dialog":
		var n: NPC = pop.story_npc("sumon", player.ground_pos() + Vector2(1.6, 1.2))
		n.model.play("talk", 99.0)
		lines([{"s": "sumon", "bn": "রহিম ভাই! বারো বছর পর! আপনারে দেইখা আমার চোখে পানি, আর পকেটে চা খাওয়ার টাকা নাই।", "en": "Rahim bhai! After twelve years!", "v": "c1_sumon_0"}])
		for i in 14:
			await get_tree().process_frame
		_signal_ready()
		return
	if shot == "map":
		for i in 30:
			await get_tree().process_frame
		set_waypoint(DB.loc.thana, "নাচোল থানা")
		open_map()
	for i in 100:
		await get_tree().process_frame
	_signal_ready()
	if not OS.has_feature("web"):
		get_tree().quit()
