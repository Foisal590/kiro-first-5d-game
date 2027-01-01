class_name Controls
extends RefCounted
## Merges touch controls and keyboard/mouse into one per-frame input state.

var touch_move := Vector2.ZERO
var look := Vector2.ZERO
var held: Dictionary = {}
var pressed: Dictionary = {}
var _consumed: Dictionary = {}
var enabled := true


func move_vec() -> Vector2:
	if not enabled:
		return Vector2.ZERO
	var k := Vector2(Input.get_axis("move_left", "move_right"), Input.get_axis("move_back", "move_forward"))
	var v := touch_move + k
	return v.limit_length(1.0)


func is_held(a: String) -> bool:
	return enabled and (held.get(a, false) or Input.is_action_pressed(a))


func just(a: String) -> bool:
	if not enabled or _consumed.has(a):
		return false
	return pressed.get(a, false) or Input.is_action_just_pressed(a)


## Reads a press once; later readers in the same frame see nothing.
func consume(a: String) -> bool:
	if just(a):
		_consumed[a] = true
		return true
	return false


func tap(a: String) -> void:
	pressed[a] = true


func end_frame() -> void:
	pressed.clear()
	_consumed.clear()
	look = Vector2.ZERO
