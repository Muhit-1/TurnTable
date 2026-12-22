import type { SeatId } from '../../shared/engine';
import { type Level, maybeRandom } from '../../shared/level';
import {
  type Colour,
  currentSeat,
  HOME,
  LAST_TRACK,
  type LudoMove,
  type LudoState,
  ludoEngine,
  movesFor,
  SAFE_SQUARES,
  TRACK,
  trackSquare,
  YARD,
} from './engine';

/** How many opponent tokens could reach square `sq` with one roll (1 to 6 squares behind it on the track). */
function threats(s: LudoState, seat: SeatId, sq: number): number {
  if (SAFE_SQUARES.has(sq)) return 0;
  let n = 0;
  for (const c of s.colours) {
    if (s.owner[c] === seat) continue;
    for (const p of s.tokens[c]) {
      const at = trackSquare(c, p);
      if (at === null) continue;
      const behind = (sq - at + TRACK) % TRACK;
      // the opponent must still be travelling past `sq`, not already turning into its home column
      if (behind >= 1 && behind <= 6 && p + behind <= LAST_TRACK) n++;
    }
  }
  return n;
}

/** A rough value for one move: home and captures first, then safety, then progress. */
function score(s: LudoState, m: Extract<LudoMove, { kind: 'move' }>): number {
  const d = s.dice as number;
  const seat = currentSeat(s);
  const c: Colour = m.colour;
  const from = s.tokens[c][m.token];
  const to = from === YARD ? 0 : from + (m.pair ? d / 2 : d);
  const sqFrom = trackSquare(c, from);
  const sqTo = trackSquare(c, to);
  let v = to / 10;
  if (from === YARD) v += 30;
  if (to === HOME) v += 45;
  else if (to > LAST_TRACK) v += 20;
  if (sqTo !== null) {
    for (const oc of s.colours) {
      if (s.owner[oc] === seat) continue;
      for (const p of s.tokens[oc])
        if (trackSquare(oc, p) === sqTo && !SAFE_SQUARES.has(sqTo)) v += 50 + p / 2;
    }
    if (SAFE_SQUARES.has(sqTo)) v += 12;
    v -= threats(s, seat, sqTo) * (m.pair ? 6 : 18);
    // landing next to your own token makes a pair, which nobody can pass
    if (s.tokens[c].some((p, u) => u !== m.token && p === to)) v += 8;
  }
  if (sqFrom !== null) v += threats(s, seat, sqFrom) * 14;
  if (m.pair) v -= 4;
  return v;
}

export function getBestMove(s: LudoState): LudoMove {
  if (s.dice === null) return { kind: 'roll' };
  const moves = movesFor(s, s.dice);
  let best = moves[0];
  let bestScore = Number.NEGATIVE_INFINITY;
  for (const m of moves) {
    const v = score(s, m);
    if (v > bestScore) {
      bestScore = v;
      best = m;
    }
  }
  return best;
}

export function chooseMove(s: LudoState, level: Level, random: () => number = Math.random): LudoMove {
  const best = getBestMove(s);
  if (best.kind !== 'move') return best;
  return maybeRandom(level, best, ludoEngine.legalMoves(s), random);
}
