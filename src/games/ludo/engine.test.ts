import { describe, expect, it } from 'vitest';
import { seeded } from '../harness';
import { chooseMove, getBestMove } from './ai';
import {
  BANGLA_RULES,
  createLudo,
  HOME,
  LAST_TRACK,
  type LudoRules,
  type LudoSetup,
  type LudoState,
  movesFor,
  SAFE_SQUARES,
  STARS,
  START,
  seating,
  TRACK,
  trackSquare,
  YARD,
} from './engine';

const two: LudoSetup = { players: 2, twoColours: false, rules: BANGLA_RULES };
const e = createLudo(two, 1);
const yard = [YARD, YARD, YARD, YARD];
const done = [HOME, HOME, HOME, HOME];

/** A two-player position (red = seat 1, yellow = seat 2) with `dice` waiting for red. */
function pos(
  red: number[],
  yellow: number[],
  dice: number | null,
  rules: Partial<LudoRules> = {},
): LudoState {
  const s = createLudo({ ...two, rules: { ...BANGLA_RULES, ...rules } }, 1).initialState();
  return { ...s, tokens: [red, yard.slice(), yellow, yard.slice()], dice };
}
const move = (token: number, pair = false) => ({ kind: 'move' as const, colour: 0 as const, token, pair });

describe('the board', () => {
  it('has 52 track squares, a start square per colour 13 apart, and a star eight on from each', () => {
    expect(START).toEqual([0, 13, 26, 39]);
    expect(STARS).toEqual([8, 21, 34, 47]);
    expect(SAFE_SQUARES.size).toBe(8);
    expect(trackSquare(2, 0)).toBe(26);
    expect(trackSquare(3, 20)).toBe((39 + 20) % TRACK);
  });

  it('turns into the home column two squares before the start square', () => {
    // red's last track square is 50; 51 (the square before its start) is never stepped on by red
    expect(trackSquare(0, LAST_TRACK)).toBe(50);
    expect(trackSquare(0, LAST_TRACK + 1)).toBeNull();
    expect(trackSquare(0, YARD)).toBeNull();
    expect(trackSquare(0, HOME)).toBeNull();
  });

  it('seats 2, 3 or 4 players; two players can each take two opposite colours', () => {
    expect(seating(two)).toEqual({ colours: [0, 2], owner: [1, 0, 2, 0] });
    expect(seating({ ...two, twoColours: true })).toEqual({ colours: [0, 1, 2, 3], owner: [1, 2, 1, 2] });
    expect(seating({ ...two, players: 3 }).colours).toEqual([0, 1, 2]);
    expect(seating({ ...two, players: 4 }).owner).toEqual([1, 2, 3, 4]);
  });
});

describe('entering and sixes', () => {
  it('needs a six to bring a token out, onto its start square', () => {
    expect(movesFor(pos(yard, yard, 5), 5)).toEqual([]);
    const s = e.applyMove(pos(yard, yard, 6), move(0)) as LudoState;
    expect(s.tokens[0][0]).toBe(0);
    // a six earns another roll: still red
    expect(s.turn).toBe(0);
    expect(s.dice).toBeNull();
  });

  it('lists identical moves once (any one of the tokens in the yard)', () => {
    expect(movesFor(pos(yard, yard, 6), 6)).toHaveLength(1);
  });

  it('a third six in a row is not played and the turn passes', () => {
    const s = { ...pos([5, YARD, YARD, YARD], yard, null), sixes: 2 };
    // find a seed whose roll is a six
    let seed = 0;
    for (; seed < 500; seed++) {
      const r = e.applyMove({ ...s, seed }, { kind: 'roll' }) as LudoState;
      if (r.last?.roll === 6) break;
    }
    const after = e.applyMove({ ...s, seed }, { kind: 'roll' }) as LudoState;
    expect(after.last?.note).toMatch(/third six/);
    expect(after.turn).toBe(1);
    expect(after.tokens[0][0]).toBe(5);
    // with the rule off the six is played as usual
    const off = e.applyMove(
      { ...s, seed, setup: { ...two, rules: { ...BANGLA_RULES, threeSixes: false } } },
      {
        kind: 'roll',
      },
    ) as LudoState;
    expect(off.dice).toBe(6);
  });

  it('with no move, a roll passes the turn, but a six still rolls again', () => {
    let seed = 0;
    const s = pos(yard, yard, null);
    for (; seed < 500; seed++)
      if ((e.applyMove({ ...s, seed }, { kind: 'roll' }) as LudoState).last?.roll !== 6) break;
    expect((e.applyMove({ ...s, seed }, { kind: 'roll' }) as LudoState).turn).toBe(1);
  });
});

