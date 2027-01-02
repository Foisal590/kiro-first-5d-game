class_name Landmarks
extends RefCounted
## Hand-placed places of Nijampur Union. Positions come from map.json (same as the web
## version); buildings are nudged off roads so vehicles and walkers keep a clear path.

const C := Builders.C


static func build_all(w: World) -> void:
	var L: Dictionary = DB.loc
	up_office(w, L.upOffice)
	school(w, L.school, L.field)
	mosque(w, L.mosque)
	thana(w, L.thana)
	tea_stall(w, L.chaDokan)
	bazar(w, L.bazar)
	rickshaw_stand(w, L.rickshawStand)
	rally(w, L.boroMath, L.stage)
	kalu_villa(w, L.kaluHouse)
	rahim_home(w, L.rahimHouse)
	dev_house(w, L.devHouse)
	banyan(w, L.botGach)
	ghat(w, L.ghat)
	bridges(w)
	project_sites(w)


## Moves p away from the nearest road until it is at least `gap` metres clear.
static func off_road(p: Vector2, gap: float) -> Vector2:
	for i in 12:
		var best := Vector2.ZERO
		var bd := INF
		for r in DB.roads:
			for j in r.size() - 1:
				var q := Geometry2D.get_closest_point_to_segment(p, r[j], r[j + 1])
				var d := q.distance_to(p)
				if d < bd:
					bd = d
					best = q
		if bd >= gap:
			return p
		var dir := (p - best).normalized() if bd > 0.01 else Vector2(0, 1)
		p += dir * (gap - bd + 0.5)
	return p


static func _put(w: World, k: MeshKit, p: Vector2, yaw: float, block := true, max_y := 2.2) -> void:
	w.place(k, p.x, p.y, yaw)
	if block:
		w.block_kit(k, p.x, p.y, yaw, max_y)


static func _face(from: Vector2, to: Vector2) -> float:
	return atan2(to.x - from.x, to.y - from.y)


static func flag(k: MeshKit, at: Vector3, h := 6.0) -> void:
	k.cyl(at, 0.06, 0.05, h, C.white, 5, false)
	k.box(at + Vector3(0.75, h - 0.5, 0), Vector3(1.4, 0.85, 0.03), C.green_trim)
	k.cyl(at + Vector3(0.62, h - 0.5, 0.02), 0.24, 0.24, 0.02, C.poster_red, 8)


## Welcome gate over the village road: two brick pillars and a painted arch board.
static func gate(w: World, at: Vector2, yaw: float, title: String, sub: String) -> void:
	var k := MeshKit.new()
	for s: float in [-1.0, 1.0]:
		k.box(Vector3(s * 4.2, 2.1, 0), Vector3(0.7, 4.2, 0.7), C.brick, 0.0, C.concrete)
	k.box(Vector3(0, 4.55, 0), Vector3(9.4, 1.3, 0.35), C.ink)
	k.box(Vector3(0, 4.55, 0.05), Vector3(9.1, 1.1, 0.3), C.paper)
	k.box(Vector3(0, 4.0, 0.08), Vector3(9.1, 0.18, 0.3), C.green_trim)
	k.box(Vector3(0, 5.3, 0), Vector3(9.8, 0.2, 0.5), C.poster_red)
	var yaw2 := yaw + PI * 0.5
	w.place(k, at.x, at.y, yaw2)
	var b := Basis(Vector3.UP, yaw2)
	for s: float in [-1.0, 1.0]:
		var q: Vector3 = b * Vector3(s * 4.2, 0, 0)
		w.obstacles.add_box(at.x + q.x, at.y + q.z, 0.4, 0.4, yaw2)
	var y := DB.ground_at(at.x, at.y)
	for side: float in [1.0, -1.0]:
		var fy := yaw2 if side > 0 else yaw2 + PI
		var off := b * Vector3(0, 0, 0.23 * side)
		w.label(Vector3(at.x, y + 4.72, at.y) + off, fy, title, w.sign_font, 96, C.poster_red, 110.0)
		w.label(Vector3(at.x, y + 4.18, at.y) + off, fy, sub, w.body_font, 34, C.ink, 80.0)


