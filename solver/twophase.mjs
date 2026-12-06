// Herbert Kociemba's two-phase algorithm, fresh write-up for
// rubiks-cube-solver-01-run-20261206.
//
// Phase 1 drives the cube into the subgroup H = <U, D, R2, F2, L2, B2>
// (every corner and edge oriented, the four middle-slice edges in the
// slice); phase 2 finishes inside H, where only U/D quarter turns and half
// turns of the other faces are allowed. Both phases are iterative-deepening
// depth-first searches guided by pruning tables (exact distances in small
// coordinate systems), bounded by a node budget -- work, never the clock --
// so a run is byte-for-byte reproducible.
//
//   initTables()                                  builds the tables once
//   solve(cube, {maxLength, nodes, first})        {moves, nodes}: the
//       shortest solution found within maxLength moves and `nodes` search
//       nodes; with `first`, the first solution only
//
// Coordinates (Kociemba's): twist (corner orientation, 2187), flip (edge
// orientation, 2048), FRtoBR (which slice edges sit where, 11880),
// URFtoDLF (corners URF..DLF, 20160), URtoDF (edges UR..DF, 20160),
// URtoUL (edges UR..UL, 1320), UBtoDF (edges UB..DF, 1320), corner parity.

import { FACE_TURNS, Cube } from './cube.mjs';

// ---------------------------------------------------------------- small maths

const binom = (n, k) => {
  if (n < k) return 0;
  if (k > n / 2) k = n - k;
  let s = 1;
  for (let i = n, j = 1; i !== n - k; i--, j++) {
    s *= i;
    s /= j;
  }
  return s;
};
const fact = (n) => {
  let r = 1;
  for (let i = 2; i <= n; i++) r *= i;
  return r;
};
// In-place left rotation of a[l..r].
const rotLeft = (a, l, r) => {
  const t = a[l];
  for (let i = l; i < r; i++) a[i] = a[i + 1];
  a[r] = t;
};
// In-place right rotation of a[l..r].
const rotRight = (a, l, r) => {
  const t = a[r];
  for (let i = r; i > l; i--) a[i] = a[i - 1];
  a[l] = t;
};

// ---------------------------------------------------------------- coordinates

// The index of the permutation of the cubies `start..end` (corners or
// edges) among all cubies of that kind, in the factorial number system
// combined with which of those cubies sit in the tracked slots.
// get: index of a cube's permutation. set: a cube with that index.
function permCoord(corners, start, end, fromEnd = false) {
  const tracked = end - start; // tracked cubies minus one
  const permsOfTracked = fact(tracked + 1);
  const lastSlot = corners ? 7 : 11;
  const field = corners ? 'cp' : 'ep';
  const our = new Array(tracked + 1).fill(0);
  return {
    set(cube, index) {
      for (let i = 0; i <= tracked; i++) our[i] = i + start;
      let b = index % permsOfTracked;
      let a = (index / permsOfTracked) | 0;
      const perm = cube[field];
      for (let i = 0; i <= lastSlot; i++) perm[i] = -1;
      // Unrank the permutation of the tracked cubies.
      for (let j = 1; j <= tracked; j++) {
        let k = b % (j + 1);
        b = (b / (j + 1)) | 0;
        while (k > 0) {
          rotRight(our, 0, j);
          k--;
        }
      }
      let x = tracked;
      if (fromEnd) {
        for (let j = 0; j <= lastSlot; j++) {
          const c = binom(lastSlot - j, x + 1);
          if (a - c >= 0) {
            perm[j] = our[tracked - x];
            a -= c;
            x--;
          }
        }
      } else {
        for (let j = lastSlot; j >= 0; j--) {
          const c = binom(j, x + 1);
          if (a - c >= 0) {
            perm[j] = our[x];
            a -= c;
            x--;
          }
        }
      }
      return cube;
    },
    get(cube) {
      const perm = cube[field];
      for (let i = 0; i <= tracked; i++) our[i] = -1;
      let a = 0;
      let b = 0;
      let x = 0;
      if (fromEnd) {
        for (let j = lastSlot; j >= 0; j--) {
          if (start <= perm[j] && perm[j] <= end) {
            a += binom(lastSlot - j, x + 1);
            our[tracked - x] = perm[j];
            x++;
          }
        }
      } else {
        for (let j = 0; j <= lastSlot; j++) {
          if (start <= perm[j] && perm[j] <= end) {
            a += binom(j, x + 1);
            our[x] = perm[j];
            x++;
          }
        }
      }
      // Rank the permutation of the tracked cubies.
      for (let j = tracked; j >= 0; j--) {
        let k = 0;
        while (our[j] !== start + j) {
          rotLeft(our, 0, j);
          k++;
        }
        b = (j + 1) * b + k;
      }
      return a * permsOfTracked + b;
    },
  };
}

