import type { CSSProperties } from 'react';
import { BoardFrame, Die, GameShell, possessive, Scoreboard, TurnBanner } from '../../shared/components';
import { IconDice } from '../../shared/icons';
import { useMatch } from '../../shared/useMatch';
import { FINAL, LADDERS, SNAKES, snakesEngine } from './engine';

const DESCRIBE = {
  move: '.',
  ladder: ' and climbs a ladder!',
  snake: ' and slides down a snake!',
  blocked: ' — needs an exact roll, stays put.',
};

/** Centre of square `n` on a 10 x 10 drawing, where the board runs left-to-right, then right-to-left, from the bottom. */
function centre(n: number): [number, number] {
  const rowFromBottom = Math.floor((n - 1) / 10);
  const within = (n - 1) % 10;
  const col = rowFromBottom % 2 === 0 ? within : 9 - within;
  return [col + 0.5, 9 - rowFromBottom + 0.5];
}

/** A ladder between two squares: two rails and a rung every half square. */
function Ladder({ from, to }: { from: number; to: number }) {
  const [x1, y1] = centre(from);
  const [x2, y2] = centre(to);
  const len = Math.hypot(x2 - x1, y2 - y1);
  const nx = (-(y2 - y1) / len) * 0.17;
  const ny = ((x2 - x1) / len) * 0.17;
  const rungs = Math.max(2, Math.round(len / 0.5));
  return (
    <g className="snl-ladder">
      <line x1={x1 + nx} y1={y1 + ny} x2={x2 + nx} y2={y2 + ny} />
      <line x1={x1 - nx} y1={y1 - ny} x2={x2 - nx} y2={y2 - ny} />
      {Array.from({ length: rungs - 1 }, (_, k) => {
        const t = (k + 1) / rungs;
        const cx = x1 + (x2 - x1) * t;
        const cy = y1 + (y2 - y1) * t;
        // biome-ignore lint/suspicious/noArrayIndexKey: rungs are positional
        return <line key={k} x1={cx + nx} y1={cy + ny} x2={cx - nx} y2={cy - ny} />;
      })}
    </g>
  );
}

/** A snake from its head (the square you land on) down to its tail, wriggling on the way. */
function Snake({ head, tail }: { head: number; tail: number }) {
  const [x1, y1] = centre(head);
  const [x2, y2] = centre(tail);
  const len = Math.hypot(x2 - x1, y2 - y1);
  const nx = -(y2 - y1) / len;
  const ny = (x2 - x1) / len;
  const waves = Math.max(2, Math.round(len / 1.1));
  const steps = waves * 8;
  let d = '';
  for (let k = 0; k <= steps; k++) {
    const t = k / steps;
    // the wriggle fades out towards both ends so the head and tail sit on their squares
    const w = Math.sin(t * Math.PI * waves) * 0.26 * Math.sin(t * Math.PI);
    const x = (x1 + (x2 - x1) * t + nx * w).toFixed(3);
    const y = (y1 + (y2 - y1) * t + ny * w).toFixed(3);
    d += `${k === 0 ? 'M' : 'L'}${x} ${y} `;
  }
  return (
    <g className="snl-snake">
      <path className="body" d={d} />
      <path className="stripe" d={d} />
      <circle className="head" cx={x1} cy={y1} r="0.2" />
      <circle className="eye" cx={x1 - 0.07} cy={y1 - 0.05} r="0.035" />
      <circle className="eye" cx={x1 + 0.07} cy={y1 - 0.05} r="0.035" />
    </g>
  );
}

export default function SnakesAndLadders() {
  const m = useMatch(snakesEngine, { persistId: 'snakes-and-ladders' });
  const { game } = m;
  const { state, status, player } = game;
  const names = m.names('Player 1', 'Player 2');
  const last = state.last;

  return (
    <GameShell id="snakes-and-ladders" title="Snakes and Ladders">
      <Scoreboard names={names} scores={m.scores} />
      <TurnBanner>
        {last && `${names[last.player]} rolled a ${last.roll}${DESCRIBE[last.kind]} `}
        {status.state === 'playing' && `${possessive(names[player])} turn.`}
        {status.state === 'won' && `${names[status.winner]} reaches ${FINAL} and wins!`}
      </TurnBanner>

      <BoardFrame>
        <div className="board-paper grid grid-cols-10 overflow-hidden">
          {Array.from({ length: 100 }, (_, i) => {
            // render rows top to bottom: find which square sits at this grid cell
            const row = Math.floor(i / 10);
            const col = i % 10;
            const rowFromBottom = 9 - row;
            const within = rowFromBottom % 2 === 0 ? col : 9 - col;
            const n = rowFromBottom * 10 + within + 1;
            const here = ([1, 2] as const).filter((p) => state.positions[p] === n);
            return (
              <div
                key={n}
                className={`snl-cell relative w-12 h-12 border text-[10px] p-0.5 ${(row + col) % 2 ? 'snl-alt' : ''}`}
              >
                <span className="text-neutral-500">{n}</span>
                {LADDERS[n] && <span className="sr-only">Ladder up to {LADDERS[n]}</span>}
                {SNAKES[n] && <span className="sr-only">Snake down to {SNAKES[n]}</span>}
                <div className="absolute bottom-0.5 right-0.5 z-10 flex gap-0.5">
                  {here.map((p) => (
                    <i
                      key={`${p}-${n}`}
                      className={`gem piece-pop ${p === 1 ? '' : 'sapphire'}`}
                      style={{ '--size': '1.15rem' } as CSSProperties}
                      title={`Player ${p}`}
                    />
                  ))}
                </div>
              </div>
            );
          })}
          <svg className="snl-art" viewBox="0 0 10 10" aria-hidden="true" focusable="false">
            {Object.entries(LADDERS).map(([from, to]) => (
              <Ladder key={from} from={Number(from)} to={to} />
            ))}
            {Object.entries(SNAKES).map(([head, tail]) => (
              <Snake key={head} head={Number(head)} tail={tail} />
            ))}
          </svg>
        </div>
      </BoardFrame>
      {last && <Die value={last.roll} size="3.2rem" rollKey={state.seed} />}
      <div className="text-sm">
        <span className="text-rose-600">
          ● {names[1]}: square {state.positions[1] || 'start'}
        </span>{' '}
        ·{' '}
        <span className="text-sky-600">
          ● {names[2]}: square {state.positions[2] || 'start'}
        </span>
      </div>

      <button
        type="button"
        className="px-6 py-3 rounded border bg-neutral-900 text-white disabled:opacity-40"
        disabled={status.state !== 'playing'}
        onClick={() => game.play('roll')}
      >
        <IconDice /> Roll the die
      </button>
      <button type="button" className="px-4 py-2 rounded border bg-white" onClick={game.reset}>
        New game
      </button>
    </GameShell>
  );
}