static func up_office(w: World, at: Vector2) -> void:
	var p := off_road(at, 13.0)
	var k := MeshKit.new()
	k.box(Vector3(0, 0.3, 0), Vector3(15, 0.6, 9), C.concrete)
	k.box(Vector3(0, 2.1, 0), Vector3(14, 3.0, 8), C.plaster)
	k.box(Vector3(0, 3.7, 0), Vector3(14.4, 0.2, 8.4), C.concrete)
	k.box(Vector3(0, 5.2, 0), Vector3(14, 2.8, 8), C.plaster)
	k.box(Vector3(0, 6.7, 0), Vector3(14.4, 0.25, 8.4), C.green_trim)
	for i in 6:
		var x := -5.6 + i * 2.24
		k.box(Vector3(x, 2.2, 4.03), Vector3(1.0, 1.3, 0.06), C.window)
		k.box(Vector3(x, 5.3, 4.03), Vector3(1.0, 1.3, 0.06), C.window)
	k.box(Vector3(0, 1.7, 4.05), Vector3(1.6, 2.2, 0.06), C.green_trim)
	k.box(Vector3(0, 4.4, 4.6), Vector3(4.0, 0.15, 1.4), C.concrete)
	flag(k, Vector3(6.5, 0.6, 7.0), 7.0)
	_put(w, k, p, 0.0)
	w.label(Vector3(p.x, DB.ground_at(p.x, p.y) + 4.05, p.y + 4.1), 0.0, "৪ নং নিজামপুর ইউনিয়ন পরিষদ", w.body_font, 120, C.ink, 110.0)
	w.label(Vector3(p.x, DB.ground_at(p.x, p.y) + 3.5, p.y + 4.1), 0.0, "নাচোল, চেয়ারম্যানের কার্যালয়", w.body_font, 56, C.green_trim, 80.0)


static func school(w: World, at: Vector2, field: Vector2) -> void:
	var k := MeshKit.new()
	k.box(Vector3(0, 0.25, 0), Vector3(25, 0.5, 7.6), C.concrete)
	k.box(Vector3(0, 1.9, 0), Vector3(24, 2.8, 7), C.brick)
	k.box(Vector3(0, 1.0, 3.52), Vector3(24, 0.8, 0.04), C.plaster)
	for i in 6:
		k.box(Vector3(-10 + i * 4, 1.6, 3.55), Vector3(1.0, 2.0, 0.06), C.green_trim)
	var roof := MeshKit.new()
	roof.gable(Vector3(0, 0, 0), 24, 7, 1.6, C.rust, 0.0, 0.6, C.brick)
	k.append(roof, Transform3D(Basis.IDENTITY, Vector3(0, 3.3, 0)))
	flag(k, Vector3(-13.5, 0.5, 6.0), 6.5)
	_put(w, k, at, 0.0)
	var y := DB.ground_at(at.x, at.y)
	w.label(Vector3(at.x, y + 3.05, at.y + 3.62), 0.0, "নিজামপুর সরকারি প্রাথমিক বিদ্যালয়", w.body_font, 80, C.paper, 80.0)
	w.label(Vector3(at.x + 8, y + 2.6, at.y + 3.62), 0.0, "ভোটকেন্দ্র", w.body_font, 40, C.marigold, 60.0)
	var roof_new := MeshKit.new()
	roof_new.gable(Vector3.ZERO, 24, 7, 1.6, Color("2f6fb0"), 0.0, 0.65, C.brick)
	var rn := w.add_dynamic("school", roof_new, at.x, at.y)
	rn.position.y += 3.33
	# football field: white lines and two goals
	var g := MeshKit.new()
	for s: float in [-1.0, 1.0]:
		var gz := s * 27.0
		g.box(Vector3(-3.6, 1.2, gz), Vector3(0.12, 2.4, 0.12), C.white)
		g.box(Vector3(3.6, 1.2, gz), Vector3(0.12, 2.4, 0.12), C.white)
		g.box(Vector3(0, 2.4, gz), Vector3(7.3, 0.12, 0.12), C.white)
		g.box(Vector3(0, 0.02, gz * 0.5), Vector3(0.2, 0.02, 0.2), C.white)
	g.box(Vector3(0, 0.03, 0), Vector3(40, 0.02, 0.18), C.white)
	w.place(g, field.x, field.y, 0.0, null, 0.0, false)
	for s: float in [-1.0, 1.0]:
		w.obstacles.add_circle(field.x - 3.6, field.y + s * 27.0, 0.15)
		w.obstacles.add_circle(field.x + 3.6, field.y + s * 27.0, 0.15)


