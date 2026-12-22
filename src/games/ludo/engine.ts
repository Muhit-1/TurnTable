import type { GameEngine, Outcome, SeatId } from '../../shared/engine';
import { nextInt, randomSeed } from '../../shared/rng';

/**
 * Ludo (লুডু) as it is played in Bangladesh.
 *
 * The board: a cross of 52 track squares around four yards, a home column (পাকা ঘর) of five squares for each
 * colour, and the centre. Colours sit clockwise: red, green, yellow, blue, and play goes clockwise.
 * Each colour enters on its own start square (the stoppage, স্টপেজ). The start squares and the four star
 * squares (eight squares on from each start) are safe: nobody is captured there.
 *
 * A token's progress is counted from its own start square:
 *   -1 in the yard · 0..50 on the shared track · 51..55 in its home column · 56 home (the centre).
 * It turns into its home column from square 50, two squares before its own start square.
 *
 * The Bangla rules (each can be switched off, because they differ between families):
 *  - pairs (জোড়): two tokens of one colour on one ordinary square are a pair. An opponent's single token
 *    can neither land on nor pass a pair. A pair moves together only on an even roll, half the roll each, and
 *    can jump other pairs and capture a pair (or a single) where it lands.
 *  - captureBonus (মারতি দান): capturing earns another roll.
 *  - threeSixes: a third six in a row is not played and the turn passes (দান বাতিল).
 *  - twoToCapture: a player with a single token out on the board cannot capture; it shares the square instead.
 *  - playOn: after the first player finishes, the others play on for second and third place.
 * Always: a six brings a token out onto its start square; a six earns another roll; a captured token goes back
 * to its yard; a token needs the exact number to reach the centre.
 */

export type Colour = 0 | 1 | 2 | 3;
export const COLOUR_NAMES = ['Red', 'Green', 'Yellow', 'Blue'] as const;
export const TRACK = 52;
export const TOKENS = 4;
export const YARD = -1;
export const LAST_TRACK = 50;
export const HOME = 56;
export const MAX_SIXES = 3;
/** Absolute track square each colour enters on. */
export const START: readonly number[] = [0, 13, 26, 39];
/** Star squares, eight on from each start. */
export const STARS: readonly number[] = [8, 21, 34, 47];
export const SAFE_SQUARES: ReadonlySet<number> = new Set([...START, ...STARS]);

export interface LudoRules {
  pairs: boolean;
  captureBonus: boolean;
  threeSixes: boolean;
  twoToCapture: boolean;
  playOn: boolean;
}
export const BANGLA_RULES: LudoRules = {
  pairs: true,
  captureBonus: true,
  threeSixes: true,
  twoToCapture: true,
  playOn: true,
};

export interface LudoSetup {
  players: 2 | 3 | 4;
  /** Two players only: each plays two colours, diagonally opposite (eight tokens each). */
  twoColours: boolean;
  rules: LudoRules;
}
export const DEFAULT_SETUP: LudoSetup = { players: 2, twoColours: false, rules: BANGLA_RULES };

export type LudoMove = { kind: 'roll' } | { kind: 'move'; colour: Colour; token: number; pair?: boolean };

export interface LudoState {
  setup: LudoSetup;
  /** colours in play, in turn order */
  colours: Colour[];
  /** owner[colour]: the seat that plays it, or 0 when the colour is not in this game */
  owner: (SeatId | 0)[];
  tokens: number[][];
  /** index into `colours` of the colour to play */
  turn: number;
  /** the roll waiting to be played, or null when the player must roll */
  dice: number | null;
  /** sixes rolled in a row this turn */
  sixes: number;
  seed: number;
  /** seats in the order they finished */
  finished: SeatId[];
  over: boolean;
  last: { colour: Colour; roll: number; note: string } | null;
}

/** Which colours are in play and who plays each. */
export function seating(setup: LudoSetup): { colours: Colour[]; owner: (SeatId | 0)[] } {
  if (setup.players === 4) return { colours: [0, 1, 2, 3], owner: [1, 2, 3, 4] };
  if (setup.players === 3) return { colours: [0, 1, 2], owner: [1, 2, 3, 0] };
  if (setup.twoColours) return { colours: [0, 1, 2, 3], owner: [1, 2, 1, 2] };
  return { colours: [0, 2], owner: [1, 0, 2, 0] };
}

/** The seats in a game with this setup. */
export const seatsOf = (setup: LudoSetup): SeatId[] =>
  setup.players === 4 ? [1, 2, 3, 4] : setup.players === 3 ? [1, 2, 3] : [1, 2];

