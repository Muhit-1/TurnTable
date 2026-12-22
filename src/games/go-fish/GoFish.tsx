import { useMemo, useState } from 'react';
import { BackFan, CardBack, PlayingCard, RankPlural, RoundTable, rankPlural } from '../../shared/cards';
import {
  BelowBoard,
  BoardFrame,
  GameControls,
  GameShell,
  ModeToggle,
  PlayerCountPicker,
  possessive,
  Scoreboard,
  TurnBanner,
} from '../../shared/components';
import type { Card } from '../../shared/deck';
import { useDragDrop } from '../../shared/drag';
import { isPlayerCount, type PlayerCount, type SeatId, seatList } from '../../shared/engine';
import { useLevel } from '../../shared/level';
import { PassGate } from '../../shared/PassGate';
import { usePersistentState } from '../../shared/storage';
import { useMatch } from '../../shared/useMatch';
import { chooseMove } from './ai';
import { createGoFish, type GoFishState, handSize } from './engine';

/** A finished book: four cards of one rank, squared up. */
function Book({ rank }: { rank: number }) {
  return (
    <span className="fish-book" title={`Book of ${rankPlural(rank)}`}>
      <PlayingCard card={{ rank, suit: 'spades' }} className="mini" />
    </span>
  );
}

export default function GoFish() {
  const [players, setPlayers] = usePersistentState<PlayerCount>('go-fish:players', 2, isPlayerCount);
  return <GoFishMatch key={players} players={players} onPlayers={setPlayers} />;
}

