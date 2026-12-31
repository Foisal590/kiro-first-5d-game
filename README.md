# Village GTA

**ভোট চুরি — গ্রামের চেয়ারম্যান হওয়ার 5D গল্প** · *Vote Churi — Gramer chairman howar 5D golpo*

A third-person, open-world 3D satire set in a fictional Bangladeshi village, Nijampur Union. You walk, run, ride rickshaws and CNGs, brawl with lathis, dodge the police, give speeches in the rain and try to become Union Parishad chairman. Then the Anti-Corruption Commission arrives and you answer for how you ran it.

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

### Controls

| Desktop | Mobile | Action |
|---|---|---|
| W A S D | left joystick | walk (push the stick fully to run) |
| Shift | Run button | run |
| Mouse (click to lock) | drag on the right side | camera |
| J / left click | Punch | punch (also kicks the football) |
| K / right click | Push | push |
| L | Lathi | lathi swing |
| E | Act | talk, interact, read lanterns, start side missions |
| F | Ride | get on / off a cycle, rickshaw, CNG or van |
| H | | bell / horn |
| Space | Jump | jump |
| C | Crouch | crouch (stealth) |
| Tab | ⇄ | GTA-style character switch |
| M | 📢 | meme soundboard |
| Esc / P | ⏸ | pause menu (save, chapter select, settings, controls) |
| 1 2 3 | tap | pick a dialogue answer |

## What's in the game

**The village.** About 500 m × 500 m with nine wards, a meandering river and one bridge, the hat-bazar, Hashem Mama's tea stall, the primary school (also the polling centre and flood shelter) with its football field, the Union Parishad office, a mosque, a pond, the rickshaw stand, the thana, the Boro Math rally ground, Kalu Bhai's pink villa, Rahim's homestead and paddy fields with bunds. Houses come in tin, painted tin, mud, bamboo, brick and two-storey *dotola matir bari* versions. There are haystacks, tube-wells, coconut, betel-nut, banana, mango and bamboo groves, electric poles with sagging wires, bunting, boats on the river and 27 hurricane lanterns that each tell a village story. An easter egg, **Developers House — FS FOISAL IQBAL**, sits near ward 7 and you can walk inside.

**Living world.** A day-night cycle (one game hour per real minute) with golden-hour grading, stars and moon, fog, rain with lightning and thunder, six seasons that recolour the paddy (golden *hemonto*, mustard-yellow winter, lush monsoon) and a flood that rises over the fields in chapter 6. In *borsha* the dirt roads turn to *kada*: they darken, puddles appear, everyone slows down, running and turning sharply can make you slip, rickshaws and cycles get stuck (mash forward to break free) and mud splashes off feet and wheels.

**Traffic and vehicles.** Villagers ride bicycles, rickshaws (with rickshaw art), green CNG auto-rickshaws, *thela gari* push carts and *gorur gari* bullock carts along the roads. You can ride a cycle, rickshaw, CNG or the miking van; flag down a moving rickshaw or CNG and its driver hops off.

**Characters.** Rahim (you, in lungi, panjabi and gamchha), Sumon (supporter leader and the strongest fighter, lungi folded for a fight), Mitu (sister, Facebook live), Kalu Bhai (rival, sunglasses and gold chain), OC Saheb (police) and Murobbi Chacha (the elder). All six become switchable through the story with a GTA-style sky-camera transition. Villagers wear lungi, panjabi, sari and salwar kameez; skirts and lungis are skinned to the legs so they swing when walking and fighting.

**Fighting.** Punch, push and lathi with wind-up telegraphs, hitstop, camera shake and impact stars. Supporters fight on both sides in the bazar clash. Hitting innocent villagers raises police heat; at two stars the police chase you, and getting caught means the thana and a bail choice. Knock-outs are slapstick and non-graphic.

### Story: seven chapters

