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
| 1 | FEAT-004 animation: wire animblend into humanoid (stride sync, state blend, attack curves, springs, lean), new poses (swim, row, ride, hug, handshake, give, winded) | todo |
| 2 | Sprint + stamina (Shift / touch run), winded state, stamina bar under minimap | todo |
| 3 | Swimming in river and pond (player only), splash/ripple fx, stamina drain | todo |
| 4 | Vehicles: motorbike (Honda) + nouka (row boat on river) | todo |
| 5 | Map: Nijampur Union, Rahim's home in Ward 9, 11 villages (Islampur, Dogachi, Hatbakoil, Nijampur, Amritapur, Durgapur, Boro Bakoil, Gosaipur, Jagdoil, Laksmipur, Kendua) with signs, hamlets and minimap labels; rename Noyagaon -> Nijampur in text + regenerate voices | todo |
| 6 | Chairman visit (ch 6 objective + free roam after winning): kolakuli (hug), handshake, chocolate to children | todo |
| 7 | 5D cinematic: dialogue dolly camera, animated letterbox, lens rain/splash pass, haptics, chapter establishing shot | todo |
| 8 | Anti-slop premium UI pass: SVG icon set instead of emoji/unicode glyphs, no eyebrow kickers, no rainbow stripe on every panel, no hard offset shadows, focus/active states | todo |
| 9 | Mobile landscape PWA: manifest, icons, service worker, rotate-to-landscape overlay, fullscreen + orientation lock | todo |
| 10 | Verify lungi/panjabi, Developers House FS FOISAL IQBAL, dotola matir bari still render; screenshots desktop + mobile | todo |
| 11 | Tests (unit + e2e), README, evidence, PR | todo |

## Notes / decisions
- "Ward 9 home": ward hubs 7 and 9 swapped so Rahim's homestead (SW) is Ward 9; his village is Nijampur.
