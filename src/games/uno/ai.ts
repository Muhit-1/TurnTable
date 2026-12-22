import { type Level, maybeRandom } from '../../shared/level';
import {
  COLORS,
  type Color,
  handOf,
  isWild,
  nextSeat,
  type UnoMove,
  type UnoState,
  unoEngine,
} from './engine';

/** How often each level catches a missed UNO and remembers to call its own. */
const CATCH: Record<Level, number> = { easy: 0.3, medium: 0.75, hard: 1 };
const CALL: Record<Level, number> = { easy: 0.7, medium: 0.95, hard: 1 };

const favourite = (s: UnoState): Color => {
  const hand = handOf(s, s.current);
  const count = (c: Color) => hand.filter((x) => x.color === c).length;
  return COLORS.reduce((a, b) => (count(b) > count(a) ? b : a), COLORS[0]);
};

/** Play coloured cards first (action cards when the next player is close to going out), save wilds, pick the colour held most. */
export function getBestMove(s: UnoState): UnoMove {
  if (s.pending?.kind === 'color') return { kind: 'color', color: favourite(s) };
  if (s.pending?.kind === 'wild4') {
    // a player who still holds many cards is more likely to have bluffed
    return handOf(s, s.pending.by).length >= 5 ? { kind: 'challenge' } : { kind: 'accept' };
  }
  const moves = unoEngine.legalMoves(s);
  if (moves.some((m) => m.kind === 'catch')) return { kind: 'catch' };
  const hand = handOf(s, s.current);
  const plays = moves.filter(
    (m): m is Extract<UnoMove, { kind: 'play' }> => m.kind === 'play' && m.uno !== false,
  );
  if (plays.length === 0) return moves.find((m) => m.kind === 'pass' || m.kind === 'draw') ?? moves[0];

  const bestColor = favourite(s);
  const nextHand = handOf(s, nextSeat(s, s.current)).length;
  let best = plays[0];
  let bestScore = Number.NEGATIVE_INFINITY;
  for (const m of plays) {
    const card = hand[m.index];
    let score: number;
    if (isWild(card)) {
      if (m.color !== bestColor) continue;
      score = card.value === 'wild4' ? -30 : -20;
      if (nextHand <= 2) score += 25;
      if (hand.length === 1) score += 100;
    } else {
      const action = typeof card.value !== 'number';
      score = action ? 15 + (nextHand <= 2 ? 20 : 0) : 10 + (card.value as number) / 10;
      if (card.color === bestColor) score += 2;
    }
    if (score > bestScore) {
      bestScore = score;
      best = m;
    }
  }
  return best;
}

export function chooseMove(s: UnoState, level: Level, random: () => number = Math.random): UnoMove {
  const best = getBestMove(s);
  if (best.kind === 'catch') return random() < CATCH[level] ? best : getBestMove({ ...s, unoDue: null });
  if (best.kind !== 'play') return best;
  const call = best.uno === true && random() >= CALL[level] ? { ...best, uno: false } : best;
  const plays = unoEngine
    .legalMoves(s)
    .filter((m) => m.kind === 'play' && (m.uno === undefined || m.uno === call.uno));
  return maybeRandom(level, call, plays, random);
}
