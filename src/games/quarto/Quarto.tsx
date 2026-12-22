import { useMemo } from 'react';
import {
  BelowBoard,
  BoardFrame,
  GameControls,
  GameShell,
  ModeToggle,
  Scoreboard,
  TurnBanner,
} from '../../shared/components';
import { useDragDrop } from '../../shared/drag';
import { useLevel } from '../../shared/level';
import { useMatch } from '../../shared/useMatch';
import { chooseMove } from './ai';
import { availablePieces, type QuartoState, quartoEngine, SIZE, traitOf } from './engine';

const describe = (p: number) =>
  `${traitOf(p, 0) ? 'tall' : 'short'}, ${traitOf(p, 1) ? 'dark' : 'light'}, ${traitOf(p, 2) ? 'square' : 'round'}, ${traitOf(p, 3) ? 'hollow' : 'solid'}`;

/**
 * A Quarto piece drawn in pen, seen from the side: tall or short, dark (shaded) or light, a round column or a
 * square block, with a hollow top or a solid one. All four traits can be told apart without colour.
 */
export function QuartoPiece({ piece, className = '' }: { piece: number; className?: string }) {
  const tall = traitOf(piece, 0) === 1;
  const dark = traitOf(piece, 1) === 1;
  const square = traitOf(piece, 2) === 1;
  const hollow = traitOf(piece, 3) === 1;
  const bottom = 54;
  const h = tall ? 40 : 22;
  const top = bottom - h;
  const fill = dark ? '#3d4352' : '#fffef8';
  const shade = dark ? '#5a6172' : '#e9e3cf';
  const stroke = '#2a2d36';
  return (
    <svg className={`q-piece ${className}`} viewBox="0 0 44 60" role="img" aria-label={describe(piece)}>
      <ellipse cx="22" cy={bottom + 1.5} rx="16" ry="3" fill="rgb(42 45 54 / 0.18)" />
      {square ? (
        <>
          {/* a block: the front face, the right side and the top */}
          <path
            d={`M8 ${top + 6} h22 v${h - 6} h-22 z`}
            fill={fill}
            stroke={stroke}
            strokeWidth="2"
            strokeLinejoin="round"
          />
          <path
            d={`M30 ${top + 6} l6 -6 v${h - 6} l-6 6 z`}
            fill={shade}
            stroke={stroke}
            strokeWidth="2"
            strokeLinejoin="round"
          />
          <path
            d={`M8 ${top + 6} l6 -6 h22 l-6 6 z`}
            fill={shade}
            stroke={stroke}
            strokeWidth="2"
            strokeLinejoin="round"
          />
          {hollow && <path d={`M14.5 ${top + 3.2} l3 -2.6 h10 l-3 2.6 z`} fill={stroke} />}
        </>
      ) : (
        <>
          {/* a column: the body and the elliptical top */}
          <path
            d={`M7 ${top + 4} V${bottom - 2} A15 4.5 0 0 0 37 ${bottom - 2} V${top + 4}`}
            fill={fill}
            stroke={stroke}
            strokeWidth="2"
          />
          <ellipse cx="22" cy={top + 4} rx="15" ry="4.5" fill={shade} stroke={stroke} strokeWidth="2" />
          {hollow && <ellipse cx="22" cy={top + 4} rx="7" ry="2.2" fill={stroke} />}
        </>
      )}
      {dark && (
        // pen shading on the dark pieces
        <path
          d={
            square
              ? `M11 ${top + 10} l6 -3 M11 ${top + 16} l12 -6 M11 ${top + 22} l16 -8`
              : `M10 ${top + 12} l6 -3 M10 ${top + 18} l12 -6 M10 ${top + 24} l18 -9`
          }
          stroke="#8a91a3"
          strokeWidth="1.2"
          strokeLinecap="round"
        />
      )}
    </svg>
  );
}