/** Absolute track square of a token, or null when it is in the yard, its home column or home. */
export function trackSquare(colour: Colour, progress: number): number | null {
  if (progress < 0 || progress > LAST_TRACK) return null;
  return (START[colour] + progress) % TRACK;
}

const colourOf = (s: LudoState): Colour => s.colours[s.turn];
export const currentSeat = (s: LudoState): SeatId => s.owner[colourOf(s)] as SeatId;
const colourDone = (s: LudoState, c: Colour) => s.tokens[c].every((p) => p === HOME);
const seatDone = (s: LudoState, seat: SeatId) => s.finished.includes(seat);

/** Tokens of colour `c` standing on absolute square `sq`. */
function countAt(s: LudoState, c: Colour, sq: number): number {
  let n = 0;
  for (const p of s.tokens[c]) if (trackSquare(c, p) === sq) n++;
  return n;
}

/** A pair (or two pairs) of another seat's colour on `sq` stops `seat`'s single tokens. */
function blockedFor(s: LudoState, seat: SeatId, sq: number): boolean {
  if (!s.setup.rules.pairs || SAFE_SQUARES.has(sq)) return false;
  return s.colours.some((c) => {
    if (s.owner[c] === seat) return false;
    const n = countAt(s, c, sq);
    return n >= 2 && n % 2 === 0;
  });
}

/** Tokens a seat has out on the board (track or home column). */
function onBoard(s: LudoState, seat: SeatId): number {
  let n = 0;
  for (const c of s.colours)
    if (s.owner[c] === seat) for (const p of s.tokens[c]) if (p >= 0 && p < HOME) n++;
  return n;
}

/** Every token move the colour to play could make with roll `d` (identical moves listed once). */
export function movesFor(s: LudoState, d: number): Extract<LudoMove, { kind: 'move' }>[] {
  const c = colourOf(s);
  const seat = s.owner[c] as SeatId;
  const out: Extract<LudoMove, { kind: 'move' }>[] = [];
  const seenSingle = new Set<number>();
  const seenPair = new Set<number>();
  s.tokens[c].forEach((p, t) => {
    if (p === HOME) return;
    // one token
    if (!seenSingle.has(p)) {
      let ok = false;
      if (p === YARD) ok = d === 6;
      else if (p + d <= HOME) {
        ok = true;
        for (let k = 1; k <= d && ok; k++) {
          const sq = trackSquare(c, p + k);
          if (sq !== null && blockedFor(s, seat, sq)) ok = false;
        }
      }
      if (ok) {
        seenSingle.add(p);
        out.push({ kind: 'move', colour: c, token: t });
      }
    }
    // a pair: two of this colour on one square, an even roll, half each; pairs jump pairs
    if (s.setup.rules.pairs && p >= 0 && d % 2 === 0 && !seenPair.has(p) && p + d / 2 <= HOME) {
      const partner = s.tokens[c].findIndex((q, u) => u !== t && q === p);
      if (partner >= 0) {
        seenPair.add(p);
        out.push({ kind: 'move', colour: c, token: t, pair: true });
      }
    }
  });
  return out;
}

/** The next colour to play after the current one, skipping finished colours and seats. */
function advance(s: LudoState): number {
  for (let k = 1; k <= s.colours.length; k++) {
    const i = (s.turn + k) % s.colours.length;
    const c = s.colours[i];
    if (!colourDone(s, c) && !seatDone(s, s.owner[c] as SeatId)) return i;
  }
  return s.turn;
}