static func mosque(w: World, at: Vector2) -> void:
	var p := off_road(at, 8.0)
	var k := MeshKit.new()
	k.box(Vector3(0, 0.3, 0), Vector3(11, 0.6, 11), C.concrete)
	k.box(Vector3(0, 2.3, 0), Vector3(10, 3.4, 10), C.white)
	for i in 3:
		k.box(Vector3(-3 + i * 3, 2.1, 5.03), Vector3(1.2, 2.2, 0.06), C.green_trim)
	k.cyl(Vector3(0, 4.0, 0), 3.4, 3.4, 0.4, C.white, 10)
	k.blob(Vector3(0, 5.4, 0), Vector3(3.2, 2.6, 3.2), Color("3f8f6a"), 10, 4)
	k.cyl(Vector3(0, 7.9, 0), 0.08, 0.02, 1.2, C.marigold, 5)
	k.cyl(Vector3(6.2, 0.6, 4.2), 0.7, 0.55, 11.0, C.white, 8)
	k.blob(Vector3(6.2, 12.0, 4.2), Vector3(0.85, 0.9, 0.85), Color("3f8f6a"), 8, 3)
	_put(w, k, p, _face(p, at) if p != at else PI)
	w.obstacles.add_circle(p.x + 6.2, p.y + 4.2, 0.8)


static func thana(w: World, at: Vector2) -> void:
	var p := off_road(at, 12.0)
	var yaw := _face(p, at + Vector2(-12, 0))
	var k := MeshKit.new()
	k.box(Vector3(0, 0.3, 0), Vector3(13, 0.6, 9), C.concrete)
	k.box(Vector3(0, 2.0, 0), Vector3(12, 2.8, 8), Color("dfe6ee"))
	k.box(Vector3(0, 0.9, 0), Vector3(12.05, 0.6, 8.05), Color("2b4c7e"))
	k.box(Vector3(0, 3.5, 0), Vector3(12.4, 0.25, 8.4), Color("2b4c7e"))
	k.box(Vector3(0, 1.7, 4.03), Vector3(1.6, 2.2, 0.06), Color("2b4c7e"))
	for x: float in [-4.0, -2.2, 2.2, 4.0]:
		k.box(Vector3(x, 2.1, 4.03), Vector3(1.0, 1.1, 0.06), C.window)
	k.box(Vector3(0, 3.9, 0), Vector3(0.5, 0.3, 0.5), C.poster_red)
	flag(k, Vector3(5.5, 0.6, 6.0), 6.5)
	_put(w, k, p, yaw)
	var b := Basis(Vector3.UP, yaw)
	var y := DB.ground_at(p.x, p.y)
	var lp := Vector3(p.x, y + 3.05, p.y) + b * Vector3(0, 0, 4.12)
	w.label(lp, yaw, "নাচোল থানা", w.sign_font, 120, Color("2b4c7e"), 80.0)


static func tea_stall(w: World, at: Vector2) -> void:
	var p := off_road(at + Vector2(5.5, 1.0), 4.8)
	var yaw := _face(p, p + Vector2(-1, 0))
	var rr := RandomNumberGenerator.new()
	rr.seed = 5
	var k := Builders.shop(rr, C.poster_red)
	k.cyl(Vector3(0.6, 1.3, 1.1), 0.18, 0.14, 0.32, Color("8a8f94"), 6)
	_put(w, k, p, yaw)
	var b := Basis(Vector3.UP, yaw)
	for off: Vector3 in [Vector3(-1.6, 0, 3.4), Vector3(1.8, 0, 3.6)]:
		var q: Vector3 = b * off
		w.place(Builders.bench(), p.x + q.x, p.y + q.z, yaw + PI * 0.5, null, 0.0, false)
	var y := DB.ground_at(p.x, p.y)
	w.label(Vector3(p.x, y + 3.2, p.y) + b * Vector3(0, 0, 1.9), yaw, "হাশেম মামার চা স্টল", w.sign_font, 60, C.poster_red, 60.0)


