# UP Chairman: design direction

Design read: open-world satire game UI for Bangladeshi phone players, in a hand-painted election poster and rickshaw-signboard language, dial ENERGY 3 / RHYTHM 2 / MOTION 2.

## Identity

- **Source:** the paper election poster (ভোটের পোস্টার) pasted on village walls and the painted tin signboards of the bazar. The game is about an election, so its UI is the campaign material itself.
- **Motif (repeated everywhere):** ink-outlined panels with a hard, offset "misprint" shadow (no blur), like a cheaply printed poster whose colour plate slipped. Used on panels, buttons, the title and the HUD cards. This is the one gesture that makes a screen belong to this game.
- **Marka:** Rahim's election symbol is the tea cup from the existing app icon (চায়ের কাপ মার্কা). It appears on the title poster and the ballot.

## Palette (2 core + 1 accent + neutrals)

| Role | Colour | Why |
|---|---|---|
| Ink (neutral) | `#1B1511` | outline and text colour of printed posters; warm, not pure black |
| Paper (neutral) | `#F2E4C4` | aged poster paper; panel fill over the 3D world |
| Core: poster red | `#C3342B` | primary actions and the title, the colour of campaign posters |
| Core: paddy green | `#2E6B3C` | positive state, trust meter, secondary buttons; Bangladesh green fields |
| Accent: marigold | `#F2B134` | only for focus, selection, the GPS route and the mission marker |

HUD chips over the live 3D scene use ink at 78% opacity with paper text, because the world behind them changes from noon glare to night and the text must stay readable (WCAG AA).

## Typography

- **Galada** for poster headlines only (title, chapter cards, village banners): it is hand-lettered Bengali signboard script.
- **Hind Siliguri** Medium/Bold for all UI text: a clear Bengali + Latin pairing that reads at small sizes on phones.

## Motion (MOTION 2)

- Buttons press into their shadow (shadow offset shrinks, 90 ms) so a tap feels physical.
- Focus and selection get a marigold ring (keyboard and gamepad visible focus).
- Title: slow crane/dolly over the real village with the chairman in the foreground. No endless bouncing or pulsing UI.
- Cinematic letterbox slides in for dialogue; Reduced camera motion setting turns off sway and dolly.

## Layout rules

- Landscape phone first (1280x720 logical, expand aspect). Touch targets at least 88 px logical (44 dp).
- One focal point per screen: title poster on the menu, the objective on the HUD, the speaker line in dialogue.
- Safe-area padding on every edge for notched phones.
