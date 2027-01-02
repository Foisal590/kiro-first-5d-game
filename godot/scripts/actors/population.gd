class_name Population
extends Node3D
## Pools and spawns people and vehicles around the player: ambient villagers, traffic,
## parked vehicles, story NPCs, village greeters (kolakuli / handshake / chocolate / salam),
## fights, police chases and processions. Also owns melee resolution and small FX bursts.

const LUNGI := [Color("2d5b8c"), Color("2f6b3c"), Color("7a2e3a"), Color("4a2c5a"), Color("8a6a2c"), Color("2b3a55"), Color("5a6b2f")]
const SHIRT := [Color("f3efe4"), Color("d7e3ea"), Color("e8d9b5"), Color("b8d0b0"), Color("e6c0c0"), Color("c9c0e0"), Color("f0e0a0")]
const SARI := [Color("c2416f"), Color("2e8b57"), Color("d9822b"), Color("6a3d9a"), Color("c3342b"), Color("1f6f8b")]
const SPEAKER_KIND := {
	"rahim": "rahim", "sumon": "sumon", "mitu": "mitu", "kalu": "kalu", "oc": "oc", "murobbi": "murobbi",
	"nani": "woman", "krishok": "farmer", "jele": "man", "contractor": "man", "dudok": "man", "bolta": "man",
	"hashem": "man", "villager": "man", "presiding": "man", "teacher": "elder", "kerani": "man", "boy": "boy",
	"elder": "elder", "woman": "woman", "dokandar": "man",
}

var game: Node
var ambient: Array[NPC] = []
var story: Dictionary = {}
var fighters: Array[NPC] = []
var police: Array[NPC] = []
var marchers: Array[NPC] = []
var greeters: Dictionary = {}
var vehicles: Array[Vehicle] = []
var traffic: Array[Vehicle] = []
## Grazing cattle, goats and tethered horses around villages and paddy (pooled near the player).
var animals: Array[Dictionary] = []
## Shopkeepers and shoppers at the village bazars near the player: bazar id -> NPCs.
var bazar_people: Dictionary = {}
const HERD_KINDS := ["cow", "cow", "cow", "goat", "goat", "horse"]
const COW_COATS := [["ece8e0", "8e8a84"], ["c9bfb0", "6e665c"], ["b07a4a", "5a3a22"], ["3a3430", "1c1816"], ["d8cfc0", "a0968a"]]
var rng := RandomNumberGenerator.new()
var chase_on := false
var caught_flag := false
var leader: NPC = null
var _fx: Array[CPUParticles3D] = []
var _fx_i := 0
var _spawn_t := 0.0
var _greet_busy := false


func setup(g: Node) -> void:
	game = g
	rng.seed = 8
	_park_vehicles()
	for i in 6:
		var p := CPUParticles3D.new()
		p.one_shot = true
		p.emitting = false
		p.amount = 16
		p.lifetime = 0.7
		p.explosiveness = 1.0
		p.direction = Vector3.UP
		p.spread = 70.0
		p.initial_velocity_min = 2.0
		p.initial_velocity_max = 4.5
		p.gravity = Vector3(0, -9.0, 0)
		p.scale_amount_min = 0.5
		p.scale_amount_max = 1.0
		var q := QuadMesh.new()
		q.size = Vector2(0.12, 0.12)
		var m := StandardMaterial3D.new()
		m.shading_mode = BaseMaterial3D.SHADING_MODE_UNSHADED
		m.vertex_color_use_as_albedo = true
		m.billboard_mode = BaseMaterial3D.BILLBOARD_ENABLED
		q.material = m
		p.mesh = q
		add_child(p)
		_fx.append(p)


func fx_burst(at: Vector3, col: Color, n := 12) -> void:
	var p := _fx[_fx_i]
	_fx_i = (_fx_i + 1) % _fx.size()
	p.global_position = at
	p.amount = n
	p.color = col
	p.restart()


func _tints(kind: String) -> Dictionary:
	match kind:
		"woman":
			var s: Color = SARI[rng.randi() % SARI.size()]
			return {"top_tint": s.lightened(0.3), "bottom_tint": s}
		"boy":
			return {"top_tint": SARI[rng.randi() % SARI.size()].lightened(0.2), "bottom_tint": Color("3a3f4a")}
		_:
			return {"top_tint": SHIRT[rng.randi() % SHIRT.size()], "bottom_tint": LUNGI[rng.randi() % LUNGI.size()]}


