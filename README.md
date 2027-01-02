# UP Chairman (ইউপি চেয়ারম্যান)

**নাচোলের ৪ নং নিজামপুর ইউনিয়নে চেয়ারম্যান হওয়ার গল্প** · an open-world 3D satire game for Android phones (Godot 4), with a web build.

Rahim comes home to **Islampur, Ward 9** of **No. 4 Nijampur Union Parishad, Nachole thana**, after twelve years in the city and runs for Union Parishad chairman with the tea cup symbol. Walk, sprint, swim the river, ride cycles, rickshaws, CNGs, the miking van, motorbikes, push carts, bullock carts and boats, brawl with Kalu Bhai's goons, dodge the police, visit all eleven villages and live with the consequences of the budget. Fictional story and characters; real place names used as the setting.

![Title](artifacts/godot/title.png)

| v2.1 | |
|---|---|
| ![Day in Islampur](artifacts/godot/v2.1/village.png) | ![Night at the ghat](artifacts/godot/v2.1/night.png) |
| ![Cycling with pedal and handlebar IK](artifacts/godot/v2.1/cycle.png) | ![Rickshaw](artifacts/godot/v2.1/rickshaw.png) |

| | |
|---|---|
| ![HUD on a phone](artifacts/godot/touch-hud.png) | ![Full map with GPS](artifacts/godot/map.png) |
| ![Dialogue](artifacts/godot/dialog.png) | ![Islampur](artifacts/godot/village.png) |

## Play in the browser

**https://foisal590.github.io/kiro-first-5d-game/**: the Godot web build, deployed from `main` by `.github/workflows/pages.yml`. Works in Chrome, Edge, Firefox and Safari with WebGL 2, on desktop and phones (hold the phone in landscape; touch controls appear on touch screens). First load is about 25 MB; later visits load from the browser cache.

## Download (Android)

