extends Node
## Campaign state, settings, save/load, localisation helpers and the election maths
## (ported from the web version's state.ts so outcomes stay identical).

signal changed
signal lang_changed
signal settings_changed

const SAVE_PATH := "user://save.json"
const SETTINGS_PATH := "user://settings.cfg"
const SAVE_VERSION := 3
const WARD_VOTERS := [1240, 1180, 1420, 1310, 1560, 1090, 1350, 1270, 1150]
const BUDGET_TOTAL := 10000000
const ALL_CHARS := ["rahim", "sumon", "mitu", "kalu", "oc", "murobbi"]
const BN_DIGITS := "০১২৩৪৫৬৭৮৯"

var s: Dictionary = {}
var settings := {
	"lang": "bn", "quality": "auto", "camera_motion": "full", "vibration": true,
	"music": 0.7, "voice": 1.0, "sfx": 0.8, "sensitivity": 1.0, "show_fps": false, "vehicle_song": true,
}
var is_mobile := false
## Smoke-test mode: dialogs, cards and notes return at once.
var auto := false
## Adaptive performance level for "auto" quality: 2 full, 1 reduced, 0 minimum.
var perf_level := 2


func _ready() -> void:
	is_mobile = OS.has_feature("mobile") or OS.has_feature("web_android") or OS.has_feature("web_ios")
	if OS.has_feature("web") and is_mobile:
		perf_level = 1
	_setup_input()
	load_settings()
	new_game()


# ---------------------------------------------------------------- state

func new_game() -> void:
	s = {
		"version": SAVE_VERSION, "chapter": 1, "objective": 0,
		"meters": {"astha": 30, "sotota": 60, "taka": 50000, "bhoy": 10},
		"heat": 0, "flags": {}, "promises": [], "budget": null, "built": [],
		"unlocked": ["rahim"], "active": "rahim", "time_of_day": 7.5, "day": 1,
		"season": "hemonto", "rain": 0.0,
		"side": {"tea": 0, "race": 0, "fish": 0, "football": 0},
		"collected": [], "posters_placed": [], "arrests": 0, "knockouts": 0,
		"votes": null, "ending": null, "play_seconds": 0.0, "notes_seen": [],
		"greets": 0, "visited": [], "chocolates": 20,
		"objective_id": "", "rounds": {},
	}


func flag(f: String) -> bool:
	return bool(s.flags.get(f, false))


func set_flag(f: String, v := true) -> void:
	s.flags[f] = v


## Evaluates exported `when` conditions: "flag", "!flag", alternatives joined by "|".
func eval_when(expr: String) -> bool:
	for term in expr.split("|"):
		if term.begins_with("!"):
			if not flag(term.substr(1)):
				return true
		elif flag(term):
			return true
	return false


func apply_fx(fx: Variant) -> void:
	if not fx is Dictionary:
		return
	var m: Dictionary = s.meters
	if fx.has("astha"):
		m.astha = clampi(int(m.astha + fx.astha), 0, 100)
	if fx.has("sotota"):
		m.sotota = clampi(int(m.sotota + fx.sotota), 0, 100)
	if fx.has("bhoy"):
		m.bhoy = clampi(int(m.bhoy + fx.bhoy), 0, 100)
	if fx.has("taka"):
		m.taka = maxi(0, int(round(m.taka + fx.taka)))
	if fx.has("heat"):
		s.heat = clampi(int(s.heat + fx.heat), 0, 5)
	changed.emit()


func unlock(c: String) -> void:
	if not s.unlocked.has(c):
		s.unlocked.append(c)


