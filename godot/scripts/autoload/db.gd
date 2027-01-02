extends Node
## Game content (story, cast, notes, map) and terrain queries, loaded once at startup.
## Coordinates match the web version: metres, +x east, +z south.

## Grid size comes from terrain.bin (square float32 grid of 2 m cells centred on the origin).
var N := 521
var HALF := 520.0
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
## Every bridge (the story bridge first): {z, x0, x1, halfWidth}.
var bridges: Array = []
## Village ponds and the big pond: Vector3(x, z, radius), bucketed by 64 m cell.
var ponds: Array[Vector3] = []
var _pond_grid: Dictionary = {}
var flood_y := -99.0
var lines_by_voice: Dictionary = {}
## Objective ids per chapter before the rounds were merged (maps old saves to new indices).
var orig_ids: Array = []
## Village bazars built by the world (see World._build_bazar).
var bazars: Array = []


func _ready() -> void:
	story = _json("res://data/story.json")
	cast = _json("res://data/cast.json")
	notes = _json("res://data/notes.json")
	map = _json("res://data/map.json")
	mini = _json("res://data/minigames.json")
	heights = FileAccess.get_file_as_bytes("res://data/terrain.bin").to_float32_array()
	N = int(round(sqrt(float(heights.size()))))
	HALF = (N - 1) * STEP * 0.5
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
	bridges = [bridge] + map.get("extra_bridges", [])
	for q in map.get("ponds", [map.pond]):
		var pv := Vector3(q.x, q.z, q.r)
		ponds.append(pv)
		for i in range(floori((pv.x - pv.z - 2.0) / 64.0), floori((pv.x + pv.z + 2.0) / 64.0) + 1):
			for j in range(floori((pv.y - pv.z - 2.0) / 64.0), floori((pv.y + pv.z + 2.0) / 64.0) + 1):
				var key := Vector2i(i, j)
				if not _pond_grid.has(key):
					_pond_grid[key] = []
				_pond_grid[key].append(pv)
	for ch in story.chapters:
		var ids: Array = []
		for o in ch.objectives:
			ids.append(o.id)
		orig_ids.append(ids)
	_merge_rounds()
	for ch in story.chapters:
		for o in ch.objectives:
			for key: String in ["intro", "arrive", "outro", "dialog"]:
				if o.has(key):
					_index_dialog(o[key])
	for ch in story.chapters:
		for o in ch.objectives:
			if o.get("kind", "") == "round":
				for key: String in ["local", "reply"]:
					for l: Dictionary in o[key]:
						lines_by_voice[l.v] = l
	for group in cast.barks.values():
		for b in group:
			lines_by_voice[b.id] = {"s": b.who, "bn": b.bn, "en": b.en, "v": b.id}


## Long village rounds (data/rounds.json) become "round" objectives inside their chapters.
func _merge_rounds() -> void:
	if not FileAccess.file_exists("res://data/rounds.json"):
		return
	for r: Dictionary in _json("res://data/rounds.json").rounds:
		var ch: Dictionary = story.chapters[int(r.chapter) - 1]
		var o := r.duplicate(true)
		o.kind = "round"
		for key: String in ["local", "reply"]:
			var i := 0
			for l: Dictionary in o[key]:
				l.v = "%s_%s%d" % [r.id, key.left(1), i]
				i += 1
		var at := 0
		if r.after != "":
			for i in ch.objectives.size():
				if ch.objectives[i].id == r.after:
					at = i + 1
		ch.objectives.insert(at, o)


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
	for b: Dictionary in bridges:
		if absf(z - b.z) < b.halfWidth and x > b.x0 - 4 and x < b.x1 + 4:
			var t := minf(1.0, minf(x - (b.x0 - 4), b.x1 + 4 - x) / 7.0)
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
	for b: Dictionary in bridges:
		if absf(z - b.z) < b.halfWidth and x > b.x0 - 2 and x < b.x1 + 2:
			return true
	return false


## Height of standing water at (x, z): river, pond or flood. -99 where there is none.
func water_surface(x: float, z: float) -> float:
	var w := -99.0
	if absf(x - river_x(z)) < RIVER_HALF_WIDTH + 1:
		w = WATER_LEVEL
	else:
		var cell: Variant = _pond_grid.get(Vector2i(floori(x / 64.0), floori(z / 64.0)))
		if cell != null:
			for pv: Vector3 in cell:
				if Vector2(x - pv.x, z - pv.y).length() < pv.z + 1:
					w = WATER_LEVEL + 0.15
					break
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
