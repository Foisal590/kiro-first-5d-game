extends Node
## Game content (story, cast, notes, map) and terrain queries, loaded once at startup.
## Coordinates match the web version: metres, +x east, +z south.

const N := 521
const HALF := 520.0
const STEP := 2.0
const WATER_LEVEL := -0.7
const SWIM_DEPTH := 1.15
const BRIDGE_DECK := 1.1
const RIVER_HALF_WIDTH := 13.0
enum G { GRASS, PADDY, ROAD, YARD, WATER, FIELD }

var story: Dictionary
var cast: Dictionary
var notes: Dictionary
var map: Dictionary
var mini: Dictionary
var heights: PackedFloat32Array
var ground: PackedByteArray
var loc: Dictionary = {}
var villages: Array = []
var ward_hubs: Array[Vector2] = []
var roads: Array[PackedVector2Array] = []
var places: Array = []
var pond := Vector3(-104, 12, 17)  # x, z, radius
var bridge := {}
var flood_y := -99.0
var lines_by_voice: Dictionary = {}


func _ready() -> void:
	story = _json("res://data/story.json")
	cast = _json("res://data/cast.json")
	notes = _json("res://data/notes.json")
	map = _json("res://data/map.json")
	mini = _json("res://data/minigames.json")
	heights = FileAccess.get_file_as_bytes("res://data/terrain.bin").to_float32_array()
	ground = FileAccess.get_file_as_bytes("res://data/ground.bin")
	for k in map.loc:
		loc[k] = _v2(map.loc[k])
	villages = map.villages
	for h in map.ward_hubs:
		ward_hubs.append(_v2(h))
	for r in map.roads:
		var pl := PackedVector2Array()
		for p in r:
			pl.append(_v2(p))
		roads.append(pl)
	places = map.places
	pond = Vector3(map.pond.x, map.pond.z, map.pond.r)
	bridge = map.bridge
	for ch in story.chapters:
		for o in ch.objectives:
			for key: String in ["intro", "arrive", "outro", "dialog"]:
				if o.has(key):
					_index_dialog(o[key])
	for group in cast.barks.values():
		for b in group:
			lines_by_voice[b.id] = {"s": b.who, "bn": b.bn, "en": b.en, "v": b.id}


func _json(path: String) -> Dictionary:
	var d: Variant = JSON.parse_string(FileAccess.get_file_as_string(path))
	assert(d is Dictionary, "bad json " + path)
	return d


func _index_dialog(d: Dictionary) -> void:
	for l in d.get("lines", []):
		if l.has("v"):
			lines_by_voice[l.v] = l
	for l in d.get("after", []):
		if l.has("v"):
			lines_by_voice[l.v] = l
	for c in d.get("choices", []):
		for l in c.get("reply", []):
			if l.has("v"):
				lines_by_voice[l.v] = l


static func _v2(a: Variant) -> Vector2:
	return Vector2(float(a[0]), float(a[1]))


## Resolves a story place: a LOC name or an [x, z] pair.
func place(p: Variant) -> Vector2:
	if p is String:
		return loc.get(p, Vector2.ZERO)
	return _v2(p)


func height_at(x: float, z: float) -> float:
	var fx := (x + HALF) / STEP
	var fz := (z + HALF) / STEP
	var i := clampi(int(floor(fx)), 0, N - 2)
	var j := clampi(int(floor(fz)), 0, N - 2)
	var u := clampf(fx - i, 0.0, 1.0)
	var v := clampf(fz - j, 0.0, 1.0)
	var k := j * N + i
	var a := heights[k]
	var b := heights[k + 1]
	var c := heights[k + N]
	var d := heights[k + N + 1]
	return a + (b - a) * u + (c - a) * v + (a - b - c + d) * u * v


## Walkable ground height, including the bridge deck.
func ground_at(x: float, z: float) -> float:
	var h := height_at(x, z)
	if absf(z - bridge.z) < bridge.halfWidth and x > bridge.x0 - 4 and x < bridge.x1 + 4:
		var t := minf(1.0, minf(x - (bridge.x0 - 4), bridge.x1 + 4 - x) / 7.0)
		return maxf(h, lerpf(h, BRIDGE_DECK, t))
	return h


func ground_type(x: float, z: float) -> int:
	var i := clampi(int(round((x + HALF) / STEP)), 0, N - 1)
	var j := clampi(int(round((z + HALF) / STEP)), 0, N - 1)
	return ground[j * N + i]


func river_x(z: float) -> float:
	return 62.0 + 14.0 * sin(z / 55.0) + 4.0 * sin(z / 17.0)


func in_river(x: float, z: float, margin := 0.0) -> bool:
	return absf(x - river_x(z)) < RIVER_HALF_WIDTH + margin


func on_bridge(x: float, z: float) -> bool:
	return absf(z - bridge.z) < bridge.halfWidth and x > bridge.x0 - 2 and x < bridge.x1 + 2


## Height of standing water at (x, z): river, pond or flood. -99 where there is none.
func water_surface(x: float, z: float) -> float:
	var w := -99.0
	if absf(x - river_x(z)) < RIVER_HALF_WIDTH + 1:
		w = WATER_LEVEL
	elif Vector2(x - pond.x, z - pond.y).length() < pond.z + 1:
		w = WATER_LEVEL + 0.15
	return maxf(w, flood_y)


func water_depth(x: float, z: float) -> float:
	return water_surface(x, z) - ground_at(x, z)


func village_at(x: float, z: float) -> Dictionary:
	var best: Dictionary = villages[0]
	var bd := INF
	for v in villages:
		var d := Vector2(v.at[0] - x, v.at[1] - z).length_squared()
		if d < bd:
			bd = d
			best = v
	return best


func village_by_id(id: String) -> Dictionary:
	for v in villages:
		if v.id == id:
			return v
	return villages[0]


func ward_of(x: float, z: float) -> int:
	var best := 0
	var bd := INF
	for i in ward_hubs.size():
		var d := ward_hubs[i].distance_squared_to(Vector2(x, z))
		if d < bd:
			bd = d
			best = i
	return best + 1


func dist_to_road(x: float, z: float) -> float:
	var p := Vector2(x, z)
	var d := INF
	for r in roads:
		for i in r.size() - 1:
			d = minf(d, p.distance_to(Geometry2D.get_closest_point_to_segment(p, r[i], r[i + 1])))
	return d


func poster_spot(ward: int) -> Vector2:
	return _v2(map.poster_spots[ward - 1])


func line(voice_id: String) -> Dictionary:
	return lines_by_voice.get(voice_id, {})
