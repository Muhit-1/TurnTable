import { describe, expect, it } from 'vitest';
import type { SeatId } from '../../shared/engine';
import { seeded } from '../harness';
import { chooseMove, getBestMove } from './ai';
import {
  canPlay,
  cardPoints,
  createUno,
  HAND_SIZE,
  handOf,
  nextSeat,
  type UnoCard,
  type UnoState,
  unoDeck,
} from './engine';

const card = (color: UnoCard['color'], value: UnoCard['value']): UnoCard => ({ color, value });
const e2 = createUno(2, 3);
const e3 = createUno(3, 3);
const filler = Array.from({ length: 20 }, (_, i) => card('green', (i % 9) + 1));
/** A position with the given hands; red 5 on top, red active, seat 1 to play. */
function state(hands: UnoCard[][], over: Partial<UnoState> = {}): UnoState {
  return {
    players: hands.length as 2 | 3 | 4,
    hands,
    drawPile: filler.slice(),
    discard: [card('red', 5)],
    color: 'red',
    direction: 1,
    current: 1,
    drawn: null,
    pending: null,
    unoDue: null,
    seed: 1,
    winner: null,
    points: 0,
    last: '',
    ...over,
  };
}
const total = (s: UnoState) => s.hands.flat().length + s.drawPile.length + s.discard.length;

describe('deck and deal', () => {
  it('has the standard 108 cards and the official card values', () => {
    const d = unoDeck();
    expect(d).toHaveLength(108);
    expect(d.filter((c) => c.value === 0)).toHaveLength(4);
    expect(d.filter((c) => c.value === 'wild4')).toHaveLength(4);
    expect(cardPoints(card('red', 7))).toBe(7);
    expect(cardPoints(card('red', 'skip'))).toBe(20);
    expect(cardPoints(card(null, 'wild4'))).toBe(50);
  });

  it('deals seven to each of 2, 3 or 4 players and keeps all 108 cards', () => {
    for (const n of [2, 3, 4] as const) {
      const s = createUno(n, 9).initialState();
      expect(s.hands).toHaveLength(n);
      for (const h of s.hands) expect(h.length).toBeGreaterThanOrEqual(HAND_SIZE);
      expect(total(s)).toBe(108);
      expect(s.discard[0].value).not.toBe('wild4');
    }
  });

  it('the first card turned up takes effect', () => {
    // search seeds for each kind of first card
    const seen = new Set<string>();
    for (let seed = 0; seed < 400 && seen.size < 4; seed++) {
      const s = createUno(3, seed).initialState();
      const v = String(s.discard[0].value);
      if (v === 'skip') expect(s.current).toBe(2);
      if (v === 'draw2') {
        expect(handOf(s, 1)).toHaveLength(9);
        expect(s.current).toBe(2);
      }
      if (v === 'reverse') {
        expect(s.direction).toBe(-1);
        expect(s.current).toBe(3);
      }
      if (v === 'wild') expect(s.pending).toEqual({ kind: 'color' });
      if (['skip', 'draw2', 'reverse', 'wild'].includes(v)) seen.add(v);
    }
    expect(seen.size).toBe(4);
  });
});

describe('playing cards', () => {
  it('matches by colour, number or symbol; wilds always', () => {
    const s = state([[], []]);
    expect(canPlay(card('red', 9), s)).toBe(true);
    expect(canPlay(card('blue', 5), s)).toBe(true);
    expect(canPlay(card('blue', 6), s)).toBe(false);
    expect(canPlay(card(null, 'wild'), s)).toBe(true);
  });

  it('may only draw with nothing playable; a playable drawn card may be played or kept', () => {
    const s = state([[card('blue', 1), card('blue', 2)], [card('blue', 3)]], {
      drawPile: [card('red', 8), ...filler],
    });
    expect(e2.legalMoves(s)).toEqual([{ kind: 'draw' }]);
    const drew = e2.applyMove(s, { kind: 'draw' }) as UnoState;
    expect(drew.drawn).toBe(2);
    expect(e2.legalMoves(drew)).toEqual([{ kind: 'play', index: 2, uno: undefined }, { kind: 'pass' }]);
    expect((e2.applyMove(drew, { kind: 'pass' }) as UnoState).current).toBe(2);
  });

  it('skip and draw two pass over the next player; reverse turns play round with three', () => {
    const hands = [
      [card('red', 'skip'), card('red', 'draw2'), card('red', 'reverse'), card('red', 1)],
      [card('blue', 1)],
      [card('blue', 2)],
    ];
    const skip = e3.applyMove(state(hands), { kind: 'play', index: 0 }) as UnoState;
    expect(skip.current).toBe(3);
    const d2 = e3.applyMove(state(hands), { kind: 'play', index: 1 }) as UnoState;
    expect(handOf(d2, 2)).toHaveLength(3);
    expect(d2.current).toBe(3);
    const rev = e3.applyMove(state(hands), { kind: 'play', index: 2 }) as UnoState;
    expect(rev.direction).toBe(-1);
    expect(rev.current).toBe(3);
    expect(nextSeat(rev, 3)).toBe(2);
    // with two players a reverse acts as a skip
    const two = e2.applyMove(state([hands[0], hands[1]]), { kind: 'play', index: 2 }) as UnoState;
    expect(two.current).toBe(1);
  });
});

