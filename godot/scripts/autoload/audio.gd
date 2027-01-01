extends Node
## Voices, sound effects and music. All clips are pre-rendered files (edge-tts voices,
## offline-synthesised SFX and music) so phones and the web build only play samples.

const VOICE_DIR := "res://assets/voices/"
const SFX_DIR := "res://assets/audio/sfx/"
const MUSIC_DIR := "res://assets/audio/music/"
## The owner's campaign_song.mp3 is mastered at about -8 LUFS; game music sits near -17 LUFS
## under -16 LUFS voices, so it plays 9 dB down (the file itself is left untouched).
const CAMPAIGN_SONG_GAIN_DB := -9.0

var _voice: AudioStreamPlayer
var _ambient_voice: AudioStreamPlayer
var _music: AudioStreamPlayer
var _music_b: AudioStreamPlayer
var _sfx: Array[AudioStreamPlayer] = []
var _sfx_i := 0
var _cache: Dictionary = {}
var _music_kind := ""
var _duck := false
var _campaign := false
var _miking_timer := 18.0
var listener_pos := Vector3.ZERO
var _vehicle_song := false
var _before_song := ""


func _ready() -> void:
	process_mode = Node.PROCESS_MODE_ALWAYS
	for bus: String in ["Music", "Voice", "SFX"]:
		if AudioServer.get_bus_index(bus) < 0:
			AudioServer.add_bus()
			var i := AudioServer.bus_count - 1
			AudioServer.set_bus_name(i, bus)
			AudioServer.set_bus_send(i, "Master")
	_voice = _player("Voice")
	_ambient_voice = _player("Voice")
	_music = _player("Music")
	_music_b = _player("Music")
	for i in 8:
		_sfx.append(_player("SFX"))
	GS.settings_changed.connect(apply_volumes)
	apply_volumes()


func _player(bus: String) -> AudioStreamPlayer:
	var p := AudioStreamPlayer.new()
	p.bus = bus
	add_child(p)
	return p


func apply_volumes() -> void:
	_set_bus("Music", GS.settings.music * (0.35 if _duck else 1.0))
	_set_bus("Voice", GS.settings.voice)
	_set_bus("SFX", GS.settings.sfx)


func _set_bus(bus: String, lin: float) -> void:
	var i := AudioServer.get_bus_index(bus)
	if i >= 0:
		AudioServer.set_bus_volume_db(i, linear_to_db(maxf(lin, 0.0001)))


func _load(path: String) -> AudioStream:
	if _cache.has(path):
		return _cache[path]
	var st: AudioStream = null
	if ResourceLoader.exists(path):
		st = load(path)
	_cache[path] = st
	return st


# ---------------------------------------------------------------- voices

func has_voice(id: String) -> bool:
	return id != "" and _load(VOICE_DIR + id + ".mp3") != null


## Plays a voice clip; returns its length in seconds (0 when the clip is missing).
func voice(id: String, vol := 1.0) -> float:
	var st := _load(VOICE_DIR + id + ".mp3")
	if st == null:
		return 0.0
	_voice.stop()
	_voice.stream = st
	_voice.volume_db = linear_to_db(vol)
	_voice.play()
	return st.get_length()


func voice_playing() -> bool:
	return _voice.playing


func stop_voice() -> void:
	_voice.stop()


## Background loudspeaker or crowd line that never cuts off dialogue.
func ambient_voice(id: String, vol := 0.55) -> void:
	if _voice.playing or _ambient_voice.playing:
		return
	var st := _load(VOICE_DIR + id + ".mp3")
	if st:
		_ambient_voice.stream = st
		_ambient_voice.volume_db = linear_to_db(vol)
		_ambient_voice.play()


# ---------------------------------------------------------------- sfx

func sfx(sfx_name: String, vol := 1.0, pitch_var := 0.08) -> void:
	var st := _load(SFX_DIR + sfx_name + ".wav")
	if st == null:
		st = _load(SFX_DIR + sfx_name + ".ogg")
	if st == null or vol <= 0.01:
		return
	var p := _sfx[_sfx_i]
	_sfx_i = (_sfx_i + 1) % _sfx.size()
	p.stream = st
	p.volume_db = linear_to_db(vol)
	p.pitch_scale = 1.0 + randf_range(-pitch_var, pitch_var)
	p.play()


