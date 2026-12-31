# Village GTA — verification evidence

All runs on this branch, Chromium headless with SwiftShader (software GL), 960×540 unless noted.

| Check | Command | Result |
|---|---|---|
| Typecheck | `npm run typecheck` | clean |
| Unit tests | `npm test` | 9/9 pass: chapters 1–7 to Honest, Taka Mara and Jail logic, returned-bribe path, recount, meters, content coverage (every note, every voiced line has bn + en + a cast voice) |
| Production build | `npm run build` | clean; JS 351 kB + three 535 kB (gzip 120 + 137 kB) |
| Real keyboard input | `npx playwright test e2e/input.spec.ts` | pass: walk, run, talk with E, J/K/L attacks, F into a rickshaw and pedal, Tab wheel switch to Sumon |
| Full story, honest route | `npx playwright test e2e/playthrough.spec.ts -g honest` | pass in 17.5 min: all 7 chapters, ending **soth**, votes 7077–1249, built road, bridge, tube-wells, school |
| Bribe route (ch 6–7) | `npx playwright test e2e/playthrough.spec.ts -g bribe` | pass: took bribe, hid files, ending **takamara**, share card shown, free roam after |
| Mini-games with key input | `MINIGAMES=1 npx playwright test e2e/minigames.spec.ts` | live, speech, budget and ballot guard passed; the run was stopped during the voter-queue step after a harness fix and was not re-run to completion |
| Renderer budget | `node scripts/perf.mjs` | 148–310 draw calls at landmarks after merging vehicles, lanterns, posters, tube-wells and bridges (was ~940) |

Not measured: real-GPU frame rate on desktop or phones, a timed human playthrough, mobile touch play on a device.
Screenshots: `artifacts/screenshots/`.
