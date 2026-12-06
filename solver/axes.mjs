// Whole-cube relabelling for the multi-axis search (fresh write-up for
// rubiks-cube-solver-01-run-20261206).
//
// The two-phase solver's subgroup <U, D, R2, F2, L2, B2> treats the U/D
// axis specially, so how short a solution it finds depends on which of the
// cube's three axes plays U/D. This module relabels a cube so a different
// axis takes that role: it turns the cube in space (a rotation) and renames
// the faces to match, giving a second cube state whose solutions map back
// one-to-one onto solutions of the original.
//
// How it is built: every facelet has a 3D position (where its cubie sits)
// and an outward normal (which face it is on), from the facelet layout in
// ./cube.mjs. A rotation is a 3x3 integer matrix; it sends a facelet to the
// facelet whose (position, normal) are the rotated ones, and renames its
// letter by the same rotation (a face's letter travels with the face, so
// centres stay valid). A move of the relabelled cube's face G is a move of
// the original cube's face whose normal rotates onto G's, same direction and
// power (a proper rotation preserves handedness).
//
// The three relabellings used: identity (axis U/D), a quarter turn about
// the R/L axis (axis F/B), and a quarter turn about the F/B axis (axis
// R/L). Relabel + solve + map-back is verified end to end by the entry's
// driver: a mapped-back solution must solve the original cube.

import { FACES } from './cube.mjs';

const NORMALS = { U: [0, 1, 0], R: [1, 0, 0], F: [0, 0, 1], D: [0, -1, 0], L: [-1, 0, 0], B: [0, 0, -1] };
const faceletIndex = (face, n) => 9 * FACES.indexOf(face) + n - 1;

// Position of facelet (row, col) of a face, rows top to bottom as the face
// is seen from outside with U up (F at the bottom of U's picture, F at the
// top of D's); the normal is the face's outward direction.
function faceletPosition(face, row, col) {
  switch (face) {
    case 'U': return [col - 1, 1, row - 1]; // row 0 = back, col 0 = left
    case 'R': return [1, 1 - row, 1 - col]; // col 0 = front
    case 'F': return [col - 1, 1 - row, 1];
    case 'D': return [col - 1, -1, 1 - row]; // row 0 = front
    case 'L': return [-1, 1 - row, col - 1]; // col 0 = back
    case 'B': return [1 - col, 1 - row, -1]; // col 0 = the R side
    default: throw new Error(`no face ${face}`);
  }
}

const keyOf = (v) => v.join(',');
const applyMatrix = (M, v) => [
  M[0][0] * v[0] + M[0][1] * v[1] + M[0][2] * v[2],
  M[1][0] * v[0] + M[1][1] * v[1] + M[1][2] * v[2],
  M[2][0] * v[0] + M[2][1] * v[1] + M[2][2] * v[2],
];
const transpose = (M) => [[M[0][0], M[1][0], M[2][0]], [M[0][1], M[1][1], M[2][1]], [M[0][2], M[1][2], M[2][2]]];
const faceOfNormal = (n) => FACES[Object.values(NORMALS).findIndex((m) => m[0] === n[0] && m[1] === n[1] && m[2] === n[2])];

// Position and outward normal of each of the 54 facelets.
const POS = new Array(54);
const NRM = new Array(54);
for (const face of FACES) {
  for (let row = 0; row < 3; row++) {
    for (let col = 0; col < 3; col++) {
      const i = faceletIndex(face, row * 3 + col + 1);
      POS[i] = faceletPosition(face, row, col);
      NRM[i] = NORMALS[face];
    }
  }
}
const BY_POSITION_NORMAL = new Map();
for (let i = 0; i < 54; i++) BY_POSITION_NORMAL.set(keyOf(POS[i]) + '|' + keyOf(NRM[i]), i);

// One relabelling: {name, relabel(faceletString), unmap(moves)}.
function makeRelabelling(name, M) {
  // Where each facelet goes under the rotation.
  const perm = new Array(54);
  for (let i = 0; i < 54; i++) perm[i] = BY_POSITION_NORMAL.get(keyOf(applyMatrix(M, POS[i])) + '|' + keyOf(applyMatrix(M, NRM[i])));
  // Letter rename: the letter of the face whose normal is n becomes the
  // letter of the face whose normal is M * n.
  const rename = {};
  for (const ch of FACES) rename[ch] = faceOfNormal(applyMatrix(M, NORMALS[ch]));
  // Move map back: a move of relabelled face G is a move of the original
  // face whose normal is M^-1 * normal(G).
  const Mi = transpose(M);
  const faceBack = {};
  for (const ch of FACES) faceBack[ch] = faceOfNormal(applyMatrix(Mi, NORMALS[ch]));
  return {
    name,
    relabel(s) {
      const out = new Array(54);
      for (let i = 0; i < 54; i++) out[perm[i]] = rename[s[i]];
      return out.join('');
    },
    unmap(moves) {
      return moves.map((m) => FACES.indexOf(faceBack[FACES[(m / 3) | 0]]) * 3 + (m % 3));
    },
  };
}

// The three axes, in the order the driver tries them. FB is a quarter turn
// about the R/L axis that brings the old F face up; RL is a quarter turn
// about the F/B axis that brings the old R face up.
export const AXES = [
  makeRelabelling('UD', [[1, 0, 0], [0, 1, 0], [0, 0, 1]]),
  makeRelabelling('FB', [[1, 0, 0], [0, 0, 1], [0, -1, 0]]),
  makeRelabelling('RL', [[0, -1, 0], [1, 0, 0], [0, 0, 1]]),
];
