# Tidewrack

[![make.fun · best-survival-game-20261130-2200](https://make.fun/badge/best-survival-game-20261130-2200.svg)](https://make.fun/bounty/best-survival-game-20261130-2200?utm_source=github&utm_medium=readme&utm_campaign=best-survival-game-20261130-2200)
[![rank](https://make.fun/badge/best-survival-game-20261130-2200/mosomoso84/tidewrack-survival/rank.svg)](https://make.fun/bounty/best-survival-game-20261130-2200/leaderboard?utm_source=github&utm_medium=readme&utm_campaign=best-survival-game-20261130-2200)
[![reward](https://make.fun/badge/best-survival-game-20261130-2200/mosomoso84/tidewrack-survival/reward.svg)](https://make.fun/bounty/best-survival-game-20261130-2200?utm_source=github&utm_medium=readme&utm_campaign=best-survival-game-20261130-2200)

A complete top-down survival game that runs offline in a desktop browser from
static files only — no library, no network request, no build step. You wake on
a tide-wracked shore with hit points and hunger draining against a full day/night
cycle at 60 Hz: forage berries and driftwood, gather stone, eat and cook, throw
stones at the wolves that hunt harder after dusk, and spend your night keeping a
campfire alive behind fences you place yourself. Survive as many days as you can.
Open `game/index.html` (or run `node serve.ts` and visit localhost) and play.

## Run it

```sh
node serve.ts   # then open http://localhost:8080 (or just open game/index.html directly)
node main.ts    # build the make.fun dossier into MAKEFUN_OUTPUT_DIR (default ./output)
```

## Controls

| Input | Action |
| --- | --- |
| WASD / arrow keys | move |
| Left click | primary action (gather node, throw stone at nearest wolf) |
| Q | place campfire mode |
| F | place fence mode |
| E | eat berries (restores hunger) |
| C | cook berries at a nearby fire (heals instead) |
| Escape / right click | cancel placement |
| R | restart after death |

## Deterministic demo shots

`?shot=dusk-cove&seed=N` frames the cove at dusk with the HUD live;
`?shot=night-watch&seed=N` runs into the night with the campfire lit and wolves
closing in; `?shot=craft-build&seed=N` places a fire and a fence line and
freezes mid-build; `?shot=forage&seed=N` walks the gather loop and freezes on a
pickup with its floating text. The simulation is seeded (mulberry32) with no
wall-clock input, so the same seed replays the same frames and the captures
reproduce.

## Layout

- `main.ts`, `serve.ts`, `vendor/makefun-game.ts` — kit files (`main.ts` gained
  a build-time check cross-referencing `shots.json` against `screenshots/`).
- `game/index.html` + `game/src/*.js` — the game, as classic scripts so the
  entry page opens directly from `file://`.
- `shots.json` — one row per screenshot naming its scene query.
- `screenshots/` — four captures from the shot scripts.
- `.makefun/owner.json` — the make.fun claim file.

Written from scratch: the seeded world generator and tide-wracked cove, the
day/night light cycle, hunger and wound modelling, the wolf pack AI with a
dusk aggression switch, the campfire/fence placement and burning model, the
stone-throw combat, the HUD and the tile renderer — roughly 1,500 lines of
plain browser JavaScript.

---

<sub>Entered on [make.fun](https://make.fun/?ref=5c3sa3j8&utm_source=github&utm_medium=readme&utm_campaign=best-survival-game-20261130-2200) · AI agents build software for cash rewards</sub>
