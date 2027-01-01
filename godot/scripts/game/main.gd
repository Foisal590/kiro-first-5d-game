extends Node3D
## Bootstrap and game hub: builds the world, spawns the player, owns the camera, controls,
## HUD, population, story director and mini-games, and implements the story API.

var controls := Controls.new()
var world: World
var sky: SkyRig
var rig: CameraRig
var player: Player
var shot := ""
var ready_done := false
var _hitstop := 0.0


func _ready() -> void:
	process_priority = 100
	shot = _query("shot")
	rig = CameraRig.new()
	add_child(rig)
	sky = SkyRig.new()
	add_child(sky)
	world = World.new()
	add_child(world)
	await world.build()
	add_child(GroundCover.new())
	player = Player.new()
	add_child(player)
	player.setup(self, GS.s.active)
	rig.target = player
	sky.follow = rig.cam
	var spawn: Vector2 = DB.loc.ghat + Vector2(-6, -2)
	player.teleport(spawn, PI * 0.5)
	rig.set_heading(player.heading)
	rig.snap()
	ready_done = true
	if shot != "":
		_shot_setup()


func _query(key: String) -> String:
	if OS.has_feature("web"):
		return str(JavaScriptBridge.eval("new URLSearchParams(location.search).get('%s') || ''" % key))
	for a in OS.get_cmdline_user_args():
		if a.begins_with("--%s=" % key):
			return a.split("=", true, 1)[1]
	return ""


func _shot_setup() -> void:
	var views := {
		"ghat": [DB.loc.ghat + Vector2(-4, 0), 1.2, 16.8],
		"village": [DB.village_by_id("islampur").at, -0.6, 10.0],
		"bazar": [DB.loc.bazar + Vector2(0, 10), PI, 11.0],
		"office": [DB.loc.upOffice + Vector2(0, 14), PI, 9.0],
		"home": [DB.loc.rahimHouse + Vector2(4, 4), 2.4, 17.5],
		"dev": [DB.loc.devHouse + Vector2(0, 11), PI, 12.0],
	}
	var v: Array = views.get(shot, views.ghat)
	var p: Vector2 = v[0] if v[0] is Vector2 else Vector2(v[0][0], v[0][1])
	player.teleport(p, v[1])
	sky.set_hour(v[2])
	rig.set_heading(player.heading)
	rig.snap()
	for i in 90:
		await get_tree().process_frame
	if OS.has_feature("web"):
		JavaScriptBridge.eval("document.title = 'ready'")
	else:
		get_tree().quit()


func _unhandled_input(e: InputEvent) -> void:
	if e is InputEventMouseButton and e.pressed and not GS.is_mobile and DisplayServer.is_touchscreen_available() == false:
		if Input.mouse_mode != Input.MOUSE_MODE_CAPTURED:
			Input.mouse_mode = Input.MOUSE_MODE_CAPTURED
	elif e is InputEventMouseMotion and Input.mouse_mode == Input.MOUSE_MODE_CAPTURED:
		rig.look(e.relative)


func _process(delta: float) -> void:
	if _hitstop > 0.0:
		_hitstop -= delta / maxf(Engine.time_scale, 0.01)
		if _hitstop <= 0.0:
			Engine.time_scale = 1.0
	if ready_done:
		GS.s.time_of_day = fposmod(GS.s.time_of_day + delta / 60.0, 24.0)
		if shot == "":
			sky.set_hour(GS.s.time_of_day)
		sky.rain_level = move_toward(sky.rain_level, GS.s.rain, delta * 0.2)
	controls.end_frame()


func hitstop(s: float) -> void:
	_hitstop = s
	Engine.time_scale = 0.06


## Melee from `who`: hits the nearest NPC in front within reach.
func melee(_who: Node3D, _reach: float, _dmg: float, _knock: bool, _push: bool) -> bool:
	return false


func fx_splash(_p: Vector3, _c: Color) -> void:
	pass


func toast(t: Variant) -> void:
	print("[toast] ", GS.t(t))
