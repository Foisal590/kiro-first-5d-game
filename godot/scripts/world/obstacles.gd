class_name Obstacles
extends RefCounted
## Static 2D collision (circles and rotated boxes) in a grid hash. Used by the player,
## NPCs and vehicles instead of a physics engine, which keeps phones cheap.

const CELL := 8.0
const LIMIT := 766.0

var _grid: Dictionary = {}
var _shapes: Array[PackedFloat32Array] = []


func _key(x: float, z: float) -> Vector2i:
	return Vector2i(floori(x / CELL), floori(z / CELL))


func _insert(idx: int, x: float, z: float, r: float) -> void:
	var a := _key(x - r, z - r)
	var b := _key(x + r, z + r)
	for i in range(a.x, b.x + 1):
		for j in range(a.y, b.y + 1):
			var k := Vector2i(i, j)
			if not _grid.has(k):
				_grid[k] = PackedInt32Array()
			var arr: PackedInt32Array = _grid[k]
			arr.append(idx)
			_grid[k] = arr


func add_circle(x: float, z: float, r: float) -> void:
	_shapes.append(PackedFloat32Array([0, x, z, r, 0, 0, 0, 0]))
	_insert(_shapes.size() - 1, x, z, r + 1.6)


## Box centred at (x, z) with half extents (hx, hz), rotated by yaw like Basis(UP, yaw).
## land_only boxes (bridge railings) do not stop swimmers and boats passing underneath.
func add_box(x: float, z: float, hx: float, hz: float, yaw := 0.0, land_only := false) -> void:
	_shapes.append(PackedFloat32Array([1, x, z, hx, hz, cos(yaw), sin(yaw), 1 if land_only else 0]))
	_insert(_shapes.size() - 1, x, z, sqrt(hx * hx + hz * hz) + 1.6)


## Pushes a circle of radius r at p out of every obstacle it overlaps.
func resolve(p: Vector2, r: float, in_water := false) -> Vector2:
	p.x = clampf(p.x, -LIMIT, LIMIT)
	p.y = clampf(p.y, -LIMIT, LIMIT)
	var k := _key(p.x, p.y)
	if not _grid.has(k):
		return p
	for idx in _grid[k]:
		var s := _shapes[idx]
		if in_water and s[7] > 0.5:
			continue
		if s[0] == 0:
			var d := Vector2(p.x - s[1], p.y - s[2])
			var rr := s[3] + r
			var l2 := d.length_squared()
			if l2 < rr * rr:
				var l := sqrt(l2)
				p = Vector2(s[1], s[2]) + (d / l * rr if l > 0.0001 else Vector2(rr, 0))
		else:
			var dx := p.x - s[1]
			var dz := p.y - s[2]
			var c := s[5]
			var sn := s[6]
			var lx := dx * c - dz * sn
			var lz := dx * sn + dz * c
			var qx := clampf(lx, -s[3], s[3])
			var qz := clampf(lz, -s[4], s[4])
			var ox := lx - qx
			var oz := lz - qz
			var d2 := ox * ox + oz * oz
			if d2 < r * r:
				if d2 > 0.000001:
					var dl := sqrt(d2)
					lx = qx + ox / dl * r
					lz = qz + oz / dl * r
				else:
					var px := s[3] - absf(lx)
					var pz := s[4] - absf(lz)
					if px < pz:
						lx = signf(lx if lx != 0.0 else 1.0) * (s[3] + r)
					else:
						lz = signf(lz if lz != 0.0 else 1.0) * (s[4] + r)
				p = Vector2(s[1] + lx * c + lz * sn, s[2] - lx * sn + lz * c)
	return p


func blocked(p: Vector2, r: float) -> bool:
	return resolve(p, r).distance_squared_to(p) > 0.0004


## Debug: centre and half size of the first shape overlapping a circle at p.
func shape_at(p: Vector2, r: float) -> PackedFloat32Array:
	var k := _key(p.x, p.y)
	if not _grid.has(k):
		return PackedFloat32Array()
	for idx in _grid[k]:
		var s := _shapes[idx]
		var single := Obstacles.new()
		single._shapes.append(s)
		single._insert(0, s[1], s[2], maxf(s[3], s[4]) + 1.6)
		if single.blocked(p, r):
			return s
	return PackedFloat32Array()
