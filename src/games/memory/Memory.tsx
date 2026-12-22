import { useEffect, useMemo } from 'react';
import {
  BoardFrame,
  GameControls,
  GameShell,
  ModeToggle,
  PlayerCountPicker,
  possessive,
  Scoreboard,
  TurnBanner,
} from '../../shared/components';
import { PICTURES, Picture } from '../../shared/doodles';
import { isPlayerCount, type PlayerCount, type SeatId, seatList } from '../../shared/engine';
import { useLevel } from '../../shared/level';
import { usePersistentState } from '../../shared/storage';
import { useMatch } from '../../shared/useMatch';
import { chooseMove } from './ai';
import { createMemory, type MemoryState, needsResolve } from './engine';

const MISMATCH_MS = 1000;

export default function Memory() {
  const [pairs, setPairs] = usePersistentState('memory:pairs', 8);
  const [players, setPlayers] = usePersistentState<PlayerCount>('memory:players', 2, isPlayerCount);
  const engine = useMemo(() => createMemory(pairs, undefined, players), [pairs, players]);
  return (
    <Match
      key={`${pairs}-${players}`}
      engine={engine}
      pairs={pairs}
      onPairs={setPairs}
      players={players}
      onPlayers={setPlayers}
    />
  );
}

/** the colour a seat's matched cards turn */
const OWNED = ['pcard-gold', 'pcard-teal', 'pcard-rose', 'pcard-sky'];

function Match({
  engine,
  pairs,
  onPairs,
  players,
  onPlayers,
}: {
  engine: ReturnType<typeof createMemory>;
  pairs: number;
  onPairs: (n: number) => void;
  players: PlayerCount;
  onPlayers: (n: PlayerCount) => void;
}) {
  const [level, levelPicker] = useLevel('memory');
  const pickMove = useMemo(() => (s: MemoryState) => chooseMove(s, level), [level]);
  const seats = seatList(players);
  const m = useMatch(engine, {
    pickMove,
    delayMs: 650,
    seats,
    isCpu: (p: SeatId) => p !== 1,
    persistId: players === 2 ? `memory:${pairs}` : `memory:${pairs}:${players}`,
  });
  const { game, isCpuTurn } = m;
  const { state, status, player, play } = game;
  const names = m.seatNames(Object.fromEntries(seats.map((p) => [p, `Player ${p}`])));
  const pending = needsResolve(state);

  // The human turns a mismatched pair back down after a short look; the computer does it through pickMove.
  useEffect(() => {
    if (!pending || isCpuTurn) return;
    const t = setTimeout(() => play('resolve'), MISMATCH_MS);
    return () => clearTimeout(t);
  }, [pending, isCpuTurn, play]);

  const cols = pairs <= 6 ? 4 : pairs <= 8 ? 4 : 6;

  return (
    <GameShell id="memory" title="Memory">
      <ModeToggle mode={m.mode} onChange={m.changeMode} />
      {m.mode === 'vs-cpu' && levelPicker}
      <PlayerCountPicker count={players} onChange={onPlayers} />
      <div className="level">
        <span className="level-label">Pairs on the table</span>
        <div className="level-row">
          {[6, 8, 12].map((n) => (
            <button
              key={n}
              type="button"
              aria-pressed={n === pairs}
              className={`px-3 py-1 rounded border ${n === pairs ? 'bg-neutral-900 text-white' : 'bg-white'}`}
              onClick={() => onPairs(n)}
            >
              {n}
            </button>
          ))}
        </div>
      </div>
      <Scoreboard names={names} scores={m.scores} markers={seats.map((p) => `p${p}`)} />
      <div className="text-sm font-medium">
        Pairs found: {seats.map((p) => `${names[p]} ${state.pairs[p]}`).join(' · ')}
      </div>
      <TurnBanner>
        {status.state === 'playing' &&
          (isCpuTurn
            ? `${names[player]} is thinking…`
            : `${possessive(names[player])} turn: turn over two cards.`)}
        {status.state === 'won' && `${names[status.winner]} wins!`}
        {status.state === 'draw' && "It's a draw!"}
      </TurnBanner>

      <BoardFrame>
        <div className="board-felt grid gap-2 p-3" style={{ gridTemplateColumns: `repeat(${cols}, 4.5rem)` }}>
          {state.symbols.map((sym, i) => {
            const up = state.flipped.includes(i);
            const owner = state.matchedBy[i];
            const shown = up || owner !== null;
            return (
              <button
                // biome-ignore lint/suspicious/noArrayIndexKey: fixed grid positions
                key={i}
                type="button"
                aria-label={
                  shown ? `Card ${i + 1}, ${PICTURES[sym % PICTURES.length]}` : `Card ${i + 1}, face down`
                }
                disabled={isCpuTurn || owner !== null || up || status.state !== 'playing'}
                onClick={() => play(i)}
                className={`mem-card ${owner !== null ? OWNED[owner - 1] : up ? 'pcard' : 'pcard-back'}`}
              >
                {shown && (
                  <span key={`${shown}`} className="card-flip">
                    <Picture id={sym} />
                  </span>
                )}
              </button>
            );
          })}
        </div>
      </BoardFrame>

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