static func bazar(w: World, at: Vector2) -> void:
	var rr := RandomNumberGenerator.new()
	rr.seed = 9
	var awnings := [C.poster_red, C.green_trim, C.marigold, Color("2f6fb0")]
	for i in 10:
		var a := TAU * i / 10.0
		var q := at + Vector2(cos(a), sin(a)) * 12.0
		if DB.dist_to_road(q.x, q.y) < 5.0:
			continue
		var k := Builders.shop(rr, awnings[i % 4])
		_put(w, k, q, _face(q, at))
	var t := MeshKit.new()
	for i in 4:
		var c := Vector3(-5 + (i % 2) * 10, 0, -3 + (i / 2) * 6)
		for s: Vector2 in [Vector2(-1.4, -1.2), Vector2(1.4, -1.2), Vector2(-1.4, 1.2), Vector2(1.4, 1.2)]:
			t.beam(c + Vector3(s.x, 0, s.y), c + Vector3(s.x, 2.3, s.y), 0.07, C.bamboo_dark)
		t.box(c + Vector3(0, 2.35, 0), Vector3(3.4, 0.06, 3.0), awnings[(i + 1) % 4])
		t.box(c + Vector3(0, 0.55, 0), Vector3(2.4, 0.5, 1.6), C.wood)
		t.blob(c + Vector3(-0.5, 0.95, 0), Vector3(0.6, 0.3, 0.5), [C.leaf_light, C.marigold, C.poster_red, C.banana][i], 6, 2)
	w.place(t, at.x, at.y + 5.0, 0.0)
	for i in 4:
		var c := Vector2(at.x - 5 + (i % 2) * 10, at.y + 5.0 - 3 + (i / 2) * 6)
		w.obstacles.add_box(c.x, c.y, 1.3, 0.9)
	w.signboard(off_road(at + Vector2(-14, -8), 4.0), 0.6, "নিজামপুর হাট", "হাটবার: শনি ও মঙ্গল", C.poster_red)


static func rickshaw_stand(w: World, at: Vector2) -> void:
	var k := MeshKit.new()
	for x: float in [-5.0, 5.0]:
		for z: float in [-2.0, 2.0]:
			k.beam(Vector3(x, 0, z), Vector3(x, 2.8, z), 0.1, C.wood)
	k.box(Vector3(0, 2.9, 0), Vector3(11, 0.1, 5), C.tin)
	_put(w, k, at + Vector2(0, -3.5), 0.0, false)
	for x: float in [-5.0, 5.0]:
		for z: float in [-2.0, 2.0]:
			w.obstacles.add_circle(at.x + x, at.y - 3.5 + z, 0.15)
	w.signboard(at + Vector2(-7, 2), PI * 0.5, "রিকশা স্ট্যান্ড", "ভাড়া দরদাম করে উঠুন", C.marigold, 2.8)


static func rally(w: World, ground: Vector2, stage: Vector2) -> void:
	var p := off_road(stage, 7.0)
	var k := MeshKit.new()
	k.box(Vector3(0, 0.6, 0), Vector3(10, 1.2, 5), C.wood)
	for x: float in [-4.8, 4.8]:
		k.beam(Vector3(x, 1.2, -2.3), Vector3(x, 5.4, -2.3), 0.1, C.bamboo_dark)
	k.box(Vector3(0, 3.5, -2.4), Vector3(9.8, 3.6, 0.06), C.paper)
	k.box(Vector3(0, 4.85, -2.36), Vector3(9.8, 0.8, 0.04), C.poster_red)
	k.cyl(Vector3(0, 3.3, -2.35), 0.7, 0.7, 0.03, C.ink, 10)
	for x: float in [-4.6, 4.6]:
		k.cyl(Vector3(x, 5.2, -2.0), 0.08, 0.38, 0.6, Color("7a7f85"), 6)
	k.box(Vector3(0, 1.55, 1.6), Vector3(0.5, 0.7, 0.3), C.wood.darkened(0.2))
	_put(w, k, p, _face(p, ground), true, 1.0)
	var y := DB.ground_at(p.x, p.y)
	var b := Basis(Vector3.UP, _face(p, ground))
	w.label(Vector3(p.x, y + 4.35, p.y) + b * Vector3(0, 0, -2.3), _face(p, ground), "চায়ের কাপ মার্কায় ভোট দিন", w.sign_font, 80, C.poster_red, 90.0)
	w.label(Vector3(p.x, y + 2.55, p.y) + b * Vector3(0, 0, -2.3), _face(p, ground), "রহিম ভাই · UP Chairman প্রার্থী", w.body_font, 40, C.ink, 70.0)


