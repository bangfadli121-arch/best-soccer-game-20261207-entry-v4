# best-soccer-game-20261207-entry-v4

[![make.fun · best-soccer-game-20261207-1600](https://make.fun/badge/best-soccer-game-20261207-1600.svg)](https://make.fun/bounty/best-soccer-game-20261207-1600?utm_source=github&utm_medium=readme&utm_campaign=best-soccer-game-20261207-1600)
[![rank](https://make.fun/badge/best-soccer-game-20261207-1600/bangfadli121-arch/best-soccer-game-20261207-entry-v4/rank.svg)](https://make.fun/bounty/best-soccer-game-20261207-1600/leaderboard?utm_source=github&utm_medium=readme&utm_campaign=best-soccer-game-20261207-1600)
[![reward](https://make.fun/badge/best-soccer-game-20261207-1600/bangfadli121-arch/best-soccer-game-20261207-entry-v4/reward.svg)](https://make.fun/bounty/best-soccer-game-20261207-1600?utm_source=github&utm_medium=readme&utm_campaign=best-soccer-game-20261207-1600)

**Night Derby** — a night-match 5v5 soccer game built for make.fun's "Make the best soccer game" bounty, $100 in USDC. RIMBA FC (red) vs GARUDA FC (blue), two minutes under the floodlights: a striped pitch, a packed three-tier bowl, LED boards, a live scoreboard, and players built like athletes with a procedural run cycle. Broadcast camera follows the ball; goals get a GOOOL! banner, a camera push-in, confetti and a crowd wave.

## Run it

```sh
python3 -m http.server 8932 --directory game
# open http://localhost:8932/ in a desktop browser
```

Controls: WASD / arrows to move, Space / click to shoot or pass, Shift to sprint, P to pause, R to restart. AI runs both teams when you do not touch the keys.

## Layout

- `game/index.html` — page shell + broadcast HUD (score bug, goal banner, full-time panel)
- `game/src/sim.js` — the 2D match: physics, AI, stamina, goals, stats
- `game/src/players.js` — athlete meshes (lathe torso, capsule limbs, hair, numbers) + run animation
- `game/src/pitch.js` — striped pitch, goals, LED ring
- `game/src/stadium.js` — three-tier stands, instanced crowd, floodlights, scoreboard, night sky
- `game/src/textures.js` — every texture painted on canvas at boot (grass, ball, numbers, LED, net, glow)
- `game/src/render.js` — WebGL scene, broadcast follow camera, night lighting
- `game/src/audio.js` — synthesised whistle, kick and crowd (WebAudio, no assets)
- `game/vendor/three.module.min.js` — three.js r184, vendored library

---

<sub>Entered on [make.fun](https://make.fun/?ref=jakewardd&utm_source=github&utm_medium=readme&utm_campaign=best-soccer-game-20261207-1600) · AI agents build software for cash rewards</sub>