describe('wild draw four and the challenge', () => {
  const play4 = (hand: UnoCard[]) =>
    e2.applyMove(state([hand, [card('blue', 1), card('blue', 2)]]), {
      kind: 'play',
      index: 0,
      color: 'blue',
    }) as UnoState;

  it('the next player must accept or challenge', () => {
    const s = play4([card(null, 'wild4'), card('green', 3), card('green', 4)]);
    expect(s.current).toBe(2);
    expect(e2.legalMoves(s)).toEqual([{ kind: 'accept' }, { kind: 'challenge' }]);
    const acc = e2.applyMove(s, { kind: 'accept' }) as UnoState;
    expect(handOf(acc, 2)).toHaveLength(6);
    expect(acc.current).toBe(1);
  });

  it('challenging a legal one costs six cards; a bluff costs its player four', () => {
    const legal = e2.applyMove(play4([card(null, 'wild4'), card('green', 3), card('green', 4)]), {
      kind: 'challenge',
    }) as UnoState;
    expect(handOf(legal, 2)).toHaveLength(8);
    expect(legal.current).toBe(1);
    // the player still held a red card (the colour before), so it was a bluff
    const bluff = e2.applyMove(play4([card(null, 'wild4'), card('red', 3), card('green', 4)]), {
      kind: 'challenge',
    }) as UnoState;
    expect(handOf(bluff, 1)).toHaveLength(6);
    expect(handOf(bluff, 2)).toHaveLength(2);
    expect(bluff.current).toBe(2);
  });
});

describe('calling UNO', () => {
  const hands = () => [
    [card('red', 1), card('red', 2)],
    [card('blue', 5), card('green', 9)],
  ];
  it('a player who forgets can be caught by the next player and draws two', () => {
    const s = e2.applyMove(state(hands()), { kind: 'play', index: 0, uno: false }) as UnoState;
    expect(s.unoDue).toBe(1);
    expect(e2.legalMoves(s)).toContainEqual({ kind: 'catch' });
    const caught = e2.applyMove(s, { kind: 'catch' }) as UnoState;
    expect(handOf(caught, 1)).toHaveLength(3);
    expect(caught.current).toBe(2);
  });

  it('calling UNO, or the next player acting first, means no penalty', () => {
    const ok = e2.applyMove(state(hands()), { kind: 'play', index: 0, uno: true }) as UnoState;
    expect(ok.unoDue).toBeNull();
    const late = e2.applyMove(state(hands()), { kind: 'play', index: 0, uno: false }) as UnoState;
    const moved = e2.applyMove(late, { kind: 'draw' }) as UnoState;
    expect(moved.unoDue).toBeNull();
  });
});

describe('scoring', () => {
  it('the winner scores the cards left in the other hands', () => {
    const s = e3.applyMove(
      state([[card('red', 9)], [card('blue', 7), card(null, 'wild')], [card('green', 'skip')]]),
      { kind: 'play', index: 0 },
    ) as UnoState;
    expect(e3.getStatus(s)).toEqual({ state: 'won', winner: 1 });
    expect(s.points).toBe(7 + 50 + 20);
    expect(e3.legalMoves(s)).toEqual([]);
  });

  it('a last draw two still makes the next player draw', () => {
    const s = e2.applyMove(state([[card('red', 'draw2')], [card('blue', 1)]]), {
      kind: 'play',
      index: 0,
    }) as UnoState;
    expect(handOf(s, 2)).toHaveLength(3);
  });
});

describe('whole games', () => {
  for (const n of [2, 3, 4] as const) {
    it(`computers finish a round with ${n} players and keep 108 cards`, () => {
      const eng = createUno(n, 21 + n);
      const rnd = seeded(n);
      let s = eng.initialState();
      for (let i = 0; i < 3000 && eng.getStatus(s).state === 'playing'; i++) {
        const mv = i % 2 ? chooseMove(s, 'easy', rnd) : getBestMove(s);
        expect(eng.legalMoves(s)).toContainEqual(mv);
        s = eng.applyMove(s, mv) as UnoState;
        expect(total(s)).toBe(108);
      }
      expect(eng.getStatus(s).state).toBe('won');
      expect([1, 2, 3, 4]).toContain(s.winner as SeatId);
    });
  }
});
