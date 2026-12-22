import { useMemo } from 'react';
import {
  BoardFrame,
  GameControls,
  GameShell,
  ModeToggle,
  Scoreboard,
  TurnBanner,
} from '../../shared/components';
import { Hand } from '../../shared/doodles';
import { usePersistentState } from '../../shared/storage';
import { useMatch } from '../../shared/useMatch';
import { createRps, THROWS, type Throw } from './engine';

const pickMove = (): Throw => THROWS[Math.floor(Math.random() * THROWS.length)];

export default function RockPaperScissors() {
  const [bestOf, setBestOf] = usePersistentState('rock-paper-scissors:bestOf', 3);
  const engine = useMemo(() => createRps(bestOf), [bestOf]);
  return <Match key={bestOf} engine={engine} bestOf={bestOf} onBestOf={setBestOf} />;
}

function Match({
  engine,
  bestOf,
  onBestOf,
}: {
  engine: ReturnType<typeof createRps>;
  bestOf: number;
  onBestOf: (n: number) => void;
}) {
  // In vs-computer mode the computer (player 2) throws immediately after the human.
  const m = useMatch(engine, { pickMove, delayMs: 300, persistId: `rock-paper-scissors:${bestOf}` });
  const { game, isCpuTurn } = m;
  const { state, status, player, play } = game;
  const names = m.names('Player 1', 'Player 2');
  const last = state.rounds[state.rounds.length - 1];
  const waitingForPassDevice = m.mode === 'pvp' && state.p1Pick !== null;

  return (
    <GameShell id="rock-paper-scissors" title="Rock Paper Scissors">
      <ModeToggle mode={m.mode} onChange={m.changeMode} />
      <div className="flex gap-2 items-center text-sm">
        Best of
        {[3, 5].map((n) => (
          <button
            key={n}
            type="button"
            className={`px-3 py-1 rounded border ${n === bestOf ? 'bg-neutral-900 text-white' : 'bg-white'}`}
            onClick={() => onBestOf(n)}
          >
            {n}
          </button>
        ))}
      </div>
      <Scoreboard names={names} scores={state.wins} />
      <TurnBanner>
        {status.state === 'playing' &&
          (isCpuTurn
            ? 'Computer is throwing…'
            : `${names[player]}: pick your throw${waitingForPassDevice ? ' (Player 1 has locked in)' : ''}`)}
        {status.state === 'won' && `${names[status.winner]} wins the match!`}
      </TurnBanner>

      <BoardFrame>
        <div className="board-paper rps-board">
          <div className="rps-choices">
            {THROWS.map((t) => (
              <button
                key={t}
                type="button"
                aria-label={t}
                disabled={status.state !== 'playing' || isCpuTurn}
                onClick={() => play(t)}
                className="rps-choice"
              >
                <Hand sign={t} />
                <span>{t}</span>
              </button>
            ))}
          </div>

          {last && (
            <div className="text-center" role="status">
              <div className="rps-result" key={`${last.p1}${last.p2}${state.rounds.length}`}>
                <span className={`rps-throw dice-tumble${last.winner === 1 ? ' won' : ''}`}>
                  <Hand sign={last.p1} />
                  <small>{names[1]}</small>
                </span>
                <b>vs</b>
                <span className={`rps-throw dice-tumble${last.winner === 2 ? ' won' : ''}`}>
                  <Hand sign={last.p2} className="flip" />
                  <small>{names[2]}</small>
                </span>
              </div>
              <div className="text-sm text-neutral-600">
                {last.winner ? `${names[last.winner]} wins the round` : 'Tie — replay'}
              </div>
            </div>
          )}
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
