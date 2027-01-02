class_name Builders
extends RefCounted
## Archetype kits for houses, trees and props. Each returns a MeshKit in local space
## (origin at ground level, front facing +z). World merges them into cell meshes.

const C := {
	"tin": Color(Color("b3b8bb"), 0.7), "rust": Color(Color("94613f"), 0.7), "tin_blue": Color(Color("4a7bb5"), 0.7), "tin_green": Color(Color("449a63"), 0.7),
	"tin_red": Color(Color("bf5142"), 0.7), "tin_pink": Color(Color("e0869a"), 0.7), "tin_teal": Color(Color("4cb3ab"), 0.7),
	"mud": Color(Color("c29468"), 0.6), "mud_dark": Color(Color("97704b"), 0.6), "lime": Color(Color("eee6d6"), 0.9), "thatch": Color(Color("d3ae66"), 0.5),
	"bamboo": Color(Color("d6bd82"), 0.4), "bamboo_dark": Color(Color("b09a58"), 0.2), "brick": Color(Color("b5604a"), 0.8), "plaster": Color(Color("ede3cf"), 0.9),
	"plaster2": Color(Color("e0d1ae"), 0.9), "wood": Color(Color("7a5536"), 0.4), "door": Color(Color("4a3424"), 0.4), "window": Color("26303a"),
	"trunk": Color(Color("7b5c41"), 0.2), "palm_trunk": Color(Color("94805f"), 0.2), "leaf": Color(Color("4b8a41"), 0.3), "leaf_dark": Color(Color("356b35"), 0.3),
	"leaf_light": Color(Color("7bb24c"), 0.3), "banana": Color(Color("86be4a"), 0.3), "bamboo_leaf": Color(Color("8ab455"), 0.3), "straw": Color(Color("dcbb66"), 0.5),
	"pump": Color("2e7d4f"), "concrete": Color(Color("c4beb2"), 0.9), "paper": Color("f2e4c4"), "poster_red": Color("c3342b"),
	"ink": Color("1b1511"), "marigold": Color("f2b134"), "white": Color(Color("f4f1ea"), 0.9), "green_trim": Color(Color("2e6b3c"), 0.4),
}


static func _door(k: MeshKit, x: float, z: float, w: float, h: float, y0: float, col: Color) -> void:
	k.box(Vector3(x, y0 + h * 0.5, z), Vector3(w, h, 0.06), col)
	var fr: Color = C.wood.darkened(0.15)
	k.box(Vector3(x - w * 0.5 - 0.05, y0 + h * 0.5, z + 0.02), Vector3(0.09, h + 0.08, 0.08), fr)
	k.box(Vector3(x + w * 0.5 + 0.05, y0 + h * 0.5, z + 0.02), Vector3(0.09, h + 0.08, 0.08), fr)
	k.box(Vector3(x, y0 + h + 0.05, z + 0.02), Vector3(w + 0.2, 0.09, 0.08), fr)
	k.box(Vector3(x, y0 - 0.08, z + 0.2), Vector3(w + 0.3, 0.16, 0.4), C.concrete.darkened(0.1))


## Window with wooden frame, bars and open shutters.
static func _window(k: MeshKit, x: float, y: float, z: float, w: float, h: float) -> void:
	k.box(Vector3(x, y, z), Vector3(w, h, 0.05), C.window)
	var fr: Color = C.wood
	k.box(Vector3(x, y + h * 0.5 + 0.04, z + 0.03), Vector3(w + 0.14, 0.07, 0.07), fr)
	k.box(Vector3(x, y - h * 0.5 - 0.04, z + 0.05), Vector3(w + 0.2, 0.07, 0.12), fr)
	for i in 4:
		k.box(Vector3(x - w * 0.375 + i * w * 0.25, y, z + 0.03), Vector3(0.025, h, 0.025), Color("3a3f44"))
	for s: float in [-1.0, 1.0]:
		k.box(Vector3(x + s * (w * 0.5 + w * 0.26), y, z + 0.06), Vector3(w * 0.5, h, 0.04), C.tin_green.darkened(0.1))