func make_npc(kind: String, spk: String, at: Vector2, face := NAN) -> NPC:
	var n := NPC.create(game, kind, _tints(kind) if kind in ["man", "farmer", "elder", "woman", "boy"] else {}, spk)
	add_child(n)
	n.place_at(at, face)
	return n


# ---------------------------------------------------------------- vehicles

func _park(kind: String, x: float, z: float, yaw: float, tint := Color.WHITE) -> Vehicle:
	var v := Vehicle.create(kind, game, tint)
	add_child(v)
	var p: Vector2 = game.world.obstacles.resolve(Vector2(x, z), 1.0) if kind != "nouka" else Vector2(x, z)
	v.position = Vector3(p.x, DB.ground_at(p.x, p.y) if kind != "nouka" else DB.WATER_LEVEL - 0.1, p.y)
	v.rotation.y = yaw
	vehicles.append(v)
	return v


func _park_vehicles() -> void:
	var L: Dictionary = DB.loc
	var sp: Vector2 = L.rickshawStand
	_park("rickshaw", sp.x - 3, sp.y + 1, PI / 2)
	_park("rickshaw", sp.x + 1, sp.y + 1, PI / 2, Color("ffd0d0"))
	_park("rickshaw", sp.x + 5, sp.y + 1, PI / 2, Color("d0ffd0"))
	_park("cng", sp.x + 9, sp.y + 4, PI / 2)
	_park("cng", L.bazar.x - 16, L.bazar.y - 4, 0)
	_park("cycle", L.chaDokan.x - 6, L.chaDokan.y - 6, 0.4)
	_park("cycle", L.rahimHouse.x + 4, L.rahimHouse.y - 2, 1.2)
	_park("cycle", L.upOffice.x + 10, L.upOffice.y + 12, 0)
	_park("rickshaw", L.rahimHouse.x + 10, L.rahimHouse.y - 6, 0.3)
	_park("cycle", L.school.x + 22, L.school.y + 14, 0)
	_park("cng", 100, 10, PI / 2)
	for i in DB.ward_hubs.size():
		if i % 2 == 0:
			_park("cycle", DB.ward_hubs[i].x + 6, DB.ward_hubs[i].y + 12, i)
	_park("bike", L.rahimHouse.x + 7, L.rahimHouse.y + 2, 2.2)
	_park("bike", L.upOffice.x + 14, L.upOffice.y + 10, 0.2)
	_park("bike", L.bazar.x - 12, L.bazar.y + 2, 1.4)
	_park("thela", L.bazar.x + 14, L.bazar.y - 10, 0.8)
	_park("thela", DB.ward_hubs[4].x + 8, DB.ward_hubs[4].y - 8, 2.0)
	_park("gorur", DB.ward_hubs[8].x + 14, DB.ward_hubs[8].y - 18, 0.6)
	_park("gorur", DB.ward_hubs[3].x + 12, DB.ward_hubs[3].y + 14, 2.2)
	_park("tomtom", L.bazar.x + 18, L.bazar.y + 8, 2.6)
	_park("tomtom", L.thana.x - 14, L.thana.y + 6, 1.2)
	_park("van", L.upOffice.x - 14, L.upOffice.y + 16, 0.4)
	for v in DB.villages:
		if v.get("outer", false):
			var c := Vector2(v.at[0], v.at[1])
			var kinds: Array = ["gorur", "tomtom", "cng", "rickshaw", "bike", "cycle"]
			var k: String = kinds[absi(hash(v.id)) % kinds.size()]
			var q := c + Vector2(16, -12).rotated(float(absi(hash(v.id + "p")) % 628) / 100.0)
			if not game.world.obstacles.blocked(q, 2.0) and DB.water_depth(q.x, q.y) < -0.3:
				_park(k, q.x, q.y, float(absi(hash(v.id)) % 314) / 100.0)
	_park("nouka", 63, 19, 0.3)
	_park("nouka", DB.river_x(150) - 5, 150, PI)
	_park("nouka", DB.river_x(-120) + 3, -120, 0.1)


func spawn_vehicle(kind: String, at: Vector2) -> Vehicle:
	for v in vehicles:
		if v.kind == kind and v.rider == null and Vector2(v.position.x, v.position.z).distance_to(at) < 8.0:
			return v
	return _park(kind, at.x, at.y, 0.0)


