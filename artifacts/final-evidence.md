# Village GTA — verification evidence

All runs on branch `feat/graphics-upgrade`, Chromium headless with SwiftShader (software GL). Playwright specs use 960×540; feature shots use 1280×720 (desktop) and 844×390 touch at DPR 2 (phone landscape).

| Check | Command | Result |
|---|---|---|
| Typecheck | `npm run typecheck` | clean |
| Unit tests | `npm test` | 50/50 pass in 6 files: story to every ending, votes and recount, meters, content coverage, stamina model, pose blending, map (11 villages, Ward 9 home, hamlets inside their wards) |
| Production build | `npx vite build` | clean; game JS 508 kB + three 537 kB (gzip 190 + 137 kB) |
| Real keyboard input | `npx playwright test e2e/input.spec.ts` | pass: walk, sprint, talk with E, J/K/L attacks, F into a rickshaw and pedal, Tab wheel switch to Sumon |
| Full story, honest route | `npx playwright test e2e/playthrough.spec.ts -g honest` | pass in 3.9 min: all 7 chapters including the Ward 9 home visit, ending **soth**, votes 7077–1249, built road, bridge, tube-wells, school |
| Bribe route (ch 6–7) | `npx playwright test e2e/playthrough.spec.ts -g bribe` | pass: ending **takamara**, share card shown, free roam after |
| Mini-games with key input | `MINIGAMES=1 npx playwright test e2e/minigames.spec.ts` | pass in 4.5 min: live, speech, budget, ballot guard, voter queue, stealth, tea, race, fishing, football |
| PWA | `npx playwright test e2e/pwa.spec.ts` | 2/2 pass: manifest and icons, service worker, offline boot, rotate hint on a portrait phone |
| Features, desktop and phone | `node scripts/feature-shots.mjs --profile desktop` and `--profile mobile` | sprint drains stamina and ends winded; river switches to swimming at 1.15 m; bike reaches 16 m/s; nouka rows at 3.4 m/s; place banner, gate, hamlet and full map; all three visit greetings complete the objective; HUD overlap check all false; no console errors. Images in `artifacts/features/` |
| Landmarks | `node scripts/shots.mjs --prefix after-f4` | lungi and panjabi on Rahim and Sumon, dotola matir bari, Developers House with the "FS FOISAL IQBAL" wall and yard signs, on desktop high and phone medium. Images in `artifacts/graphics/after-f4-*` |

## Bugs found and fixed during verification

- The chapter-card crane shot kept running after a scripted camera took over. `cine()`, `release()` and fly mode now cancel it.
- Pressing a character-wheel slot replaced its centring transform with the press scale, so the slot moved out from under the pointer and the click was lost.
- Voter queue: followers stop 3–7 m behind the leader depending on actor id, so some elders could never get inside the 4 m delivery radius. Standing at the queue end with the elder close behind now counts.
- Key presses expired after 350 ms even if no frame had run yet, so on slow devices F, E or Tab could be dropped. A press now expires only after a full update has seen it.
- In cutscenes the phone icon row showed through the top letterbox bar. It now fades out under the letterbox.

Not measured: real-GPU frame rate on desktop or phones, a timed human playthrough, touch play on a physical device, installing the PWA on a real phone.