## Tin house (chouchala hip roof), the most common village house.
static func tin_house(wall: Color, roof: Color, rng: RandomNumberGenerator) -> MeshKit:
	var k := MeshKit.new()
	var w := rng.randf_range(5.2, 6.6)
	var d := rng.randf_range(3.6, 4.4)
	k.box(Vector3(0, 0.2, 0), Vector3(w + 0.5, 0.4, d + 0.5), C.mud_dark, 0.0, C.mud)
	k.box(Vector3(0, 1.6, 0), Vector3(w, 2.4, d), wall)
	_door(k, -w * 0.18, d * 0.5 + 0.03, 0.9, 1.8, 0.4, C.door)
	_window(k, w * 0.27, 1.75, d * 0.5 + 0.03, 0.75, 0.65)
	k.box(Vector3(0, 2.78, d * 0.5 + 0.02), Vector3(w + 0.1, 0.1, 0.1), C.wood)
	k.hip(Vector3(0, 2.8, 0), w, d, 1.25, roof)
	return k


## Mud house with lime-washed band and thatch or tin gable roof.
static func mud_house(rng: RandomNumberGenerator, thatch := true) -> MeshKit:
	var k := MeshKit.new()
	var w := rng.randf_range(4.6, 5.8)
	var d := rng.randf_range(3.4, 4.0)
	k.box(Vector3(0, 0.25, 0), Vector3(w + 0.4, 0.5, d + 0.4), C.mud_dark)
	k.box(Vector3(0, 1.45, 0), Vector3(w, 1.9, d), C.mud)
	k.box(Vector3(0, 0.75, 0), Vector3(w + 0.02, 0.5, d + 0.02), C.lime)
	_door(k, -w * 0.15, d * 0.5 + 0.03, 0.85, 1.6, 0.5, C.door)
	_window(k, w * 0.27, 1.55, d * 0.5 + 0.03, 0.55, 0.5)
	k.gable(Vector3(0, 2.4, 0), w, d, 1.5, C.thatch if thatch else C.rust, 0.0, 0.55 if thatch else 0.35, C.mud)
	return k


## Two-storey mud house (dotola matir bari) with a wooden balcony.
static func dotola(rng: RandomNumberGenerator) -> MeshKit:
	var k := MeshKit.new()
	var w := rng.randf_range(6.6, 7.6)
	var d := rng.randf_range(4.6, 5.2)
	k.box(Vector3(0, 0.25, 0), Vector3(w + 0.5, 0.5, d + 0.5), C.mud_dark)
	k.box(Vector3(0, 1.75, 0), Vector3(w, 2.5, d), C.mud)
	k.box(Vector3(0, 0.85, 0), Vector3(w + 0.02, 0.7, d + 0.02), C.lime)
	k.box(Vector3(0, 3.0, 0), Vector3(w + 0.3, 0.12, d + 1.6), C.wood)
	k.box(Vector3(0, 4.2, -0.2), Vector3(w - 0.4, 2.3, d - 0.4), C.mud.lightened(0.06))
	_door(k, -w * 0.2, d * 0.5 + 0.03, 0.9, 1.8, 0.5, C.door)
	_door(k, w * 0.15, d * 0.5 - 0.37, 0.8, 1.6, 3.06, C.door)
	for i in 7:
		var x := -w * 0.5 + 0.2 + i * (w - 0.4) / 6.0
		k.box(Vector3(x, 3.45, d * 0.5 + 0.7), Vector3(0.08, 0.8, 0.08), C.wood)
	k.box(Vector3(0, 3.85, d * 0.5 + 0.7), Vector3(w + 0.2, 0.08, 0.1), C.wood)
	k.hip(Vector3(0, 5.35, -0.2), w - 0.4, d - 0.4, 1.3, C.rust, 0.0, 0.9)
	return k


static func bamboo_hut(rng: RandomNumberGenerator) -> MeshKit:
	var k := MeshKit.new()
	var w := rng.randf_range(3.4, 4.4)
	var d := rng.randf_range(2.8, 3.4)
	k.box(Vector3(0, 0.15, 0), Vector3(w + 0.3, 0.3, d + 0.3), C.mud_dark)
	k.box(Vector3(0, 1.25, 0), Vector3(w, 1.9, d), C.bamboo)
	for i in 5:
		k.box(Vector3(-w * 0.5 + (i + 0.5) * w / 5.0, 1.25, d * 0.5 + 0.02), Vector3(0.06, 1.9, 0.04), C.bamboo_dark)
	_door(k, w * 0.25, d * 0.5 + 0.05, 0.75, 1.5, 0.3, C.door)
	k.gable(Vector3(0, 2.2, 0), w, d, 1.2, C.thatch, 0.0, 0.5, C.bamboo_dark)
	return k


