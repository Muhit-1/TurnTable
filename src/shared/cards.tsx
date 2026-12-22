import type { CSSProperties, ReactNode } from 'react';
import { type Card, rankLabel, SUIT_SYMBOL } from './deck';

const RANK_NAME: Record<number, string> = {
  2: 'two',
  3: 'three',
  4: 'four',
  5: 'five',
  6: 'six',
  7: 'seven',
  8: 'eight',
  9: 'nine',
  10: 'ten',
  11: 'jack',
  12: 'queen',
  13: 'king',
  14: 'ace',
};
/** "fives", "jacks", "aces" */
export const rankPlural = (rank: number) => (rank === 6 ? 'sixes' : `${RANK_NAME[rank]}s`);
export const rankWord = (rank: number) => RANK_NAME[rank];
const cap = (s: string) => s[0].toUpperCase() + s.slice(1);
export const RankPlural = (rank: number) => cap(rankPlural(rank));

/** Where the pips sit on a number card, as [column 0-2, row 0-6] on a 3 x 7 grid. */
const PIPS: Record<number, [number, number][]> = {
  2: [
    [1, 0],
    [1, 6],
  ],
  3: [
    [1, 0],
    [1, 3],
    [1, 6],
  ],
  4: [
    [0, 0],
    [2, 0],
    [0, 6],
    [2, 6],
  ],
  5: [
    [0, 0],
    [2, 0],
    [1, 3],
    [0, 6],
    [2, 6],
  ],
  6: [
    [0, 0],
    [2, 0],
    [0, 3],
    [2, 3],
    [0, 6],
    [2, 6],
  ],
  7: [
    [0, 0],
    [2, 0],
    [1, 1.5],
    [0, 3],
    [2, 3],
    [0, 6],
    [2, 6],
  ],
  8: [
    [0, 0],
    [2, 0],
    [1, 1.5],
    [0, 3],
    [2, 3],
    [1, 4.5],
    [0, 6],
    [2, 6],
  ],
  9: [
    [0, 0],
    [2, 0],
    [0, 2],
    [2, 2],
    [1, 3],
    [0, 4],
    [2, 4],
    [0, 6],
    [2, 6],
  ],
  10: [
    [0, 0],
    [2, 0],
    [1, 1],
    [0, 2],
    [2, 2],
    [0, 4],
    [2, 4],
    [1, 5],
    [0, 6],
    [2, 6],
  ],
};

/** A face-up playing card: rank and suit in two corners, pips in the middle, a framed letter on a court card. */
export function PlayingCard({
  card,
  className = '',
  style,
}: {
  card: Card;
  className?: string;
  style?: CSSProperties;
}) {
  const red = card.suit === 'hearts' || card.suit === 'diamonds';
  const suit = SUIT_SYMBOL[card.suit];
  const label = rankLabel(card.rank);
  const pips = PIPS[card.rank];
  return (
    <span
      role="img"
      aria-label={`${rankWord(card.rank)} of ${card.suit}`}
      className={`pc-card${red ? ' red' : ''} ${className}`}
      style={style}
    >
      <span className="pc-corner tl">
        {label}
        <i>{suit}</i>
      </span>
      <span className="pc-corner br">
        {label}
        <i>{suit}</i>
      </span>
      {pips ? (
        <span className="pc-pips" aria-hidden="true">
          {pips.map(([c, r], k) => (
            <i
              // biome-ignore lint/suspicious/noArrayIndexKey: pips are positional
              key={k}
              style={{
                left: `${18 + c * 32}%`,
                top: `${14 + r * 12}%`,
                rotate: r > 3 ? '180deg' : undefined,
              }}
            >
              {suit}
            </i>
          ))}
        </span>
      ) : (
        <span className={`pc-court${card.rank === 14 ? ' ace' : ''}`} aria-hidden="true">
          {card.rank === 14 ? suit : label}
          {card.rank !== 14 && <i>{suit}</i>}
        </span>
      )}
    </span>
  );
}

/** The back of a card. */
export function CardBack({ className = '', style }: { className?: string; style?: CSSProperties }) {
  return <span className={`pc-card back ${className}`} style={style} aria-hidden="true" />;
}

/** A small fan of card backs, for a hand you cannot see. */
export function BackFan({ count, max = 7 }: { count: number; max?: number }) {
  const n = Math.min(count, max);
  return (
    <span className="back-fan" aria-hidden="true">
      {Array.from({ length: n }, (_, k) => (
        <CardBack
          // biome-ignore lint/suspicious/noArrayIndexKey: identical backs
          key={k}
          className="mini"
          style={{ rotate: `${(k - (n - 1) / 2) * 9}deg`, marginLeft: k ? 'var(--fan-step, -1.1rem)' : 0 }}
        />
      ))}
    </span>
  );
}

export interface TableSeat {
  key: number;
  name: string;
  /** what sits in front of this player (a fan of backs, books…) */
  body: ReactNode;
  active?: boolean;
  /** makes the seat a drop target, and a button when `onPick` is given */
  drop?: string;
  over?: boolean;
  onPick?: () => void;
  pickLabel?: string;
}

/**
 * A round table seen from above: the other players sit round the rim (the viewer is at the bottom, with their
 * hand under the board), and the middle holds the piles.
 */
export function RoundTable({
  seats,
  centre,
  className = '',
}: {
  seats: TableSeat[];
  centre: ReactNode;
  className?: string;
}) {
  const spots = seats.length === 1 ? ['top'] : seats.length === 2 ? ['tl', 'tr'] : ['left', 'top', 'right'];
  return (
    <div className={`round-table ${className}`}>
      <div className="round-felt" />
      {seats.map((s, i) => {
        const inner = (
          <>
            <span className="seat-name">{s.name}</span>
            {s.body}
          </>
        );
        const cls = `table-seat ${spots[i] ?? 'top'}${s.active ? ' active' : ''}${s.over ? ' drop-over' : ''}${s.onPick ? ' pickable' : ''}`;
        return s.onPick ? (
          <button
            key={s.key}
            type="button"
            className={cls}
            data-drop={s.drop}
            onClick={s.onPick}
            aria-label={s.pickLabel}
          >
            {inner}
          </button>
        ) : (
          <div key={s.key} className={cls} data-drop={s.drop}>
            {inner}
          </div>
        );
      })}
      <div className="table-centre">{centre}</div>
    </div>
  );
}
