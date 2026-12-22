import { describe, expect, it } from 'vitest';
import type { Card } from '../../shared/deck';
import { seeded } from '../harness';
import { chooseMove, getBestMove } from './ai';
import { BOOK_SIZE, createGoFish, type GoFishState, handSize, RANKS, seatsIn } from './engine';

const e = createGoFish(2, 5);
const e3 = createGoFish(3, 5);
const c = (rank: number, suit: Card['suit'] = 'spades'): Card => ({ rank, suit });
const set = (rank: number, n: number): Card[] =>
  (['spades', 'hearts', 'diamonds', 'clubs'] as const).slice(0, n).map((s) => c(rank, s));
function mk(hands: Card[][], over: Partial<GoFishState> = {}): GoFishState {
  const h: Record<number, Card[]> = {};
  const books: Record<number, number[]> = {};
  const asked: Record<number, number[]> = {};
  hands.forEach((x, i) => {
    h[i + 1] = x;
    books[i + 1] = [];
    asked[i + 1] = [];
  });
  return {
    players: hands.length as 2 | 3 | 4,
    hands: h,
    ocean: [],
    books,
    current: 1,
    asked,
    last: null,
    over: false,
    ...over,
  };
}
const total = (s: GoFishState) =>
  s.ocean.length + seatsIn(s).reduce((n, p) => n + s.hands[p].length + s.books[p].length * BOOK_SIZE, 0);

describe('dealing', () => {
  it('deals 7 each to 2 or 3 players and 5 each to 4, keeping all 52 cards', () => {
    expect([handSize(2), handSize(3), handSize(4)]).toEqual([7, 7, 5]);
    for (const n of [2, 3, 4] as const) {
      const s = createGoFish(n, 8).initialState();
      for (const p of seatsIn(s)) expect(s.hands[p].length + s.books[p].length * 4).toBe(handSize(n));
      expect(total(s)).toBe(52);
    }
  });
});

describe('asking', () => {
  it('you may ask any other player with cards for a rank you hold', () => {
    const s = mk([[c(3), c(7)], [c(7, 'hearts')], [c(9)]]);
    expect(e3.legalMoves(s)).toEqual([
      { kind: 'ask', rank: 3, from: 2 },
      { kind: 'ask', rank: 3, from: 3 },
      { kind: 'ask', rank: 7, from: 2 },
      { kind: 'ask', rank: 7, from: 3 },
    ]);
    expect(e3.applyMove(s, { kind: 'ask', rank: 5, from: 2 })).toBeNull();
    expect(e3.applyMove(s, { kind: 'ask', rank: 3, from: 1 })).toBeNull();
  });

  it('a successful ask takes every matching card and you ask again', () => {
    const s = e3.applyMove(mk([[c(7)], [c(7, 'hearts'), c(7, 'clubs'), c(2)], [c(9)]]), {
      kind: 'ask',
      rank: 7,
      from: 2,
    }) as GoFishState;
    expect(s.hands[1]).toHaveLength(3);
    expect(s.hands[2]).toEqual([c(2)]);
    expect(s.current).toBe(1);
  });

  it('Go Fish: you draw; the turn passes to the left unless you drew the rank you asked for', () => {
    const miss = e3.applyMove(mk([[c(7)], [c(2)], [c(9)]], { ocean: [c(5), c(6)] }), {
      kind: 'ask',
      rank: 7,
      from: 3,
    }) as GoFishState;
    expect(miss.hands[1]).toHaveLength(2);
    expect(miss.current).toBe(2);
    const lucky = e3.applyMove(mk([[c(7)], [c(2)], [c(9)]], { ocean: [c(7, 'hearts'), c(6)] }), {
      kind: 'ask',
      rank: 7,
      from: 2,
    }) as GoFishState;
    expect(lucky.last?.lucky).toBe(true);
    expect(lucky.current).toBe(1);
  });

  it('four of a rank is laid down as a book', () => {
    const s = e.applyMove(mk([set(9, 3), [c(9, 'clubs'), c(2)]]), {
      kind: 'ask',
      rank: 9,
      from: 2,
    }) as GoFishState;
    expect(s.books[1]).toEqual([9]);
    expect(s.hands[1]).toHaveLength(0);
  });

  it('a player with an empty hand draws one when their turn comes; with nothing to draw they sit out', () => {
    const s = e3.applyMove(mk([[c(7)], [c(7, 'hearts')], [c(3)]], { ocean: [c(4)] }), {
      kind: 'ask',
      rank: 7,
      from: 2,
    }) as GoFishState;
    expect(s.current).toBe(1);
    const out = e3.applyMove(mk([[c(7)], [c(2)], [c(3)]]), { kind: 'ask', rank: 7, from: 2 }) as GoFishState;
    expect(out.current).toBe(2);
  });
});

describe('the end', () => {
  it('ends when all 13 books are down; the most books wins, a shared top is a draw', () => {
    const books2 = { 1: [2, 3, 4, 5, 6, 7], 2: [8, 9, 10, 11, 12, 13] };
    const s = e.applyMove(mk([set(14, 3), [c(14, 'clubs')]], { books: books2 }), {
      kind: 'ask',
      rank: 14,
      from: 2,
    }) as GoFishState;
    expect(s.books[1].length + s.books[2].length).toBe(RANKS);
    expect(e.getStatus(s)).toEqual({ state: 'won', winner: 1 });
    expect(e.legalMoves(s)).toEqual([]);
    const tie = {
      ...s,
      books: { 1: [2, 3, 4, 5, 6], 2: [7, 8, 9, 10], 3: [11, 12, 13, 14] },
      players: 3 as const,
      hands: { ...s.hands, 3: [] },
      asked: { ...s.asked, 3: [] },
    };
    expect(e3.getStatus(tie)).toEqual({ state: 'won', winner: 1 });
  });

  for (const n of [2, 3, 4] as const) {
    it(`computers finish a game with ${n} players, keep 52 cards and make 13 books`, () => {
      const eng = createGoFish(n, 30 + n);
      const rnd = seeded(n);
      let s = eng.initialState();
      for (let i = 0; i < 2000 && eng.getStatus(s).state === 'playing'; i++) {
        const mv = i % 2 ? chooseMove(s, 'easy', rnd) : getBestMove(s);
        expect(eng.legalMoves(s)).toContainEqual(mv);
        s = eng.applyMove(s, mv) as GoFishState;
        expect(total(s)).toBe(52);
      }
      expect(eng.getStatus(s).state).not.toBe('playing');
      expect(seatsIn(s).reduce((k, p) => k + s.books[p].length, 0)).toBe(RANKS);
    });
  }

  it('the computer asks for a rank someone has asked about, from that player', () => {
    const s = mk([[c(4), c(8)], [c(2)], [c(9)]], { asked: { 1: [], 2: [], 3: [8] } });
    expect(getBestMove(s)).toEqual({ kind: 'ask', rank: 8, from: 3 });
  });
});