static func brick_house(rng: RandomNumberGenerator) -> MeshKit:
	var k := MeshKit.new()
	var w := rng.randf_range(6.5, 8.0)
	var d := rng.randf_range(5.5, 6.5)
	var wall: Color = [C.plaster, C.plaster2, C.brick, Color("cfe0d8")][rng.randi() % 4]
	k.box(Vector3(0, 0.25, 0), Vector3(w + 0.4, 0.5, d + 0.4), C.concrete)
	k.box(Vector3(0, 1.9, 0), Vector3(w, 2.8, d), wall)
	k.box(Vector3(0, 3.4, 0), Vector3(w + 0.2, 0.2, d + 0.2), C.concrete)
	for sx: int in [-1, 1]:
		k.box(Vector3(sx * (w * 0.5 + 0.02), 3.75, 0), Vector3(0.18, 0.5, d + 0.2), wall.darkened(0.08))
	k.box(Vector3(0, 3.75, d * 0.5 + 0.02), Vector3(w + 0.2, 0.5, 0.18), wall.darkened(0.08))
	k.box(Vector3(0, 3.75, -d * 0.5 - 0.02), Vector3(w + 0.2, 0.5, 0.18), wall.darkened(0.08))
	k.cyl(Vector3(w * 0.25, 3.5, -d * 0.2), 0.6, 0.6, 1.0, Color("2a2a2a"), 8)
	_door(k, -w * 0.25, d * 0.5 + 0.03, 1.0, 2.1, 0.5, C.green_trim)
	_window(k, w * 0.22, 1.9, d * 0.5 + 0.03, 1.1, 0.85)
	return k


## Bazar shop: open front counter, tin lean-to and a striped awning.
static func shop(rng: RandomNumberGenerator, awning: Color) -> MeshKit:
	var k := MeshKit.new()
	var w := rng.randf_range(3.2, 4.0)
	var d := 3.0
	k.box(Vector3(0, 0.2, 0), Vector3(w + 0.3, 0.4, d + 0.3), C.concrete)
	k.box(Vector3(0, 1.5, -d * 0.5 + 0.1), Vector3(w, 2.6, 0.2), C.tin)
	for sx: int in [-1, 1]:
		k.box(Vector3(sx * (w * 0.5 - 0.1), 1.5, 0), Vector3(0.2, 2.6, d), C.tin.darkened(0.1))
	k.box(Vector3(0, 0.85, d * 0.5 - 0.35), Vector3(w - 0.4, 0.9, 0.5), C.wood)
	for i in 3:
		k.box(Vector3(-w * 0.3 + i * w * 0.3, 1.45, d * 0.5 - 0.35), Vector3(0.5, 0.3, 0.4), [C.marigold, C.poster_red, C.leaf_light][i])
	k.box(Vector3(0, 2.9, 0.2), Vector3(w + 0.4, 0.12, d + 0.6), C.rust)
	k.quad(Vector3(-w * 0.5 - 0.2, 2.6, d * 0.5 + 0.5), Vector3(w * 0.5 + 0.2, 2.6, d * 0.5 + 0.5),
		Vector3(w * 0.5 + 0.2, 2.2, d * 0.5 + 1.5), Vector3(-w * 0.5 - 0.2, 2.2, d * 0.5 + 1.5), awning)
	return k