func compute_votes() -> Dictionary:
	var m: Dictionary = s.meters
	var by_ward: Array = []
	var rahim := 0
	var kalu := 0
	var side_total: int = s.side.tea + s.side.race + s.side.fish + s.side.football
	for w in 9:
		var turnout := 0.62 + (0.08 if flag("lineHelped") else 0.0) + (w % 3) * 0.02
		var share: float = 0.3 + m.astha * 0.004 + (m.sotota - 50) * 0.001 + m.bhoy * 0.0008
		if s.posters_placed.has(w + 1):
			share += 0.03
		if flag("ward%dVisit" % (w + 1)):
			share += 0.04
		share += 0.03 if flag("rumorDebunked") else -0.05
		if flag("speechGreat"):
			share += 0.04
		if flag("salishFair"):
			share += 0.02
		if flag("ballotGuarded"):
			share += 0.03
		share += minf(0.06, side_total * 0.006)
		share = clampf(share, 0.15, 0.85)
		var cast := int(round(WARD_VOTERS[w] * turnout))
		var r := int(round(cast * share))
		by_ward.append(r)
		rahim += r
		kalu += cast - r
	return {"rahim": rahim, "kalu": kalu, "by_ward": by_ward}


func evidence_score() -> int:
	var e := 0
	if flag("tookBribe"):
		e += 60
	if flag("returnedBribe"):
		e -= 70
	if flag("docsHidden"):
		e -= 45
	if flag("docsCaught"):
		e += 50
	if s.budget is Dictionary:
		e += int(round(s.budget.pocket / 1000000.0 * 4.0))
	e += int(s.arrests) * 6
	return e


func decide_ending() -> String:
	var ev := evidence_score()
	var pocket: float = s.budget.pocket if s.budget is Dictionary else 0.0
	if flag("docsCaught") or ev >= 55 or s.arrests >= 5:
		return "jail"
	if flag("tookBribe") and not flag("returnedBribe"):
		return "takamara"
	if pocket >= 1500000:
		return "takamara"
	if s.meters.sotota >= 45:
		return "soth"
	return "takamara"


func budget_projects(b: Dictionary) -> Array:
	var out := []
	if b.road >= 2000000:
		out.append("road")
	elif b.road >= 800000:
		out.append("roadCheap")
	if b.bridge >= 2500000:
		out.append("bridge")
	if b.tubewell >= 600000:
		out.append("tubewell")
	if b.school >= 1000000:
		out.append("school")
	if b.relief >= 1000000:
		out.append("relief")
	return out


func budget_fx(b: Dictionary) -> Dictionary:
	var total: float = b.road + b.bridge + b.tubewell + b.school + b.relief + b.pocket
	var pocket_share: float = b.pocket / maxf(1.0, total)
	return {
		"sotota": int(round(15 - pocket_share * 80)),
		"astha": int(round(budget_projects(b).size() * 3 - pocket_share * 20)),
		"taka": int(round(b.pocket)),
	}


func campaign_on() -> bool:
	return s.chapter >= 2 and s.chapter <= 5 and not flag("won")


# ---------------------------------------------------------------- save

func has_save() -> bool:
	return FileAccess.file_exists(SAVE_PATH)


## Saves store the objective id; saves from before the long rounds only have the index into
## the original list, so that index is mapped through DB.orig_ids.
func _remap_objective(has_id: bool) -> void:
	var c := int(s.chapter) - 1
	if c < 0 or c >= DB.story.chapters.size():
		return
	var list: Array = DB.story.chapters[c].objectives
	var want: String = s.objective_id if has_id else ""
	if want == "" and c < DB.orig_ids.size() and int(s.objective) < DB.orig_ids[c].size():
		want = DB.orig_ids[c][int(s.objective)]
	for i in list.size():
		if list[i].id == want:
			s.objective = i
			return


func save_game() -> void:
	var f := FileAccess.open(SAVE_PATH, FileAccess.WRITE)
	if f:
		f.store_string(JSON.stringify(s))


func load_game() -> bool:
	if not has_save():
		return false
	var d: Variant = JSON.parse_string(FileAccess.get_file_as_string(SAVE_PATH))
	if not d is Dictionary or int(d.get("version", 0)) != SAVE_VERSION:
		return false
	new_game()
	for k in d:
		s[k] = d[k]
	for k: String in ["chapter", "objective", "heat", "arrests", "knockouts", "day", "greets", "chocolates"]:
		s[k] = int(s[k])
	_remap_objective(d.has("objective_id"))
	return true