static func kalu_villa(w: World, at: Vector2) -> void:
	var p := off_road(at + Vector2(6, 4), 8.0)
	var yaw := _face(p, at + Vector2(-16, -8))
	var pink := Color("e58fb0")
	var k := MeshKit.new()
	k.box(Vector3(0, 0.3, 0), Vector3(12, 0.6, 9), C.concrete)
	k.box(Vector3(0, 2.0, 0), Vector3(11, 2.8, 8), pink)
	k.box(Vector3(0, 3.5, 0), Vector3(11.6, 0.2, 8.6), C.marigold)
	k.box(Vector3(0, 5.0, -0.5), Vector3(9, 2.8, 7), pink.lightened(0.08))
	k.box(Vector3(0, 6.5, -0.5), Vector3(9.5, 0.25, 7.5), C.marigold)
	for x: float in [-3.0, 3.0]:
		k.cyl(Vector3(x, 0.6, 4.6), 0.3, 0.3, 2.9, C.white, 8)
	k.box(Vector3(0, 1.7, 4.03), Vector3(1.8, 2.2, 0.06), C.marigold.darkened(0.3))
	_put(w, k, p, yaw)


static func rahim_home(w: World, at: Vector2) -> void:
	var rr := RandomNumberGenerator.new()
	rr.seed = 99
	var main := Builders.tin_house(C.tin_blue, C.rust, rr)
	var spots := [
		[main, Vector2(1, -10), 0.0],
		[Builders.dotola(rr), Vector2(-11, -2), PI * 0.5],
		[Builders.bamboo_hut(rr), Vector2(-3, 10), PI],
	]
	for s in spots:
		var q: Vector2 = off_road(at + s[1], 5.0)
		_put(w, s[0], q, s[2])
	var shed := MeshKit.new()
	for x: float in [-2.0, 2.0]:
		for z: float in [-1.5, 1.5]:
			shed.beam(Vector3(x, 0, z), Vector3(x, 2.2, z), 0.08, C.bamboo_dark)
	shed.gable(Vector3(0, 2.2, 0), 4.0, 3.0, 0.9, C.thatch)
	var sq := off_road(at + Vector2(-9, -12), 5.0)
	_put(w, shed, sq, 0.3, false)
	w.obstacles.add_circle(sq.x, sq.y, 1.6)
	for hs: Vector2 in [Vector2(-8, 8), Vector2(-11, 5)]:
		var q: Vector2 = off_road(at + hs, 6.0)
		w.place(Builders.haystack(rr), q.x, q.y, 0.0)
		w.obstacles.add_circle(q.x, q.y, 1.4)
	var tw: Vector2 = at + Vector2(3, 4)
	w.place(Builders.tubewell(), tw.x, tw.y, 0.0, null, 0.0, false)
	w.obstacles.add_circle(tw.x, tw.y, 0.4)
	for bn: Vector2 in [Vector2(6, -6), Vector2(-5, -6), Vector2(9, 9)]:
		var q: Vector2 = at + bn
		w.place(Builders.banana(rr), q.x, q.y, rr.randf() * TAU, null, 0.0, false)
		w.obstacles.add_circle(q.x, q.y, 0.5)
	var f := Builders.fence(14.0)
	w.place(f, at.x - 4, at.y + 15, 0.0, null, 0.0, false)
	w.obstacles.add_box(at.x - 4, at.y + 15, 7.0, 0.15)
	w.signboard(off_road(at + Vector2(12, 6), 3.0), -PI * 0.35, "রহিমের বাড়ি", "ইসলামপুর · ৯ নং ওয়ার্ড", C.tin_blue, 2.6)