## Open market stall: bamboo posts, a tarpaulin or tin sheet, a wooden chouki and goods.
## kind: veg, fish, fruit, rice, pots, cloth.
static func stall(rng: RandomNumberGenerator, kind: String, cover: Color) -> MeshKit:
	var k := MeshKit.new()
	var w := rng.randf_range(2.2, 2.8)
	var d := 1.8
	for sx: float in [-1.0, 1.0]:
		for sz: float in [-1.0, 1.0]:
			k.beam(Vector3(sx * w * 0.5, 0, sz * d * 0.5), Vector3(sx * w * 0.5, 2.1 + (0.25 if sz < 0 else 0.0), sz * d * 0.5), 0.05, C.bamboo_dark)
	k.quad(Vector3(-w * 0.5 - 0.2, 2.35, -d * 0.5 - 0.2), Vector3(w * 0.5 + 0.2, 2.35, -d * 0.5 - 0.2),
		Vector3(w * 0.5 + 0.2, 2.1, d * 0.5 + 0.35), Vector3(-w * 0.5 - 0.2, 2.1, d * 0.5 + 0.35), cover)
	k.quad(Vector3(-w * 0.5 - 0.2, 2.1, d * 0.5 + 0.35), Vector3(w * 0.5 + 0.2, 2.1, d * 0.5 + 0.35),
		Vector3(w * 0.5 + 0.2, 2.35, -d * 0.5 - 0.2), Vector3(-w * 0.5 - 0.2, 2.35, -d * 0.5 - 0.2), cover.darkened(0.25))
	k.box(Vector3(0, 0.55, 0.15), Vector3(w - 0.3, 0.08, 1.1), C.wood)
	for sx: float in [-1.0, 1.0]:
		for sz: float in [-1.0, 1.0]:
			k.box(Vector3(sx * (w * 0.5 - 0.25), 0.26, 0.15 + sz * 0.45), Vector3(0.07, 0.52, 0.07), C.wood)
	var goods: Array = []
	match kind:
		"veg":
			goods = [Color("3f7a2a"), Color("c23b22"), Color("d9822b"), Color("5b2a5a"), Color("8cbf4e"), Color("e0c060")]
		"fish":
			goods = [Color(Color("b9c2c6"), 0.1), Color(Color("9aa4a8"), 0.1), Color(Color("c8cfd2"), 0.1)]
		"fruit":
			goods = [C.banana, C.marigold, Color("e8d35a"), Color("3f7a2a"), Color("d94a2a")]
		"rice":
			goods = [C.straw, Color("efe6cf"), Color("c99a3a")]
		"pots":
			goods = [Color(Color("b5604a"), 0.6), Color(Color("a2543e"), 0.6), Color(Color("c06a50"), 0.6)]
		_:
			goods = [Color("c2416f"), Color("2e8b57"), Color("d9822b"), Color("6a3d9a"), Color("1f6f8b"), Color("f2e4c4")]
	var n := rng.randi_range(4, 7)
	for i in n:
		var x := -w * 0.5 + 0.35 + (w - 0.7) * (i + 0.5) / n
		var c: Color = goods[i % goods.size()]
		match kind:
			"rice":
				k.cyl(Vector3(x, 0.59, 0.15), 0.22, 0.18, 0.5, c, 7)
				k.cyl(Vector3(x, 1.09, 0.15), 0.16, 0.04, 0.12, c.darkened(0.1), 7)
			"pots":
				k.blob(Vector3(x, 0.78, 0.15), Vector3(0.19, 0.2, 0.19), c, 7, 3)
				k.cyl(Vector3(x, 0.95, 0.15), 0.08, 0.1, 0.08, c.darkened(0.15), 7)
			"fish":
				k.cyl(Vector3(x, 0.6, 0.15), 0.24, 0.24, 0.05, Color(Color("3a3a3a"), 0.1), 8)
				for f in 3:
					k.box(Vector3(x + (f - 1) * 0.07, 0.67, 0.15 + (f - 1) * 0.05), Vector3(0.06, 0.04, 0.3), c, 0.3 * f)
			"cloth":
				for f in 3:
					k.box(Vector3(x, 0.63 + f * 0.07, 0.15), Vector3(0.32, 0.07, 0.5), goods[(i + f) % goods.size()])
			_:
				k.blob(Vector3(x, 0.66, 0.15), Vector3(0.2, 0.12 + rng.randf() * 0.05, 0.28), c, 6, 2)
	return k


## Concrete road bridge: deck, parapets and piers (local x across the river, origin at the centre).
static func road_bridge(length: float, hw: float) -> MeshKit:
	var k := MeshKit.new()
	k.box(Vector3(0, 0.95, 0), Vector3(length, 0.35, hw * 2.0 + 0.4), Color(Color("9a978f"), 0.9))
	k.box(Vector3(0, 1.13, 0), Vector3(length, 0.02, hw * 2.0 - 0.2), Color(Color("3a3b3d"), 1.0))
	for s: float in [-1.0, 1.0]:
		k.box(Vector3(0, 1.55, s * (hw + 0.1)), Vector3(length, 0.8, 0.22), Color(Color("e8e4da"), 0.9))
		var x := -length * 0.5 + 2.0
		while x < length * 0.5:
			k.box(Vector3(x, 1.55, s * (hw + 0.25)), Vector3(0.3, 0.85, 0.12), Color(Color("d8d2c4"), 0.9))
			x += 4.0
	var px := -length * 0.5 + 6.0
	while px < length * 0.5 - 4.0:
		k.box(Vector3(px, -1.3, 0), Vector3(1.1, 4.2, hw * 2.0), Color(Color("8f8c84"), 0.9))
		px += 9.0
	return k


