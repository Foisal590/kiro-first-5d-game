class_name MapArt
extends RefCounted
## Paper-map texture of the union built from the baked ground grid, plus shared colours.

const LAND := {
	0: Color("c7cf97"), 1: Color("e2d59c"), 2: Color("b89c74"), 3: Color("d8c49a"), 4: Color("6f9fb2"), 5: Color("b2cf86"),
}
const ROAD := Color("7a5a3e")
const ROUTE := Color("f2b134")
const MISSION := Color("c3342b")

static var _tex: ImageTexture


static func texture() -> ImageTexture:
	if _tex:
		return _tex
	var n := 512
	var H := DB.HALF
	var img := Image.create(n, n, false, Image.FORMAT_RGB8)
	for j in n:
		var z := -H + (j + 0.5) * 2.0 * H / n
		for i in n:
			var x := -H + (i + 0.5) * 2.0 * H / n
			var g := DB.ground_type(x, z)
			var c: Color = LAND.get(g, LAND[0])
			if g != DB.G.WATER and DB.in_river(x, z, 1.0):
				c = LAND[4]
			var h := World.hash2(floorf(x / 14.0), floorf(z / 10.0))
			if g == DB.G.PADDY:
				c = c.darkened(h * 0.06)
			img.set_pixel(i, j, c)
	_tex = ImageTexture.create_from_image(img)
	return _tex


static func uv(world: Vector2) -> Vector2:
	return (world + Vector2(DB.HALF, DB.HALF)) / (2.0 * DB.HALF)


## Small vector marker icons drawn with primitives (no icon font, works everywhere).
static func pin(ci: CanvasItem, p: Vector2, col: Color, r := 11.0) -> void:
	ci.draw_circle(p + Vector2(0, -r * 1.3), r + 3, UITheme.INK)
	ci.draw_colored_polygon(PackedVector2Array([p + Vector2(-r * 0.75, -r), p + Vector2(r * 0.75, -r), p]), UITheme.INK)
	ci.draw_circle(p + Vector2(0, -r * 1.3), r, col)
	ci.draw_circle(p + Vector2(0, -r * 1.3), r * 0.38, UITheme.PAPER)


static func arrow(ci: CanvasItem, p: Vector2, dir: Vector2, s := 14.0, col: Color = UITheme.PAPER) -> void:
	var d := dir.normalized()
	var n := Vector2(-d.y, d.x)
	var pts := PackedVector2Array([p + d * s, p - d * s * 0.7 + n * s * 0.75, p - d * s * 0.3, p - d * s * 0.7 - n * s * 0.75])
	var outline := PackedVector2Array()
	for q in pts:
		outline.append(p + (q - p) * 1.3)
	ci.draw_colored_polygon(outline, UITheme.INK)
	ci.draw_colored_polygon(pts, col)
