import type { GameEngine, Outcome, PlayerCount, SeatId } from '../../shared/engine';
import { randomSeed, shuffle } from '../../shared/rng';

/**
 * Uno-style matching with the full official rules, for 2 to 4 players on one device.
 *
 *  - 108 cards; seven each. The dealer is the last seat; seat 1 (on the dealer's left) starts.
 *  - The first card turned up acts as if the dealer had played it: Skip skips seat 1, Reverse reverses play
 *    (with two players it acts as a Skip), Draw Two makes seat 1 draw two and miss the turn, a Wild lets seat 1
 *    choose the colour. A Wild Draw Four is put back and another card is turned up.
 *  - Match the top card by colour, number or symbol, or play a Wild. With no playable card you draw one; a drawn
 *    card that can be played may be played at once, or kept.
 *  - Skip: the next player misses a turn. Reverse: play changes direction (two players: acts as a Skip).
 *    Draw Two: the next player draws two and misses the turn. No stacking.
 *  - Wild Draw Four may only be played when you hold no card of the current colour, but you can bluff:
 *    the next player either accepts (draws four and misses the turn) or challenges. A challenge against an
 *    illegal Wild Draw Four makes its player draw four instead and the challenger plays on; against a legal one
 *    the challenger draws six and misses the turn.
 *  - UNO: playing your second-to-last card, you must call "UNO". If you do not, the next player can catch you
 *    before doing anything else, and you draw two.
 *  - The round ends when a player has no cards. (A last Draw Two or Wild Draw Four still makes the next player
 *    draw.) The winner scores the cards left in everyone else's hands: numbers at face value, Skip, Reverse
 *    and Draw Two 20, Wilds 50. The first to 500 points wins the match.
 */

export const COLORS = ['red', 'yellow', 'green', 'blue'] as const;
export type Color = (typeof COLORS)[number];
export type Value = number | 'skip' | 'reverse' | 'draw2' | 'wild' | 'wild4';

export interface UnoCard {
  /** wild cards have no colour until played */
  color: Color | null;
  value: Value;
}

export const HAND_SIZE = 7;
export const MATCH_POINTS = 500;
export const isWild = (c: UnoCard) => c.value === 'wild' || c.value === 'wild4';

/** The 108-card deck: per colour one 0, two each of 1-9, skip, reverse, draw two; plus 4 wild and 4 wild draw four. */
export function unoDeck(): UnoCard[] {
  const deck: UnoCard[] = [];
  for (const color of COLORS) {
    deck.push({ color, value: 0 });
    for (let n = 1; n <= 9; n++) deck.push({ color, value: n }, { color, value: n });
    for (const value of ['skip', 'reverse', 'draw2'] as const) deck.push({ color, value }, { color, value });
  }
  for (let i = 0; i < 4; i++) deck.push({ color: null, value: 'wild' }, { color: null, value: 'wild4' });
  return deck;
}

/** What a card is worth to the winner of a round. */
export const cardPoints = (c: UnoCard) =>
  typeof c.value === 'number' ? c.value : c.value === 'wild' || c.value === 'wild4' ? 50 : 20;

export type UnoMove =
  /** `uno`: the call made while playing your second-to-last card */
  | { kind: 'play'; index: number; color?: Color; uno?: boolean }
  /** draw one card (only when nothing in hand is playable) */
  | { kind: 'draw' }
  /** after drawing a playable card, keep it */
  | { kind: 'pass' }
  /** the first card turned up was a Wild: seat 1 names the colour */
  | { kind: 'color'; color: Color }
  /** answers to a Wild Draw Four played on you */
  | { kind: 'accept' }
  | { kind: 'challenge' }
  /** the previous player went down to one card without calling UNO */
  | { kind: 'catch' };

export interface UnoState {
  players: PlayerCount;
  /** hands[seat - 1] */
  hands: UnoCard[][];
  drawPile: UnoCard[];
  /** the top card is the last element */
  discard: UnoCard[];
  /** active colour (differs from the top card's colour after a wild) */
  color: Color;
  direction: 1 | -1;
  current: SeatId;
  /** index in the current hand of a card just drawn that may still be played */
  drawn: number | null;
  /** a decision the current player must make before anything else */
  pending: null | { kind: 'color' } | { kind: 'wild4'; by: SeatId; legal: boolean };
  /** a player who went down to one card without calling UNO and can still be caught */
  unoDue: SeatId | null;
  seed: number;
  winner: SeatId | null;
  /** points the winner scored this round */
  points: number;
  last: string;
}

export const handOf = (s: Pick<UnoState, 'hands'>, seat: SeatId) => s.hands[seat - 1];
export const topCard = (s: Pick<UnoState, 'discard'>) => s.discard[s.discard.length - 1];

/** The seat `steps` places on from `seat` in the current direction. */
export function nextSeat(s: Pick<UnoState, 'players' | 'direction'>, seat: SeatId, steps = 1): SeatId {
  const n = s.players;
  return (((((seat - 1 + s.direction * steps) % n) + n) % n) + 1) as SeatId;
}

