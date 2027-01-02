# UP Chairman: Godot 4 rebuild, session progress

Branch `feat/godot-mobile`, PR into `main`. The Godot project lives in `godot/`. The old web version (`src/`, Vite, Three.js) is left untouched for reference. Each finished step is committed and pushed so a new session can continue from here.

## How to resume

Tools live outside the repo in `/projects/sandbox/.tools/` (each shell call gets a fresh `/tmp`, so nothing persists there):

```bash
T=/projects/sandbox/.tools
# Godot 4.8 editor, self-contained mode (_sc_ file), web templates in editor_data/export_templates/4.8.stable/
curl -sSL -o /tmp/g.zip https://github.com/godotengine/godot/releases/download/4.8-stable/Godot_v4.8-stable_linux.x86_64.zip && unzip -o -q /tmp/g.zip -d $T && touch $T/_sc_
# ffmpeg static build: $T/ffmpeg, $T/ffprobe (johnvansickle.com release build)
G=$T/Godot_v4.8-stable_linux.x86_64
XDG_DATA_HOME=/tmp/xdg $G --headless --path godot --import          # import assets, prints script parse errors
XDG_DATA_HOME=/tmp/xdg $G --headless --path godot -- --smoke        # scripted smoke test (see scripts/game/smoke.gd)
$G --headless --path godot --export-release Web ../build/web/index.html
```

## Requirements (user brief plus live steering messages)

- Godot 4 + GDScript, Android export ready (landscape, touch), web export ready. Stable 60 fps target on phones: low-poly, few draw calls, merged static meshes, MultiMesh, visibility ranges, pooling, no heavy shaders.
- Name is **UP Chairman** (ইউপি চেয়ারম্যান) everywhere: title, menus, loading, posters, README.
- Geography: **৪ নং নিজামপুর ইউনিয়ন পরিষদ**, thana **নাচোল**. Player home: **ইসলামপুর, ৯ নং ওয়ার্ড** (swapped with the web version, where Nijampur was ward 9). 11 villages: Islampur, Dogachi, Hatbakoil, Nijampur, Amritapur, Durgapur, Boro Bakoil, Gosaipur, Jagdoil, Laksmipur, Kendua. Map, signboards and dialogue use this.
- Same content as the web version: 7 chapters (63 objectives), kolakuli / handshake / chocolate visits, sprint + stamina, swimming, fighting, police heat, vehicles (cycle, rickshaw, CNG, van, motorbike, nouka), side missions, lanterns, notes, 3 endings.
- Map: full map screen, select any village/place, destination marker, route line along roads, distance, GPS arrow, mission markers.
- Campaign chapters: election song plays in the background all the time, with miking (loudspeaker) lines.
- Voices: fluent natural Bangla (edge-tts + ffmpeg), no halting, per-line emotion (rate/pitch/volume), funny delivery, QA'd with measurements, sample list below. Original generated voices only.
- World checklist: 5D GTA-like village, clear graphics and animation, chairman in lungi + panjabi, rideable cycle / rickshaw / CNG / thela / gorur gari / motorbike / nouka (plus the miking van), monsoon (borsha) mud roads, Developers House with the **FS FOISAL IQBAL** sign, two-storey mud houses (dotola matir bari), kolakuli / handshake / chocolate for children **in every village**, sprint, swim, fights, long story, landscape 60 fps target. Full playable open world, not a card game.
- Do not merge the PR without the owner's approval.
- UI: premium, GTA-style but our own identity (see `godot/DESIGN.md`): cinematic village behind the menu, big chairman character, poster-style title, button animation, loading screen with village picture and tips, premium HUD. antislop rules apply; verify with screenshots.

## Plan and status

- [x] 0. Survey web version; export its content to `godot/data/*.json` (`scripts/godot/export-data.mjs`, one-time migration; the JSON is now the Godot source of truth and carries the geography edits).
- [x] 1. Project skeleton: project.godot, export presets (Android + Web), fonts, autoloads, terrain data.
- [x] 2. World: terrain chunks, river/pond/flood, roads, villages, landmarks, signboards, trees, day/night, rain.
- [x] 3. Player, humanoid rig, camera, touch + keyboard controls, sprint, swim, jump.
- [x] 4. UI: theme, HUD, minimap, full map + GPS route, title, loading, pause, settings.
- [x] 5. Vehicles, traffic, parked vehicles, boats.
- [x] 6. NPCs, fights, police chase, village visits (kolakuli, handshake, chocolate).
- [x] 7. Story director, dialogue, chapter cards, notes, endings, save/load.
- [x] 8. Mini-games and side missions, lanterns.
- [x] 9. Voices regenerated with emotion + QA; campaign song and music.
- [x] 10. Performance pass (villager LOD meshes, adaptive auto quality), web export screenshots in `artifacts/godot/`, README, CI job, PR.

## Skills used