func nearest_vehicle(p: Vector2, r: float, swimming: bool) -> Vehicle:
	var best: Vehicle = null
	var bd := r
	for v in vehicles:
		if v.rider != null:
			continue
		var reach = r + (5.0 if v.kind == "nouka" else 0.0) + v.spec.r
		var d := Vector2(v.position.x, v.position.z).distance_to(p)
		if d < reach and d - reach < bd - r:
			if v.kind == "nouka" or not swimming:
				best = v
				bd = d - reach + r
	return best


func _traffic_tick() -> void:
	var me: Vector2 = game.player_pos()
	var want := 2 if GS.settings.quality == "low" else (6 if GS.settings.quality == "medium" or GS.is_mobile else 10)
	want = mini(want, [2, 5, 10][GS.perf_level])
	for v in traffic.duplicate():
		if Vector2(v.position.x, v.position.z).distance_to(me) > 170.0 and v.rider == null:
			traffic.erase(v)
			vehicles.erase(v)
			if v.driver_npc and is_instance_valid(v.driver_npc):
				v.driver_npc.queue_free()
			v.queue_free()
	if traffic.size() >= want:
		return
	var r: PackedVector2Array = DB.roads[rng.randi() % DB.roads.size()]
	var i := rng.randi() % (r.size() - 1)
	var p := r[i].lerp(r[i + 1], rng.randf())
	var d := p.distance_to(me)
	if d < 60.0 or d > 140.0 or DB.on_bridge(p.x, p.y):
		return
	var kind: String = ["rickshaw", "cycle", "cng", "rickshaw", "thela", "gorur", "bike", "tomtom", "cng", "bike", "van"][rng.randi() % 11]
	var v := _park(kind, p.x, p.y, 0.0, [Color.WHITE, Color("ffd8d8"), Color("d8ffd8"), Color("d8e0ff")][rng.randi() % 4])
	v.parked = false
	var route := r.duplicate()
	if rng.randf() < 0.5:
		route.reverse()
	v.ai_route = route
	v.ai_i = mini(route.size() - 1, i + 1)
	var drv := make_npc("man", "villager", p)
	drv.role = "driver"
	v.seat_model(drv.model)
	v.driver_npc = drv
	traffic.append(v)


# ---------------------------------------------------------------- ambient people

func _ambient_tick() -> void:
	var me: Vector2 = game.player_pos()
	var cap := 6 if GS.settings.quality == "low" else (12 if GS.is_mobile or GS.settings.quality == "medium" else 20)
	cap = mini(cap, [6, 11, 20][GS.perf_level])
	for n in ambient.duplicate():
		if n.ground_pos().distance_to(me) > 95.0:
			ambient.erase(n)
			n.queue_free()
	if ambient.size() >= cap:
		return
	var v := DB.village_at(me.x, me.y)
	var c := Vector2(v.at[0], v.at[1])
	var base := c if c.distance_to(me) < 90.0 else me
	for t in 6:
		var a := rng.randf() * TAU
		var p := base + Vector2(cos(a), sin(a)) * rng.randf_range(8.0, 34.0)
		if p.distance_to(me) < 22.0 or game.world.obstacles.blocked(p, 0.6) or DB.water_depth(p.x, p.y) > -0.2:
			continue
		var kind: String = ["man", "farmer", "woman", "boy", "elder", "man", "woman"][rng.randi() % 7]
		var n := make_npc(kind, {"woman": "woman", "boy": "boy", "elder": "elder", "farmer": "krishok"}.get(kind, "villager"), p, rng.randf() * TAU)
		n.role = "ambient"
		n.walk_speed = rng.randf_range(0.9, 1.4)
		n._idle_t = rng.randf_range(0.0, 5.0)
		if kind == "woman" and rng.randf() < 0.3:
			n.model.play("phone", 9999.0)
		ambient.append(n)
		return


