import { type CSSProperties, useMemo } from 'react';
import {
  BoardFrame,
  Die,
  GameControls,
  GameShell,
  ModeToggle,
  PlayerCountPicker,
  possessive,
  Scoreboard,
  TurnBanner,
} from '../../shared/components';
import { isPlayerCount, type PlayerCount, type SeatId, seatList } from '../../shared/engine';
import { IconDice } from '../../shared/icons';
import { usePersistentState } from '../../shared/storage';
import { useMatch } from '../../shared/useMatch';
import { createSnakes, FINAL, LADDERS, SNAKES, type SnakesState } from './engine';

const DESCRIBE = {
  move: '.',
  ladder: ' and climbs a ladder!',
  snake: ' and slides down a snake!',
  blocked: ': it needs the exact number to reach 100, so stays put.',
  void: ': a third six in a row, so the turn passes.',
};
/** each seat's counter: its own colour and shape */
const PIECE = ['', 'sapphire', 'aquamarine', 'brass'];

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
  const [players, setPlayers] = usePersistentState<PlayerCount>(
    'snakes-and-ladders:players',
    2,
    isPlayerCount,
  );
  return <SnakesMatch key={players} players={players} onPlayers={setPlayers} />;
}

function SnakesMatch({ players, onPlayers }: { players: PlayerCount; onPlayers: (n: PlayerCount) => void }) {
  const engine = useMemo(() => createSnakes(players), [players]);
  const seats = seatList(players);
  // there is nothing to choose in this game, so the computer simply rolls
  const pickMove = useMemo(() => (_s: SnakesState) => 'roll' as const, []);
  const m = useMatch(engine, {
    pickMove,
    delayMs: 700,
    seats,
    isCpu: (p: SeatId) => p !== 1,
    persistId: players === 2 ? 'snakes-and-ladders' : `snakes-and-ladders:${players}`,
  });
  const { game, isCpuTurn } = m;
  const { state, status, player } = game;
  const names = m.seatNames(Object.fromEntries(seats.map((p) => [p, `Player ${p}`])));
  const last = state.last;

  return (
    <GameShell id="snakes-and-ladders" title="Snakes and Ladders">
      <ModeToggle mode={m.mode} onChange={m.changeMode} />
      <PlayerCountPicker count={players} onChange={onPlayers} />
      <Scoreboard names={names} scores={m.scores} markers={seats.map((p) => `p${p}`)} />
      <TurnBanner>
        {last &&
          `${names[last.player]} rolled a ${last.roll}${DESCRIBE[last.kind]}${last.again ? ' A six: roll again.' : ''} `}
        {status.state === 'playing' &&
          (isCpuTurn ? `${names[player]} is rolling…` : `${possessive(names[player])} turn.`)}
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
            const here = seats.filter((p) => state.positions[p] === n);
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
                      className={`gem piece-pop ${PIECE[p - 1]}`}
                      style={{ '--size': here.length > 2 ? '0.85rem' : '1.15rem' } as CSSProperties}
                      title={names[p]}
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
      <div className="dice-tray">
        <div className="dice" aria-live="polite">
          {last ? (
            <Die value={last.roll} size="3rem" rollKey={state.seed} />
          ) : (
            <span className="no-dice">no roll yet</span>
          )}
        </div>
        <button
          type="button"
          className="px-5 py-2 rounded border bg-neutral-900 text-white disabled:opacity-40"
          disabled={status.state !== 'playing' || isCpuTurn}
          onClick={() => game.play('roll')}
        >
          <IconDice /> Roll
        </button>
      </div>
      <ul className="seat-list">
        {seats.map((p) => (
          <li key={p}>
            <i
              className={`gem ${PIECE[p - 1]}`}
              style={{ '--size': '1rem' } as CSSProperties}
              aria-hidden="true"
            />
            {names[p]}: {state.positions[p] ? `square ${state.positions[p]}` : 'not started'}
          </li>
        ))}
      </ul>
      <GameControls
        canUndo={game.canUndo && !isCpuTurn}
        canRedo={game.canRedo && !isCpuTurn}
        onUndo={m.undo}
        onRedo={() => game.redo()}
        onRestart={game.reset}
      />
    </GameShell>
  );
}