describe('capturing', () => {
  it('landing on a lone opponent sends it to its yard and earns another roll', () => {
    // red at 12 and 20; yellow's token sits on absolute 15 (its progress 41), an ordinary square
    const s = e.applyMove(pos([12, 20, YARD, YARD], [41, YARD, YARD, YARD], 3), move(0)) as LudoState;
    expect(s.tokens[2][0]).toBe(YARD);
    expect(s.turn).toBe(0);
    expect(s.last?.note).toMatch(/captures/);
  });

  it('never captures on a safe square', () => {
    // absolute 8 is a star; yellow's progress 34 puts it there
    const s = e.applyMove(pos([4, 20, YARD, YARD], [34, YARD, YARD, YARD], 4), move(0)) as LudoState;
    expect(s.tokens[2][0]).toBe(34);
    expect(s.tokens[0][0]).toBe(8);
  });

  it('a player with only one token out cannot capture (Bangla rule), unless the rule is off', () => {
    const lone = e.applyMove(pos([12, YARD, YARD, YARD], [41, YARD, YARD, YARD], 3), move(0)) as LudoState;
    expect(lone.tokens[2][0]).toBe(41);
    const off = e.applyMove(
      pos([12, YARD, YARD, YARD], [41, YARD, YARD, YARD], 3, { twoToCapture: false }),
      move(0),
    ) as LudoState;
    expect(off.tokens[2][0]).toBe(YARD);
  });

  it('without the capture bonus the turn passes after a capture', () => {
    const s = e.applyMove(
      pos([12, 20, YARD, YARD], [41, YARD, YARD, YARD], 3, { captureBonus: false }),
      move(0),
    ) as LudoState;
    expect(s.turn).toBe(1);
  });
});

describe('pairs (জোড়)', () => {
  it('an opponent pair cannot be passed or landed on by a single token', () => {
    // yellow pair on absolute 15 (progress 41), red single at 12 with other red out
    const s = pos([12, 30, YARD, YARD], [41, 41, YARD, YARD], 5);
    expect(movesFor(s, 5).some((m) => m.token === 0)).toBe(false);
    expect(movesFor({ ...s, dice: 2 }, 2).some((m) => m.token === 0)).toBe(true);
  });

  it('a pair moves only on an even roll, half the roll each, and captures where it lands', () => {
    const s = pos([12, 12, YARD, YARD], [41, YARD, YARD, YARD], 6);
    const pairMove = movesFor(s, 6).find((m) => m.pair);
    expect(pairMove).toBeDefined();
    expect(movesFor({ ...s, dice: 5 }, 5).some((m) => m.pair)).toBe(false);
    const after = e.applyMove(s, move(0, true)) as LudoState;
    expect(after.tokens[0].slice(0, 2)).toEqual([15, 15]);
    expect(after.tokens[2][0]).toBe(YARD);
  });

  it('a pair jumps an opponent pair and can capture a pair', () => {
    // red pair at 12 jumps the yellow pair on 15 and lands on 16
    const s = pos([12, 12, YARD, YARD], [41, 41, YARD, YARD], 8);
    const after = e.applyMove(s, move(0, true)) as LudoState;
    expect(after.tokens[0].slice(0, 2)).toEqual([16, 16]);
    expect(after.tokens[2].slice(0, 2)).toEqual([41, 41]);
    const hit = e.applyMove(pos([12, 12, YARD, YARD], [41, 41, YARD, YARD], 6), move(0, true)) as LudoState;
    expect(hit.tokens[2].slice(0, 2)).toEqual([YARD, YARD]);
  });

  it('pairs mean nothing when the rule is off', () => {
    const s = pos([12, 30, YARD, YARD], [41, 41, YARD, YARD], 5, { pairs: false });
    expect(movesFor(s, 5).some((m) => m.token === 0)).toBe(true);
    expect(movesFor(pos([10, 10, YARD, YARD], yard, 6, { pairs: false }), 6).some((m) => m.pair)).toBe(false);
  });
});