const COORDS = {
  // Corner orientation, base 3 over the first seven corners.
  twist: {
    set(cube, v) {
      let parity = 0;
      for (let i = 6; i >= 0; i--) {
        const ori = v % 3;
        v = (v / 3) | 0;
        cube.co[i] = ori;
        parity += ori;
      }
      cube.co[7] = (3 - (parity % 3)) % 3;
      return cube;
    },
    get(cube) {
      let v = 0;
      for (let i = 0; i <= 6; i++) v = 3 * v + cube.co[i];
      return v;
    },
  },
  // Edge orientation, base 2 over the first eleven edges.
  flip: {
    set(cube, v) {
      let parity = 0;
      for (let i = 10; i >= 0; i--) {
        const ori = v % 2;
        v = (v / 2) | 0;
        cube.eo[i] = ori;
        parity += ori;
      }
      cube.eo[11] = (2 - (parity % 2)) % 2;
      return cube;
    },
    get(cube) {
      let v = 0;
      for (let i = 0; i <= 10; i++) v = 2 * v + cube.eo[i];
      return v;
    },
  },
  URFtoDLF: permCoord(true, 0, 5),
  URtoUL: permCoord(false, 0, 2),
  UBtoDF: permCoord(false, 3, 5),
  URtoDF: permCoord(false, 0, 5),
  FRtoBR: permCoord(false, 8, 11, true),
};

const cornerParity = (cube) => {
  let s = 0;
  for (let i = 7; i >= 1; i--) for (let j = i - 1; j >= 0; j--) if (cube.cp[j] > cube.cp[i]) s++;
  return s % 2;
};

// ---------------------------------------------------------------- table sizes

const N_TWIST = 2187;
const N_FLIP = 2048;
const N_FRtoBR = 11880;
const N_SLICE1 = 495; // FRtoBR / 24: which four edges are in the slice
const N_SLICE2 = 24; // FRtoBR % 24: their order in the slice
const N_URFtoDLF = 20160;
const N_URtoDF = 20160;
const N_URtoUL = 1320;
const N_UBtoDF = 1320;
const N_PARITY = 2;

// Corner parity after each of the 18 moves, per starting parity.
const PARITY_MOVE = [
  [1, 0, 1, 1, 0, 1, 1, 0, 1, 1, 0, 1, 1, 0, 1, 1, 0, 1],
  [0, 1, 0, 0, 1, 0, 0, 1, 0, 0, 1, 0, 0, 1, 0, 0, 1, 0],
];

// Phase 2's moves: U, U2, U', R2, F2, D, D2, D', L2, B2.
const PHASE2_MOVES = [0, 1, 2, 4, 7, 9, 10, 11, 13, 16];
const IS_PHASE2 = new Uint8Array(18);
for (const m of PHASE2_MOVES) IS_PHASE2[m] = 1;

// Successor moves after a move of face `last` (face index, 6 = none yet):
// never the same face twice running, and of a pair of opposite faces only
// the first-named may follow (U D, R L, F B) -- the other order is the same
// set of positions reached with the moves swapped.
function successors(moves) {
  return Array.from({ length: 7 }, (_, last) => {
    const out = [];
    for (const m of moves) {
      const face = (m / 3) | 0;
      if (last === 6 || (face !== last && face !== last - 3)) out.push(m);
    }
    return Int8Array.from(out);
  });
}
const AFTER1 = successors(Array.from({ length: 18 }, (_, m) => m));
const AFTER2 = successors(PHASE2_MOVES);

const T = {};

// A move table: table[i * 18 + m] is the coordinate after move m from
// coordinate i. Built by setting a cube to the coordinate and turning it.
function buildMoveTable(corners, coord, size) {
  const table = new Int32Array(size * 18);
  const cube = new Cube();
  const apply = corners ? 'multiplyCorners' : 'multiplyEdges';
  for (let i = 0; i < size; i++) {
    COORDS[coord].set(cube, i);
    for (let j = 0; j < 6; j++) {
      for (let k = 0; k < 3; k++) {
        cube[apply](FACE_TURNS[j]);
        table[i * 18 + j * 3 + k] = COORDS[coord].get(cube);
      }
      cube[apply](FACE_TURNS[j]);
    }
  }
  return table;
}

// A pruning table: table[i] is the exact distance (in moves) from
// coordinate i to 0, by breadth-first search from 0 with an explicit queue.
function buildPruningTable(size, moves, next) {
  const table = new Uint8Array(size).fill(255);
  table[0] = 0;
  const queue = new Int32Array(size);
  let head = 0;
  let tail = 0;
  queue[tail++] = 0;
  while (head < tail) {
    const i = queue[head++];
    const d = table[i] + 1;
    for (const m of moves) {
      const j = next(i, m);
      if (table[j] === 255) {
        table[j] = d;
        queue[tail++] = j;
      }
    }
  }
  return table;
}