## Each village has a welcome group: an elder to embrace, a farmer to shake hands with and kids for chocolate.
func _greeter_tick() -> void:
	var me: Vector2 = game.player_pos()
	var visit_story: bool = game.director.visit_active()
	for v in DB.villages:
		var c := Vector2(v.at[0], v.at[1])
		var near := c.distance_to(me) < 70.0
		var id: String = v.id
		if id == DB.map.home_village and visit_story:
			near = false
		if near and not greeters.has(id):
			var spots: Dictionary = game.world.greet_spots.get(id, {})
			var group: Array[NPC] = []
			for kind: String in ["hug", "handshake", "chocolate"]:
				if GS.flag("visit_%s_%s" % [id, kind]) or not spots.has(kind):
					continue
				var p: Vector2 = spots[kind]
				var face := atan2(me.x - p.x, me.y - p.y)
				if kind == "hug":
					var n := make_npc("elder", "elder", p, face)
					n.greet_kind = "hug"
					group.append(n)
				elif kind == "handshake":
					var n := make_npc("farmer", "krishok", p, face)
					n.greet_kind = "handshake"
					group.append(n)
				else:
					for o in [Vector2.ZERO, Vector2(1.1, 0.5), Vector2(-1.0, 0.7)]:
						var n := make_npc("boy", "boy", p + o, face)
						n.greet_kind = "chocolate"
						group.append(n)
			for n in group:
				n.role = "greet"
				n.state = "idle"
				n._idle_t = 9999.0
			greeters[id] = group
		elif not near and greeters.has(id) and c.distance_to(me) > 110.0:
			for n in greeters[id]:
				if is_instance_valid(n):
					n.queue_free()
			greeters.erase(id)


func _bazar_tick() -> void:
	var me: Vector2 = game.player_pos()
	var keepers := 4 if GS.settings.quality == "low" or GS.perf_level == 0 else (7 if GS.is_mobile or GS.perf_level == 1 else 10)
	var shoppers := 2 if GS.settings.quality == "low" or GS.perf_level == 0 else (4 if GS.is_mobile or GS.perf_level == 1 else 7)
	for b: Dictionary in DB.bazars:
		var at: Vector2 = b.at
		var d := at.distance_to(me)
		var id: String = b.id
		if d < 85.0 and not bazar_people.has(id):
			var group: Array[NPC] = []
			var spots: Array = b.shops
			for i in mini(keepers, spots.size()):
				var q: Vector2 = spots[i]
				var face := atan2(at.x - q.x, at.y - q.y)
				var kind: String = ["man", "man", "elder", "farmer", "man", "woman"][(i + hash(id)) % 6]
				var n := make_npc(kind, {"woman": "woman", "elder": "elder", "farmer": "krishok"}.get(kind, "villager"), q, face)
				n.role = "keeper"
				n.state = "idle"
				n._idle_t = 9999.0
				if rng.randf() < 0.25:
					n.model.play("talk", 9999.0)
				group.append(n)
			var along := Vector2(cos(b.yaw), -sin(b.yaw))
			for i in shoppers:
				var q: Vector2 = at + along * rng.randf_range(-14.0, 14.0)
				if game.world.obstacles.blocked(q, 0.5):
					continue
				var kind: String = ["man", "woman", "boy", "elder", "farmer", "man"][rng.randi() % 6]
				var n := make_npc(kind, {"woman": "woman", "boy": "boy", "elder": "elder", "farmer": "krishok"}.get(kind, "villager"), q, rng.randf() * TAU)
				n.role = "ambient"
				n.walk_speed = rng.randf_range(0.8, 1.2)
				group.append(n)
			bazar_people[id] = group
		elif d > 120.0 and bazar_people.has(id):
			for n in bazar_people[id]:
				if is_instance_valid(n):
					n.queue_free()
			bazar_people.erase(id)


## Cattle graze in the paddy and yards, goats near homesteads, horses stand tethered.
func _animal_tick() -> void:
	var me: Vector2 = game.player_pos()
	var cap := 4 if GS.settings.quality == "low" else (9 if GS.is_mobile or GS.settings.quality == "medium" else 16)
	cap = mini(cap, [4, 8, 16][GS.perf_level])
	for a in animals.duplicate():
		var n: Animal = a.node
		if Vector2(n.position.x, n.position.z).distance_to(me) > 140.0:
			animals.erase(a)
			n.queue_free()
	if animals.size() >= cap:
		return
	for t in 6:
		var ang := rng.randf() * TAU
		var p := me + Vector2(cos(ang), sin(ang)) * rng.randf_range(45.0, 110.0)
		var g := DB.ground_type(p.x, p.y)
		if g == DB.G.WATER or g == DB.G.ROAD or game.world.obstacles.blocked(p, 1.2) or DB.water_depth(p.x, p.y) > -0.25:
			continue
		var kind: String = HERD_KINDS[rng.randi() % HERD_KINDS.size()]
		# a small herd: two to four together
		var herd := 1 if kind == "horse" else rng.randi_range(2, 4)
		for h in herd:
			var q := p + Vector2(rng.randf_range(-5, 5), rng.randf_range(-5, 5))
			if game.world.obstacles.blocked(q, 1.0) or DB.water_depth(q.x, q.y) > -0.25:
				continue
			var coat: Array = COW_COATS[rng.randi() % COW_COATS.size()] if kind == "cow" else (["7a4a2a", "1c1410"] if kind == "horse" else [["f2efe8", "2a2624"], ["2a2624", "2a2624"], ["8a5a3a", "2a2624"]][rng.randi() % 3])
			var an := Animal.create(kind, Color(coat[0]), Color(coat[1]))
			an.mode = "graze"
			an.position = Vector3(q.x, DB.ground_at(q.x, q.y), q.y)
			an.rotation.y = rng.randf() * TAU
			add_child(an)
			animals.append({"node": an, "home": q, "target": q, "wait": rng.randf_range(2.0, 12.0)})
		return