export function canPlay(card: UnoCard, s: Pick<UnoState, 'discard' | 'color'>): boolean {
  if (isWild(card)) return true;
  const top = topCard(s);
  return card.color === s.color || card.value === top.value;
}

export const playableIndexes = (s: UnoState, seat: SeatId = s.current) =>
  handOf(s, seat).flatMap((c, i) => (canPlay(c, s) ? [i] : []));

function setHand(s: UnoState, seat: SeatId, hand: UnoCard[]): UnoState {
  const hands = s.hands.slice();
  hands[seat - 1] = hand;
  return { ...s, hands };
}

/** Takes `n` cards from the draw pile, reshuffling the discard pile (minus its top card) if needed. */
function draw(s: UnoState, seat: SeatId, n: number): UnoState {
  let cur = s;
  const got: UnoCard[] = [];
  for (let i = 0; i < n; i++) {
    if (cur.drawPile.length === 0) {
      if (cur.discard.length <= 1) break; // nothing left anywhere
      const top = cur.discard[cur.discard.length - 1];
      // wilds go back into the pile without the colour they were given
      const back = cur.discard.slice(0, -1).map((c) => (isWild(c) ? { ...c, color: null } : c));
      const [shuffled, seed] = shuffle(back, cur.seed);
      cur = { ...cur, drawPile: shuffled, discard: [top], seed };
    }
    got.push(cur.drawPile[0]);
    cur = { ...cur, drawPile: cur.drawPile.slice(1) };
  }
  return setHand(cur, seat, [...handOf(cur, seat), ...got]);
}

/** The round is over: the winner scores everyone else's cards. */
function finish(s: UnoState, winner: SeatId, note: string): UnoState {
  let points = 0;
  s.hands.forEach((h, i) => {
    if (i !== winner - 1) for (const c of h) points += cardPoints(c);
  });
  return {
    ...s,
    winner,
    points,
    pending: null,
    drawn: null,
    unoDue: null,
    last: `${note} Round over: ${points} points.`,
  };
}

