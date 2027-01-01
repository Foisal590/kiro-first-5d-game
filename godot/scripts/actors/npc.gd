class_name NPC
extends Node3D
## Villagers, story characters, goons, allies and police. Cheap steering over the baked
## ground and 2D obstacles; animation comes from Humanoid.

var game: Node
var model: Humanoid
var kind := "man"
var speaker := "villager"
var role := "ambient"
var variant := ""
var state := "idle"
var home := Vector2.ZERO
var target := Vector2.ZERO
var speed := 0.0
var walk_speed := 1.25
var heading := 0.0
var hp := 30.0
var down_t := 0.0
var foe: Node3D = null
var route := PackedVector2Array()
var route_i := 0
var greet_kind := ""
var greeted := false
var knocked := false
var _idle_t := 0.0
var _attack_t := 1.0
var _tele := -1.0
var _flee_t := 0.0
var _face_player := true


static func create(g: Node, kind_id: String, tints: Dictionary, spk := "villager") -> NPC:
	var n := NPC.new()
	n.game = g
	n.kind = kind_id
	n.speaker = spk
	n.model = Humanoid.create(kind_id, tints, kind_id in ["man", "farmer", "elder", "woman", "boy"])
	n.add_child(n.model)
	return n


func place_at(p: Vector2, face := NAN) -> void:
	home = p
	target = p
	position = Vector3(p.x, DB.ground_at(p.x, p.y), p.y)
	if not is_nan(face):
		heading = face
		rotation.y = face


func ground_pos() -> Vector2:
	return Vector2(position.x, position.z)


func dist_to(n: Node3D) -> float:
	return Vector2(position.x - n.position.x, position.z - n.position.z).length()


func take_hit(dmg: float, from: Vector3, knock: bool, push := false) -> void:
	if state == "down":
		return
	var away := Vector2(position.x - from.x, position.z - from.z).normalized()
	var p := ground_pos() + away * (1.4 if push else (0.9 if knock else 0.4))
	p = game.world.obstacles.resolve(p, 0.32)
	position = Vector3(p.x, DB.ground_at(p.x, p.y), p.y)
	if push:
		model.play("stagger", 0.5)
		return
	hp -= dmg
	game.pop.fx_burst(position + Vector3(0, 1.5, 0), Color("fff2a8"), 8)
	if hp <= 0.0 or (knock and hp < 15.0):
		state = "down"
		knocked = true
		down_t = 6.0 if role in ["ambient", "crowd"] else 999.0
		model.state = "down"
		model.stop_action()
		GS.s.knockouts += 1
	else:
		model.play("stagger", 0.42)
		if role in ["ambient", "crowd", "greet"]:
			state = "flee"
			_flee_t = 3.5


func hop_off(v: Node3D) -> void:
	var m := model
	if v.get("rider_model") == m:
		v.unseat_model()
	elif m.get_parent() and m.get_parent() != self:
		m.get_parent().remove_child(m)
	if m.get_parent() != self:
		add_child(m)
	m.transform = Transform3D.IDENTITY
	m.ik = {}
	m.state = "move"
	var side := Basis(Vector3.UP, v.rotation.y) * Vector3(1.6, 0, 0)
	place_at(Vector2(v.position.x + side.x, v.position.z + side.z), v.rotation.y + PI * 0.5)
	role = "ambient"
	state = "idle"
	_idle_t = 3.0
	m.play("talk", 2.5)
	Audio.ambient_voice("r_orebaba", 0.8)


func _process(delta: float) -> void:
	if model.get_parent() != self:
		return
	var cam := get_viewport().get_camera_3d()
	if cam and role in ["ambient", "crowd"] and cam.global_position.distance_squared_to(global_position) > 8100.0:
		return
	var pl: Node3D = game.player
	var want := Vector2.ZERO
	var spd := 0.0
	match state:
		"idle":
			_idle_t -= delta
			if role == "ambient" and _idle_t <= 0.0:
				state = "wander"
				for i in 6:
					var t := home + Vector2(randf_range(-12, 12), randf_range(-12, 12))
					if not game.world.obstacles.blocked(t, 0.5) and DB.water_depth(t.x, t.y) < -0.2:
						target = t
						break
		"wander":
			var d := target - ground_pos()
			if d.length() < 0.8:
				state = "idle"
				_idle_t = randf_range(2.0, 7.0)
			else:
				want = d.normalized()
				spd = walk_speed
		"walk":
			if route_i < route.size():
				var d := route[route_i] - ground_pos()
				if d.length() < 1.2:
					route_i += 1
				else:
					want = d.normalized()
					spd = walk_speed
			else:
				state = "idle"
				_idle_t = 999.0
		"follow":
			if foe:
				var d := Vector2(foe.position.x, foe.position.z) - ground_pos()
				if d.length() > 2.6:
					want = d.normalized()
					spd = minf(5.0, walk_speed + d.length() * 0.5)
		"fight":
			_fight(delta)
			if foe and is_instance_valid(foe):
				var d := Vector2(foe.position.x, foe.position.z) - ground_pos()
				if d.length() > 1.15:
					want = d.normalized()
					spd = 3.2
				else:
					heading = lerp_angle(heading, atan2(d.x, d.y), 0.2)
		"flee":
			_flee_t -= delta
			var d = ground_pos() - pl.ground_pos()
			want = d.normalized()
			spd = 4.2
			if _flee_t <= 0.0:
				state = "idle"
				_idle_t = 2.0
		"chase":
			var d = pl.ground_pos() - ground_pos()
			want = d.normalized()
			spd = 5.3
			if d.length() < 1.1:
				game.pop.caught_player(self)
		"down":
			down_t -= delta
			if down_t <= 0.0 and role in ["ambient", "crowd"]:
				state = "flee"
				_flee_t = 4.0
				hp = 20.0
				model.state = "move"
	if want != Vector2.ZERO and spd > 0.0:
		var p := ground_pos() + want * spd * delta
		if DB.water_depth(p.x, p.y) < 0.4:
			p = game.world.obstacles.resolve(p, 0.32)
			position = Vector3(p.x, DB.ground_at(p.x, p.y), p.y)
		heading = lerp_angle(heading, atan2(want.x, want.y), 1.0 - exp(-8.0 * delta))
		speed = lerpf(speed, spd, 0.2)
	else:
		speed = lerpf(speed, 0.0, 0.25)
		if _face_player and state in ["idle", "greet"] and dist_to(pl) < 5.0:
			var d = pl.ground_pos() - ground_pos()
			heading = lerp_angle(heading, atan2(d.x, d.y), 1.0 - exp(-3.0 * delta))
	rotation.y = heading
	if state != "down":
		model.speed = speed
		model.state = "move"


func _fight(delta: float) -> void:
	if foe == null or not is_instance_valid(foe) or (foe is NPC and foe.state == "down"):
		foe = game.pop.pick_foe(self)
		return
	_attack_t -= delta
	if _tele >= 0.0:
		_tele += delta
		if _tele >= 0.38:
			_tele = -1.0
			if dist_to(foe) < 1.5:
				var dmg := 7.0 if role != "boss" else 11.0
				foe.take_hit(dmg, position, randf() < 0.2)
				Audio.sfx_at("punch", position, 0.7)
	elif _attack_t <= 0.0 and dist_to(foe) < 1.4:
		_attack_t = randf_range(1.1, 2.0) if role != "boss" else randf_range(0.8, 1.4)
		_tele = 0.0
		model.play(["punch_r", "punch_l", "hook"][randi() % 3], 0.6)