static func dev_house(w: World, at: Vector2) -> void:
	var k := MeshKit.new()
	k.box(Vector3(0, 0.25, 0), Vector3(9, 0.5, 7), C.concrete)
	k.box(Vector3(0, 1.9, 0), Vector3(8.4, 2.8, 6.4), Color("e9e4da"))
	k.box(Vector3(0, 3.4, 0), Vector3(8.8, 0.25, 6.8), Color("14213d"))
	k.box(Vector3(1.6, 1.9, 3.23), Vector3(3.6, 1.6, 0.06), Color("1d2a3a"))
	k.box(Vector3(1.6, 1.9, 3.27), Vector3(1.2, 0.7, 0.03), Color("3fb27f"))
	k.box(Vector3(-2.6, 1.6, 3.23), Vector3(1.1, 2.2, 0.06), Color("14213d"))
	k.box(Vector3(-2.4, 4.0, -1.0), Vector3(1.6, 1.0, 1.0), Color("14213d"))
	_put(w, k, at, 0.0)
	var y := DB.ground_at(at.x, at.y)
	w.label(Vector3(at.x, y + 3.0, at.y + 3.3), 0.0, "FS FOISAL IQBAL · স্বাগতম", w.body_font, 64, Color("14213d"), 60.0)
	w.signboard(at + Vector2(6.5, 6.2), 0.0, "Developers House", "FS FOISAL IQBAL", Color("14213d"), 3.4)
	w.dev_visit = at + Vector2(-2.6, 4.6)


static func banyan(w: World, at: Vector2) -> void:
	var p := off_road(at + Vector2(0, 8), 7.0)
	var k := MeshKit.new()
	k.cyl(Vector3.ZERO, 3.2, 3.2, 0.5, C.concrete, 10)
	k.cyl(Vector3.ZERO, 1.2, 0.9, 5.0, C.trunk, 7)
	var rr := RandomNumberGenerator.new()
	rr.seed = 3
	for i in 5:
		var a := TAU * i / 5.0
		var o := Vector3(cos(a), 0, sin(a))
		k.blob(Vector3(0, 6.8, 0) + o * 4.0, Vector3(4.6, 2.8, 4.6), C.leaf_dark, 7, 3, 0.15, i)
		k.beam(o * 5.5 + Vector3(0, 5.5, 0), o * 5.6, 0.12, C.trunk.lightened(0.1))
	k.blob(Vector3(0, 8.4, 0), Vector3(5.5, 3.2, 5.5), C.leaf, 8, 3, 0.1, 7)
	w.place(k, p.x, p.y, 0.0)
	w.obstacles.add_circle(p.x, p.y, 1.3)


static func ghat(w: World, at: Vector2) -> void:
	var bank := DB.river_x(at.y) - DB.RIVER_HALF_WIDTH
	var k := MeshKit.new()
	var x0 := at.x
	var top := DB.ground_at(x0, at.y)
	k.box(Vector3(0, top * 0.5 - 0.1, 0), Vector3(6, absf(top) + 0.6, 6), C.concrete)
	var steps := 6
	for i in steps:
		var x := 3.0 + (bank + 1.5 - x0 - 3.0) * float(i) / steps
		var y := lerpf(top, DB.WATER_LEVEL - 0.2, float(i + 1) / steps)
		k.box(Vector3(x, y - 0.5, 0), Vector3((bank - x0) / steps + 0.4, 1.0, 5.0), C.concrete.darkened(0.05 * i))
	k.beam(Vector3(-2.5, top, -2.5), Vector3(-2.5, top + 2.6, -2.5), 0.1, C.wood)
	k.beam(Vector3(-2.5, top, 2.5), Vector3(-2.5, top + 2.6, 2.5), 0.1, C.wood)
	k.box(Vector3(-2.5, top + 2.7, 0), Vector3(2.6, 0.08, 6.0), C.tin)
	var xf := Transform3D(Basis.IDENTITY, Vector3(x0, 0, at.y))
	var cell := w.cell_index(x0, at.y)
	var tmp := MeshKit.new()
	tmp.append(k, xf)
	w._near[cell].append(tmp, Transform3D.IDENTITY)
	w._far[cell].append(tmp, Transform3D.IDENTITY)
	w.signboard(at + Vector2(-5, -5), -PI * 0.5, "নিজামপুর ঘাট", "খেয়া পারাপার", Color("2f6fb0"), 2.6)