# ---------------------------------------------------------------- trees

static func coconut(rng: RandomNumberGenerator, lod := false) -> MeshKit:
	var k := MeshKit.new()
	var h := rng.randf_range(7.0, 10.0)
	var lean := Vector3(rng.randf_range(-1.2, 1.2), 0, rng.randf_range(-1.2, 1.2))
	var top := Vector3(0, h, 0) + lean
	var mid := Vector3(0, h * 0.55, 0) + lean * 0.35
	k.beam(Vector3.ZERO, mid, 0.34, C.palm_trunk)
	k.beam(mid, top, 0.28, C.palm_trunk)
	if lod:
		k.blob(top, Vector3(2.6, 0.9, 2.6), C.leaf, 5, 2)
		return k
	var n := 11
	for i in n:
		var a := TAU * i / n + rng.randf() * 0.3
		var dir := Vector3(cos(a), 0, sin(a))
		var droop := rng.randf_range(1.2, 2.0)
		var midp := top + dir * 1.5 + Vector3(0, 0.4, 0)
		var far := top + dir * 2.7 + Vector3(0, -0.35 * droop, 0)
		var tip := top + dir * 3.4 + Vector3(0, -1.2 * droop, 0)
		var side := dir.cross(Vector3.UP) * 0.6
		var c1: Color = C.leaf if i % 2 == 0 else C.leaf_light
		k.quad(top, midp + side, far + side * 0.7, midp - side * 0.2, c1)
		k.quad(top, midp - side * 0.2, far - side * 0.7, midp - side, c1.darkened(0.08))
		k.tri(far + side * 0.7, tip, far - side * 0.7, c1.darkened(0.12))
		k.quad(top, midp - side, far - side * 0.7, midp + side, C.leaf_dark)
		k.tri(far - side * 0.7, tip, far + side * 0.7, C.leaf_dark)
	k.blob(top + Vector3(0, -0.35, 0), Vector3(0.45, 0.35, 0.45), Color("7a5a2a"), 5, 2)
	return k


static func betel(rng: RandomNumberGenerator, lod := false) -> MeshKit:
	var k := MeshKit.new()
	var h := rng.randf_range(8.0, 11.0)
	var top := Vector3(rng.randf_range(-0.4, 0.4), h, rng.randf_range(-0.4, 0.4))
	k.beam(Vector3.ZERO, top, 0.18, Color("9a8a6a"))
	if lod:
		k.blob(top, Vector3(1.4, 0.8, 1.4), C.leaf, 5, 2)
		return k
	for i in 6:
		var a := TAU * i / 6.0
		var dir := Vector3(cos(a), 0, sin(a))
		var side := dir.cross(Vector3.UP) * 0.35
		var tip := top + dir * 2.0 + Vector3(0, -1.0, 0)
		var midp := top + dir * 1.0 + Vector3(0, 0.2, 0)
		k.quad(top, midp + side, tip, midp - side, C.leaf_light)
		k.quad(top, midp - side, tip, midp + side, C.leaf_dark)
	return k


static func banana(rng: RandomNumberGenerator) -> MeshKit:
	var k := MeshKit.new()
	for s in rng.randi_range(2, 3):
		var base := Vector3(rng.randf_range(-0.6, 0.6), 0, rng.randf_range(-0.6, 0.6))
		var h := rng.randf_range(2.2, 3.2)
		var top := base + Vector3(0, h, 0)
		k.cyl(base, 0.16, 0.12, h, Color("8fae5a"), 5, false)
		for i in 5:
			var a := TAU * i / 5.0 + rng.randf()
			var dir := Vector3(cos(a), 0, sin(a))
			var side := dir.cross(Vector3.UP) * 0.45
			var tip := top + dir * 1.9 + Vector3(0, -0.3, 0)
			var midp := top + dir * 0.9 + Vector3(0, 0.45, 0)
			k.quad(top, midp + side, tip, midp - side, C.banana)
			k.quad(top, midp - side, tip, midp + side, C.banana.darkened(0.2))
	return k


