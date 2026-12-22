import type { GameEngine, Outcome, PlayerCount, SeatId } from '../../shared/engine';
import { nextInt, randomSeed } from '../../shared/rng';

export const FINAL = 100;

/** Classic board: square where a ladder starts -> where it ends, and the same for snakes. */
export const LADDERS: Record<number, number> = {
  1: 38,
  4: 14,
  9: 31,
  21: 42,
  28: 84,
  36: 44,
  51: 67,
  71: 91,
  80: 100,
};
export const SNAKES: Record<number, number> = {
  16: 6,
  47: 26,
  49: 11,
  56: 53,
  62: 19,
  64: 60,
  87: 24,
  93: 73,
  95: 75,
  98: 78,
};

export type SnakesMove = 'roll';

/** Three sixes in a row: the third is not played and the turn passes. */
export const MAX_SIXES = 3;

export interface RollResult {
  player: SeatId;
  roll: number;
  from: number;
  /** square reached by the dice before any snake or ladder */
  landed: number;
  to: number;
  kind: 'move' | 'ladder' | 'snake' | 'blocked' | 'void';
  /** a six: the same player rolls again */
  again: boolean;
}

export interface SnakesState {
  players: PlayerCount;
  /** square of each seat; 0 = off the board, waiting to enter */
  positions: Record<number, number>;
  current: SeatId;
  /** sixes rolled in a row this turn */
  sixes: number;
  seed: number;
  last: RollResult | null;
  winner: SeatId | null;
}

/**
 * Snakes and Ladders (সাপ লুডু), 2 to 4 players, as usually played:
 *  - everyone starts off the board and moves by the roll of one die, from 1 to 100;
 *  - landing on the foot of a ladder climbs it, landing on a snake's head slides to its tail;
 *  - a six earns another roll, but a third six in a row is not played and the turn passes;
 *  - you need the exact number to land on 100: a bigger roll leaves you where you are.
 */
export function createSnakes(
  players: PlayerCount = 2,
  fixedSeed?: number,
): GameEngine<SnakesState, SnakesMove, unknown, SeatId> {
  return {
    initialState: () => ({
      players,
      positions: Object.fromEntries(Array.from({ length: players }, (_, i) => [i + 1, 0])),
      current: 1,
      sixes: 0,
      seed: fixedSeed ?? randomSeed(),
      last: null,
      winner: null,
    }),
    currentPlayer: (s) => s.current,
    legalMoves: (s) => (s.winner === null ? ['roll'] : []),
    applyMove(s, move) {
      if (move !== 'roll' || s.winner !== null) return null;
      const [r, seed] = nextInt(s.seed, 6);
      const roll = r + 1;
      const me = s.current;
      const following = ((me % s.players) + 1) as SeatId;
      const from = s.positions[me];
      const sixes = roll === 6 ? s.sixes + 1 : 0;
      if (sixes >= MAX_SIXES) {
        return {
          ...s,
          seed,
          sixes: 0,
          current: following,
          last: { player: me, roll, from, landed: from, to: from, kind: 'void', again: false },
        };
      }
      const landed = from + roll;
      let to = landed;
      let kind: RollResult['kind'] = 'move';
      if (landed > FINAL) {
        to = from;
        kind = 'blocked';
      } else if (LADDERS[landed] !== undefined) {
        to = LADDERS[landed];
        kind = 'ladder';
      } else if (SNAKES[landed] !== undefined) {
        to = SNAKES[landed];
        kind = 'snake';
      }
      const won = to === FINAL;
      const again = roll === 6 && !won;
      return {
        ...s,
        positions: { ...s.positions, [me]: to },
        current: won || again ? me : following,
        sixes: again ? sixes : 0,
        seed,
        last: { player: me, roll, from, landed, to, kind, again },
        winner: won ? me : null,
      };
    },
    getStatus: (s): Outcome<unknown, SeatId> =>
      s.winner === null ? { state: 'playing' } : { state: 'won', winner: s.winner },
  };
}

export const snakesEngine = createSnakes();

/** Square number -> [row from top, column] on the usual zig-zag 10x10 board (square 1 at bottom-left). */
export function squareToCell(n: number): [number, number] {
  const idx = n - 1;
  const rowFromBottom = Math.floor(idx / 10);
  const within = idx % 10;
  const col = rowFromBottom % 2 === 0 ? within : 9 - within;
  return [9 - rowFromBottom, col];
}
