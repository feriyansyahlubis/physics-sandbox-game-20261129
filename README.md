# TUMBLEWORKS — a physics sandbox

[![make.fun](https://make.fun/badge/best-physics-sandbox-game-20261129-0300.svg)](https://make.fun)
[![Rank](https://make.fun/badge/best-physics-sandbox-game-20261129-0300/feriyansyahlubis/physics-sandbox-game-20261129/rank.svg)](https://make.fun)
[![Reward](https://make.fun/badge/best-physics-sandbox-game-20261129-0300/feriyansyahlubis/physics-sandbox-game-20261129/reward.svg)](https://make.fun)

**TUMBLEWORKS** is a 2D physics sandbox you play in the browser: build towers,
bridges and ridiculous machines out of planks, steel, wheels and rope — then
knock them down, blow them up, or shake them apart. No build step, no network,
no libraries: just open `game/index.html` and play.

![Title screen](screenshots/01-title.png)

## How to play

Open `game/index.html` in desktop Chrome (or run `node serve.ts` and visit
`http://localhost:8901`). Mouse to place and drag parts, `R` or the mouse
wheel to rotate, `Space` to pause, `C` to clear, `Esc` for the menu.
Keys `1–5` jump straight to a mode.

## Tools

| Tool | Cost | What it does |
| --- | --- | --- |
| Plank | $10 | Light wooden beam — the workhorse |
| Steel Beam | $25 | Heavy, stiff, hard to break |
| Ball | $15 | Rolls, bounces, wrecks things |
| Wheel | $20 | Rolls fast; bolt it under a chassis for a cart |
| Rope | $5 | Hangs and swings things (snaps under load) |
| Bolt | $5 | Welds two parts together rigidly |
| Bomb | $30 | Timed blast that scatters everything nearby |
| Fan | $40 | Blows parts away in a cone |
| Magnet | $40 | Pulls metal parts toward it |
| Trampoline | $35 | Bounces anything that lands on it |
| Cannon | $20 | Fire a heavy iron ball (click to aim) |
| Grab | free | Drag parts around with the mouse |
| Erase | free | Remove a part |

## Modes

- **Free Build** — no goal, no budget. Build anything, break everything.
- **Tower Up** — build a tower that reaches the red line and holds it for
  2 seconds. Budget $400.
- **Bridge the Gap** — span the chasm and roll the gold ball into the green
  delivery zone. Budget $350.
- **Demolition** — knock down 80% of the target tower with 3 cannonballs.
- **Collapse Test** — build on the platform, press QUAKE, and score from the
  wreckage. Budget $300.

Every challenge scores with 1–3 stars, so there is always a cheaper,
cleverer way to win.

## Under the hood

A custom physics engine written from scratch in `game/src/` — no physics
library:

- `physics.js` — the engine: SAT collision for circle/box, two-point
  box–box contacts, impulse solver with Baumgarte bias, distance links
  (rope / bolt weld), sleep, and a kinematic ground shake for the quake.
- `world.js` — spawning, budget, bombs, the cannon, the quake, cleanup.
- `challenges.js` — the five modes, their setups, and win/fail rules.
- `render.js` — canvas drawing: sky, hills, parts, particles, HUD, panels.
- `input.js` — mouse + keyboard, ghost preview, grab joint.
- `audio.js` — synthesized WebAudio sounds (no audio files).
- `particles.js` — dust, debris, and explosion sparks.
- `shots.js` — the four staged scenes used for the screenshots.
- `config.js` — every tuning number in one place.
- `random.js` — a seeded RNG (`mulberry32`) so scenes are reproducible.
- `main.js` — game loop, screens, and state.

## Screenshots

| | |
| --- | --- |
| ![Demolition](screenshots/02-demolition.png) | ![Bridge](screenshots/03-bridge.png) |
| ![Tower](screenshots/04-tower.png) | |

## Verify it yourself

```sh
node serve.ts            # serves game/ on http://localhost:8901
MAKEFUN_OUTPUT_DIR=out node main.ts   # copies game/ + screenshots/ to out/, writes out/dossier.json
```

## License

MIT — see [LICENSE](LICENSE).