**[UPChairman-v2.1.0.apk](https://github.com/Foisal590/kiro-first-5d-game/releases/download/v2.1.0/UPChairman-v2.1.0.apk)** from the [v2.1.0 release](https://github.com/Foisal590/kiro-first-5d-game/releases/tag/v2.1.0). Android 7.0 or newer, arm64 or armv7, OpenGL ES 3.0. Allow "install unknown apps" for your browser or file manager, then open the file.

## Run it

The game is the Godot 4.8 project in [`godot/`](godot/) (GDScript, GL Compatibility renderer).

```bash
godot --path godot                                   # play in the editor build
godot --headless --path godot --import               # import assets, report script errors
godot --headless --path godot -- --smoke             # play all 7 chapters headless (CI)
godot --headless --path godot --export-release Web ../build/web/index.html
godot --headless --path godot --export-release Android ../build/android/UPChairman.apk
```

- **Android:** preset in `godot/export_presets.cfg` (package `com.foisal590.upchairman`, landscape, immersive, arm64 + armv7, vibrate permission only, GLES 3). Needs the Godot 4.8 Android export templates, a JDK, an Android SDK with `platform-tools`, `build-tools;36.1.0` and `platforms;android-36`, and a keystore set in Editor Settings (`export/android/*`). A signed debug APK was built this way (69 MB, minSdk 24, targetSdk 36).
- **Web:** single-threaded build, so it runs on any static host without cross-origin isolation headers. PWA manifest and icons included.

## Controls

| Phone (landscape) | Keyboard | Action |
|---|---|---|
| left thumb anywhere on the left | W A S D | move (push further to run) |
| drag on the right | mouse | camera |
| দৌড় (hold) | Shift | sprint; stamina ring round the minimap, winded at zero |
| ঘুষি / ধাক্কা | J / K (or mouse buttons) | punch combo (jab, cross, hook) / push |
| লাফ | Space | jump |
| yellow action button | E | talk, kolakuli, handshake, chocolate, salam, lanterns, side missions |
| ওঠো / নামো | F | get on or off any vehicle; boats board from the bank |
| গ্যাস / ব্রেক (while driving) | W / S | accelerate / brake, then reverse when stopped |
| left thumb (while driving) | A / D | steer |
| হ্যান্ডব্রেক | Space | handbrake: the rear slides and the turn tightens |
| হর্ন | H | bell or horn |
| ক্যামেরা | C or V | cycle camera views: normal, far, close |
| tap the minimap | N | full map: pick a village or place, set the GPS route |
| icons by the minimap | Esc, M, Tab | pause, meme soundboard, switch character |

## What's in it

- **The union:** all 11 villages (Islampur, Dogachi, Hatbakoil, Nijampur, Amritapur, Durgapur, Boro Bakoil, Gosaipur, Jagdoil, Laksmipur, Kendua) with signboards and the Islampur welcome gate, the Union Parishad office, school and polling centre with its field, mosque, Nachole thana, Hashem Mama's tea stall, the hat, rickshaw stand, rally stage, Kalu Bhai's villa, Rahim's homestead, the Developers House (FS FOISAL IQBAL), the banyan, the ghat, a bamboo bridge that becomes concrete, tin, mud, bamboo, brick and two-storey mud houses (dotola matir bari), groves, paddy and grass.
- **Living world:** day-night cycle, rain and lightning, six seasons recolouring the paddy, monsoon mud roads with puddles that slow you down, make you slip when you sprint into turns and can trap rickshaws and cycles, a chapter 6 flood.
- **Village visits in every village:** an elder to embrace (kolakuli), a farmer to shake hands with and children to give chocolate to, each a short cinematic with a Bangla voice line; finishing a village raises trust and that ward's vote.
- **Vehicles:** cycle, rickshaw (with rickshaw-art hood), CNG, miking van, motorbike, nouka, thela gari, gorur gari, AI traffic you can flag down.
- **Story:** the seven chapters and 63 objectives of the web version (campaign, brawl, rally, election day with recount, chairman budget, flood relief, ACC investigation) and three endings. Side missions (tea stall, fishing, football, rickshaw race, ten levels each), 27 story lanterns, educational notes.
- **Map and GPS:** rotating radar with roads and the route, full map with pan and zoom, select any village or place, route along the road graph with distance, destination beacon, mission markers and a GPS arrow.
- **Characters:** realistic skinned humans generated from MakeHuman CC0 anatomy with a 53-bone rig including fingers, lungi, panjabi, genji, salwar kameez, sari with ghomta, police uniform, tupi, beards and mustaches; animation is computed in code (gait, running, sprinting, swimming, riding, fighting, greetings).

**v2.3:** the map is 1560 x 1560 m with 38 villages, a bazar and a pond beside every village, brick, mud and pitch roads with nothing built on them, two more river bridges, and long village rounds that make each chapter take one to two hours (bazar visits, door-to-door canvassing, posters, invitations, voter slips, complaints, witnesses). Getting on and off vehicles is animated.

**v2.2:** characters wear real MakeHuman CC0 skin textures with fitted hair, eyebrows, eyelashes and eyes, baked ambient occlusion and woven cloth with shader-drawn lungi checks. All nine vehicles are detailed models (36-spoke cycle wheels, painted rickshaw panels and hood, caged CNG, miking pickup with horn speakers, 100cc bike, boat with bamboo shelter, iron-tyred bullock cart) plus the new tomtom horse cart. Skinned deshi zebu bullocks pull the gorur gari and a horse pulls the tomtom, walking at the cart's speed; cattle, goats and tethered horses graze around the villages. Driving is GTA style (gas, brake then reverse, handbrake slide, camera views). The map is now 1040 x 1040 m with 13 neighbouring villages around the union (Nachole Bazar and others), denser villages, more traffic and people.

**v2.1:** world detail textures (brick, corrugated tin, mud, thatch, wood, leaves, bark) through one texture-array shader, brighter days and moonlit nights with a lantern light around the player, sun shadows for people and vehicles on Medium, lighter skin shading so faces never go black, fuller trees and grass, window and door frames. Riders now use IK: feet follow pedals that turn at a real cadence, hands hold the handlebar that steers, wheels spin, cycles and motorbikes lean into turns, the boat's oar strokes and push carts are pushed at walking pace. After you pick a dialogue answer your character says it aloud (20 choices and 12 live-stream answers are voiced).

## Audio

- 193 Bangla voice lines generated with Microsoft Edge neural TTS (`scripts/godot/gen-audio.py`), each with a per-line emotion (rate, pitch, volume), then ffmpeg caps pauses inside a line, normalises loudness and adds a loudspeaker EQ to miking lines. QA numbers for every clip are in `godot/assets/voices/qa.json` and a sample table is in `PROGRESS.md`.
- The election song `godot/assets/audio/music/campaign_song.mp3` (supplied by the repository owner, who states they have permission to use it) plays in a loop while you ride a land vehicle (cycle, rickshaw, CNG, van, motorbike, thela, gorur gari) and stops when you get off. It plays 9 dB down because the file is mastered much louder than the game music. If the file is removed, the original generated jingle (`campaign.ogg`) takes its place. During the campaign the miking van also calls out in the background.
- Procedural SFX and music loops are synthesised offline, so phones only play samples.

## Performance (phones)

GL Compatibility renderer on every platform; static world merged into one mesh per 104 m cell with near and far versions switched by visibility ranges; grass and paddy as two MultiMeshes around the camera; no physics engine for movement (baked ground height plus a 2D obstacle grid); NPC and traffic pools with distance-based animation rates and decimated villager meshes; blob shadows, with real shadows and MSAA only on High; an auto mode that lowers the render scale and crowd size when frame rate drops. Frame rates have only been seen in software WebGL here, not on a real phone.

## Project layout

| Path | What |
|---|---|
| `godot/scripts/autoload/` | content and terrain (`db.gd`), state, save and election maths (`game_state.gd`), audio |
| `godot/scripts/world/` | world builder, landmarks, archetype meshes, sky, ground cover, obstacles |
| `godot/scripts/actors/` | humanoid rig animation, player, NPCs, vehicles, population |
| `godot/scripts/game/` | main hub and story API, director, camera, controls, road graph |
| `godot/scripts/ui/`, `godot/scripts/minigames/` | theme, HUD, touch controls, map, menus, dialogue; mini-games |
| `godot/data/` | story, cast, notes, map (JSON) and baked terrain grids |
| `scripts/godot/` | content export, terrain bake, character and audio generators, screenshot tool |
| `godot/DESIGN.md` | UI direction (election poster language) |

## Credits and licences

Fonts: Hind Siliguri and Galada (SIL OFL, licence files next to the fonts). Vehicle election song: supplied by the repository owner, not covered by the generated-asset note below. Human base mesh, targets, rig and weights: MakeHuman / MPFB2 system data (CC0). Skin, hair, eyebrow, eyelash and eye textures and proxies: MakeHuman system assets (CC0). Animals and vehicles are generated by `scripts/godot/make-animals.py` and `make-vehicles.py`. Voices: Microsoft Edge neural TTS from original lines. Everything else is generated by the scripts in this repository.

---

# Legacy web prototype (Three.js)

The first version of the game was a Vite + TypeScript + Three.js web app, kept in `src/` for reference. It uses the old layout (Nijampur as Ward 9). The section below describes it.


**ভোট চুরি — গ্রামের চেয়ারম্যান হওয়ার 5D গল্প** · *Vote Churi — Gramer chairman howar 5D golpo*

A third-person, open-world 3D satire set in a fictional Bangladeshi village, Nijampur Union. You walk, sprint, swim the river, ride rickshaws, CNGs and motorbikes, row a nouka, brawl with lathis, dodge the police, give speeches in the rain and try to become Union Parishad chairman. Then the Anti-Corruption Commission arrives and you answer for how you ran it.

Built with Vite, TypeScript and Three.js. Every model, texture and sound effect is procedural; the Bangla voices were generated at build time with edge-tts from original lines written for this game. Fictional village, fictional people, no real parties or politicians.

![Title screen](artifacts/screenshots/title.png)

| | |
|---|---|
| ![Hat-bazar](artifacts/screenshots/obj-c3_bazar.png) | ![Rain procession](artifacts/screenshots/obj-c4_michil1.png) |
| ![Flood relief](artifacts/screenshots/obj-c6_relief.png) | ![Ending share card](artifacts/screenshots/bribe-ending.png) |

## Play

```bash
npm install
npm run dev          # http://127.0.0.1:5173
npm run build        # typecheck + production build into dist/
npm run preview      # serve dist/ at http://127.0.0.1:4173
```

Bangla is the default language. Switch to English on the title screen or in Settings.

### Install on a phone

The production build is a PWA. Open it in Chrome or Edge on Android and use **Install** on the title screen (or the browser's *Add to Home screen*). It starts fullscreen in landscape and works offline after the first load, voices included. On a portrait phone the game asks you to rotate. iOS Safari can add it to the home screen too, but it does not allow the landscape lock.

### Controls

| Desktop | Mobile | Action |
|---|---|---|
| W A S D | left joystick | walk (push the stick fully to run) |
| Shift (hold) | Run button | sprint; drains the stamina ring next to the minimap, and you get winded at zero |
| Mouse (click to lock) | drag on the right side | camera |
| J / left click | Punch | punch (also kicks the football) |
| K / right click | Push | push |
| L | Lathi | lathi swing |
| E | Act | talk, interact, read lanterns, start side missions; as chairman, greet villagers (kolakuli, handshake, chocolate for children) |
| F | Ride | get on / off a cycle, rickshaw, CNG, van, motorbike or nouka (boats board from the bank) |
| N | tap the minimap | full map of Nijampur Union with all 11 villages |
| H | | bell / horn |
| Space | Jump | jump |
| C | Crouch | crouch (stealth) |
| Tab | switch icon | GTA-style character switch |
| M | speaker icon | meme soundboard |
| Esc / P | pause icon | pause menu (save, chapter select, settings, controls) |
| | fullscreen icon | fullscreen and landscape lock |
| 1 2 3 | tap | pick a dialogue answer |

## What's in the game

**Nijampur Union.** Nine wards and eleven villages: Islampur (ward 1), Dogachi (2), Hatbakoil (3) with the hamlet Kendua, Amritapur (4), Durgapur (5), Boro Bakoil (6), Gosaipur (7), Jagdoil (8) and Nijampur (9) with the hamlet Laksmipur. Rahim's homestead is in Ward 9, Nijampur village. Every village has a road sign, Nijampur has a welcome gate, a banner names the village and ward as you enter, and the full map (N) shows them all. The ward-to-village assignment is a design choice for the game.

**The village.** About 500 m × 500 m with nine wards, a meandering river and one bridge, the hat-bazar, Hashem Mama's tea stall, the primary school (also the polling centre and flood shelter) with its football field, the Union Parishad office, a mosque, a pond, the rickshaw stand, the thana, the Boro Math rally ground, Kalu Bhai's pink villa, Rahim's homestead and paddy fields with bunds. Houses come in tin, painted tin, mud, bamboo, brick and two-storey *dotola matir bari* versions. There are haystacks, tube-wells, coconut, betel-nut, banana, mango and bamboo groves, electric poles with sagging wires, bunting, boats on the river and 27 hurricane lanterns that each tell a village story. An easter egg, **Developers House — FS FOISAL IQBAL**, sits in Ward 9 east of Rahim's homestead, with a wall sign and a yard sign; you can walk inside.

**Living world.** A day-night cycle (one game hour per real minute) with golden-hour grading, stars and moon, fog, rain with lightning and thunder, six seasons that recolour the paddy (golden *hemonto*, mustard-yellow winter, lush monsoon) and a flood that rises over the fields in chapter 6. In *borsha* the dirt roads turn to *kada*: they darken, puddles appear, everyone slows down, running and turning sharply can make you slip, rickshaws and cycles get stuck (mash forward to break free) and mud splashes off feet and wheels.

**Traffic and vehicles.** Villagers ride bicycles, rickshaws (with rickshaw art), green CNG auto-rickshaws, *thela gari* push carts and *gorur gari* bullock carts along the roads. You can ride a cycle, rickshaw, CNG, the miking van or a motorbike (parked at Rahim's house, the UP office and the bazar), and row a nouka on the river (at the ghat and further along the river). Flag down a moving rickshaw or CNG and its driver hops off.

**Swimming.** Wade into the river or the flood and Rahim swims once the water is 1.15 m deep: breaststroke treading when still, front crawl when moving, faster with Shift at the cost of stamina.

**Characters.** Rahim (you, in lungi, panjabi and gamchha), Sumon (supporter leader and the strongest fighter, lungi folded for a fight), Mitu (sister, Facebook live), Kalu Bhai (rival, sunglasses and gold chain), OC Saheb (police) and Murobbi Chacha (the elder). All six become switchable through the story with a GTA-style sky-camera transition. Villagers wear lungi, panjabi, sari and salwar kameez; skirts and lungis are skinned to the legs so they swing when walking and fighting.

**Animation.** Characters blend idle, walk and run by speed with spring-damped weights, and have poses for sprinting, being winded, swimming, rowing, riding, kolakuli (the hug), handshakes and giving or receiving a gift.

**Fighting.** Punch, push and lathi with wind-up telegraphs, hitstop, camera shake and impact stars. Supporters fight on both sides in the bazar clash. Hitting innocent villagers raises police heat; at two stars the police chase you, and getting caught means the thana and a bail choice. Knock-outs are slapstick and non-graphic.

### Story: seven chapters

1. **গ্রামে ফেরা · Return to the Village.** Arrive at the ghat, meet Sumon and Murobbi Chacha, Mitu's first Facebook live, Kalu's goons at the bamboo bridge, file your nomination, ride a rickshaw home.
2. **প্রচার · The Campaign.** Hang posters in all nine wards, drive the loudspeaker van, tea-stall adda where villagers ask for promises (each one is remembered), door-to-door visits, a night fight with poster-rippers.
3. **প্রথম মারামারি · The First Brawl.** Market-day clash at the hat-bazar, police chase, thana bail (legal way or "speed money"), salish under the banyan, and a playable interlude as Kalu Bhai hatching a Facebook rumour.
4. **বড় সভা · The Big Rally.** As Mitu, find and fact-check the rumour spreaders and go live with the truth; lead a procession in pouring rain, clear an ambush on the bridge, then give a speech (pick lines, hit the timing bar, avoid gaffes).
5. **ভোটের দিন · Election Day.** Help elderly voters into the queue and push out line-cutters, guard the ballot box as OC Saheb, watch the ward-by-ward count (a recount happens if Kalu stuffed ballots), drive the victory march.
6. **চেয়ারম্যান · Chairman.** Take the oath, split a one-crore budget, the contractor's envelope (take it, refuse, or record and report), flood relief against the clock, rescue Murobbi's goat, inaugurate projects, then go home to Nijampur in Ward 9: kolakuli with a village elder, a handshake with a farmer and chocolate for the children, each a short cinematic with voice lines. Funded projects change the village: the bamboo bridge becomes concrete, roads get paved (or potholed if you went cheap), new green tube-wells, a new school roof. Villagers then check your promises.
7. **শেষ বিচার · The Final Judgment.** The ACC investigation. Confess and return the money, or sneak into the UP office at night past a torch-carrying investigator. Final ambush by Kalu Bhai. Three endings: **সৎ চেয়ারম্যান** (Honest), **টাকা মারা চেয়ারম্যান** (Money-grabbing) or **জেল** (Jail), each with a downloadable / shareable ending card.

After the ending you keep free-roaming; any unlocked chapter can be replayed from the pause menu.

**Side missions** (blue markers, from chapter 2, ten levels each): brewing tea at the stall, rickshaw races on three tracks, fishing in the pond, and football against the ward 9 kids. **Collectibles:** 27 village stories in hurricane lanterns.

**Meters:** আস্থা (trust), সততা (honesty), টাকা (money), ভয় (fear), plus police heat. They feed the vote count and the ending.

**Educational notes** pop up after key events: Union Parishad structure, nominations, poster rules, arsenic and tube-wells, 999, bail, village courts, checking rumours, the secret ballot, open budgets, the ACC hotline 106, flood safety and more. They are general; rules change, so the notes point players to official sources.

### Long-form play

The story has 63 objectives across seven chapters (some branch on your choices), many of them trips across the village on foot or by rickshaw. The 40 side-mission levels, 27 lanterns, nine wards to cover by rickshaw, chapter replays and three endings are there for players who want to stay much longer. The "24 hours" figure in the original brief is a content-design target; nobody has timed a full 100% run yet.

**v2.1:** world detail textures (brick, corrugated tin, mud, thatch, wood, leaves, bark) through one texture-array shader, brighter days and moonlit nights with a lantern light around the player, sun shadows for people and vehicles on Medium, lighter skin shading so faces never go black, fuller trees and grass, window and door frames. Riders now use IK: feet follow pedals that turn at a real cadence, hands hold the handlebar that steers, wheels spin, cycles and motorbikes lean into turns, the boat's oar strokes and push carts are pushed at walking pace. After you pick a dialogue answer your character says it aloud (20 choices and 12 live-stream answers are voiced).

## Audio

- **Voices:** 178 clips in `public/voices/` (story dialogue, miking, election chant, speeches, villager reactions, crowd chants and meme lines such as *আসসালামু আলাইকুম*, *রাগ করলা?* and *আজ প্রথমবার মাফ কইরা দিলাম*). All are original lines voiced with Microsoft Edge neural TTS (`bn-BD-PradeepNeural`, `bn-BD-NabanitaNeural`, `bn-IN-BashkarNeural`, `bn-IN-TanishaaNeural`) with per-character pitch and rate. No movie or copyrighted audio.
- `npm run voices` regenerates changed lines (it hashes text and voice settings). It looks for `edge-tts`, `uvx edge-tts` or `python3 -m edge_tts`. `npm run build` runs it with `--optional`, so builds without edge-tts still work using the committed clips.
- **WebAudio:** wind, rain, river, crickets, birds and bazar murmur; procedural dhol, harmonium and flute music for exploring, tension, miking and the election song; synthesized punches, lathi cracks, bells, horns, sirens, whistles, mud squelch and splashes.
- In English mode the subtitles switch to English and the voices stay Bangla.

## Graphics and performance

- 5D cinematic layer: rain beads and splashes on the camera lens (medium and high presets), slow dolly-in and handheld sway in dialogue, crane establishing shots on chapter cards, a sliding letterbox and phone vibration on hits, thunder and greetings. Settings → Camera motion switches to Reduced (it follows `prefers-reduced-motion` by default), and Vibration can be turned off.

- ACES tone mapping, sun/moon shadow map that follows the player, hemisphere fill, custom sky shader with clouds and stars, fog, colour grade with vignette and grain, bloom on the high preset.
- Static village geometry is merged per material (a few dozen draw calls for every building in the village); trees, paddy and rain are instanced; every character is a single skinned mesh; vehicles merge their static parts. Measured with SwiftShader at 960×540: roughly 150–550 draw calls including the shadow pass, about 0.4–0.8 M triangles.
- Quality presets low / medium / high, with **auto** mode that lowers the pixel ratio first and then the preset when frame rate drops below 46 fps, and raises it again above 58 fps. If a step up has to be undone soon after, it stops stepping up so the game does not keep resizing. Phones start on Medium at most (Low on weak or unknown GPUs), with the pixel ratio capped at 1.25x on Medium and a coarser terrain mesh.
- Smooth-frame work: every shader and texture is prepared on the loading screen, so nothing freezes the first time it comes into view. Trees outside the view or past the draw distance are skipped, the village geometry is split into 200 m cells so off-screen parts are culled, people and vehicles have a shorter draw distance on Low and Medium, and vehicles only cast shadows near the camera. `node scripts/perf-phone.mjs` measures frame times and triangles in a phone-sized window.
- Real-GPU frame rates have not been measured in this environment (tests run on software GL at 3–9 fps). The 60 fps target relies on the adaptive scaler.

## Saving

Progress auto-saves to `localStorage` every 30 seconds and after every objective. Settings are saved separately.

## Tests

```bash
npm run typecheck
npm test                      # vitest: all 7 chapters to each ending, vote/recount, meters, content coverage
npx playwright install chromium
npm run test:e2e              # browser tests against `npm run build` output
```

- `e2e/input.spec.ts` drives real keyboard input: walking, running, talking, attacks, riding a rickshaw and the character switch wheel.
- `e2e/playthrough.spec.ts` plays all seven chapters in the browser to the Honest ending, and chapters 6–7 on the bribe route to the Money-grabbing ending. Objectives complete through the director's normal completion path; dialogues, choices, notes, vote counts and the ending card are advanced with key presses and clicks.
- `e2e/pwa.spec.ts` checks the manifest, icons and service worker, boots the game offline, and checks the rotate hint on a portrait phone.
- `e2e/minigames.spec.ts` plays the Facebook live, speech, budget, ballot guard, voter queue, stealth and the four side missions with key input. It is slow on software GL, so it only runs with `MINIGAMES=1`.

`node scripts/feature-shots.mjs --profile desktop|mobile` captures sprint, swim, bike, boat, villages, the chairman visit, the lens and the HUD into `artifacts/features/`, and `node scripts/shots.mjs` captures the landmarks into `artifacts/graphics/` (both need `npx vite preview` running).

Add `?debug` to the URL for an FPS / draw-call readout and the `window.__game` test hooks; `?quality=low|medium|high` forces a preset.

## Deploy

`.github/workflows/pages.yml` builds and publishes `dist/` to GitHub Pages on every push to `main`. In the repository settings, set **Pages → Source** to **GitHub Actions** once. The Vite `base` is `./`, so the build also works from any sub-path or static host. `.github/workflows/ci.yml` runs typecheck, unit tests, the build and the faster browser tests on pull requests.

## Project layout

```
src/core      input (keyboard, mouse, touch), i18n, seeded RNG, save
src/data      story chapters, notes, cast/voices, map, brand
src/game      director (story runtime), state, game loop, NPCs and traffic, camera, particles, mini-games
src/entities  skinned humanoids with procedural animation, actor controller, vehicles
src/world     terrain, water, sky and weather, buildings, nature, collision, textures
src/ui        HUD, dialogue, menus, portraits, SVG icons, PWA helpers, styles
public        voices, PWA manifest, icons and service worker
scripts       gen-voices.mjs (edge-tts), probe/walk/perf dev tools
tests, e2e    vitest and Playwright
```

## Credits

Code, story and design for this project. Font: Hind Siliguri (SIL OFL) via Fontsource. Voices: Microsoft Edge neural TTS. Libraries: Three.js, Vite, TypeScript, Vitest, Playwright. The name is a parody title; no Rockstar Games assets, audio or code are used.