func _animals_move(delta: float) -> void:
	for a in animals:
		var n: Animal = a.node
		var pos := Vector2(n.position.x, n.position.z)
		if a.wait > 0.0:
			a.wait -= delta
			n.speed = move_toward(n.speed, 0.0, delta * 1.5)
			if a.wait <= 0.0:
				var tether := 3.0 if n.kind == "horse" else 14.0
				a.target = a.home + Vector2(rng.randf_range(-tether, tether), rng.randf_range(-tether, tether))
		else:
			var d: Vector2 = a.target - pos
			if d.length() < 0.5 or game.world.obstacles.blocked(a.target, 0.8) or DB.water_depth(a.target.x, a.target.y) > -0.25:
				a.wait = rng.randf_range(4.0, 16.0)
				continue
			var want := atan2(d.x, d.y)
			n.rotation.y = lerp_angle(n.rotation.y, want, 1.0 - exp(-2.0 * delta))
			var sp := 0.55 if n.kind != "goat" else 0.5
			n.speed = move_toward(n.speed, sp, delta * 0.8)
			var fwd := Vector2(sin(n.rotation.y), cos(n.rotation.y))
			var np := pos + fwd * n.speed * delta
			n.position = Vector3(np.x, DB.ground_at(np.x, np.y), np.y)


func _process(delta: float) -> void:
	if game == null or not game.playing:
		return
	_animals_move(delta)
	_spawn_t -= delta
	if _spawn_t <= 0.0:
		_spawn_t = 0.6
		_ambient_tick()
		_traffic_tick()
		_greeter_tick()
		_animal_tick()
		_bazar_tick()
		if GS.s.heat >= 2 and not chase_on and not game.director.chase_active():
			start_chase()
		elif GS.s.heat == 0 and chase_on and not game.director.chase_active():
			stop_chase()
	if chase_on and not game.director.chase_active():
		var me: Vector2 = game.player_pos()
		var close := false
		for p in police:
			if p.ground_pos().distance_to(me) < 60.0:
				close = true
		if not close:
			GS.s.heat = maxi(0, GS.s.heat - 1)
			GS.changed.emit()
			stop_chase()
			game.toast({"bn": "পুলিশকে ফাঁকি দিলেন!", "en": "You lost the police!"})


# ---------------------------------------------------------------- interactions

## Best world interaction near the player: [prompt, callback] or [].
func interaction(p: Player) -> Array:
	if p.vehicle or _greet_busy:
		return []
	var me := p.ground_pos()
	if GS.s.active == "rahim":
		var best: NPC = null
		var bd := 2.4
		for id in greeters:
			for n in greeters[id]:
				if is_instance_valid(n) and n.state != "down" and not n.greeted:
					var d = n.ground_pos().distance_to(me)
					if d < bd:
						bd = d
						best = n
		if best == null and (GS.flag("won") or GS.s.chapter >= 6):
			for n in ambient:
				if n.state in ["idle", "wander"] and not n.greeted and n.ground_pos().distance_to(me) < 1.9:
					best = n
					break
		if best:
			var kind := best.greet_kind
			if kind == "":
				kind = {"boy": "chocolate", "woman": "salam", "elder": "hug"}.get(best.kind, "handshake")
			var label = {"hug": GS.tt("কোলাকুলি", "Embrace"), "handshake": GS.tt("হাত মেলাও", "Shake hands"), "chocolate": GS.tt("চকলেট দাও", "Give chocolate"), "salam": GS.tt("সালাম দাও", "Salaam")}[kind]
			var target := best
			return [label, func() -> void: greet(kind, target)]
	for i in game.world.lantern_nodes.size():
		var ln: Node3D = game.world.lantern_nodes[i]
		if ln.visible and Vector2(ln.position.x, ln.position.z).distance_to(me) < 2.0:
			var idx = i
			return [GS.tt("গল্পের হারিকেন", "Story lantern"), func() -> void: game.collect_lantern(idx)]
	if me.distance_to(game.world.dev_visit) < 2.6:
		return [GS.tt("ডেভেলপারের ঘর", "Developers House"), func() -> void: game.dev_house()]
	var side: Array = game.mini.side_near(me)
	if not side.is_empty():
		return side
	return []