export function createUno(
  players: PlayerCount = 2,
  fixedSeed?: number,
): GameEngine<UnoState, UnoMove, unknown, SeatId> {
  return {
    initialState() {
      let seed = fixedSeed ?? randomSeed();
      let deck: UnoCard[];
      [deck, seed] = shuffle(unoDeck(), seed);
      const hands = Array.from({ length: players }, (_, i) => deck.slice(i * HAND_SIZE, (i + 1) * HAND_SIZE));
      let rest = deck.slice(players * HAND_SIZE);
      // a Wild Draw Four turned up goes back into the pile and another card is turned
      while (rest[0].value === 'wild4') [rest, seed] = shuffle(rest, seed);
      const first = rest[0];
      rest = rest.slice(1);
      let s: UnoState = {
        players,
        hands,
        drawPile: rest,
        discard: [first],
        color: (first.color ?? 'red') as Color,
        direction: 1,
        current: 1,
        drawn: null,
        pending: null,
        unoDue: null,
        seed,
        winner: null,
        points: 0,
        last: 'Cards dealt.',
      };
      // the first card acts as if the dealer (the last seat) had played it
      if (first.value === 'wild') {
        s = { ...s, pending: { kind: 'color' }, last: 'A Wild was turned up: player 1 chooses the colour.' };
      } else if (first.value === 'skip') {
        s = { ...s, current: 2, last: 'A Skip was turned up: player 1 is skipped.' };
      } else if (first.value === 'draw2') {
        s = {
          ...draw(s, 1, 2),
          current: 2,
          last: 'A Draw Two was turned up: player 1 draws two and is skipped.',
        };
      } else if (first.value === 'reverse') {
        s =
          players === 2
            ? { ...s, current: 2, last: 'A Reverse was turned up: it acts as a Skip.' }
            : {
                ...s,
                direction: -1,
                current: players as SeatId,
                last: 'A Reverse was turned up: play goes the other way.',
              };
      }
      return s;
    },
    currentPlayer: (s) => s.current,
    legalMoves(s) {
      if (s.winner !== null) return [];
      if (s.pending?.kind === 'color') return COLORS.map((color) => ({ kind: 'color' as const, color }));
      if (s.pending?.kind === 'wild4') return [{ kind: 'accept' }, { kind: 'challenge' }];
      const moves: UnoMove[] = [];
      if (s.unoDue !== null && s.drawn === null) moves.push({ kind: 'catch' });
      const hand = handOf(s, s.current);
      const indexes = s.drawn !== null ? (canPlay(hand[s.drawn], s) ? [s.drawn] : []) : playableIndexes(s);
      const calls = hand.length === 2 ? [true, false] : [undefined];
      for (const i of indexes) {
        for (const uno of calls) {
          if (isWild(hand[i])) for (const color of COLORS) moves.push({ kind: 'play', index: i, color, uno });
          else moves.push({ kind: 'play', index: i, uno });
        }
      }
      if (s.drawn !== null) moves.push({ kind: 'pass' });
      else if (indexes.length === 0) moves.push({ kind: 'draw' });
      return moves;
    },
    applyMove(s, move) {
      if (s.winner !== null || !move) return null;
      const me = s.current;
      const nxt = nextSeat(s, me);

      if (s.pending?.kind === 'color') {
        if (move.kind !== 'color' || !(COLORS as readonly string[]).includes(move.color)) return null;
        return { ...s, color: move.color, pending: null, last: `The colour is ${move.color}.` };
      }
      if (s.pending?.kind === 'wild4') {
        const by = s.pending.by;
        if (move.kind === 'accept') {
          return {
            ...draw(s, me, 4),
            pending: null,
            current: nxt,
            last: 'Accepted the Wild Draw Four: drew four.',
          };
        }
        if (move.kind === 'challenge') {
          if (!s.pending.legal) {
            return {
              ...draw(s, by, 4),
              pending: null,
              last: 'Challenge won: the Wild Draw Four was a bluff, so its player draws four.',
            };
          }
          return { ...draw(s, me, 6), pending: null, current: nxt, last: 'Challenge lost: drew six.' };
        }
        return null;
      }

      if (move.kind === 'catch') {
        if (s.unoDue === null || s.drawn !== null) return null;
        return { ...draw(s, s.unoDue, 2), unoDue: null, last: 'Caught! No UNO was called: two cards.' };
      }
      // anything other than catching ends the chance to catch
      const base: UnoState = { ...s, unoDue: null };

      if (move.kind === 'draw') {
        if (s.drawn !== null || playableIndexes(s).length > 0) return null;
        const before = handOf(s, me).length;
        const cur = draw(base, me, 1);
        if (handOf(cur, me).length === before) {
          return { ...cur, current: nxt, last: 'No cards left to draw; the turn passes.' };
        }
        const idx = handOf(cur, me).length - 1;
        if (canPlay(handOf(cur, me)[idx], cur)) return { ...cur, drawn: idx, last: 'Drew a playable card.' };
        return { ...cur, current: nxt, drawn: null, last: 'Drew a card and cannot play it.' };
      }

      if (move.kind === 'pass') {
        if (s.drawn === null) return null;
        return { ...base, current: nxt, drawn: null, last: 'Kept the drawn card.' };
      }

      if (move.kind === 'play') {
        const hand = handOf(s, me);
        if (!Number.isInteger(move.index) || move.index < 0 || move.index >= hand.length) return null;
        if (s.drawn !== null && move.index !== s.drawn) return null;
        const card = hand[move.index];
        if (!canPlay(card, s)) return null;
        if (isWild(card) && !(move.color && (COLORS as readonly string[]).includes(move.color))) return null;
        if (!isWild(card) && move.color !== undefined) return null;
        // legal only with no card of the current colour (it can still be played as a bluff)
        const wild4Legal = !hand.some((c, i) => i !== move.index && c.color === s.color);

        const rest = hand.filter((_, i) => i !== move.index);
        let cur: UnoState = {
          ...setHand(base, me, rest),
          discard: [...s.discard, { ...card, color: isWild(card) ? (move.color as Color) : card.color }],
          color: isWild(card) ? (move.color as Color) : (card.color as Color),
          drawn: null,
          unoDue: rest.length === 1 && !move.uno ? me : null,
        };
        const callNote = rest.length === 1 && move.uno ? ' UNO!' : '';

        if (rest.length === 0) {
          // a last Draw Two or Wild Draw Four still counts against the next player
          if (card.value === 'draw2') cur = draw(cur, nxt, 2);
          if (card.value === 'wild4') cur = draw(cur, nxt, 4);
          return finish(cur, me, 'Played the last card!');
        }
        if (card.value === 'skip') {
          return {
            ...cur,
            current: nextSeat(cur, me, 2),
            last: `Skip: the next player misses a turn.${callNote}`,
          };
        }
        if (card.value === 'reverse') {
          if (s.players === 2) return { ...cur, current: me, last: `Reverse: acts as a Skip.${callNote}` };
          const turned: UnoState = { ...cur, direction: s.direction === 1 ? -1 : 1 };
          return {
            ...turned,
            current: nextSeat(turned, me),
            last: `Reverse: play changes direction.${callNote}`,
          };
        }
        if (card.value === 'draw2') {
          return {
            ...draw(cur, nxt, 2),
            current: nextSeat(cur, me, 2),
            last: `Draw Two: the next player draws two and misses a turn.${callNote}`,
          };
        }
        if (card.value === 'wild4') {
          return {
            ...cur,
            current: nxt,
            pending: { kind: 'wild4', by: me, legal: wild4Legal },
            last: `Wild Draw Four, colour ${move.color}: accept or challenge.${callNote}`,
          };
        }
        const note = card.value === 'wild' ? `Wild: the colour is now ${move.color}.` : 'Played a card.';
        return { ...cur, current: nxt, last: `${note}${callNote}` };
      }
      return null;
    },
    getStatus: (s): Outcome<unknown, SeatId> =>
      s.winner === null ? { state: 'playing' } : { state: 'won', winner: s.winner },
  };
}

export const unoEngine = createUno();