## Positional one-shot with cheap distance falloff (no 3D players needed).
func sfx_at(sfx_name: String, pos: Vector3, vol := 1.0, reach := 40.0) -> void:
	var d := pos.distance_to(listener_pos)
	if d < reach:
		sfx(sfx_name, vol * (1.0 - d / reach))


# ---------------------------------------------------------------- music

## "" stops. Kinds: explore, tension, campaign, victory, night.
func music(kind: String) -> void:
	if kind == "explore" and _campaign:
		kind = "campaign"
	if kind == _music_kind:
		return
	_music_kind = kind
	if _vehicle_song and kind != "":
		_before_song = kind
		return
	var st := _load(MUSIC_DIR + kind + ".ogg") if kind != "" else null
	var old := _music
	_music = _music_b
	_music_b = old
	_fade(old, -40.0, 1.2, true)
	_kill_fade(_music)
	if st:
		if st is AudioStreamOggVorbis:
			st.loop = true
		_music.stream = st
		_music.volume_db = -30.0
		_music.play()
		_fade(_music, 0.0, 1.5, false)


## Election song loops while riding a land vehicle and stops on getting off.
## A user-supplied track at music/campaign_song.mp3 (or .ogg) wins over the generated jingle.
func set_vehicle_song(on: bool) -> void:
	if not GS.settings.get("vehicle_song", true):
		on = false
	if on == _vehicle_song:
		return
	_vehicle_song = on
	if on:
		_before_song = _music_kind
		_music_kind = ""
		var user: AudioStream = _load(MUSIC_DIR + "campaign_song.mp3")
		if user == null:
			user = _load(MUSIC_DIR + "campaign_song.ogg")
		if user:
			_play_stream(user, "vehicle_song", CAMPAIGN_SONG_GAIN_DB)
		else:
			music("campaign")
	else:
		_music_kind = ""
		music(_before_song if _before_song not in ["", "vehicle_song"] else "explore")


func _play_stream(st: AudioStream, kind: String, gain_db := 0.0) -> void:
	_music_kind = kind
	if st is AudioStreamMP3 or st is AudioStreamOggVorbis:
		st.loop = true
	var old := _music
	_music = _music_b
	_music_b = old
	_fade(old, -40.0, 0.8, true)
	_kill_fade(_music)
	_music.stream = st
	_music.volume_db = gain_db
	_music.play()


## One fade per player: a new fade (or a fresh start) cancels the old one, so a stale
## fade-out can never stop a player that has just started the next track.
func _fade(p: AudioStreamPlayer, to_db: float, secs: float, stop_after: bool) -> void:
	_kill_fade(p)
	if not p.playing:
		return
	var tw := create_tween()
	tw.tween_property(p, "volume_db", to_db, secs)
	if stop_after:
		tw.tween_callback(p.stop)
	p.set_meta("fade", tw)


func _kill_fade(p: AudioStreamPlayer) -> void:
	if p.has_meta("fade"):
		var tw: Tween = p.get_meta("fade")
		if tw and tw.is_valid():
			tw.kill()
		p.remove_meta("fade")


func music_state() -> String:
	var st: AudioStream = _music.stream
	return "%s playing=%s stream=%s loop=%s volume_db=%.1f" % [_music_kind, _music.playing, st.resource_path if st else "none", str(st.get("loop")) if st else "-", _music.volume_db]


func music_kind() -> String:
	return _music_kind


## Campaign period: the election song replaces the explore music and the miking van calls out.
func set_campaign(on: bool) -> void:
	if on == _campaign:
		return
	_campaign = on
	if on and (_music_kind == "explore" or _music_kind == ""):
		music("campaign")
	elif not on and _music_kind == "campaign":
		_music_kind = ""
		music("explore")


func duck(on: bool) -> void:
	_duck = on
	apply_volumes()


func _process(delta: float) -> void:
	if not _campaign or get_tree().paused:
		return
	_miking_timer -= delta
	if _miking_timer <= 0.0:
		_miking_timer = randf_range(22.0, 38.0)
		var pool := ["mike_1", "mike_2", "mike_3", "mike_4", "song_1", "song_2", "song_3", "song_4", "crowd_chant"]
		ambient_voice(pool[randi() % pool.size()], 0.5)