static func mango(rng: RandomNumberGenerator, lod := false) -> MeshKit:
	var k := MeshKit.new()
	var h := rng.randf_range(2.6, 3.6)
	var s := rng.randf_range(0.85, 1.25)
	k.cyl(Vector3.ZERO, 0.38 * s, 0.26 * s, h, C.trunk, 5, false)
	var col: Color = C.leaf_dark if rng.randf() < 0.6 else C.leaf
	if lod:
		k.blob(Vector3(0, h + 2.0 * s, 0), Vector3(3.4, 2.6, 3.4) * s, col, 6, 3, 0.15, rng.randi())
		return k
	for j in 2:
		var a := rng.randf() * TAU
		k.beam(Vector3(0, h * 0.8, 0), Vector3(cos(a) * 1.4 * s, h + 1.0 * s, sin(a) * 1.4 * s), 0.14 * s, C.trunk)
	k.blob(Vector3(0, h + 2.1 * s, 0), Vector3(3.1, 2.5, 3.1) * s, col, 9, 4, 0.18, rng.randi())
	k.blob(Vector3(1.7 * s, h + 1.3 * s, 0.6 * s), Vector3(1.9, 1.6, 1.9) * s, col.lightened(0.07), 8, 4, 0.15, rng.randi())
	k.blob(Vector3(-1.5 * s, h + 1.6 * s, -0.9 * s), Vector3(1.8, 1.5, 1.8) * s, col.darkened(0.05), 8, 4, 0.15, rng.randi())
	k.blob(Vector3(0.3 * s, h + 3.5 * s, -0.4 * s), Vector3(1.6, 1.2, 1.6) * s, col.lightened(0.12), 7, 3, 0.15, rng.randi())
	k.blob(Vector3(-0.6 * s, h + 0.9 * s, 1.5 * s), Vector3(1.4, 1.1, 1.4) * s, col, 7, 3, 0.15, rng.randi())
	return k


static func bamboo_clump(rng: RandomNumberGenerator, lod := false) -> MeshKit:
	var k := MeshKit.new()
	if lod:
		k.blob(Vector3(0, 6.5, 0), Vector3(2.6, 3.6, 2.6), C.bamboo_leaf, 6, 3, 0.2, rng.randi())
		k.cyl(Vector3.ZERO, 0.9, 0.5, 4.0, Color("9fb36a"), 5, false)
		return k
	for i in rng.randi_range(7, 10):
		var base := Vector3(rng.randf_range(-1.0, 1.0), 0, rng.randf_range(-1.0, 1.0))
		var lean := Vector3(base.x, 0, base.z).normalized() * rng.randf_range(1.2, 2.6)
		var h := rng.randf_range(7.0, 10.0)
		var mid := base + lean * 0.35 + Vector3(0, h * 0.55, 0)
		var top := base + lean + Vector3(0, h, 0)
		k.beam(base, mid, 0.11, Color("a7b86f"))
		k.beam(mid, top, 0.08, Color("9fb36a"))
		for j in 3:
			var p := mid.lerp(top, 0.35 + j * 0.3) + Vector3(rng.randf_range(-0.4, 0.4), -0.3, rng.randf_range(-0.4, 0.4))
			var col: Color = [C.bamboo_leaf, C.leaf_light, C.bamboo_leaf.darkened(0.15)][(i + j) % 3]
			k.blob(p, Vector3(1.1, 0.75, 1.1) * (1.0 - j * 0.15), col, 7, 3, 0.3, rng.randi())
	return k


static func bush(rng: RandomNumberGenerator) -> MeshKit:
	var k := MeshKit.new()
	var s := rng.randf_range(0.7, 1.3)
	k.blob(Vector3(0, 0.6 * s, 0), Vector3(1.1, 0.8, 1.1) * s, C.leaf.darkened(rng.randf() * 0.2), 6, 3, 0.15, rng.randi())
	return k


# ---------------------------------------------------------------- props

static func haystack(rng: RandomNumberGenerator) -> MeshKit:
	var k := MeshKit.new()
	var r := rng.randf_range(1.2, 1.7)
	k.cyl(Vector3.ZERO, r, r * 1.05, 1.6, C.straw, 8, false)
	k.cyl(Vector3(0, 1.6, 0), r * 1.05, 0.0, 1.5, C.straw.lightened(0.05), 8)
	k.beam(Vector3(0, 2.8, 0), Vector3(0, 3.6, 0), 0.08, C.wood)
	return k


