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
| 8 | Anti-slop premium UI pass: SVG icon set instead of emoji/unicode glyphs, no eyebrow kickers, no rainbow stripe on every panel, no hard offset shadows, focus/active states | todo |
| 9 | Mobile landscape PWA: manifest, icons, service worker, rotate-to-landscape overlay, fullscreen + orientation lock | todo |
| 10 | Verify lungi/panjabi, Developers House FS FOISAL IQBAL, dotola matir bari still render; screenshots desktop + mobile | todo |
| 11 | Tests (unit + e2e), README, evidence, PR | todo |

## Notes / decisions
- "Ward 9 home": ward hubs 7 and 9 swapped so Rahim's homestead (SW) is Ward 9; his village is Nijampur. Flood relief route uses ward 9 instead of 7 so its length is unchanged.
- Village -> ward: Islampur 1, Dogachi 2, Hatbakoil 3, Amritapur 4, Durgapur 5, Boro Bakoil 6, Gosaipur 7, Jagdoil 8, Nijampur 9, Laksmipur 9 (hamlet), Kendua 3 (hamlet). Assumption, the user did not assign wards.

## Skills used per step
- Setup / UI direction: impeccable (craft-floor, polish), anti-slop-design, taste-skill, ui-ux-pro-max, no-ai-slop (copy).
- Steps 1-4 (animation, stamina, swimming, vehicles): game-feel (layered feedback, decay to rest), motion-director (timing, easing), threejs-gameplay-systems (input -> state -> feedback -> HUD order).
- Step 5 (map, villages, voices): edge-tts (8 clips), level-design thinking from threejs-gameplay-systems, threejs-game-ui-designer + impeccable craft-floor for the map overlay and place banner.
- HUD work: threejs-game-ui-designer.
- Step 7 (5D cinematic): game-feel (trauma^2 smooth shake, juice returns to rest, reduce-shake option), motion-director (reduced-motion design first), shader work in the style of shader-programming.
- Step 6 (chairman visit): game-feel (voice + subtitle + haptic + confetti layered on one beat), motion-director (side-on two-shot, pose ease-in), dialogue-writing kept original; edge-tts for the lines.

## Verification tooling
- `scripts/feature-shots.mjs --only sprint,swim --quality low --w 960 --h 540` drives real keys (uses `&speed=8` debug time scale). Start `npx vite preview --host 127.0.0.1 --port 4173 --strictPort &` in the same shell command (background processes do not survive between tool calls in this sandbox).
- Measured: sprint from full stamina lasts ~9 game s then winded; river entry switches to swim at depth 1.15 m, crawl y = surface - 0.32, treading y = surface - 1.38.

## Known issues to fix in the UI pass
- Right icon bar overlaps the bottom of the meters panel at 960x540.