## Two-person greeting with a side-on shot, voice and subtitle.
func greet(kind: String, a: NPC, partners: Array = []) -> void:
	if _greet_busy:
		return
	_greet_busy = true
	game.busy = true
	var p: Player = game.player
	var group: Array = partners if not partners.is_empty() else [a]
	if kind == "chocolate":
		for id in greeters:
			for n in greeters[id]:
				if is_instance_valid(n) and n.greet_kind == "chocolate" and n.ground_pos().distance_to(a.ground_pos()) < 3.0 and not group.has(n):
					group.append(n)
	var gap: float = {"hug": 0.55, "handshake": 0.92, "chocolate": 0.85, "salam": 1.6}[kind]
	var ap := a.ground_pos()
	var dir := (p.ground_pos() - ap).normalized()
	if dir == Vector2.ZERO:
		dir = Vector2(0, 1)
	var stand := ap + dir * gap
	p.teleport(stand, atan2(-dir.x, -dir.y))
	a.heading = atan2(dir.x, dir.y)
	a.rotation.y = a.heading
	var mid := (p.position + a.position) * 0.5
	var side := Vector3(-dir.y, 0, dir.x)
	var near := 3.2 if kind == "chocolate" else 2.6
	game.rig.cine(mid + side * near + Vector3(0, 1.3, 0), mid + Vector3(0, 1.1 if kind == "chocolate" else 1.35, 0))
	game.hud.letterbox(true)
	var bark := "g_rahim_0"
	match kind:
		"hug":
			p.model.play("hug", 99.0)
			a.model.play("hug", 99.0)
			bark = ["g_elder_0", "g_elder_1"][randi() % 2]
		"handshake":
			p.model.play("handshake", 99.0)
			a.model.play("handshake", 99.0)
			bark = ["g_farmer_0", "g_farmer_1"][randi() % 2]
		"chocolate":
			p.model.play("give", 99.0)
			for k in group:
				k.model.play("receive", 99.0)
			bark = ["g_kid_0", "g_kid_1"][randi() % 2]
		"salam":
			p.model.play("wave", 99.0)
			a.model.play("wave", 99.0)
			bark = "g_woman_0"
	var d0 := Audio.voice("g_rahim_0")
	await get_tree().create_timer(maxf(1.2, d0)).timeout
	if kind == "chocolate":
		Audio.sfx("cheer", 0.6)
		fx_burst(a.position + Vector3(0, 1.2, 0), Color("f2b134"), 26)
		for k in group:
			k.model.play("cheer", 4.0)
	var line: Dictionary = DB.line(bark)
	await game.dialog.say(line.get("s", "villager"), GS.t(line), bark)
	game.dialog.close()
	p.model.stop_action()
	if kind != "chocolate":
		a.model.stop_action()
	for k in group:
		k.greeted = true
	game.hud.letterbox(false)
	game.rig.release()
	game.busy = false
	_greet_busy = false
	var v := DB.village_at(ap.x, ap.y)
	if a.role == "greet":
		GS.set_flag("visit_%s_%s" % [v.id, kind])
		var all_done := true
		for k: String in ["hug", "handshake", "chocolate"]:
			if not GS.flag("visit_%s_%s" % [v.id, k]):
				all_done = false
		if all_done and not GS.s.visited.has(v.id):
			GS.s.visited.append(v.id)
			GS.set_flag("ward%dVisit" % int(v.ward))
			GS.apply_fx({"astha": 3})
			game.toast({"bn": "%s সফর শেষ! আস্থা বাড়লো।" % v.bn, "en": "%s visit complete! Trust is up." % v.en})
		else:
			GS.apply_fx({"astha": 1})
	else:
		GS.s.greets += 1
		if GS.s.greets <= 12:
			GS.apply_fx({"astha": 1})
	game.greet_done(kind, a)


# ---------------------------------------------------------------- story NPCs

