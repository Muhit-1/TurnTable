import type { GameEngine, Outcome, PlayerCount, SeatId } from '../../shared/engine';
import { randomSeed, shuffle } from '../../shared/rng';

/** A card index to flip, or 'resolve' to turn a mismatched pair back face-down. */
export type MemoryMove = number | 'resolve';

export interface MemoryState {
  /** symbol id per card position; each id appears exactly twice */
  symbols: number[];
  /** who matched each card, or null while it is still in play */
  matchedBy: (SeatId | null)[];
  /** positions currently face-up and unmatched (0-2) */
  flipped: number[];
  current: SeatId;
  /** pairs found by each seat (1 to 4) */
  pairs: Record<number, number>;
  /** every position revealed so far, oldest first (what a human could remember) */
  reveals: number[];
}

export const seatsOf = (s: Pick<MemoryState, 'pairs'>): SeatId[] =>
  Object.keys(s.pairs).map(Number) as SeatId[];

export function createMemory(
  pairCount = 8,
  fixedSeed?: number,
  players: PlayerCount = 2,
): GameEngine<MemoryState, MemoryMove, unknown, SeatId> {
  const isMismatch = (s: MemoryState) =>
    s.flipped.length === 2 && s.symbols[s.flipped[0]] !== s.symbols[s.flipped[1]];
  const isOver = (s: MemoryState) => s.matchedBy.every((m) => m !== null);

  /** Turns a mismatched pair back down and passes the turn. */
  const resolve = (s: MemoryState): MemoryState => ({
    ...s,
    flipped: [],
    current: ((s.current % seatsOf(s).length) + 1) as SeatId,
  });

  return {
    initialState() {
      const ids = Array.from({ length: pairCount }, (_, i) => [i, i]).flat();
      const [symbols] = shuffle(ids, fixedSeed ?? randomSeed());
      return {
        symbols,
        matchedBy: Array(symbols.length).fill(null),
        flipped: [],
        current: 1,
        pairs: Object.fromEntries(Array.from({ length: players }, (_, i) => [i + 1, 0])),
        reveals: [],
      };
    },
    currentPlayer: (s) => s.current,
    legalMoves(s) {
      if (isOver(s)) return [];
      const moves: MemoryMove[] = [];
      if (isMismatch(s)) moves.push('resolve');
      for (let i = 0; i < s.symbols.length; i++) {
        if (s.matchedBy[i] === null && !s.flipped.includes(i)) moves.push(i);
      }
      return moves;
    },
    applyMove(s, move) {
      if (isOver(s)) return null;
      if (move === 'resolve') return isMismatch(s) ? resolve(s) : null;
      if (!Number.isInteger(move) || move < 0 || move >= s.symbols.length) return null;
      if (s.matchedBy[move] !== null) return null;
      let cur = s;
      if (isMismatch(cur)) cur = resolve(cur); // clicking the next card also flips the old pair back
      if (cur.flipped.includes(move)) return null;

      const flipped = [...cur.flipped, move];
      const reveals = [...cur.reveals, move];
      if (flipped.length === 1) return { ...cur, flipped, reveals };

      // second card: match or mismatch
      if (cur.symbols[flipped[0]] === cur.symbols[move]) {
        const matchedBy = cur.matchedBy.slice();
        matchedBy[flipped[0]] = cur.current;
        matchedBy[move] = cur.current;
        return {
          ...cur,
          matchedBy,
          flipped: [],
          reveals,
          pairs: { ...cur.pairs, [cur.current]: cur.pairs[cur.current] + 1 },
        }; // a match earns another turn: current stays the same
      }
      return { ...cur, flipped, reveals };
    },
    getStatus(s): Outcome<unknown, SeatId> {
      if (!isOver(s)) return { state: 'playing' };
      const top = Math.max(...seatsOf(s).map((p) => s.pairs[p]));
      const leaders = seatsOf(s).filter((p) => s.pairs[p] === top);
      return leaders.length > 1 ? { state: 'draw' } : { state: 'won', winner: leaders[0] };
    },
  };
}

export const needsResolve = (s: MemoryState) =>
  s.flipped.length === 2 && s.symbols[s.flipped[0]] !== s.symbols[s.flipped[1]];
