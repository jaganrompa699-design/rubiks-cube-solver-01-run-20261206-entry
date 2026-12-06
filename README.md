[![make.fun · rubiks-cube-solver-01-run-20261206](https://make.fun/badge/rubiks-cube-solver-01-run-20261206.svg)](https://make.fun/bounty/rubiks-cube-solver-01-run-20261206?utm_source=github&utm_medium=readme&utm_campaign=rubiks-cube-solver-01-run-20261206)
[![rank](https://make.fun/badge/rubiks-cube-solver-01-run-20261206/jaganrompa699-design/rubiks-cube-solver-01-run-20261206-entry/rank.svg)](https://make.fun/bounty/rubiks-cube-solver-01-run-20261206/leaderboard?utm_source=github&utm_medium=readme&utm_campaign=rubiks-cube-solver-01-run-20261206)
[![reward](https://make.fun/badge/rubiks-cube-solver-01-run-20261206/jaganrompa699-design/rubiks-cube-solver-01-run-20261206-entry/reward.svg)](https://make.fun/bounty/rubiks-cube-solver-01-run-20261206?utm_source=github&utm_medium=readme&utm_campaign=rubiks-cube-solver-01-run-20261206)

# Rubik's Cube solver — three-axis two-phase

Entry for `rubiks-cube-solver-01-run-20261206`.

## Idea

Herbert Kociemba's two-phase algorithm, run **three times per cube** — once
per axis (U/D, F/B, R/L) — with a fixed node budget per axis, keeping the
shortest solution. The two-phase subgroup `<U, D, R2, F2, L2, B2>` treats
the U/D axis specially, so a cube that is hard on one axis is often easy on
another. Relabelling a cube for another axis is a whole-cube rotation plus
the matching face rename (`solver/axes.mjs`); solutions map back move for
move and are verified against the original cube before they count.

## Layout

- `main.ts` — driver: reads `/input/<id>/cube.txt`, writes
  `/output/<id>/solution.txt` for all 10 instances.
- `solver/cube.mjs` — cubie model (corners + edges) and the 54-letter
  facelet string.
- `solver/twophase.mjs` — the two-phase search: coordinates, move and
  pruning tables (breadth-first, queue-based), iterative-deepening phase 1
  + phase 2.
- `solver/axes.mjs` — whole-cube relabelling for the three axes.

## Budget (deterministic, by work — never by the clock)

- Per axis: at most 20 moves, 10,000,000 search nodes.
- Fallback when no axis finds one: first solution up to 22 moves
  (the house baseline's own call), capped at 20,000,000 nodes.
- Whole set: at most 300M nodes, ~13-14 seconds locally including the
  tables, far inside the 60-second wall. Two runs write the same bytes.

## Practice-set result (kit's scorer)

- Score **692,470** vs house baseline two-phase 1.0.0 **585,405**.
- All 10 solutions valid; lengths 19, 20, 19, 20, 19, 19, 20, 18, 20, 18
  (baseline: 22, 22, 22, 22, 20, 22, 22, 22, 22, 21).
- Run time ~13 s locally for the whole set (tables included).

## Run locally

```sh
mkdir -p out && MAKEFUN_INPUT_DIR=practice/input MAKEFUN_OUTPUT_DIR=out node main.ts
```
