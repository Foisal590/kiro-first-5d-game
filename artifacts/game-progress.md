# Village GTA — design + progress

Subtitle: Vote Churi — গ্রামের চেয়ারম্যান হওয়ার 5D গল্প (Gramer chairman howar 5D golpo). Final name per user request (earlier working titles: Chairman Saheb 5D, Vote Churi).

## Design brief
- Player promise: walk, run, drive and brawl your way from returning villager to Union Parishad chairman in a living 3D Bangladeshi village, then face the consequences of how you ran it.
- Target feeling: warm, funny, chaotic village politics. Satire, never cruelty. Non-graphic slapstick fights.
- Primary verb: move through the village (walk/run/drive). Secondary: talk, punch/push/lathi, paste posters, drive van/rickshaw, character switch, mini-games (speech, fishing, tea, football, budget).
- Every 5-30 s: travel toward a marker, talk to a villager, win a scuffle, collect/interact.
- Every 1-5 min: an objective completes, meters change, an educational note appears, the world state changes (posters, crowds, weather, built roads).
- Lose/learn/retry: knocked out in a fight -> wake up at the nearest safe spot with lower meters; caught by police -> thana and jamin (bail) choice; failed timed objectives retry instantly.
- Rewarded: honesty (sotota) and trust (astha). Risk: money (taka) temptations, fear (bhoy), police heat.
- Better player: keeps promises, avoids bribes, uses fewer fights, finishes side missions for astha.
- Next decision communication: objective banner, 3D beacon pillar, minimap marker, distance readout.
- Non-goals: real parties/persons, graphic violence, copyrighted audio.

## Core loop contract
Player travels and acts in the village to complete chapter objectives while rivals, police heat and temptation create risk; success raises astha/sotota, unlocks the next story beat and visibly changes the village; failure costs meters or time and retries immediately.

## Level plan
- Nijampur Union: 480 m x 480 m split into 9 wards (3x3) with 11 villages: Islampur 1, Dogachi 2, Hatbakoil 3 (+ hamlet Kendua), Amritapur 4, Durgapur 5, Boro Bakoil 6, Gosaipur 7, Jagdoil 8, Nijampur 9 (+ hamlet Laksmipur). River runs north-south on the east side with one bridge (bamboo -> concrete in Ch6).
- Landmarks: UP office (center-west), cha dokan (crossroads), hat-bazar (river bank), school + football field (NW, also vote centre and flood shelter), mosque (SW), pond (W), rickshaw stand, thana (SE), Boro Math rally ground (east bank), Kalu Bhai's house (east bank), Rahim's house (Ward 9, Nijampur village).
- Chapter pressure escalates: Ch1 tutorial scuffle (2), Ch2 poster defence (3), Ch3 bazar clash (6) + police chase, Ch4 rain procession ambush, Ch5 ballot guard waves, Ch6 timed flood relief, Ch7 stealth/boss brawl.

## Status
Graphics upgrade branch adds: weighted animation blends and new poses, sprint with stamina, swimming, motorbike and nouka, the 11-village map with signs, gate, banner and full map, the chairman's home visit in Ward 9 (kolakuli, handshake, chocolate), a cinematic camera and lens layer, an SVG-icon HUD pass with a phone-landscape layout, and an installable offline PWA. Step log: PROGRESS.md. Evidence: artifacts/final-evidence.md.

See README for the feature list. Tests: `npm test` (story walk-through of all 7 chapters, endings, votes, save, i18n coverage). E2E: `npm run test:e2e`.