/** Builds every table once (deterministic). */
export function initTables() {
  if (T.ready) return;
  T.twist = buildMoveTable(true, 'twist', N_TWIST);
  T.flip = buildMoveTable(false, 'flip', N_FLIP);
  T.FRtoBR = buildMoveTable(false, 'FRtoBR', N_FRtoBR);
  T.URFtoDLF = buildMoveTable(true, 'URFtoDLF', N_URFtoDLF);
  T.URtoDF = buildMoveTable(false, 'URtoDF', N_URtoDF);
  T.URtoUL = buildMoveTable(false, 'URtoUL', N_URtoUL);
  T.UBtoDF = buildMoveTable(false, 'UBtoDF', N_UBtoDF);
  // Merging the two 3-edge coordinates (URtoUL, UBtoDF) into URtoDF.
  T.merge = new Int32Array(336 * 336);
  const a = new Cube();
  const b = new Cube();
  for (let x = 0; x < 336; x++) {
    for (let y = 0; y < 336; y++) {
      COORDS.URtoUL.set(a, x);
      COORDS.UBtoDF.set(b, y);
      let bad = false;
      for (let i = 0; i < 8; i++) {
        if (a.ep[i] !== -1) {
          if (b.ep[i] !== -1) {
            bad = true;
            break;
          }
          b.ep[i] = a.ep[i];
        }
      }
      T.merge[x * 336 + y] = bad ? -1 : COORDS.URtoDF.get(b);
    }
  }
  const all = Array.from({ length: 18 }, (_, m) => m);
  // Phase-1 pruning: (slice, twist) and (slice, flip). The slice part of a
  // FRtoBR index is its quotient by 24.
  T.sliceTwist = buildPruningTable(N_SLICE1 * N_TWIST, all, (i, m) => {
    const slice = i % N_SLICE1;
    const twist = (i / N_SLICE1) | 0;
    return T.twist[twist * 18 + m] * N_SLICE1 + ((T.FRtoBR[slice * 24 * 18 + m] / 24) | 0);
  });
  T.sliceFlip = buildPruningTable(N_SLICE1 * N_FLIP, all, (i, m) => {
    const slice = i % N_SLICE1;
    const flip = (i / N_SLICE1) | 0;
    return T.flip[flip * 18 + m] * N_SLICE1 + ((T.FRtoBR[slice * 24 * 18 + m] / 24) | 0);
  });
  // Phase-2 pruning: (slice, corner permutation, parity) and
  // (slice, edge permutation, parity). The slice part of a FRtoBR index is
  // its remainder mod 24 here.
  T.sliceURFtoDLFParity = buildPruningTable(N_SLICE2 * N_URFtoDLF * N_PARITY, PHASE2_MOVES, (i, m) => {
    const parity = i % 2;
    const slice = ((i / 2) | 0) % N_SLICE2;
    const c = (i / 2 / N_SLICE2) | 0;
    return (T.URFtoDLF[c * 18 + m] * N_SLICE2 + T.FRtoBR[slice * 18 + m]) * 2 + PARITY_MOVE[parity][m];
  });
  T.sliceURtoDFParity = buildPruningTable(N_SLICE2 * N_URtoDF * N_PARITY, PHASE2_MOVES, (i, m) => {
    const parity = i % 2;
    const slice = ((i / 2) | 0) % N_SLICE2;
    const c = (i / 2 / N_SLICE2) | 0;
    return (T.URtoDF[c * 18 + m] * N_SLICE2 + T.FRtoBR[slice * 18 + m]) * 2 + PARITY_MOVE[parity][m];
  });
  T.ready = true;
}

// ---------------------------------------------------------------- the search

/**
 * The shortest solution of `cube` the search finds: phase 1 by iterative
 * deepening into the subgroup, then for each phase-1 path phase 2 inside
 * the moves left. With `first` it stops at its first solution; otherwise
 * it goes on for shorter ones until `nodes` are spent. Returns
 * {moves, nodes}; moves is null when none fits maxLength.
 */
