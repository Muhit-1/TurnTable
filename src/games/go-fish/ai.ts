import type { SeatId } from '../../shared/engine';
import { type Level, maybeRandom } from '../../shared/level';
import { countRank, type GoFishMove, type GoFishState, goFishEngine, ranksHeld, seatsIn } from './engine';

/**
 * Ask for a rank someone has shown they hold (they asked for it), from that player; otherwise ask for the rank
 * held most often, from the player with the most cards.
 */
export function getBestMove(s: GoFishState): GoFishMove {
  const me = s.current;
  const others = seatsIn(s).filter((p) => p !== me && s.hands[p].length > 0);
  const held = ranksHeld(s.hands[me]);
  for (const r of [...held].sort((a, b) => countRank(s.hands[me], b) - countRank(s.hands[me], a))) {
    const who = others.find((p) => s.asked[p].includes(r));
    if (who !== undefined) return { kind: 'ask', rank: r, from: who };
  }
  let best = held[0];
  for (const r of held) if (countRank(s.hands[me], r) > countRank(s.hands[me], best)) best = r;
  const from = others.reduce((a, b) => (s.hands[b].length > s.hands[a].length ? b : a), others[0]) as SeatId;
  return { kind: 'ask', rank: best, from };
}

export function chooseMove(s: GoFishState, level: Level, random: () => number = Math.random): GoFishMove {
  return maybeRandom(level, getBestMove(s), goFishEngine.legalMoves(s), random);
}
