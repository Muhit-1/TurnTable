import { type Card, shuffledDeck } from '../../shared/deck';
import type { GameEngine, Outcome, PlayerCount, SeatId } from '../../shared/engine';
import { randomSeed } from '../../shared/rng';

/**
 * Go Fish, standard rules, 2 to 4 players.
 *  - Deal 7 cards each with 2 or 3 players, 5 each with 4. The rest is the ocean.
 *  - On your turn ask one other player for a rank you hold. If they have any, they give you all of them and you
 *    ask again. If not, they say "Go Fish" and you draw one card: if it is the rank you asked for, you show it
 *    and ask again; otherwise the turn passes to the left.
 *  - Four cards of a rank are a book, laid down at once.
 *  - A player whose hand runs out draws a card from the ocean; with the ocean empty they sit out.
 *  - When all 13 books are down, the most books wins (a shared top is a draw).
 */

export const BOOK_SIZE = 4;
export const RANKS = 13;
export const handSize = (players: number) => (players <= 3 ? 7 : 5);

/** Ask `from` for every card of `rank`. You must hold at least one card of that rank. */
export type GoFishMove = { kind: 'ask'; rank: number; from: SeatId };

export interface GoFishEvent {
  asker: SeatId;
  from: SeatId;
  rank: number;
  /** cards received (0 means "Go Fish") */
  received: number;
  /** whether the asker drew from the ocean (false if it was empty) */
  fished: boolean;
  /** the drawn card was the rank asked for */
  lucky: boolean;
  /** ranks that became books as a result of this turn */
  booked: number[];
}

export interface GoFishState {
  players: PlayerCount;
  hands: Record<number, Card[]>;
  ocean: Card[]; // top card = index 0
  books: Record<number, number[]>;
  current: SeatId;
  /** ranks each player has asked for (everyone knows they hold them), until they are booked */
  asked: Record<number, number[]>;
  last: GoFishEvent | null;
  over: boolean;
}

export const seatsIn = (s: Pick<GoFishState, 'players'>): SeatId[] =>
  ([1, 2, 3, 4] as SeatId[]).slice(0, s.players);
const nextOf = (s: GoFishState, p: SeatId): SeatId => ((p % s.players) + 1) as SeatId;
export const countRank = (hand: Card[], rank: number) => hand.filter((c) => c.rank === rank).length;
export const ranksHeld = (hand: Card[]) => [...new Set(hand.map((c) => c.rank))].sort((a, b) => a - b);
const totalBooks = (s: GoFishState) => seatsIn(s).reduce((n, p) => n + s.books[p].length, 0);

/** Lays down any complete books in `player`'s hand. */
function layDownBooks(s: GoFishState, player: SeatId): { state: GoFishState; booked: number[] } {
  const booked = ranksHeld(s.hands[player]).filter((r) => countRank(s.hands[player], r) === BOOK_SIZE);
  if (!booked.length) return { state: s, booked };
  const asked: Record<number, number[]> = {};
  for (const p of seatsIn(s)) asked[p] = s.asked[p].filter((r) => !booked.includes(r));
  return {
    booked,
    state: {
      ...s,
      hands: { ...s.hands, [player]: s.hands[player].filter((c) => !booked.includes(c.rank)) },
      books: { ...s.books, [player]: [...s.books[player], ...booked].sort((a, b) => a - b) },
      asked,
    },
  };
}

/** After a turn: all books down -> over; an empty hand draws one card; with nothing to draw, that player sits out. */
function settle(s: GoFishState): GoFishState {
  let cur = s;
  for (let guard = 0; guard < 12; guard++) {
    if (totalBooks(cur) >= RANKS) return { ...cur, over: true };
    if (cur.hands[cur.current].length > 0) {
      // someone must still hold cards to be asked
      if (seatsIn(cur).some((p) => p !== cur.current && cur.hands[p].length > 0)) return cur;
      if (cur.ocean.length === 0) return { ...cur, over: true };
    }
    if (cur.hands[cur.current].length === 0 && cur.ocean.length > 0) {
      cur = { ...cur, ocean: cur.ocean.slice(1), hands: { ...cur.hands, [cur.current]: [cur.ocean[0]] } };
      cur = layDownBooks(cur, cur.current).state;
      continue;
    }
    if (seatsIn(cur).every((p) => cur.hands[p].length === 0) && cur.ocean.length === 0)
      return { ...cur, over: true };
    cur = { ...cur, current: nextOf(cur, cur.current) };
  }
  return cur;
}

export function createGoFish(
  players: PlayerCount = 2,
  fixedSeed?: number,
): GameEngine<GoFishState, GoFishMove, unknown, SeatId> {
  return {
    initialState() {
      const [deck] = shuffledDeck(fixedSeed ?? randomSeed());
      const n = handSize(players);
      const hands: Record<number, Card[]> = {};
      const books: Record<number, number[]> = {};
      const asked: Record<number, number[]> = {};
      for (let p = 1; p <= players; p++) {
        hands[p] = deck.slice((p - 1) * n, p * n);
        books[p] = [];
        asked[p] = [];
      }
      let s: GoFishState = {
        players,
        hands,
        ocean: deck.slice(players * n),
        books,
        current: 1,
        asked,
        last: null,
        over: false,
      };
      for (const p of seatsIn(s)) s = layDownBooks(s, p).state;
      return settle(s);
    },
    currentPlayer: (s) => s.current,
    legalMoves(s) {
      if (s.over) return [];
      const targets = seatsIn(s).filter((p) => p !== s.current && s.hands[p].length > 0);
      return ranksHeld(s.hands[s.current]).flatMap((rank) =>
        targets.map((from) => ({ kind: 'ask' as const, rank, from })),
      );
    },
    applyMove(s, move) {
      if (s.over || !move || move.kind !== 'ask') return null;
      const me = s.current;
      const from = move.from;
      if (!Number.isInteger(move.rank) || countRank(s.hands[me], move.rank) === 0) return null;
      if (from === me || !seatsIn(s).includes(from) || s.hands[from].length === 0) return null;

      let cur: GoFishState = { ...s, asked: { ...s.asked, [me]: [...new Set([...s.asked[me], move.rank])] } };
      const given = cur.hands[from].filter((c) => c.rank === move.rank);
      let fished = false;
      let lucky = false;
      if (given.length > 0) {
        cur = {
          ...cur,
          hands: {
            ...cur.hands,
            [from]: cur.hands[from].filter((c) => c.rank !== move.rank),
            [me]: [...cur.hands[me], ...given],
          },
        };
      } else if (cur.ocean.length > 0) {
        fished = true;
        lucky = cur.ocean[0].rank === move.rank;
        cur = {
          ...cur,
          ocean: cur.ocean.slice(1),
          hands: { ...cur.hands, [me]: [...cur.hands[me], cur.ocean[0]] },
        };
      }
      const laid = layDownBooks(cur, me);
      cur = laid.state;
      const again = given.length > 0 || lucky;
      const event: GoFishEvent = {
        asker: me,
        from,
        rank: move.rank,
        received: given.length,
        fished,
        lucky,
        booked: laid.booked,
      };
      return settle({ ...cur, current: again ? me : nextOf(cur, me), last: event });
    },
    getStatus(s): Outcome<unknown, SeatId> {
      if (!s.over) return { state: 'playing' };
      const counts = seatsIn(s).map((p) => s.books[p].length);
      const top = Math.max(...counts);
      const leaders = seatsIn(s).filter((p) => s.books[p].length === top);
      return leaders.length > 1 ? { state: 'draw' } : { state: 'won', winner: leaders[0] };
    },
  };
}

export const goFishEngine = createGoFish();