describe('finishing', () => {
  it('needs the exact number to reach the centre', () => {
    const s = pos([54, HOME, HOME, HOME], yard, 3);
    expect(movesFor(s, 3)).toEqual([]);
    expect(movesFor({ ...s, dice: 2 }, 2)).toHaveLength(1);
  });

  it('two players: the first home wins and the game ends', () => {
    const s = e.applyMove(pos([54, HOME, HOME, HOME], [10, YARD, YARD, YARD], 2), move(0)) as LudoState;
    expect(e.getStatus(s)).toEqual({ state: 'won', winner: 1 });
    expect(e.legalMoves(s)).toEqual([]);
  });

  it('four players play on for places after the first finishes', () => {
    const four = createLudo({ players: 4, twoColours: false, rules: BANGLA_RULES }, 2);
    const s0 = four.initialState();
    const s: LudoState = {
      ...s0,
      tokens: [[54, HOME, HOME, HOME], [10, YARD, YARD, YARD], yard, yard],
      dice: 2,
    };
    const after = four.applyMove(s, move(0)) as LudoState;
    expect(after.finished).toEqual([1]);
    expect(four.getStatus(after).state).toBe('playing');
    expect(after.turn).toBe(1);
    // with play-on off the game ends at once
    const quick = four.applyMove(
      { ...s, setup: { ...s.setup, rules: { ...BANGLA_RULES, playOn: false } } },
      move(0),
    ) as LudoState;
    expect(four.getStatus(quick)).toEqual({ state: 'won', winner: 1 });
  });

  it('two colours each: a player wins only when both colours are home', () => {
    const tc = createLudo({ players: 2, twoColours: true, rules: BANGLA_RULES }, 3);
    const s0 = tc.initialState();
    const s: LudoState = {
      ...s0,
      tokens: [[54, HOME, HOME, HOME], yard, [10, YARD, YARD, YARD], yard],
      dice: 2,
    };
    const after = tc.applyMove(s, move(0)) as LudoState;
    expect(tc.getStatus(after).state).toBe('playing');
    const s2: LudoState = { ...s0, tokens: [[54, HOME, HOME, HOME], yard, done, yard], dice: 2 };
    expect(tc.getStatus(tc.applyMove(s2, move(0)) as LudoState)).toEqual({ state: 'won', winner: 1 });
  });
});

describe('whole games', () => {
  for (const setup of [
    two,
    { players: 3, twoColours: false, rules: BANGLA_RULES },
    { players: 4, twoColours: false, rules: BANGLA_RULES },
    { players: 2, twoColours: true, rules: BANGLA_RULES },
    { players: 4, twoColours: false, rules: { ...BANGLA_RULES, pairs: false, twoToCapture: false } },
  ] as LudoSetup[]) {
    it(`computer against computer finishes (${setup.players} players${setup.twoColours ? ', two colours each' : ''})`, () => {
      const eng = createLudo(setup, 11);
      const rnd = seeded(4);
      let s = eng.initialState();
      for (let i = 0; i < 20000 && eng.getStatus(s).state === 'playing'; i++) {
        const m = i % 3 === 0 ? chooseMove(s, 'easy', rnd) : getBestMove(s);
        expect(eng.legalMoves(s)).toContainEqual(m);
        s = eng.applyMove(s, m) as LudoState;
        for (const row of s.tokens) expect(row).toHaveLength(4);
      }
      expect(eng.getStatus(s).state).toBe('won');
      if (setup.rules.playOn) expect(new Set(s.finished).size).toBe(setup.players);
    }, 60000);
  }
});
