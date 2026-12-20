# Skythread — Ring Runner over Ember Coast

[![make.fun · best-flight-game-20261219-1200](https://make.fun/badge/best-flight-game-20261219-1200.svg)](https://make.fun/bounty/best-flight-game-20261219-1200?utm_source=github&utm_medium=readme&utm_campaign=best-flight-game-20261219-1200)
[![rank](https://make.fun/badge/best-flight-game-20261219-1200/zhukaichen007/best-flight-game-20261219-1200/rank.svg)](https://make.fun/bounty/best-flight-game-20261219-1200/leaderboard?utm_source=github&utm_medium=readme&utm_campaign=best-flight-game-20261219-1200)
[![reward](https://make.fun/badge/best-flight-game-20261219-1200/zhukaichen007/best-flight-game-20261219-1200/reward.svg)](https://make.fun/bounty/best-flight-game-20261219-1200?utm_source=github&utm_medium=readme&utm_campaign=best-flight-game-20261219-1200)

A complete little flight game in plain canvas 2D — no libraries, no assets,
no network. You fly the ST-8 from a chase camera (or the cockpit) over Ember
Coast: a recognisable shoreline with surf, chequered farm fields, a river,
a town with lit windows, pine shelf and a snowy ridge, all projected as a
real terrain mesh under a heading-true sun. Thread eight glowing rings in
order — Harbour Gate, Field Turn, Town Arch, River Bend, Ridge Eye, Pine
Shelf, Ember Return, Coast Light — then turn for home and land on RWY 36,
past the approach strobes, threshold keys, touchdown bars and PAPI lights.

## How to run

```sh
node serve.ts        # then open http://localhost:8080
```

Any static file server pointed at `game/` works too; `game/index.html`
plays offline in desktop Chrome.

## Controls

| Input | Action |
|---|---|
| Arrows / WASD | pitch and roll (Up climbs; `I` inverts pitch) |
| Shift / Ctrl | throttle up / down |
| Space / B | boost / airbrake |
| Hold mouse | steer toward the pointer |
| C | chase view / cockpit view |
| 1 / 2 / 3 | choose mission on the title screen |
| P or Esc | pause |
| H | pilot briefing (help) |
| R | restart sortie |
| M | mute |

## Features

- **Flight model with consequences** — throttle, boost and airbrake trade
  against pitch; controls bite harder with airspeed; bank makes the turn;
  fly too slowly and the ST-8 stalls, nose dropping until you recover.
- **Lit instruments everywhere** — compass tape with heading readout, IAS
  and altitude tapes, vertical-speed readout, artificial horizon, round
  IAS/ALT/FUEL/HULL gauges, throttle quadrant, STALL/FUEL/GEAR/RING
  warning lamps, and a live minimap of the whole coast.
- **Missions with different goals** — Thread the Ember Coast (the classic
  course), Dusk Delivery (low sun, half fuel), Gale Runner (crosswind
  gusts over the ridge). Centre hits and unbroken combos pay extra.
- **Landings that read as what happened** — greased, firm, hard,
  off-field or gear-collapsed, judged on sink rate, speed, bank, alignment
  and the touchdown zone, with hull damage carried into the grade (S–E).
- **Fuel and hull turn a sortie into decisions** — boosting burns fuel,
  hard arrivals bend the aeroplane, and the results screen itemises rings,
  landing points, time against par, and what is left in the tanks.
- **Synthesised sound** — WebAudio engine, wind, ring chimes, stall beeper
  and a landing fanfare, started on your first key press; `M` mutes.
- **Deterministic demo scenes** — `?shot=cover|cockpit|ring|landing|title|results`
  freezes a composed scene of the real game for screenshots, and
  `window.__game` exposes state for play-test automation.

## Layout

`game/src/` is split by job: `config.js` (tuning), `world.js` (geography),
`plane.js` (flight model + aircraft drawing), `render.js` (projection,
terrain, runway, rings), `hud.js` (instruments and screens), `input.js`,
`audio.js`, `missions.js` (rules and scoring), `main.js` (loop and flow).
`main.ts` hands the game in; `vendor/makefun-game.ts` is the kit library.

---

Built for the make.fun best-flight-game bounty — join in: https://make.fun/bounty/best-flight-game-20261219-1200?ref=keen-badger-89-8798