1. **গ্রামে ফেরা · Return to the Village.** Arrive at the ghat, meet Sumon and Murobbi Chacha, Mitu's first Facebook live, Kalu's goons at the bamboo bridge, file your nomination, ride a rickshaw home.
2. **প্রচার · The Campaign.** Hang posters in all nine wards, drive the loudspeaker van, tea-stall adda where villagers ask for promises (each one is remembered), door-to-door visits, a night fight with poster-rippers.
3. **প্রথম মারামারি · The First Brawl.** Market-day clash at the hat-bazar, police chase, thana bail (legal way or "speed money"), salish under the banyan, and a playable interlude as Kalu Bhai hatching a Facebook rumour.
4. **বড় সভা · The Big Rally.** As Mitu, find and fact-check the rumour spreaders and go live with the truth; lead a procession in pouring rain, clear an ambush on the bridge, then give a speech (pick lines, hit the timing bar, avoid gaffes).
5. **ভোটের দিন · Election Day.** Help elderly voters into the queue and push out line-cutters, guard the ballot box as OC Saheb, watch the ward-by-ward count (a recount happens if Kalu stuffed ballots), drive the victory march.
6. **চেয়ারম্যান · Chairman.** Take the oath, split a one-crore budget, the contractor's envelope (take it, refuse, or record and report), flood relief against the clock, rescue Murobbi's goat, inaugurate projects. Funded projects change the village: the bamboo bridge becomes concrete, roads get paved (or potholed if you went cheap), new green tube-wells, a new school roof. Villagers then check your promises.
7. **শেষ বিচার · The Final Judgment.** The ACC investigation. Confess and return the money, or sneak into the UP office at night past a torch-carrying investigator. Final ambush by Kalu Bhai. Three endings: **সৎ চেয়ারম্যান** (Honest), **টাকা মারা চেয়ারম্যান** (Money-grabbing) or **জেল** (Jail), each with a downloadable / shareable ending card.

After the ending you keep free-roaming; any unlocked chapter can be replayed from the pause menu.

**Side missions** (blue markers, from chapter 2, ten levels each): brewing tea at the stall, rickshaw races on three tracks, fishing in the pond, and football against the ward 9 kids. **Collectibles:** 27 village stories in hurricane lanterns.

**Meters:** আস্থা (trust), সততা (honesty), টাকা (money), ভয় (fear), plus police heat. They feed the vote count and the ending.

**Educational notes** pop up after key events: Union Parishad structure, nominations, poster rules, arsenic and tube-wells, 999, bail, village courts, checking rumours, the secret ballot, open budgets, the ACC hotline 106, flood safety and more. They are general; rules change, so the notes point players to official sources.

### Long-form play

The story has 62 objectives across seven chapters (some branch on your choices), many of them trips across the village on foot or by rickshaw. The 40 side-mission levels, 27 lanterns, nine wards to cover by rickshaw, chapter replays and three endings are there for players who want to stay much longer. The "24 hours" figure in the original brief is a content-design target; nobody has timed a full 100% run yet.

## Audio

- **Voices:** 170 clips in `public/voices/` (story dialogue, miking, election chant, speeches, villager reactions, crowd chants and meme lines such as *আসসালামু আলাইকুম*, *রাগ করলা?* and *আজ প্রথমবার মাফ কইরা দিলাম*). All are original lines voiced with Microsoft Edge neural TTS (`bn-BD-PradeepNeural`, `bn-BD-NabanitaNeural`, `bn-IN-BashkarNeural`, `bn-IN-TanishaaNeural`) with per-character pitch and rate. No movie or copyrighted audio.
- `npm run voices` regenerates changed lines (it hashes text and voice settings). It looks for `edge-tts`, `uvx edge-tts` or `python3 -m edge_tts`. `npm run build` runs it with `--optional`, so builds without edge-tts still work using the committed clips.
- **WebAudio:** wind, rain, river, crickets, birds and bazar murmur; procedural dhol, harmonium and flute music for exploring, tension, miking and the election song; synthesized punches, lathi cracks, bells, horns, sirens, whistles, mud squelch and splashes.
- In English mode the subtitles switch to English and the voices stay Bangla.

## Graphics and performance

- ACES tone mapping, sun/moon shadow map that follows the player, hemisphere fill, custom sky shader with clouds and stars, fog, colour grade with vignette and grain, bloom on the high preset.
- Static village geometry is merged per material (a few dozen draw calls for every building in the village); trees, paddy and rain are instanced; every character is a single skinned mesh; vehicles merge their static parts. Measured with SwiftShader at 960×540: roughly 150–550 draw calls including the shadow pass, about 0.4–0.8 M triangles.
- Quality presets low / medium / high, with **auto** mode that lowers the pixel ratio first and then the preset when frame rate drops below 48 fps, and raises it again above 58 fps. Mobile starts on low.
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
- `e2e/minigames.spec.ts` plays the Facebook live, speech, budget, ballot guard, voter queue, stealth and the four side missions with key input. It is slow on software GL, so it only runs with `MINIGAMES=1`.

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
src/ui        HUD, dialogue, menus, portraits, styles
scripts       gen-voices.mjs (edge-tts), probe/walk/perf dev tools
tests, e2e    vitest and Playwright
```

## Credits

Code, story and design for this project. Font: Hind Siliguri (SIL OFL) via Fontsource. Voices: Microsoft Edge neural TTS. Libraries: Three.js, Vite, TypeScript, Vitest, Playwright. The name is a parody title; no Rockstar Games assets, audio or code are used.