function GoFishMatch({ players, onPlayers }: { players: PlayerCount; onPlayers: (n: PlayerCount) => void }) {
  const [level, levelPicker] = useLevel('go-fish');
  const engine = useMemo(() => createGoFish(players), [players]);
  const pickMove = useMemo(() => (s: GoFishState) => chooseMove(s, level), [level]);
  const seats = seatList(players);
  const m = useMatch(engine, {
    pickMove,
    delayMs: 1100,
    seats,
    isCpu: (p: SeatId) => p !== 1,
    persistId: players === 2 ? 'go-fish' : `go-fish:${players}`,
  });
  const { game, isCpuTurn } = m;
  const { state, status, player, play } = game;
  const names = m.seatNames(Object.fromEntries(seats.map((p) => [p, `Player ${p}`])));
  const pvp = m.mode === 'pvp';
  const over = status.state !== 'playing';
  const viewer: SeatId = pvp ? player : 1;
  // the other players, clockwise from the viewer's left
  const others = [...seats.slice(viewer), ...seats.slice(0, viewer - 1)].filter((p) => p !== viewer);
  const [rank, setRank] = useState<number | null>(null);
  const canAsk = !over && !isCpuTurn && viewer === player;
  const askable = (p: SeatId) => canAsk && state.hands[p].length > 0;
  const groups = useMemo(() => {
    const by = new Map<number, Card[]>();
    for (const c of [...state.hands[viewer]].sort((a, b) => a.rank - b.rank))
      by.set(c.rank, [...(by.get(c.rank) ?? []), c]);
    return [...by.entries()];
  }, [state.hands, viewer]);
  const chosen = rank !== null && groups.some(([r]) => r === rank) ? rank : null;

  const ask = (from: SeatId, r: number) => {
    if (!askable(from)) return;
    setRank(null);
    play({ kind: 'ask', rank: r, from });
  };
  const dnd = useDragDrop<number>((r, target) => {
    if (target.startsWith('seat:')) ask(Number(target.slice(5)) as SeatId, r);
  });

  const last = state.last;
  const lastText = last
    ? `${names[last.asker]} asked ${names[last.from]} for ${rankPlural(last.rank)}: ${
        last.received
          ? `got ${last.received}`
          : last.fished
            ? last.lucky
              ? 'Go Fish… and fished the rank asked for'
              : 'Go Fish'
            : 'Go Fish, but the pond is empty.'
      }${last.booked.length ? ` A book of ${last.booked.map(rankPlural).join(' and ')}.` : ''}`
    : `${handSize(players)} cards each. Collect books of four.`;

  return (
    <GameShell id="go-fish" title="Go Fish">
      <ModeToggle mode={m.mode} onChange={m.changeMode} />
      {m.mode === 'vs-cpu' && levelPicker}
      <PlayerCountPicker count={players} onChange={onPlayers} />
      <Scoreboard names={names} scores={m.scores} markers={seats.map((p) => `p${p}`)} />
      <TurnBanner>
        {!over &&
          (isCpuTurn
            ? `${names[player]} is thinking…`
            : chosen !== null
              ? `Now tap the player to ask for ${rankPlural(chosen)}, or drag the cards onto them.`
              : `${possessive(names[player])} turn: pick a rank from your hand.`)}
        {status.state === 'won' &&
          `${names[status.winner]} wins with ${state.books[status.winner].length} books`}
        {status.state === 'draw' && 'A draw: the most books are shared.'}
      </TurnBanner>

      <BoardFrame>
        <div onClickCapture={dnd.guard}>
          <RoundTable
            className="fish"
            seats={others.map((p) => ({
              key: p,
              name: `${names[p]} · ${state.hands[p].length} cards`,
              active: p === player && !over,
              body: (
                <>
                  <BackFan count={state.hands[p].length} />
                  {state.books[p].length > 0 && (
                    <span className="fish-books">
                      {state.books[p].map((r) => (
                        <Book key={r} rank={r} />
                      ))}
                    </span>
                  )}
                </>
              ),
              drop: askable(p) ? `seat:${p}` : undefined,
              over: dnd.over === `seat:${p}`,
              onPick: chosen !== null && askable(p) ? () => ask(p, chosen) : undefined,
              pickLabel: chosen !== null ? `Ask ${names[p]} for ${rankPlural(chosen)}` : undefined,
            }))}
            centre={
              <>
                <div className="pond" role="img" aria-label={`The pond: ${state.ocean.length} cards`}>
                  {Array.from({ length: Math.min(6, state.ocean.length) }, (_, k) => (
                    <CardBack
                      // biome-ignore lint/suspicious/noArrayIndexKey: identical backs
                      key={k}
                      className="mini pond-card"
                      style={{
                        rotate: `${((k * 47) % 70) - 35}deg`,
                        translate: `${(k % 3) * 0.9 - 0.9}rem ${Math.floor(k / 3) * 0.7 - 0.35}rem`,
                      }}
                    />
                  ))}
                  <b>{state.ocean.length}</b>
                </div>
                <p className="table-news" aria-live="polite">
                  {lastText}
                </p>
              </>
            }
          />
        </div>
      </BoardFrame>

      <BelowBoard>
        <PassGate player={viewer} name={names[viewer]} enabled={pvp && !over}>
          <div className="hand-dock" onClickCapture={dnd.guard}>
            <p className="hand-title">
              {possessive(names[viewer])} hand
              {state.books[viewer].length > 0 && (
                <span> · books: {state.books[viewer].map(RankPlural).join(', ')}</span>
              )}
            </p>
            <div className="rank-groups">
              {groups.map(([r, cards]) => (
                <button
                  key={r}
                  type="button"
                  data-drag={canAsk ? '' : undefined}
                  disabled={!canAsk}
                  aria-pressed={chosen === r}
                  aria-label={`${cards.length} × ${rankPlural(r)}`}
                  className={`rank-group${chosen === r ? ' chosen' : ''}${dnd.dragging === r ? ' is-dragging' : ''}`}
                  onPointerDown={
                    canAsk
                      ? (e) =>
                          dnd.start(
                            e,
                            r,
                            <span className="rank-fan">
                              {cards.map((c) => (
                                <PlayingCard key={c.suit} card={c} />
                              ))}
                            </span>,
                          )
                      : undefined
                  }
                  onClick={() => setRank(chosen === r ? null : r)}
                >
                  <span className="rank-fan">
                    {cards.map((c, k) => (
                      <PlayingCard
                        key={c.suit}
                        card={c}
                        style={{ rotate: `${(k - (cards.length - 1) / 2) * 7}deg` }}
                      />
                    ))}
                  </span>
                  <span className="rank-tag">
                    {cards.length} × {RankPlural(r)}
                  </span>
                </button>
              ))}
            </div>
            {canAsk && chosen !== null && others.filter(askable).length > 0 && (
              <div className="ask-choices">
                {others.filter(askable).map((p) => (
                  <button
                    key={p}
                    type="button"
                    className="px-4 py-2 rounded border bg-neutral-900 text-white"
                    onClick={() => ask(p, chosen)}
                  >
                    Ask {names[p]} for {rankPlural(chosen)}
                  </button>
                ))}
              </div>
            )}
          </div>
        </PassGate>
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
