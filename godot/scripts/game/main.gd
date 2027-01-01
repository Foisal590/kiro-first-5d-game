extends Node3D
## Bootstrap (placeholder until the world step lands).

func _ready() -> void:
	print("UP Chairman boot: villages=%d chapters=%d h(0,0)=%.2f" % [DB.villages.size(), DB.story.chapters.size(), DB.height_at(0, 0)])
	print(GS.taka(10000000), " ", GS.num(1234567), " ", GS.meters_text(1450.0))
	if "--smoke" in OS.get_cmdline_user_args():
		get_tree().quit()