function apply(s: LudoState, move: Extract<LudoMove, { kind: 'move' }>, d: number): LudoState {
  const c = move.colour;
  const seat = s.owner[c] as SeatId;
  const tokens = s.tokens.map((row) => row.slice());
  const from = tokens[c][move.token];
  const step = move.pair ? d / 2 : d;
  const to = from === YARD ? 0 : from + step;
  const notes: string[] = [];
  if (move.pair) {
    const partner = tokens[c].findIndex((q, u) => u !== move.token && q === from);
    tokens[c][partner] = to;
  }
  tokens[c][move.token] = to;
  if (from === YARD) notes.push('brings a token out');
  else if (to === HOME) notes.push(move.pair ? 'takes a pair home' : 'takes a token home');
  else if (move.pair) notes.push(`moves a pair ${step}`);

  // captures: only on the shared track, never on a safe square
  let captured = 0;
  const sq = trackSquare(c, to);
  if (sq !== null && !SAFE_SQUARES.has(sq)) {
    const mayCapture = move.pair || !s.setup.rules.twoToCapture || onBoard(s, seat) >= 2;
    if (mayCapture) {
      for (const oc of s.colours) {
        if (s.owner[oc] === seat) continue;
        tokens[oc] = tokens[oc].map((p) => {
          if (trackSquare(oc, p) !== sq) return p;
          captured++;
          return YARD;
        });
      }
    }
  }
  if (captured) notes.push(captured === 1 ? 'captures a token' : `captures ${captured} tokens`);

  let next: LudoState = { ...s, tokens, dice: null };
  // finishing: a seat is done when all of its colours are home
  const finished = s.finished.slice();
  const seatColours = s.colours.filter((oc) => s.owner[oc] === seat);
  if (!finished.includes(seat) && seatColours.every((oc) => tokens[oc].every((p) => p === HOME))) {
    finished.push(seat);
    notes.push(
      finished.length === 1
        ? 'finishes first'
        : `finishes ${['', 'first', 'second', 'third'][finished.length]}`,
    );
  }
  const seats = [...new Set(s.colours.map((oc) => s.owner[oc] as SeatId))];
  const left = seats.filter((x) => !finished.includes(x));
  const over = (!s.setup.rules.playOn && finished.length > 0) || left.length <= 1;
  if (over && s.setup.rules.playOn && left.length === 1) finished.push(left[0]);
  next = { ...next, finished, over };
  next.last = { colour: c, roll: d, note: notes.join(' and ') || `moves ${d}` };
  if (over) return { ...next, sixes: 0 };

  const extra = d === 6 || (captured > 0 && s.setup.rules.captureBonus);
  const canGoOn = !colourDone(next, c) && !seatDone(next, seat);
  if (extra && canGoOn) return { ...next, sixes: d === 6 ? s.sixes : 0 };
  return { ...next, turn: advance(next), sixes: 0 };
}

export function createLudo(
  setup: LudoSetup = DEFAULT_SETUP,
  fixedSeed?: number,
): GameEngine<LudoState, LudoMove, unknown, SeatId> {
  const engine: GameEngine<LudoState, LudoMove, unknown, SeatId> = {
    initialState: () => {
      const { colours, owner } = seating(setup);
      return {
        setup,
        colours,
        owner,
        tokens: [0, 1, 2, 3].map(() => Array(TOKENS).fill(YARD)),
        turn: 0,
        dice: null,
        sixes: 0,
        seed: fixedSeed ?? randomSeed(),
        finished: [],
        over: false,
        last: null,
      };
    },
    currentPlayer: (s) => currentSeat(s),
    legalMoves(s) {
      if (s.over) return [];
      if (s.dice === null) return [{ kind: 'roll' }];
      return movesFor(s, s.dice);
    },
    applyMove(s, move) {
      if (s.over || !move) return null;
      const c = colourOf(s);
      if (move.kind === 'roll') {
        if (s.dice !== null) return null;
        const [r, seed] = nextInt(s.seed, 6);
        const d = r + 1;
        const sixes = d === 6 ? s.sixes + 1 : 0;
        if (s.setup.rules.threeSixes && sixes >= MAX_SIXES) {
          return {
            ...s,
            seed,
            dice: null,
            sixes: 0,
            turn: advance(s),
            last: { colour: c, roll: d, note: 'a third six in a row: the turn passes' },
          };
        }
        const rolled: LudoState = { ...s, seed, dice: d, sixes };
        if (movesFor(rolled, d).length > 0)
          return { ...rolled, last: { colour: c, roll: d, note: 'rolled' } };
        if (d === 6) {
          return {
            ...rolled,
            dice: null,
            last: { colour: c, roll: d, note: 'cannot move, but rolls again' },
          };
        }
        return {
          ...rolled,
          dice: null,
          sixes: 0,
          turn: advance(rolled),
          last: { colour: c, roll: d, note: 'cannot move' },
        };
      }
      if (move.kind !== 'move' || s.dice === null || move.colour !== c) return null;
      const legal = movesFor(s, s.dice).find((m) => m.token === move.token && !!m.pair === !!move.pair);
      // an equivalent token (the same square) is accepted too
      const same =
        legal ??
        movesFor(s, s.dice).find(
          (m) => !!m.pair === !!move.pair && s.tokens[c][m.token] === s.tokens[c][move.token],
        );
      if (!same) return null;
      return apply(s, { ...same, token: move.token }, s.dice);
    },
    getStatus(s): Outcome<unknown, SeatId> {
      return s.over ? { state: 'won', winner: s.finished[0] } : { state: 'playing' };
    },
  };
  return engine;
}

export const ludoEngine = createLudo();