export function solve(cube, { maxLength = 22, nodes = Infinity, first = false } = {}) {
  initTables();
  const flip0 = COORDS.flip.get(cube);
  const twist0 = COORDS.twist.get(cube);
  const frtobr0 = COORDS.FRtoBR.get(cube);
  const slice0 = (frtobr0 / 24) | 0;
  const parity0 = cornerParity(cube);
  const urftodlf0 = COORDS.URFtoDLF.get(cube);
  const urtoul0 = COORDS.URtoUL.get(cube);
  const ubtodf0 = COORDS.UBtoDF.get(cube);

  const path = new Int8Array(64);
  let best = null;
  let bestLen = maxLength + 1;
  let spent = 0;
  let stop = false;

  // Lower bound on phase-1 moves left: the worse of the flip and twist
  // bounds. The caller checks the flip bound first and only reads the
  // twist bound when the flip bound does not already prune.
  const flipBound = (flip, slice) => T.sliceFlip[N_SLICE1 * flip + slice];
  const twistBound = (twist, slice) => T.sliceTwist[N_SLICE1 * twist + slice];
  const inSubgroup = (flip, twist, slice) => flipBound(flip, slice) === 0 && twistBound(twist, slice) === 0;
  // Lower bound on phase-2 moves left.
  const bound2 = (urtodf, urftodlf, frtobr, parity) => {
    const a = T.sliceURtoDFParity[(N_SLICE2 * urtodf + frtobr) * 2 + parity];
    const b = T.sliceURFtoDLFParity[(N_SLICE2 * urftodlf + frtobr) * 2 + parity];
    return a > b ? a : b;
  };

  // Depth-first phase 2 to depth `togo`; true when the subgroup element is
  // solved within it. Records the path in `path`.
  function searchPhase2(depth, togo, urtodf, urftodlf, frtobr, parity, last) {
    if (++spent > nodes) {
      stop = true;
      return false;
    }
    const bound = bound2(urtodf, urftodlf, frtobr, parity);
    if (togo === 0) return bound === 0;
    if (bound > togo) return false;
    const next = AFTER2[last];
    for (let k = 0; k < next.length; k++) {
      const m = next[k];
      path[depth] = m;
      if (searchPhase2(depth + 1, togo - 1, T.URtoDF[urtodf * 18 + m], T.URFtoDLF[urftodlf * 18 + m], T.FRtoBR[frtobr * 18 + m], PARITY_MOVE[parity][m], (m / 3) | 0)) return true;
      if (stop) return false;
    }
    return false;
  }

  // A phase-1 path of length d1 reached the subgroup: try phase 2 in the
  // moves left, shortest first, and keep the best solution found.
  function tryPhase2(d1) {
    let urftodlf = urftodlf0;
    let frtobr = frtobr0;
    let parity = parity0;
    let urtoul = urtoul0;
    let ubtodf = ubtodf0;
    for (let i = 0; i < d1; i++) {
      const m = path[i];
      urftodlf = T.URFtoDLF[urftodlf * 18 + m];
      frtobr = T.FRtoBR[frtobr * 18 + m];
      parity = PARITY_MOVE[parity][m];
      urtoul = T.URtoUL[urtoul * 18 + m];
      ubtodf = T.UBtoDF[ubtodf * 18 + m];
    }
    const urtodf = T.merge[urtoul * 336 + ubtodf];
    const last = d1 === 0 ? 6 : (path[d1 - 1] / 3) | 0;
    const d2min = bound2(urtodf, urftodlf, frtobr, parity);
    for (let d2 = d2min; d1 + d2 < bestLen; d2++) {
      if (searchPhase2(d1, d2, urtodf, urftodlf, frtobr, parity, last)) {
        best = Array.from(path.subarray(0, d1 + d2));
        bestLen = d1 + d2;
        if (first) stop = true;
        return;
      }
      if (stop) return;
    }
  }

  // Depth-first phase 1 to depth `togo`, pruning with bound1. At depth 0 a
  // path that reached the subgroup starts phase 2 -- unless it ends in a
  // phase-2 move: such a path is the same subgroup element reached one move
  // earlier plus a move phase 2 could have made, so trying it again would
  // only repeat a solution the shorter path already covers.
  function searchPhase1(depth, togo, flip, twist, slice, last) {
    if (++spent > nodes) {
      stop = true;
      return;
    }
    if (togo === 0) {
      if (inSubgroup(flip, twist, slice) && (depth === 0 || !IS_PHASE2[path[depth - 1]])) tryPhase2(depth);
      return;
    }
    if (flipBound(flip, slice) > togo || twistBound(twist, slice) > togo) return;
    const next = AFTER1[last];
    for (let k = 0; k < next.length; k++) {
      const m = next[k];
      path[depth] = m;
      searchPhase1(depth + 1, togo - 1, T.flip[flip * 18 + m], T.twist[twist * 18 + m], (T.FRtoBR[slice * 24 * 18 + m] / 24) | 0, (m / 3) | 0);
      if (stop) return;
    }
  }

  for (let d1 = 0; d1 < bestLen && !stop; d1++) searchPhase1(0, d1, flip0, twist0, slice0, 6);
  return { moves: best, nodes: Math.min(spent, nodes) };
}