func load_settings() -> void:
	var c := ConfigFile.new()
	if c.load(SETTINGS_PATH) == OK:
		for k in settings:
			settings[k] = c.get_value("settings", k, settings[k])


func save_settings() -> void:
	var c := ConfigFile.new()
	for k in settings:
		c.set_value("settings", k, settings[k])
	c.save(SETTINGS_PATH)
	settings_changed.emit()


func set_lang(l: String) -> void:
	settings.lang = l
	save_settings()
	lang_changed.emit()


# ---------------------------------------------------------------- text

func bn() -> bool:
	return settings.lang == "bn"


## Localised text from a {bn, en} dictionary, a [bn, en] pair or a plain string.
func t(v: Variant) -> String:
	if v is Dictionary:
		return str(v.get(settings.lang, v.get("en", "")))
	if v is Array and v.size() >= 2:
		return str(v[0] if bn() else v[1])
	return str(v)


func tt(bn_text: String, en_text: String) -> String:
	return bn_text if bn() else en_text


func digits(text: String) -> String:
	if not bn():
		return text
	var out := ""
	for ch in text:
		var c := ch.unicode_at(0)
		out += BN_DIGITS[c - 48] if c >= 48 and c <= 57 else ch
	return out


func num(n: float) -> String:
	var v := int(round(n))
	var neg := v < 0
	var raw := str(absi(v))
	# Indian grouping: 12,34,567
	var out := raw
	if raw.length() > 3:
		out = raw.substr(raw.length() - 3)
		var rest := raw.substr(0, raw.length() - 3)
		while rest.length() > 2:
			out = rest.substr(rest.length() - 2) + "," + out
			rest = rest.substr(0, rest.length() - 2)
		if rest.length() > 0:
			out = rest + "," + out
	return digits(("-" if neg else "") + out)


func taka(n: float) -> String:
	var unit := " টাকা" if bn() else ""
	var pre := "" if bn() else "Tk "
	if n >= 10000000:
		return pre + digits(_fmt1(n / 10000000.0)) + tt(" কোটি", " crore") + unit
	if n >= 100000:
		return pre + digits(_fmt1(n / 100000.0)) + tt(" লাখ", " lakh") + unit
	return pre + num(n) + unit


func _fmt1(v: float) -> String:
	var t1 := "%.1f" % v
	return t1.trim_suffix(".0")


func meters_text(m: float) -> String:
	if m >= 1000.0:
		return digits("%.1f" % (m / 1000.0)) + tt(" কিমি", " km")
	return num(m) + tt(" মি", " m")


# ---------------------------------------------------------------- input

func _setup_input() -> void:
	var keys := {
		"move_forward": [KEY_W, KEY_UP], "move_back": [KEY_S, KEY_DOWN],
		"move_left": [KEY_A, KEY_LEFT], "move_right": [KEY_D, KEY_RIGHT],
		"sprint": [KEY_SHIFT], "jump": [KEY_SPACE], "punch": [KEY_J], "push": [KEY_K],
		"interact": [KEY_E], "ride": [KEY_F], "map": [KEY_N], "pause": [KEY_ESCAPE, KEY_P],
		"horn": [KEY_H], "switch_char": [KEY_TAB], "memes": [KEY_M],
		"handbrake": [KEY_SPACE], "camera": [KEY_C, KEY_V], "gas": [], "brake": [],
		"choice_1": [KEY_1], "choice_2": [KEY_2], "choice_3": [KEY_3], "skip": [KEY_ENTER],
	}
	for action in keys:
		if not InputMap.has_action(action):
			InputMap.add_action(action, 0.2)
		for k in keys[action]:
			var ev := InputEventKey.new()
			ev.physical_keycode = k
			InputMap.action_add_event(action, ev)
	var mb := InputEventMouseButton.new()
	mb.button_index = MOUSE_BUTTON_LEFT
	InputMap.action_add_event("punch", mb)
	var mb2 := InputEventMouseButton.new()
	mb2.button_index = MOUSE_BUTTON_RIGHT
	InputMap.action_add_event("push", mb2)
