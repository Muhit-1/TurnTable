import { BackFan, PlayingCard } from '../../shared/cards';
import { BoardFrame, GameControls, GameShell, Scoreboard, TurnBanner } from '../../shared/components';
import { useMatch } from '../../shared/useMatch';
import { warEngine } from './engine';

export default function War() {
  const m = useMatch(warEngine, { persistId: 'war' });
  const { game } = m;
  const { state, status } = game;
  const names = m.names('Player 1', 'Player 2');
  const last = state.last;

  return (
    <GameShell id="war" title="War">
      <Scoreboard names={names} scores={m.scores} />
      <div className="text-sm font-medium">
        Cards — {names[1]}: {state.piles[1].length} · {names[2]}: {state.piles[2].length} · Flips:{' '}
        {state.flips}
      </div>
      <TurnBanner>
        {status.state === 'playing' &&
          (last
            ? `${names[last.winner]} won ${last.won} cards${last.wars ? ` after ${last.wars} war${last.wars > 1 ? 's' : ''}!` : '.'}`
            : 'Flip the top cards.')}
        {status.state === 'won' && `${names[status.winner]} wins the game!`}
        {status.state === 'draw' && "Stalemate after too many flips — it's a draw."}
      </TurnBanner>

      <BoardFrame>
        <div className="war-table board-paper">
          <div className="war-side">
            <span className="seat-name">
              {names[2]} · {state.piles[2].length}
            </span>
            <BackFan count={Math.ceil(state.piles[2].length / 4)} max={8} />
          </div>
          <div className="war-battle">
            {last ? (
              <>
                <PlayingCard
                  key={`a${state.flips}`}
                  card={last.c1}
                  className={`big card-flip${last.winner === 1 ? ' won' : ''}`}
                />
                <b className="war-vs">{last.wars ? `war ×${last.wars}` : 'vs'}</b>
                <PlayingCard
                  key={`b${state.flips}`}
                  card={last.c2}
                  className={`big card-flip${last.winner === 2 ? ' won' : ''}`}
                />
              </>
            ) : (
              <p className="table-news">
                Each player has a face-down pile of 26 cards. Flip: the higher card takes both.
              </p>
            )}
          </div>
          <button
            type="button"
            className="px-6 py-3 rounded border bg-neutral-900 text-white disabled:opacity-40"
            disabled={status.state !== 'playing'}
            onClick={() => game.play('flip')}
          >
            Flip
          </button>
          <div className="war-side">
            <BackFan count={Math.ceil(state.piles[1].length / 4)} max={8} />
            <span className="seat-name">
              {names[1]} · {state.piles[1].length}
            </span>
          </div>
        </div>
      </BoardFrame>
      <GameControls
        canUndo={game.canUndo}
        canRedo={game.canRedo}
        onUndo={m.undo}
        onRedo={() => game.redo()}
        onRestart={game.reset}
      />
    </GameShell>
  );
}