static func bridges(w: World) -> void:
	var b: Dictionary = DB.bridge
	var len: float = b.x1 - b.x0 + 8.0
	var cx: float = (b.x0 + b.x1) * 0.5
	var hw: float = b.halfWidth
	var bam := MeshKit.new()
	var n := int(len / 0.5)
	for i in n:
		var x := -len * 0.5 + i * 0.5 + 0.25
		var y := DB.ground_at(cx + x, 0.0) - 0.06
		bam.box(Vector3(x, y, 0), Vector3(0.42, 0.12, hw * 2.0), C.bamboo if i % 3 else C.bamboo_dark)
	for s: float in [-1.0, 1.0]:
		bam.beam(Vector3(-len * 0.5, 1.6, s * hw), Vector3(len * 0.5, 1.6, s * hw), 0.08, C.bamboo_dark)
		var x := -len * 0.5 + 4.0
		while x < len * 0.5 - 3.0:
			var y := DB.ground_at(cx + x, 0.0)
			bam.beam(Vector3(x, -3.2, s * hw), Vector3(x, y + 1.0, s * hw), 0.09, C.bamboo_dark)
			x += 4.0
	var bam_node := w.add_dynamic("bamboo_bridge", bam, cx, 0.0, 0.0, true)
	bam_node.position.y = 0.0
	var con := MeshKit.new()
	con.box(Vector3(0, 0.95, 0), Vector3(len - 4.0, 0.35, hw * 2.0 + 0.4), Color("9a978f"))
	for s: float in [-1.0, 1.0]:
		con.box(Vector3(0, 1.6, s * (hw + 0.1)), Vector3(len - 4.0, 0.9, 0.2), C.white)
	for x: float in [-10.0, 0.0, 10.0]:
		con.box(Vector3(x, -1.2, 0), Vector3(1.2, 4.0, hw * 2.0), Color("8f8c84"))
	var con_node := w.add_dynamic("bridge", con, cx, 0.0)
	con_node.position.y = 0.0
	for s: float in [-1.0, 1.0]:
		w.obstacles.add_box(cx, s * (hw + 0.15), len * 0.5 - 4.0, 0.12, 0.0, true)


static func project_sites(w: World) -> void:
	var spots := {
		"road": DB.loc.constructionRoad, "bridge": DB.loc.constructionBridge,
		"tubewell": DB.ward_hubs[0] + Vector2(12, 10), "school": DB.loc.school + Vector2(10, 8),
	}
	for id in spots:
		var p: Vector2 = spots[id]
		var k := MeshKit.new()
		k.box(Vector3(-1.5, 0.35, 0), Vector3(1.6, 0.7, 1.0), C.brick)
		k.cyl(Vector3(1.2, 0, 0.4), 1.1, 0.1, 0.9, Color("cdb88a"), 7)
		for i in 3:
			k.box(Vector3(-2.5 + i * 2.5, 0.5, 2.0), Vector3(0.1, 1.0, 0.1), C.marigold)
		k.box(Vector3(0, 0.9, 2.0), Vector3(5.2, 0.2, 0.06), C.marigold)
		w.add_dynamic("site_" + id, k, p.x, p.y)
	var tw := MeshKit.new()
	for o: Vector3 in [Vector3(0, 0, 0), Vector3(6, 0, 3), Vector3(-5, 0, 4)]:
		tw.append(Builders.tubewell(true), Transform3D(Basis.IDENTITY, o))
	var t0: Vector2 = spots.tubewell
	w.add_dynamic("tubewell", tw, t0.x, t0.y)
