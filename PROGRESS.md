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
