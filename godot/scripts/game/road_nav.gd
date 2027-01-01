class_name RoadNav
extends RefCounted
## Road graph for GPS routes. Junctions where one road ends on another road's segment are
## split into shared nodes; routes are A* over the graph plus the off-road legs.

var nodes := PackedVector2Array()
var adj: Array[PackedInt32Array] = []
var _segs: Array[Vector2i] = []


func build() -> void:
	var lines: Array[PackedVector2Array] = []
	for r in DB.roads:
		lines.append(r.duplicate())
	# split segments where another road's endpoint touches them
	for ri in lines.size():
		for end_i in [0, lines[ri].size() - 1]:
			var p: Vector2 = lines[ri][end_i]
			for rj in lines.size():
				if rj == ri:
					continue
				var l := lines[rj]
				for s in l.size() - 1:
					var q := Geometry2D.get_closest_point_to_segment(p, l[s], l[s + 1])
					if q.distance_to(p) < 4.0 and q.distance_to(l[s]) > 1.0 and q.distance_to(l[s + 1]) > 1.0:
						l.insert(s + 1, q)
						lines[rj] = l
						var li := lines[ri]
						li[end_i] = q
						lines[ri] = li
						break
	for l in lines:
		var prev := -1
		for p in l:
			var id := _node(p)
			if prev >= 0 and prev != id:
				_link(prev, id)
			prev = id


func _node(p: Vector2) -> int:
	for i in nodes.size():
		if nodes[i].distance_to(p) < 1.5:
			return i
	nodes.append(p)
	adj.append(PackedInt32Array())
	return nodes.size() - 1


func _link(a: int, b: int) -> void:
	if not adj[a].has(b):
		adj[a].append(b)
		adj[b].append(a)
		_segs.append(Vector2i(a, b))


## Nearest point on the road network: [point, node_a, node_b].
func snap(p: Vector2) -> Array:
	var best := Vector2.ZERO
	var bd := INF
	var seg := Vector2i.ZERO
	for s in _segs:
		var q := Geometry2D.get_closest_point_to_segment(p, nodes[s.x], nodes[s.y])
		var d := q.distance_squared_to(p)
		if d < bd:
			bd = d
			best = q
			seg = s
	return [best, seg.x, seg.y]


## Route polyline from `from` to `to` following roads when that is shorter than walking.
func route(from: Vector2, to: Vector2) -> PackedVector2Array:
	var direct := PackedVector2Array([from, to])
	if from.distance_to(to) < 45.0 or nodes.is_empty():
		return direct
	var a := snap(from)
	var b := snap(to)
	var start_pts: Array = [[a[1], nodes[a[1]].distance_to(a[0])], [a[2], nodes[a[2]].distance_to(a[0])]]
	var goal := {b[1]: nodes[b[1]].distance_to(b[0]), b[2]: nodes[b[2]].distance_to(b[0])}
	var g := {}
	var came := {}
	var open: Array = []
	for s in start_pts:
		g[s[0]] = s[1]
		open.append(s[0])
	var found := -1
	while not open.is_empty():
		var cur: int = open[0]
		var cf := INF
		for n in open:
			var f: float = g[n] + nodes[n].distance_to(b[0])
			if f < cf:
				cf = f
				cur = n
		open.erase(cur)
		if goal.has(cur):
			found = cur
			break
		for nb in adj[cur]:
			var ng: float = g[cur] + nodes[cur].distance_to(nodes[nb])
			if ng < g.get(nb, INF):
				g[nb] = ng
				came[nb] = cur
				if not open.has(nb):
					open.append(nb)
	if found < 0:
		return direct
	var path := PackedVector2Array()
	var n := found
	path.append(nodes[n])
	while came.has(n):
		n = came[n]
		path.append(nodes[n])
	path.reverse()
	var out := PackedVector2Array([from, a[0]])
	out.append_array(path)
	out.append(b[0])
	out.append(to)
	var total := 0.0
	for i in out.size() - 1:
		total += out[i].distance_to(out[i + 1])
	return out if total < from.distance_to(to) * 2.2 else direct


static func length(path: PackedVector2Array) -> float:
	var t := 0.0
	for i in path.size() - 1:
		t += path[i].distance_to(path[i + 1])
	return t
