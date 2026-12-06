// Rubik's Cube solver entry for rubiks-cube-solver-01-run-20261206.
//
// Strategy: Herbert Kociemba's two-phase algorithm (solver/twophase.mjs),
// run three times per cube -- once per axis (U/D, F/B, R/L; see
// solver/axes.mjs) -- with a fixed node budget per axis, keeping the
// shortest solution found. The two-phase search treats the U/D axis
// specially, so a cube that is hard on one axis is often easy on another;
// on the practice set this finds 18-20 move solutions where the house
// baseline (first solution up to 22 moves, one axis) finds 21-22.
//
// Determinism: every search is bounded by node count, never by the clock,
// and axes and instances are visited in a fixed order, so two runs write
// the same bytes on any machine. No wall-clock read, no randomness, no
// network, no files outside /bot, /input, /output and /tmp.
//
// Local run on the practice set:
//   mkdir -p out && MAKEFUN_INPUT_DIR=practice/input MAKEFUN_OUTPUT_DIR=out node main.ts
import { mkdirSync, readdirSync, readFileSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { Cube, moveName } from './solver/cube.mjs';
import { initTables, solve } from './solver/twophase.mjs';
import { AXES } from './solver/axes.mjs';

const INPUT = process.env.MAKEFUN_INPUT_DIR ?? '/input';
const OUTPUT = process.env.MAKEFUN_OUTPUT_DIR ?? '/output';

// Search each axis for a solution this short (the scored cubes are 16-18
// move scrambles, so 20 is a demanding but reachable bar).
const MAX_LEN = 20;
// Fixed node budget per axis: the whole set costs at most 300M nodes, about
// 14 seconds locally including the tables, far inside the 60-second wall.
const AXIS_NODES = 10000000;
// Fallback when no axis finds one within budget: the house baseline's own
// call, first solution up to 22 moves (a solution of at most 20 always
// exists, so this answers every cube).
const FALLBACK_LEN = 22;
const FALLBACK_NODES = 20000000;

// The shortest verified solution of one cube (move numbers), or [] when the
// cube string names no cube at all (still an answer in the stated format).
function solveCube(facelets: string): number[] {
  const cube = Cube.fromFacelets(facelets);
  if (cube === null) return [];
  let best: number[] | null = null;
  for (const axis of AXES) {
    const relabelled = Cube.fromFacelets(axis.relabel(facelets));
    if (relabelled === null) continue;
    const { moves } = solve(relabelled, { maxLength: MAX_LEN, nodes: AXIS_NODES, first: false });
    if (moves === null) continue;
    const back = axis.unmap(moves);
    // Trust nothing unproven: the mapped-back moves must solve the cube
    // they came from before they count.
    if (!cube.clone().apply(back).isSolved()) continue;
    if (best === null || back.length < best.length) best = back;
  }
  if (best !== null) return best;
  const { moves } = solve(cube, { maxLength: FALLBACK_LEN, nodes: FALLBACK_NODES, first: true });
  if (moves !== null && cube.clone().apply(moves).isSolved()) return moves;
  return [];
}

initTables();
for (const id of readdirSync(INPUT).sort()) {
  // One bad instance must never take the whole set down: an instance we
  // cannot read or solve still gets an answer in the stated format.
  let moves: number[] = [];
  try {
    const facelets = readFileSync(join(INPUT, id, 'cube.txt'), 'utf8').trim();
    moves = solveCube(facelets);
  } catch {
    moves = [];
  }
  mkdirSync(join(OUTPUT, id), { recursive: true });
  writeFileSync(join(OUTPUT, id, 'solution.txt'), moves.map(moveName).join(' ') + '\n');
}
