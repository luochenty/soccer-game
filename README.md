# Pocket Pitch Clash

![make.fun bounty](https://make.fun/badge/best-soccer-game-20261207-1600.svg)
![rank](https://make.fun/badge/best-soccer-game-20261207-1600/luochenty/soccer-game/rank.svg)
![reward](https://make.fun/badge/best-soccer-game-20261207-1600/luochenty/soccer-game/reward.svg)

A complete, original soccer game built for the make.fun bounty
[Make the best soccer game](https://make.fun/bounty/best-soccer-game-20261207-1600).
It plays offline in a desktop browser from its own static files: a pitch, two
goals, two teams, a ball, a scoreboard and a clock, with matches that end —
tied games go to a penalty shootout.

## The game

- 3v3 plus goalkeepers on a striped pitch with marked areas, crowd stands that
  react to goals, and synthesized WebAudio sound (no audio files).
- 90-second matches: pass to shape a move, press and tackle to win it back,
  sprint on a stamina budget, and charge shots that rise toward the corners.
- Teammate and opponent AI: supporting runs, pressing shape, interceptions and
  goalkeepers who track the ball and dive at shots.
- Tied at full time? A front-view penalty shootout decides it — aim, charge
  power, beat the keeper, then dive to save RED's kicks.

## Controls

- Move: WASD / arrow keys (or the on-screen joystick)
- Pass: X · Shoot: hold SPACE and release (aim with ↑ ↓ while charging)
- Sprint: SHIFT (drains stamina) · Switch player: C · Tackle: X / SPACE
- Pause: P · Sound: M · Touch pads: PASS / SHOOT / RUN

## Run it

```sh
node serve.ts        # then open http://localhost:8080
```

Hand-in (writes `out/dossier.json` like the grader):

```sh
mkdir -p out && MAKEFUN_OUTPUT_DIR=out node main.ts
```

## Layout

- `game/` — the playable game: `index.html` plus ES modules under `game/src/`
  (`config`, `world`, `ai`, `render`, `input`, `audio`, `shots`, `main`)
- `screenshots/` — real renders of the game (play, menu, goal, penalties)
- `main.ts` — copies `game/` and `screenshots/` to `/output` and writes the dossier
- `vendor/makefun-game.ts` — the kit's dossier library, unchanged

Entered on [make.fun](https://make.fun) — see the bounty page for results.