func story_npc(id: String, at: Vector2, variant := "") -> NPC:
	var key := "%s@%d,%d" % [id, int(at.x), int(at.y)]
	if story.has(key) and is_instance_valid(story[key]):
		return story[key]
	var kind: String = SPEAKER_KIND.get(id, "man")
	if id == GS.s.active:
		kind = "man"
	var n := make_npc(kind, id, at, atan2(game.player_pos().x - at.x, game.player_pos().y - at.y))
	n.role = "story"
	n.variant = variant
	n._idle_t = 9999.0
	if variant == "phone":
		n.model.play("phone", 9999.0)
	elif variant == "goat":
		var k := MeshKit.new()
		k.box(Vector3(0, 0.45, 0), Vector3(0.35, 0.35, 0.8), Color("f1ece2"))
		k.box(Vector3(0, 0.7, 0.45), Vector3(0.22, 0.25, 0.3), Color("ece6da"))
		for lx: float in [-0.12, 0.12]:
			for lz: float in [-0.3, 0.3]:
				k.box(Vector3(lx, 0.15, lz), Vector3(0.06, 0.3, 0.06), Color("d9d2c4"))
		var g := MeshInstance3D.new()
		g.mesh = k.commit()
		g.material_override = MeshKit.material()
		g.position = Vector3(1.0, 0, 0.6)
		n.add_child(g)
	elif variant == "greet":
		n.role = "greet_story"
	story[key] = n
	return n


## Frees story NPCs farther than r from p (or within r when inside is true).
func drop_story(p: Vector2, r: float, inside := false) -> void:
	for k in story.keys():
		var n: NPC = story[k]
		if not is_instance_valid(n):
			story.erase(k)
			continue
		var d := n.ground_pos().distance_to(p)
		if (d < r) == inside:
			n.queue_free()
			story.erase(k)


func clear_story() -> void:
	for k in story:
		if is_instance_valid(story[k]):
			story[k].queue_free()
	story.clear()


## Node to frame for a speaker line: the story NPC with that id, or the player.
func speaker_node(id: String) -> Node3D:
	if id == GS.s.active or id == "rahim" and GS.s.active == "rahim":
		return game.player
	var best: Node3D = null
	var bd := 40.0
	for k in story:
		var n: NPC = story[k]
		if is_instance_valid(n) and n.speaker == id:
			var d := n.ground_pos().distance_to(game.player_pos())
			if d < bd:
				bd = d
				best = n
	for n in fighters:
		if best == null and is_instance_valid(n) and n.speaker == id:
			best = n
	return best


# ---------------------------------------------------------------- fights, police, procession

func spawn_fight(at: Vector2, enemies: int, allies: int, boss: bool) -> void:
	end_fight()
	for i in enemies + (1 if boss else 0):
		var a := TAU * i / maxf(1, enemies) + 0.4
		var p := at + Vector2(cos(a), sin(a)) * rng.randf_range(4.0, 7.0)
		var is_boss := boss and i == enemies
		var n := make_npc("kalu" if is_boss else "man", "kalu" if is_boss else "bolta", p)
		if not is_boss:
			n.model.set_tints({"top_tint": Color("3a3a3a"), "bottom_tint": Color("5a1f2a")})
		n.role = "boss" if is_boss else "enemy"
		n.hp = 70.0 if is_boss else 32.0
		n.state = "fight"
		n.foe = game.player
		fighters.append(n)
	for i in allies:
		var p := at + Vector2(rng.randf_range(-3, 3), rng.randf_range(3, 5))
		var n := make_npc("sumon" if i == 0 else "man", "sumon" if i == 0 else "villager", p)
		if i > 0:
			n.model.set_tints({"top_tint": Color("f3efe4"), "bottom_tint": Color("2f6b3c")})
		n.role = "ally"
		n.hp = 60.0
		n.state = "fight"
		fighters.append(n)


func pick_foe(n: NPC) -> Node3D:
	if n.role in ["enemy", "boss"]:
		var best: Node3D = game.player
		var bd := n.dist_to(game.player)
		for o in fighters:
			if o.role == "ally" and o.state != "down" and n.dist_to(o) < bd:
				bd = n.dist_to(o)
				best = o
		return best
	for o in fighters:
		if o.role in ["enemy", "boss"] and o.state != "down":
			return o
	n.state = "follow"
	n.foe = game.player
	return null


func enemies_left() -> int:
	var c := 0
	for n in fighters:
		if is_instance_valid(n) and n.role in ["enemy", "boss"] and n.state != "down":
			c += 1
	return c