export default function Quarto() {
  const [level, levelPicker] = useLevel('quarto');
  const pickMove = useMemo(() => (s: QuartoState) => chooseMove(s, level), [level]);
  const m = useMatch(quartoEngine, { pickMove, delayMs: 550, persistId: 'quarto' });
  const { game, isCpuTurn } = m;
  const { state, status, player, play } = game;
  const names = m.names('Player 1', 'Player 2');
  const win = status.state === 'won' ? status.line : undefined;
  const giving = state.handed === null;
  const locked = isCpuTurn || status.state !== 'playing';
  const pool = availablePieces(state);
  const other = player === 1 ? 2 : 1;

  const dnd = useDragDrop<{ piece: number; from: 'pool' | 'hand' }>((item, target) => {
    if (locked) return;
    if (item.from === 'pool' && target === 'hand' && giving) play({ kind: 'give', piece: item.piece });
    if (item.from === 'hand' && target.startsWith('sq:') && !giving)
      play({ kind: 'place', square: Number(target.slice(3)) });
  });

  return (
    <GameShell id="quarto" title="Quarto">
      <ModeToggle mode={m.mode} onChange={m.changeMode} />
      {m.mode === 'vs-cpu' && levelPicker}
      <Scoreboard names={names} scores={m.scores} />
      <TurnBanner>
        {status.state === 'playing' &&
          (isCpuTurn
            ? 'Computer is thinking…'
            : giving
              ? `${names[player]}: choose a piece for ${names[other]} to place. Drag it to the hand-over spot, or tap it.`
              : `${names[player]}: place the piece you were given. Drag it onto the board, or tap a spot.`)}
        {status.state === 'won' && `${names[status.winner]} completes a line and wins!`}
        {status.state === 'draw' && 'The board is full: a draw.'}
      </TurnBanner>

      <BoardFrame>
        <div className="q-board" onClickCapture={dnd.guard}>
          {state.board.map((piece, i) => {
            const target = `sq:${i}`;
            return (
              <button
                key={target}
                type="button"
                data-drop={piece === null && !giving ? target : undefined}
                aria-label={`Row ${Math.floor(i / SIZE) + 1}, column ${(i % SIZE) + 1}${piece !== null ? `, ${describe(piece)}` : ''}`}
                disabled={locked || giving || piece !== null}
                onClick={() => play({ kind: 'place', square: i })}
                className={`q-spot${win?.includes(i) ? ' win' : ''}${dnd.over === target ? ' drop-over' : ''}`}
              >
                {piece !== null && <QuartoPiece piece={piece} className="piece-pop" />}
              </button>
            );
          })}
        </div>
      </BoardFrame>

      <BelowBoard>
        <div className="q-dock" onClickCapture={dnd.guard}>
          <div
            className={`q-hand${dnd.over === 'hand' ? ' drop-over' : ''}`}
            data-drop={giving ? 'hand' : undefined}
          >
            <span className="q-hand-label">
              {giving ? `Hand-over spot for ${names[other]}` : `${names[player]} places:`}
            </span>
            {state.handed !== null ? (
              <span
                className="q-hand-piece"
                data-drag={!locked ? '' : undefined}
                onPointerDown={
                  !locked && state.handed !== null
                    ? (e) =>
                        dnd.start(
                          e,
                          { piece: state.handed as number, from: 'hand' },
                          <QuartoPiece piece={state.handed as number} className="ghost" />,
                        )
                    : undefined
                }
              >
                <QuartoPiece piece={state.handed} />
              </span>
            ) : (
              <span className="q-hand-empty">drop a piece here</span>
            )}
          </div>
          <div className="q-pool">
            {pool.map((p) => (
              <button
                key={p}
                type="button"
                data-drag={!locked && giving ? '' : undefined}
                aria-label={`Give ${describe(p)}`}
                disabled={locked || !giving}
                onPointerDown={
                  !locked && giving
                    ? (e) =>
                        dnd.start(e, { piece: p, from: 'pool' }, <QuartoPiece piece={p} className="ghost" />)
                    : undefined
                }
                onClick={() => play({ kind: 'give', piece: p })}
                className={`q-pool-piece${dnd.dragging?.piece === p ? ' is-dragging' : ''}`}
              >
                <QuartoPiece piece={p} />
              </button>
            ))}
          </div>
          <p className="q-key">
            Four in a row that share one trait wins: tall or short, dark or light, square or round, hollow or
            solid.
          </p>
        </div>
        {dnd.layer}
      </BelowBoard>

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