- `godot-gdscript` (the catalogue id for the requested godot4-gdscript skill; targets Godot 4.x GDScript 2.0): typing, lifecycle, await patterns in every script.
- `edge-tts`: voice generation workflow (step 9).
- `godot-3d-essentials`: environment, lights, camera rig (step 2-3). The requested `scenario-godot-*` skills were not in this session's catalogue (skills load at session start), so they could not be used here.
- `antislop` + `antislop-ui`: design direction in `godot/DESIGN.md`, delivery gate for the UI (step 4, 10).

## Characters (realistic)

- `scripts/godot/make-characters.py` builds 11 realistic skinned humans into `godot/assets/characters/*.glb` from MakeHuman CC0 data (base mesh, macro targets for age/gender/muscle/weight/height with a South Asian ethnic blend, 53-bone game_engine rig with finger bones, CC0 weights) fetched from the MPFB2 repo. Clothes are generated: panjabi + plaid lungi, genji, shirt, salwar kameez, sari with ghomta, police uniform, tupi, bun, mustache/beard by facial landmarks. Vertex colour alpha = tint zone so one shader recolours villagers.
- Cast: rahim, sumon, mitu, kalu, oc, murobbi + villagers man, farmer, elder, woman, boy. ~14-15k verts each; Godot's importer generates mesh LODs.
- `scripts/actors/humanoid.gd` animates the rig in code: walk/run/sprint gait with knee and foot roll, arm swing with elbow bend, winded pose, crouch, swim crawl/tread, pedal/drive/ride/row/carry seats, punches (jab, cross, hook), kick, push, lathi swing, stagger, knock-down, hug (kolakuli), handshake, give/receive, wave, cheer, phone, talk gestures, finger curl. Distance-based update rate.
- Preview: `node scripts/godot/shot.mjs "/scripts/godot/preview-glb.html?c=rahim,mitu&view=face" out.png` (needs PLAYWRIGHT_BROWSERS_PATH=/projects/sandbox/.tools/pw, playwright in /projects/sandbox/.tools/pwnode).
- Game screenshots: export Web to /build/web, then `node scripts/godot/shot.mjs "/build/web/index.html?shot=ghat" out.png` (views: ghat, village, bazar, office, home, dev).

## Status for the next session

