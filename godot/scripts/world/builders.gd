class_name Builders
extends RefCounted
## Archetype kits for houses, trees and props. Each returns a MeshKit in local space
## (origin at ground level, front facing +z). World merges them into cell meshes.

const C := {
	"tin": Color("a9afb3"), "rust": Color("8c5a3c"), "tin_blue": Color("3e6fa8"), "tin_green": Color("3c8d5a"),
	"tin_red": Color("b5473a"), "tin_pink": Color("d8788a"), "tin_teal": Color("3fa7a0"),
	"mud": Color("b98a5e"), "mud_dark": Color("8e6642"), "lime": Color("e8dfcf"), "thatch": Color("c9a45c"),
	"bamboo": Color("cdb478"), "bamboo_dark": Color("a8914f"), "brick": Color("a8553d"), "plaster": Color("e6dcc8"),
	"plaster2": Color("d9c9a6"), "wood": Color("6b4a2e"), "door": Color("3b2a1e"), "window": Color("26303a"),
	"trunk": Color("6e5138"), "palm_trunk": Color("8a7354"), "leaf": Color("3f7d3a"), "leaf_dark": Color("2c5f2e"),
	"leaf_light": Color("6fa544"), "banana": Color("7cb342"), "bamboo_leaf": Color("7fa84a"), "straw": Color("d6b35c"),
	"pump": Color("2e7d4f"), "concrete": Color("b9b4a8"), "paper": Color("f2e4c4"), "poster_red": Color("c3342b"),
	"ink": Color("1b1511"), "marigold": Color("f2b134"), "white": Color("f4f1ea"), "green_trim": Color("2e6b3c"),
}


static func _door(k: MeshKit, x: float, z: float, w: float, h: float, y0: float, col: Color) -> void:
	k.box(Vector3(x, y0 + h * 0.5, z), Vector3(w, h, 0.06), col)


## Tin house (chouchala hip roof), the most common village house.
static func tin_house(wall: Color, roof: Color, rng: RandomNumberGenerator) -> MeshKit:
	var k := MeshKit.new()
	var w := rng.randf_range(5.2, 6.6)
	var d := rng.randf_range(3.6, 4.4)
	k.box(Vector3(0, 0.2, 0), Vector3(w + 0.5, 0.4, d + 0.5), C.mud_dark, 0.0, C.mud)
	k.box(Vector3(0, 1.6, 0), Vector3(w, 2.4, d), wall)
	_door(k, -w * 0.18, d * 0.5 + 0.03, 0.9, 1.8, 0.4, C.door)
	k.box(Vector3(w * 0.25, 1.75, d * 0.5 + 0.03), Vector3(0.8, 0.7, 0.06), C.window)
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
	_door(k, 0.0, d * 0.5 + 0.03, 0.85, 1.6, 0.5, C.door)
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
	k.box(Vector3(w * 0.2, 1.9, d * 0.5 + 0.03), Vector3(1.2, 0.9, 0.06), C.window)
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
	var n := 8
	for i in n:
		var a := TAU * i / n + rng.randf() * 0.3
		var dir := Vector3(cos(a), 0, sin(a))
		var tip := top + dir * 3.2 + Vector3(0, -1.6, 0)
		var midp := top + dir * 1.6 + Vector3(0, 0.35, 0)
		var side := dir.cross(Vector3.UP) * 0.55
		k.quad(top, midp + side, tip, midp - side, C.leaf if i % 2 == 0 else C.leaf_light)
		k.quad(top, midp - side, tip, midp + side, C.leaf_dark)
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
		k.blob(Vector3(0, h + 2.0 * s, 0), Vector3(3.4, 2.6, 3.4) * s, col, 5, 2)
		return k
	k.blob(Vector3(0, h + 2.0 * s, 0), Vector3(3.2, 2.5, 3.2) * s, col, 7, 3, 0.15, rng.randi())
	k.blob(Vector3(1.6 * s, h + 1.2 * s, 0.6 * s), Vector3(1.9, 1.6, 1.9) * s, col.lightened(0.06), 6, 3, 0.1, rng.randi())
	k.blob(Vector3(-1.4 * s, h + 1.5 * s, -0.9 * s), Vector3(1.8, 1.5, 1.8) * s, col.darkened(0.05), 6, 3, 0.1, rng.randi())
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
