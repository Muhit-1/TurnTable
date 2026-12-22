import { type ReactNode, useMemo, useState } from 'react';
import {
  BoardFrame,
  GameControls,
  GameShell,
  ModeToggle,
  possessive,
  Scoreboard,
  TurnBanner,
} from '../../shared/components';
import type { PlayerId } from '../../shared/engine';
import { useLevel } from '../../shared/level';
import { PassGate } from '../../shared/PassGate';
import { useMatch } from '../../shared/useMatch';
import { getBestMove } from './ai';
import {
  type BattleshipState,
  battleshipEngine,
  FLEET,
  isSunk,
  type Ship,
  type Shot,
  SIZE,
  shipAt,
  shipCells,
  sunkShips,
} from './engine';

const COLS = 'ABCDEFGHIJ';
const ROWS = Array.from({ length: SIZE }, (_, r) => r);

function Grid({ title, cell }: { title: string; cell: (i: number) => ReactNode }) {
  return (
    <div className="bs-grid-wrap">
      <div className="bs-title">{title}</div>
      <div className="bs-grid" style={{ gridTemplateColumns: `1.4rem repeat(${SIZE}, 2.2rem)` }}>
        <span />
        {[...COLS].map((c) => (
          <span key={c} className="bs-label">
            {c}
          </span>
        ))}
        {ROWS.map((r) => (
          <Row key={`row-${r + 1}`} r={r} cell={cell} />
        ))}
      </div>
    </div>
  );
}

function Row({ r, cell }: { r: number; cell: (i: number) => ReactNode }) {
  return (
    <>
      <span className="bs-label">{r + 1}</span>
      {Array.from({ length: SIZE }, (_, c) => (
        <div key={`${COLS[c]}${r + 1}`} className="bs-cell-slot">
          {cell(r * SIZE + c)}
        </div>
      ))}
    </>
  );
}

/** Which part of a ship a cell is: the bow, the stern or the middle, and which way the ship lies. */
function hullClass(ship: Ship | undefined, i: number) {
  if (!ship) return '';
  const k = ship.cells.indexOf(i);
  const across = ship.cells.length > 1 && ship.cells[1] - ship.cells[0] === 1;
  const end = k === 0 ? ' bow' : k === ship.cells.length - 1 ? ' stern' : '';
  return ` hull ${across ? 'across' : 'down'}${end}`;
}

/** A drawn mark for a shot: a red cross for a hit, a pencil splash ring for a miss. */
function ShotMark({ shot }: { shot: Shot }) {
  return (
    <svg key={shot} viewBox="0 0 20 20" className={`bs-mark piece-pop ${shot}`} aria-hidden="true">
      {shot === 'hit' ? (
        <path d="M4 4 L16 16 M16 4 L4 16" />
      ) : (
        <>
          <circle cx="10" cy="10" r="3.2" />
          <circle cx="10" cy="10" r="6.5" strokeDasharray="2 2.4" />
        </>
      )}
    </svg>
  );
}

const coord = (i: number) => `${COLS[i % SIZE]}${Math.floor(i / SIZE) + 1}`;