- Done: every step above. Open PR from `feat/godot-mobile` into `main` (do not merge without the owner's approval).
- Not done / ideas: real-phone profiling; the owner's attached song file (never reached the sandbox); more polish on close-up faces (texture-based skin would beat vertex colours).

## Android APK

Built a signed debug APK in the sandbox (`build/android/UPChairman.apk`, 69 MB, not committed): Godot 4.8 Android templates in `$T/editor_data/export_templates/4.8.stable/`, Android SDK in `$T/android-sdk` (cmdline-tools, `platform-tools`, `build-tools;36.1.0`, `platforms;android-36`), JDK from `java -XshowSettings:properties` java.home, debug keystore `$T/debug.keystore` (androiddebugkey / android), paths set in `$T/editor_data/editor_settings-4.8.tres`. `aapt dump badging`: com.foisal590.upchairman 2.0.0, minSdk 24, targetSdk 36, arm64-v8a + armeabi-v7a, VIBRATE only, landscape, GLES 3.

## Web build on GitHub Pages

- `.github/workflows/pages.yml` now exports the Godot project (Godot 4.8 + web no-threads template) and deploys it to https://foisal590.github.io/kiro-first-5d-game/ on every push to `main`; pull requests only build.
- The `github-pages` environment only allows deployments from `main`, so changes go live after the PR is merged.
- `scripts/godot/sw-retire.js` is published as `/sw.js` to retire the old Three.js site's service worker; the page head also unregisters it. Portrait phones get a rotate hint. Phones render 3D at about 1400 px wide and web phones start at perf level 1.
- Web export: index.wasm 32 MB (9.6 MB gzip), index.pck 16.6 MB. Full villager meshes are excluded (crowds use the LOD meshes).

## v2.3.0 (branch `feat/v2.3-big-world`, PR into `main`, not merged)

Brief: bigger map, many more houses and people, no houses on roads and real-looking roads, a bazar beside every village, higher quality graphics with every installed skill, mobile friendly, chapters that take 1 to 2 hours, more realistic people (walking, running, getting on and off vehicles).

Done:
- Map 1560 x 1560 m (was 1040): 14 more villages on a second ring (38 in total), spoke roads, an upazila pitch ring road and two new concrete bridges across the river at z = -690 and 690 (`map.json` `extra_bridges`; `DB.bridges` handles every bridge). A pond (pukur) beside every village (`map.json` `ponds`, generated by `bake-terrain.py`, bucketed lookup in `DB.water_surface`). The river water mesh now covers the whole map (it stopped at 262 m before, so the v2.2 outer river had no water surface).
- Roads: houses were only kept 6 m from the road centre line, so big footprints reached the carriageway. `World.is_free` now keeps the footprint radius + 4.5 m clear; the UP office, thana, haystacks and the hat stalls moved off their roads; village signs stand on the verge. `--roadcheck` mode walks every road every 2 m: 0 blocked points (was 18).
- Road shader (`shaders/road.gdshader`): kacha mud with wheel ruts and a grassy hump, brick soling in running bond (mortar fades with distance), pitch asphalt with aggregate, patches, cracks and faded edge lines; ragged verges that blend into the ground, puddles in the monsoon. Kinds per road in `map.json` `road_kinds`; trunk roads are brick until the road project paves them. Road vertices follow the rendered terrain mesh (`World.mesh_height`).
- A bazar beside every village (38): row of tin shops facing the road, open stalls across the road (vegetables, fish, fruit, rice, pots, cloth), tea stall with benches, signboard, name board. Shopkeepers and shoppers spawn near the player (`Population._bazar_tick`). Houses get cheap far-LOD stand-ins (`World.far_proxy`).
- Long chapters (`godot/data/rounds.json`, merged by `DB._merge_rounds`): 11 rounds, 245 stops (bazar visits, door-to-door canvassing, poster runs, rally invitations, voter slips, complaint hearings, witness statements). Chapter stops: 34, 62, 27, 27, 32, 38, 25. Progress per stop is saved (`GS.s.rounds`), saves store the objective id and old saves are remapped through `DB.orig_ids`. 89 new voiced lines (edge-tts, new speaker দোকানদার).
- Getting on and off vehicles is animated: walk to the side of the seat, swing the right leg over cycles and motorbikes or step up into rickshaws, CNGs, vans and carts, and the reverse when getting off (`Vehicle._tick_board`, `Humanoid.leg_over` / `step_up`).
- Animal coats use less grain (cattle looked striped).

Measured: headless world build about 3 s; web village view 181 draw calls, about 330k primitives (v2.2: 176 / 290k). Smoke test passes all chapters (`soth`). Screenshots: `artifacts/godot/v2.3/`.

Skills used: `godot4-gdscript`, `scenario-godot-3d-world` (footprint clearance, far LOD stand-ins, water per cell), `scenario-godot-performance-export` (measure draw calls and primitives before and after, LOD meshes for crowds, release APK checks), `scenario-godot-rendering-lighting` (road look judged on screenshots, one change at a time), `scenario-godot-animation` (boarding driven by gameplay state, poses checked at fixed frames), `level-design` (rounds as a route of stops with rests at bazars, nearest-neighbour marker order).

Not done: real-phone profiling; the villages on the second ring use the same house types.

## v2.2.0 (branch `feat/realism-v2.2`, PR into `main`, not merged)

Brief for this step: characters closer to GTA realism, higher quality graphics, bullocks and the bullock cart like the real thing, every vehicle realistic with GTA-style driving buttons (gas, brake/reverse, horn, handbrake, camera, enter/exit), a much bigger map with many more houses, people, vehicles and horses, phones kept smooth, web updated live after merge, APK later.

Done:
- Characters (`scripts/godot/make-characters.py`): MakeHuman CC0 system assets (skins, hair, eyebrows, eyelashes, eyes; `makehuman_system_assets_cc0.zip`, unpacked to `/projects/sandbox/.tools/mhsys`) fitted to each morphed body with the `.mhclo` proxy offsets. One 1024 px atlas per character (2048 for Rahim) in `godot/assets/characters/tex/`: skin texture divided by its own wide blur (keeps pores, lips, nails; the vertex skin tone sets the colour), hair, brows, lashes and eye texture. Clothes get fabric UVs (`UV2`) and a shared weave texture (`assets/textures/fabric.png`); lungi plaid is now drawn in the shader (sharp checks instead of vertex blotches). Sphere ambient occlusion baked into vertex colour (armpits, between legs, under chin). Crowd LODs rebuilt with meshoptimizer on a welded copy, then UV charts restored per triangle (about 7.6k triangles). Hair: Rahim short02, Sumon and farmer short04, Kalu short01, man short02, boy short03, Mitu braid01.
- Animals (`scripts/godot/make-animals.py`, `scripts/actors/animal.gd`): deshi zebu bullock (hump, dewlap, long face, horns), horse and goat as signed distance fields meshed with marching cubes, 19-bone skinned rig, walk cycle with swing/stance, knee and hock fold, head nod, tail swish, grazing and breathing. Herds of cows and goats and tethered horses spawn around the player (`Population._animal_tick`).
- Vehicles (`scripts/godot/make-vehicles.py` + `scripts/godot/props_lib.py`): all nine vehicles rebuilt as glTF with real parts: roadster cycle (36-spoke wheels, chainring, carrier, sprung saddle, bell, lamp), Dhaka rickshaw (painted panels, hood with chrome ribs, fringe), caged green CNG, miking pickup with horn speakers and poster board, 100cc bike (tank, finned cylinder, exhaust, telescopic fork), country boat with bamboo chhoi, thela, bullock cart (12-spoke iron-tyred wheels, bamboo bed and rails, straw canopy, yoke over two bullocks) and the new tomtom horse cart. Wheel, fork, crank, oar pivots and rider anchors come from `assets/vehicles/vehicles.json`. World shader gained metal (alpha 0.1) and glossy paint (alpha 0.0) layers; vehicles use an object-space variant so the detail texture does not swim.
- Driving (`vehicle.gd`): velocity with lateral grip, gas, brake then reverse, handbrake slide with sharper turning, speed-sensitive steering, body roll, dust on slides, vibration on crashes. Keyboard: W/S/A/D, Space handbrake, H horn, C or V camera view, F enter/exit, Shift boost. Touch while driving: Gas, Brake, Handbrake, Horn, Camera, Get off (on-foot buttons hide). Camera has three views (normal, far, close) and sits further back for big vehicles.
- Graphics: ACES tonemap, hemispheric ambient (sky from above, warm ground bounce below) in the world, character and animal shaders, soft shadow filter on desktop, skin and cloth shading (rim, roughness per zone).
- World: 1040 x 1040 m (was 520). `scripts/godot/bake-terrain.py` is an exact Python port of the web `baseHeight` (checked: identical output on the old 520 m grid) and now reads `godot/data/map.json`. 13 neighbouring villages outside the union ring (Nachole Bazar, Kasba, Fatehpur, Sonaichandi, Shibpur, Rasulpur, Madhupur, Gopalpur, Chandpur, Rajarampur, Mollapara, Kadamtali, Bhabanipur; `outer: true`, signboard "নাচোল উপজেলা"; names are fictional neighbours, not survey data), trunk roads extended to the edge and ring roads that stay on their side of the river. Union villages now have 22 homesteads (hamlets 14), outer villages up to 32. 100 world cells with far LOD culled at 560 m.
- Population: up to 20 villagers on desktop / 12 on phones, 10 / 6 traffic vehicles (now also tomtom, CNG, van), 16 / 9 animals, parked carts in the outer villages; the adaptive perf level still caps all of them.

Measured (web build, software WebGL in the sandbox, so frame rates here are not phone numbers): village view 176 draw calls, about 290k primitives. Smoke test: all chapters, ending `soth`, no script errors.

APK: `UPChairman-v2.2.0.apk` (95 MB, com.foisal590.upchairman 2.2.0, versionCode 4, minSdk 24, targetSdk 36, arm64-v8a + armeabi-v7a, VIBRATE only) on the GitHub pre-release `v2.2.0`. The release key from v2.0.0/v2.1.0 was not in this sandbox, so it is signed with a NEW key (`/projects/sandbox/.tools/release.keystore`, alias `upchairman`, password in `release_pass.txt`, cert SHA-256 3d0dc439...4dff). Phones with v2.1.0 must uninstall it first. The owner reported the install being cancelled (most likely the signature clash with the installed v2.1.0), so the release also has `UPChairman-v2.2.0-alada.apk`: same build exported as package `com.foisal590.upchairman.v22`, label "UP Chairman 2.2", which installs next to the old app. Release assets are attached by the workflow on the orphan `apk-builds` branch (direct asset upload is blocked in this sandbox). Rebuild: Android SDK in `$T/android-sdk` (sdkmanager needs `ANDROID_USER_HOME=$T/android-home`), JDK 17 from mise, keystore passed with `GODOT_ANDROID_KEYSTORE_RELEASE_PATH/_USER/_PASSWORD`.

Not done / next: real-phone profiling of the bigger map, second bridge across the river for the outer ring, more house types for the outer villages, APK (after the owner approves; the release key stays in `/projects/sandbox/.tools`, see below).

Screenshots: `artifacts/godot/v2.2/` (cast, face, gorur, tomtom, rickshaw, cng, bike, cycle, van, pic aerial, nachol, touch-drive).

Tools for this step (outside the repo): `/projects/sandbox/.tools/mhsys` (MakeHuman CC0 system assets), `/projects/sandbox/.tools/mh` (MPFB2 cache), Python deps via `uv run --with numpy --with pillow --with meshoptimizer --with scikit-image`. Regenerate: `make-characters.py`, `make-animals.py`, `make-vehicles.py`, `bake-terrain.py`, `gen-textures.py`; `scripts/godot/webshots.sh <outdir> <views...>` exports Web and takes screenshots (new views: cast, face, faceside, gorur, tomtom, van, nachol).

Skills used in this step: `godot4-gdscript` (typed GDScript 2.0, script order, no Godot 3 APIs), `scenario-godot-rendering-lighting` (tonemapper chosen by look then exposure retuned, one variable at a time with a rendered image opened after each change, Compatibility keeps the look without SSAO/GI, shadow filter per tier), `scenario-godot-animation` (code owns state and the rig presents it, rest-identity bones, foot planting in stance, looked at exact frames through screenshots).

## v2.1.0 (branch `feat/graphics-v2.1`)

- Graphics: `scripts/godot/gen-textures.py` makes `assets/textures/world_detail.png` (8-layer Texture2DArray: plaster, brick, tin, mud, thatch, wood, leaves, bark) and `terrain_detail.png`; `shaders/world.gdshader` multiplies vertex colour by the layer picked from vertex alpha (material ids in `Builders.C`), planar world UVs, one fetch per pixel.
- Lighting: new day/night keys (moonlit nights, softer days), Filmic white 3.4, fog lighter by day, world and character lift (global shader uniform `char_lift`), player lantern OmniLight at night, sun shadows on Medium and High for characters and vehicles (static cells cast only on High).
- Skin tones lightened in `make-characters.py`; characters regenerated.
- Trees, coconut fronds, window/door frames, denser grass.
- Vehicles: wheels, crank, fork/steering wheel and oar are separate animated nodes; `Humanoid._limb` two-bone IK places feet on pedals/pegs/floor and hands on grips/oar/handles; lean and pedal sway for two-wheelers.
- Voiced choices: each dialogue choice has `v` + `s` (`<dialog>_ch<i>`), spoken after picking; live-stream answers `live_<i>_good|bad`.
- Shots: `?shot=night|cycle|bike|rickshaw|nouka|thela|cng|choice` added; screenshots in `artifacts/godot/v2.1/`.

## Release v2.0.0 (Android)

- `feat/release-apk` (PR into `main`): owner's `campaign_song.mp3` wired in with a -9 dB gain (file measured -7.9 LUFS, +2.4 dBFS peak, 252 s, 128 kbps stereo), fade tweens fixed so a stale fade-out cannot stop the next track, `--songcheck` mode (rides a vehicle and prints the music state).
- `--songcheck` result: riding -> `vehicle_song playing=true stream=res://assets/audio/music/campaign_song.mp3 loop=true volume_db=-9.0`; after getting off -> `explore playing=true`.
- Release APK `UPChairman-v2.0.0.apk` exported with `--export-release Android`, signed with a new release key at `/projects/sandbox/.tools/release.keystore` (alias `upchairman`, password in `/projects/sandbox/.tools/release_pass.txt`; NOT in git). Future updates must be signed with this same key or players have to uninstall first. Move the key somewhere safe if this build will be updated.
- Uploaded to the GitHub release `v2.0.0`.

## Smoke test

`$G --headless --path godot -- --smoke` plays the whole campaign with forced objectives (auto mode skips dialog waits). Last run: all 7 chapters, ending `soth`, no script errors (exit-time leak warnings are from quitting mid-coroutine).

## Decisions

- Renderer: GL Compatibility for Android and Web (Vulkan drivers on cheap phones are the main crash/jank source; Web requires it anyway).
- No physics engine for movement: analytic ground height from a baked grid (`data/terrain.bin`), static obstacles in a grid hash. Cheap on phones, same on every platform.
- Static world merged into one vertex-coloured mesh per 100 m cell (near + far LOD via visibility ranges), one shared material.
- Characters: one skinned mesh each (procedural rig, 11 bones, vertex colours), animation computed in code.

## Vehicle song

- Riding any land vehicle (cycle, rickshaw, CNG, van, bike, thela, gorur) starts the election song in a loop; getting off stops it (`Audio.set_vehicle_song`, toggle in Settings).
- If `godot/assets/audio/music/campaign_song.mp3` (or `.ogg`) exists it is used; otherwise the original generated jingle `campaign.ogg`.
- The owner said an mp3 ("Jamaat_Islami_Daripallah_gojol New Election song") was attached with permission, but no audio file reached the sandbox (searched the whole workspace). Drop it at that path to use it.

## Voice QA samples

Generated by `scripts/godot/gen-audio.py voices` (edge-tts neural voices bn-BD-Pradeep, bn-BD-Nabanita, bn-IN-Bashkar, bn-IN-Tanishaa, all original lines written for this game, no movie or copyrighted audio). Each line gets the character's base voice plus an emotion offset from its wording and punctuation (excited, angry, sad, question, funny, comic, miking, hushed, narration). ffmpeg trims the ends, caps every pause inside a line at about 0.28 s (this is what removed the halting "atke atke" delivery), normalises loudness to -16 LUFS and gives miking and jingle lines a loudspeaker EQ.

Measured on all 193 clips (`godot/assets/voices/qa.json`): median speaking rate 11.9 Bangla characters per second (10th percentile 8.8, slowest are short shouted exclamations), clips with an internal pause over 0.4 s: 0 (first pass had 36 clips with 0.8 to 1.0 s gaps). Emotion mix: {'narration': 2, 'excited': 75, 'angry': 6, 'neutral': 51, 'funny': 7, 'question': 14, 'hushed': 1, 'sad': 4, 'comic': 20, 'miking': 13}. Nobody listened to them in this environment; the numbers are what was checked.

| Clip | Speaker | Voice | Rate / pitch / volume | Emotion | Length | Chars/s | Line |
|---|---|---|---|---|---|---|---|
| `c1_arrive_0` | narrator | bn-BD-Nabanita | +4% / -2Hz / +0% | narration | 6.91s | 13.0 | শহরে বারো বছর চাকরি করে রহিম ফিরলো নিজের গ্রাম ইসলামপুরে। না |
| `c1_sumon_0` | sumon | bn-BD-Pradeep | +29% / +0Hz / +5% | excited | 3.79s | 12.4 | রহিম ভাই! আপনে আইছেন! আজকের দিনটা ইতিহাসে লেইখা রাখা লাগবো। |
| `c1_murobbi_0` | murobbi | bn-BD-Pradeep | +2% / -5Hz / +0% | funny | 4.37s | 12.6 | আসসালামু আলাইকুম, বাবা রহিম। শুনলাম তুমি নাকি চেয়ারম্যান হই |
| `c1_kalu_2` | kalu | bn-IN-Bashkar | +15% / -3Hz / +5% | excited | 6.55s | 11.0 | আমি সবসময় ভালো থাকি। এই সেতুর যত বাঁশ, সব আমার দেওয়া। চেয় |
| `c3_thana_0` | oc | bn-IN-Bashkar | +8% / -2Hz / +0% | funny | 5.81s | 10.2 | আসেন, আসেন। নাচোল থানায় চা আছে, বিস্কুট আছে, খালি ন্যায়বিচ |
| `c4_rumor_0` | mitu | bn-BD-Nabanita | +27% / +10Hz / +5% | excited | 4.78s | 14.2 | ভাইয়া, সর্বনাশ! ফেসবুকে ছড়াইছে তুমি নাকি শহরে দশটা বাড়ি ক |
| `c5_concede_2` | kalu | bn-IN-Bashkar | +8% / -7Hz / +0% | question | 4.94s | 8.5 | রাগ করলা? না না, আমি রাগ করি নাই। আমি খালি... হিসাব রাখতেছি। |
| `c6_contractor_0` | contractor | bn-IN-Bashkar | +16% / +6Hz / +0% | neutral | 6.19s | 11.6 | চেয়ারম্যান সাহেব, মিষ্টি আনছি। মিষ্টির নিচে একটু খাম আছে, প |
| `c7_verdict_0` | dudok | bn-BD-Pradeep | +4% / -2Hz / +0% | neutral | 4.08s | 9.1 | তদন্ত শেষ। সব হিসাব, সব সাক্ষী, সব রশিদ দেখা হইছে। |
| `meme_rag` | kalu | bn-IN-Bashkar | +16% / -5Hz / +6% | comic | 3.79s | 9.8 | রাগ করলা? রাগ কইরো না, রাগ করলে চেহারা খারাপ হয়! |
| `meme_maf` | murobbi | bn-BD-Pradeep | +2% / -9Hz / +3% | sad | 4.39s | 11.8 | আজ প্রথমবার মাফ কইরা দিলাম। দ্বিতীয়বার হইলে... আবার মাফ কইর |
| `meme_live` | mitu | bn-BD-Nabanita | +26% / +11Hz / +6% | comic | 2.66s | 11.6 | হ্যালো গাইজ! লাইক, কমেন্ট, শেয়ার, আর ভোট! |
| `g_elder_1` | elder | bn-BD-Pradeep | +5% / -5Hz / +5% | excited | 2.74s | 8.8 | আসো, বুকে আসো! ঈদের মতো লাগতেছে। |
| `g_farmer_0` | krishok | bn-IN-Bashkar | +8% / +5Hz / +0% | question | 3.43s | 11.1 | হাত মিলাইলা, এখন কথাও রাখবা তো, চেয়ারম্যান সাব? |
| `g_kid_0` | boy | bn-BD-Nabanita | +33% / +24Hz / +5% | funny | 1.92s | 15.1 | চকলেট! চেয়ারম্যান চাচা জিন্দাবাদ! |
| `r_bachao` | bolta | bn-IN-Bashkar | +30% / +17Hz / +6% | comic | 1.85s | 11.4 | বাঁচাও! আমি শান্তিপ্রিয়! |
| `mike_1` | sumon | bn-BD-Pradeep | +30% / -1Hz / +10% | miking | 4.92s | 15.0 | ভাই সব, বোন সব! আসন্ন ইউনিয়ন পরিষদ নির্বাচনে চেয়ারম্যান পদ |
| `jingle_1` | sumon | bn-BD-Pradeep | +30% / -1Hz / +10% | miking | 2.45s | 14.3 | ভোট দিন, ভোট দিন, চায়ের কাপ মার্কায় ভোট দিন! |
| `jingle_4` | villager | bn-IN-Bashkar | +22% / +6Hz / +10% | miking | 3.12s | 12.2 | কাদা রাস্তায় আর না পিছলাই, চায়ের কাপে ভোট চাই! |
| `tea_milk` | villager | bn-IN-Bashkar | +19% / +7Hz / +5% | excited | 2.5s | 8.0 | মামা, এক কাপ দুধ চা, চিনি কম! |

## Known issues

- Real-phone frame rates are not measured here (software WebGL only). Quality presets and caps are in place; see step 10.
- Title and dialogue close-ups look dark at golden hour; a camera fill light is added during cinematics.
- The owner's attached election song never reached the sandbox (see Vehicle song).

---

# Web version log (legacy)

# Village GTA — session progress

Branch: `feat/graphics-upgrade` (PR into `main`). Each finished step is committed and pushed so a new session can continue from here.

## How to resume

```bash
npm ci
npx playwright install chromium
npm run typecheck && npm test
# voices (only when voiced text changes): edge-tts via uvx needs writable dirs in this sandbox
UV_TOOL_DIR=/tmp/uvtools UV_CACHE_DIR=/tmp/uvcache npm run voices
npm run build && node scripts/shots.mjs   # screenshots
```

## Done before this session
- FEAT-001..003: quality profiles, MSAA/SMAA/FXAA, grade, sun shafts, contact shadows, 512/1024 textures, detailed buildings, trees, paddy, water shader, rain, mist (commits up to `20f2cd2`).
- `src/entities/animblend.ts` + tests (commit `8be9db9`). Not yet wired into `humanoid.ts` (FEAT-004 edits were lost).

## Plan for this session (status)

| # | Step | Status |
|---|------|--------|
| 1 | FEAT-004 animation: wire animblend into humanoid (stride sync, state blend, attack curves, springs, lean), new poses (swim, row, ride, hug, handshake, give, winded) | done (tests/pose.test.ts) |
| 2 | Sprint + stamina (Shift / touch run), winded state, stamina arc on minimap | done (src/game/stamina.ts, tests/stamina.test.ts, artifacts/features/desktop-sprint-*.png) |
| 3 | Swimming in river and pond (player only), splash/ripple fx, stamina drain | done (Actor.step canSwim, waterSurface(); artifacts/features/desktop-swim-*.png) |
| 4 | Vehicles: motorbike + nouka (row boat on river) | done (parked: Rahim home, UP office, bazar, ghat; 2 traffic bikes; artifacts/features/desktop-bike.png, desktop-boat.png) |
| 5 | Map: Nijampur Union, Rahim's home in Ward 9, 11 villages with signs, 2 new hamlets (Laksmipur, Kendua), welcome gate, place-name banner, full map (N / tap minimap); Noyagaon -> Nijampur in all text; 8 voice clips regenerated with edge-tts | done (tests/map.test.ts; artifacts/features/desktop-map.png, -gate.png, -hamlet-laksmipur.png, -place-banner.png) |
| 6 | Chairman visit: ch 6 objective `c6_visit` in Nijampur (kolakuli with the elder, handshake with Karim Chacha, chocolate to 3 children) + free-roam greetings after winning (kids chocolate, elders kolakuli, men handshake, women salaam/wave); 8 new voiced lines | done (artifacts/features/desktop-visit-*.png) |
| 7 | 5D cinematic: lens rain beads + splash sheet pass (medium/high), dialogue dolly-in + handheld sway, smooth trauma shake, crane establishing shot on chapter cards, sliding letterbox, phone vibration on hits/thunder/greetings; Settings: Camera motion (Cinematic/Reduced, follows prefers-reduced-motion) and Vibration | done (artifacts/features/desktop-lens-*.png, desktop-crane.png) |
| 8 | Anti-slop premium UI pass: one SVG icon family (src/ui/icons.ts) replaces every emoji/glyph icon, eyebrow kickers removed from all modals (title + meta line instead), rainbow stripe kept only on the title, no hard offset shadows, focus-visible + active scale on all controls, reduced-motion CSS, palette selection colour; phone-landscape HUD rebuilt into non-overlapping zones (icon row top-centre, minimap under objective, smaller action cluster), 2-column pause menu on short screens; ward vote rows show village names | done (artifacts/features/{desktop,mobile}-{hud,pause,settings,title}.png; overlap check all false) |
| 9 | Mobile landscape PWA: manifest (fullscreen, landscape, maskable icon), icons rendered by scripts/make-icons.mjs, offline service worker (build plugin in vite.config.ts precaches all of dist incl. voices; ignoreVary fix for module scripts), fullscreen + landscape lock on the tap that starts the game, fullscreen button on touch, Install button on the title when the browser offers it, rotate-to-landscape hint on portrait phones | done (e2e/pwa.spec.ts: 2/2 pass incl. offline boot; artifacts/features/mobile-portrait-rotate.png) |
| 10 | Verify lungi/panjabi, Developers House FS FOISAL IQBAL, dotola matir bari still render; screenshots desktop + mobile. Fixed: the chapter-card establishing crane kept running after a scripted camera (cine/release/fly now cancel it); shots.mjs waits until the game is idle before the first spot | done (artifacts/graphics/after-f4-desktop-{closeup,dotola,devhouse,devsign,ghat,golden,rain,title}.png, after-f4-mobile-{closeup,dotola,devsign}.png) |
| 11 | Tests (unit + e2e), README, evidence, PR. Full e2e run found and fixed: character-wheel press moved slots off the pointer, voter-queue elders that stop outside the delivery radius, key presses dropped on slow frames, icon row showing under the letterbox. CI now also runs the PWA spec | done (unit 50/50; e2e 6/6 incl. MINIGAMES=1; feature shots desktop + phone; artifacts/final-evidence.md; PR https://github.com/Foisal590/kiro-first-5d-game/pull/2) |

## Notes / decisions
- "Ward 9 home": ward hubs 7 and 9 swapped so Rahim's homestead (SW) is Ward 9; his village is Nijampur. Flood relief route uses ward 9 instead of 7 so its length is unchanged.
- Village -> ward: Islampur 1, Dogachi 2, Hatbakoil 3, Amritapur 4, Durgapur 5, Boro Bakoil 6, Gosaipur 7, Jagdoil 8, Nijampur 9, Laksmipur 9 (hamlet), Kendua 3 (hamlet). Assumption, the user did not assign wards.

## Skills used per step
- Setup / UI direction: impeccable (craft-floor, polish), anti-slop-design, taste-skill, ui-ux-pro-max, no-ai-slop (copy).
- Steps 1-4 (animation, stamina, swimming, vehicles): game-feel (layered feedback, decay to rest), motion-director (timing, easing), threejs-gameplay-systems (input -> state -> feedback -> HUD order).
- Step 5 (map, villages, voices): edge-tts (8 clips), level-design thinking from threejs-gameplay-systems, threejs-game-ui-designer + impeccable craft-floor for the map overlay and place banner.
- HUD work: threejs-game-ui-designer.
- Step 8 (UI): impeccable craft-floor + polish (no eyebrows, no glyph icons, states, browser surfaces), anti-slop-design (banned matrix, 8-state buttons, 44px targets), ui-ux-pro-max priorities (touch targets, no overlap, reduced motion), taste-skill (no badges/eyebrows, plain words), threejs-game-ui-designer (HUD zones), no-ai-slop for the copy.
- Step 7 (5D cinematic): game-feel (trauma^2 smooth shake, juice returns to rest, reduce-shake option), motion-director (reduced-motion design first), shader work in the style of shader-programming.
- Step 10 (landmark check): impeccable polish (verify rendered output at shipped sizes, desktop 1280x720 and phone 844x390), threejs-game-ui-designer (HUD does not cover the subject on phone).
- Step 11 (tests, docs, PR): no-ai-slop for README and evidence copy, game-feel for the input buffering fix (never drop a press on a slow frame), ui-ux-pro-max touch/feedback rules for the wheel press state, anti-slop-design (README controls table uses words for icons, no emoji).
- Step 6 (chairman visit): game-feel (voice + subtitle + haptic + confetti layered on one beat), motion-director (side-on two-shot, pose ease-in), dialogue-writing kept original; edge-tts for the lines.

## Verification tooling
- `scripts/feature-shots.mjs --only sprint,swim --quality low --w 960 --h 540` drives real keys (uses `&speed=8` debug time scale). Start `npx vite preview --host 127.0.0.1 --port 4173 --strictPort &` in the same shell command (background processes do not survive between tool calls in this sandbox).
- Measured: sprint from full stamina lasts ~9 game s then winded; river entry switches to swim at depth 1.15 m, crawl y = surface - 0.32, treading y = surface - 1.38.

## Known issues
- (fixed in step 8) icon bar overlapped the meters panel; phone landscape controls covered the minimap and icon bar.

## Mobile smoothness (branch perf/mobile-smooth)

| Step | What | Status |
|---|---|---|
| 12 | Phone stutter fix: shaders and textures warmed up on the loading screen (no freeze the first time something comes into view); trees culled by distance and view cone; village batches split into 200 m cells so off-screen and out-of-shadow parts are skipped; people and vehicles have a shorter draw distance on Low/Medium and vehicles cast shadows only within 45 m; phones start on Medium at most (Low on weak or unknown GPUs) with a 1.25x pixel cap and coarser terrain; the adaptive scaler stops stepping up once a step up had to be undone (no repeated resize hitches); PCF shadows on Low; separate shadow-depth materials for instanced and skinned meshes; pooled pose objects (less garbage per frame) | done (`node scripts/perf-phone.mjs`: phone Low 4.6-4.8 -> 5.3-5.9 fps and 810-840k -> 270-376k triangles; phone Medium 1.0-1.3 -> 1.4-1.9 fps and 1.17-1.31M -> 0.50-0.62M triangles, SwiftShader; unit 51/51, e2e input, playthrough x2, PWA pass; feature shots on phone pass) |

Skills used: threejs-debug-profiler approach (measure draw calls, triangles, allocation profile before changing anything), game-feel (smooth frame pacing over effects on phones), no-ai-slop for the notes.