static func tubewell(green := true) -> MeshKit:
	var k := MeshKit.new()
	var body: Color = C.pump if green else Color("4a5a62")
	k.cyl(Vector3.ZERO, 0.7, 0.7, 0.12, C.concrete, 8)
	k.cyl(Vector3(0, 0.12, 0), 0.08, 0.08, 0.9, body, 6)
	k.box(Vector3(0, 1.1, 0.0), Vector3(0.22, 0.35, 0.22), body)
	k.beam(Vector3(0, 1.2, 0), Vector3(0, 1.45, -0.7), 0.05, body)
	k.beam(Vector3(0, 1.05, 0.1), Vector3(0, 0.95, 0.35), 0.06, body)
	return k


static func pole() -> MeshKit:
	var k := MeshKit.new()
	k.cyl(Vector3.ZERO, 0.14, 0.1, 8.0, C.concrete, 5, false)
	k.box(Vector3(0, 7.5, 0), Vector3(1.6, 0.1, 0.1), Color("555555"))
	return k


static func bench() -> MeshKit:
	var k := MeshKit.new()
	k.box(Vector3(0, 0.45, 0), Vector3(2.0, 0.08, 0.45), C.wood)
	for sx: float in [-0.85, 0.85]:
		k.box(Vector3(sx, 0.22, 0), Vector3(0.08, 0.45, 0.4), C.wood.darkened(0.2))
	return k


## Campaign poster on a board: red band, paper face and the tea-cup marka disc.
static func poster(w := 0.9, h := 1.2) -> MeshKit:
	var k := MeshKit.new()
	k.box(Vector3(0, h * 0.5, 0), Vector3(w, h, 0.03), C.paper)
	k.box(Vector3(0, h * 0.86, 0.02), Vector3(w * 0.96, h * 0.2, 0.02), C.poster_red)
	k.cyl(Vector3(0, h * 0.42, 0.02), 0.2, 0.2, 0.01, C.ink, 8)
	k.box(Vector3(0, h * 0.12, 0.02), Vector3(w * 0.8, h * 0.08, 0.02), C.ink)
	var rot := MeshKit.new()
	rot.append(k, Transform3D.IDENTITY)
	return rot


## A string of little posters hung across a road between two bamboo poles.
static func poster_string(a: Vector3, b: Vector3, rng: RandomNumberGenerator) -> MeshKit:
	var k := MeshKit.new()
	k.beam(a, a + Vector3(0, 4.2, 0), 0.08, C.bamboo_dark)
	k.beam(b, b + Vector3(0, 4.2, 0), 0.08, C.bamboo_dark)
	var top_a := a + Vector3(0, 4.0, 0)
	var top_b := b + Vector3(0, 4.0, 0)
	k.beam(top_a, top_b, 0.025, C.ink)
	var n := int(top_a.distance_to(top_b) / 0.7)
	var dir := (top_b - top_a).normalized()
	var side := dir.cross(Vector3.UP).normalized()
	for i in range(1, n):
		var t := float(i) / n
		var p := top_a.lerp(top_b, t) + Vector3(0, -0.6 * sin(t * PI), 0)
		var col: Color = [C.paper, C.poster_red, C.marigold, C.paper][(i + rng.randi() % 2) % 4]
		var x := dir * 0.22
		k.quad(p - x, p + x, p + x + Vector3(0, -0.5, 0), p - x + Vector3(0, -0.5, 0), col)
		k.quad(p + x, p - x, p - x + Vector3(0, -0.5, 0), p + x + Vector3(0, -0.5, 0), col.darkened(0.15))
	return k


static func fence(length: float) -> MeshKit:
	var k := MeshKit.new()
	var n := int(length / 1.5) + 1
	for i in n:
		var x := -length * 0.5 + i * length / maxf(1, n - 1)
		k.box(Vector3(x, 0.55, 0), Vector3(0.08, 1.1, 0.08), C.bamboo_dark)
	k.box(Vector3(0, 0.85, 0), Vector3(length, 0.06, 0.05), C.bamboo)
	k.box(Vector3(0, 0.45, 0), Vector3(length, 0.06, 0.05), C.bamboo)
	return k