export default function Battleship() {
  const [level, levelPicker] = useLevel('battleship');
  const pickMove = useMemo(() => (s: BattleshipState) => getBestMove(s, level), [level]);
  const m = useMatch(battleshipEngine, { pickMove, delayMs: 700, persistId: 'battleship' });
  const { game, isCpuTurn } = m;
  const { state, status, player, play } = game;
  const names = m.names('Player 1', 'Player 2');
  const pvp = m.mode === 'pvp';
  const over = status.state !== 'playing';
  const viewer: PlayerId = pvp ? player : 1;
  const opp: PlayerId = viewer === 1 ? 2 : 1;
  const [horizontal, setHorizontal] = useState(true);
  const [hover, setHover] = useState<number | null>(null);
  const canAct = !over && !isCpuTurn && viewer === player;

  const placing = state.phase === 'place';
  const nextShip = placing ? FLEET[state.fleets[viewer].length] : null;
  const preview = new Set(
    canAct && placing && hover !== null && nextShip
      ? (shipCells(Math.floor(hover / SIZE), hover % SIZE, nextShip.size, horizontal) ?? [])
      : [],
  );

  const ownCell = (i: number) => {
    const ship = shipAt(state.fleets[viewer], i);
    const shot = state.shots[opp][i];
    const sunk = ship ? isSunk(ship, state.shots[opp]) : false;
    const clickable = canAct && placing;
    return (
      <button
        type="button"
        aria-label={`Your grid ${coord(i)}${ship ? ', ship' : ''}${shot ? `, enemy ${shot}` : ''}`}
        disabled={!clickable}
        onMouseEnter={() => setHover(i)}
        onMouseLeave={() => setHover(null)}
        onClick={() => play({ kind: 'place', row: Math.floor(i / SIZE), col: i % SIZE, horizontal })}
        className={`bs-cell${hullClass(ship, i)}${sunk ? ' sunk' : ''}${preview.has(i) ? ' preview' : ''}`}
      >
        {shot && <ShotMark shot={shot} />}
      </button>
    );
  };

  const sunkOnEnemy = sunkShips(state.fleets[opp], state.shots[viewer]);
  const sunkEnemy = new Set(sunkOnEnemy.flatMap((s) => s.cells));

  const enemyCell = (i: number) => {
    const shot = state.shots[viewer][i];
    const revealed = over ? shipAt(state.fleets[opp], i) : undefined;
    return (
      <button
        type="button"
        aria-label={`Enemy waters ${coord(i)}${shot ? `, ${shot}` : ''}`}
        disabled={!(canAct && !placing) || shot !== null}
        onClick={() => play({ kind: 'fire', cell: i })}
        className={`bs-cell target${revealed ? `${hullClass(revealed, i)} revealed` : ''}${sunkEnemy.has(i) ? ' sunk' : ''}`}
      >
        {shot && <ShotMark shot={shot} />}
      </button>
    );
  };

  const last = state.last;

  return (
    <GameShell id="battleship" title="Battleship">
      <ModeToggle mode={m.mode} onChange={m.changeMode} />
      {m.mode === 'vs-cpu' && levelPicker}
      <Scoreboard names={names} scores={m.scores} />
      <TurnBanner>
        {last &&
          `${names[last.player]} fired at ${coord(last.cell)}: ${last.result === 'sunk' ? `hit — sunk the ${last.ship}!` : last.result}. `}
        {!over &&
          (isCpuTurn
            ? 'Computer is thinking…'
            : placing
              ? `${possessive(names[player])} turn: place the ${nextShip?.name} (${nextShip?.size} cells)`
              : `${possessive(names[player])} turn: fire at a square`)}
        {status.state === 'won' && `${names[status.winner]} sinks the whole fleet and wins!`}
      </TurnBanner>

      <BoardFrame frame={['#35506b', '#1f3347']}>
        <PassGate player={viewer} name={names[viewer]} enabled={pvp && !over}>
          <div className="bs-board">
            {placing && canAct && (
              <div className="bs-tools">
                <button
                  type="button"
                  className="px-3 py-1 rounded border bg-white"
                  onClick={() => setHorizontal((h) => !h)}
                >
                  Direction: {horizontal ? 'horizontal →' : 'vertical ↓'}
                </button>
                <button
                  type="button"
                  className="px-3 py-1 rounded border bg-white"
                  onClick={() => play({ kind: 'randomize' })}
                >
                  Place the rest randomly
                </button>
              </div>
            )}
            <div className="bs-seas">
              <Grid title={`${possessive(names[viewer])} fleet`} cell={ownCell} />
              {!placing && <Grid title="Enemy waters" cell={enemyCell} />}
            </div>
            {!placing && (
              <div className="bs-note">
                Enemy ships sunk:{' '}
                {sunkOnEnemy.length ? sunkOnEnemy.map((s) => s.name).join(', ') : 'none yet'} (
                {sunkOnEnemy.length}/{FLEET.length})
              </div>
            )}
          </div>
        </PassGate>
      </BoardFrame>

      {over && !pvp && (
        <div className="text-xs text-neutral-600">
          The enemy fleet is shown in grey on the right-hand grid.
        </div>
      )}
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