func end_fight() -> void:
	for n in fighters:
		if is_instance_valid(n):
			n.queue_free()
	fighters.clear()


func melee(who: Node3D, reach: float, dmg: float, knock: bool, push: bool) -> bool:
	var fwd := Vector2(sin(who.rotation.y), cos(who.rotation.y))
	var me := Vector2(who.position.x, who.position.z)
	var best: NPC = null
	var bd := reach
	for list in [fighters, ambient, police, marchers]:
		for n in list:
			if not is_instance_valid(n) or n.state == "down" or n.role == "ally":
				continue
			var d = n.ground_pos() - me
			if d.length() < bd and d.normalized().dot(fwd) > 0.3:
				bd = d.length()
				best = n
	for k in story:
		var n: NPC = story[k]
		if is_instance_valid(n) and n.ground_pos().distance_to(me) < bd and (n.ground_pos() - me).normalized().dot(fwd) > 0.3:
			best = n
			bd = n.ground_pos().distance_to(me)
	if best == null:
		return false
	best.take_hit(dmg, who.position, knock, push)
	if best.role in ["ambient", "story", "greet", "crowd"] and not push and dmg > 0.0:
		GS.apply_fx({"heat": 1, "astha": -1})
		Audio.voice(["r_orebaba", "r_uff", "r_bachao"][randi() % 3], 0.9)
	return true


func start_chase() -> void:
	if chase_on:
		return
	chase_on = true
	caught_flag = false
	var me: Vector2 = game.player_pos()
	for i in 2:
		var a := rng.randf() * TAU
		var p := me + Vector2(cos(a), sin(a)) * 28.0
		p = game.world.obstacles.resolve(p, 0.5)
		var n := make_npc("oc", "oc", p)
		n.role = "police"
		n.state = "chase"
		police.append(n)
	Audio.voice("r_police", 0.9)
	Audio.sfx("siren", 0.7)


func stop_chase() -> void:
	chase_on = false
	for n in police:
		if is_instance_valid(n):
			n.queue_free()
	police.clear()


func caught_player(_by: NPC) -> void:
	if caught_flag:
		return
	caught_flag = true
	if not game.director.chase_active():
		game.free_roam_caught()


func start_procession(route_pts: PackedVector2Array) -> void:
	stop_procession()
	leader = make_npc("sumon", "sumon", route_pts[0])
	leader.role = "leader"
	leader.route = route_pts
	leader.route_i = 1
	leader.walk_speed = 1.35
	leader.state = "walk"
	marchers.append(leader)
	for i in 8:
		var n := make_npc(["man", "farmer", "boy", "man"][i % 4], "villager", route_pts[0] + Vector2(rng.randf_range(-3, 3), rng.randf_range(-4, -1)))
		n.role = "crowd"
		n.state = "follow"
		n.foe = leader if i % 2 == 0 else marchers[marchers.size() - 1]
		n.model.play("cheer", 9999.0)
		marchers.append(n)


func procession_done() -> bool:
	return leader != null and leader.route_i >= leader.route.size()


func leader_pos() -> Variant:
	return leader.ground_pos() if leader else null


func stop_procession() -> void:
	for n in marchers:
		if is_instance_valid(n):
			n.queue_free()
	marchers.clear()
	leader = null


## Crowds for story set-ups: bazar, rally, kendro (polling queue), michil, cha (tea adda).
func crowd(kind: String) -> void:
	for n in ambient:
		n.queue_free()
	ambient.clear()
	var spots := {"bazar": DB.loc.bazar, "rally": DB.loc.boroMath, "kendro": DB.loc.kendroLine, "cha": DB.loc.chaDokan}
	if not spots.has(kind):
		return
	var c: Vector2 = spots[kind]
	var count := 10 if kind == "rally" else 6
	for i in count:
		var p := c + Vector2(rng.randf_range(-8, 8), rng.randf_range(-6, 8))
		if kind == "kendro":
			p = c + Vector2(-6 + i * 1.2, 0)
		p = game.world.obstacles.resolve(p, 0.5)
		var kd: String = ["man", "farmer", "woman", "elder", "boy", "man"][i % 6]
		var n := make_npc(kd, "villager", p, atan2(DB.loc.stage.x - p.x, DB.loc.stage.y - p.y) if kind == "rally" else rng.randf() * TAU)
		n.role = "crowd"
		n._idle_t = 9999.0
		if kind == "rally":
			n.model.play("cheer", 9999.0)
		ambient.append(n)
