import { useMemo, useState } from 'react';
import { BackFan, RoundTable } from '../../shared/cards';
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
import { useDragDrop } from '../../shared/drag';
import { isPlayerCount, type PlayerCount, type SeatId, seatList } from '../../shared/engine';
import { useLevel } from '../../shared/level';
import { PassGate } from '../../shared/PassGate';
import { usePersistentState } from '../../shared/storage';
import { useMatch } from '../../shared/useMatch';
import { chooseMove } from './ai';
import {
  COLORS,
  type Color,
  createUno,
  handOf,
  isWild,
  MATCH_POINTS,
  playableIndexes,
  type UnoCard,
  type UnoState,
} from './engine';

const name = (c: UnoCard) =>
  `${c.color ?? 'wild'} ${{ skip: 'skip', reverse: 'reverse', draw2: 'draw two', wild: 'wild', wild4: 'wild draw four' }[c.value as string] ?? c.value}`;

/** The symbol drawn on a card: a number, or a pen drawing for the action cards. */
function CardSymbol({ value }: { value: UnoCard['value'] }) {
  if (typeof value === 'number') return <>{value}</>;
  if (value === 'skip')
    return (
      <svg viewBox="0 0 24 24" className="uno-sym" aria-hidden="true">
        <circle cx="12" cy="12" r="8" />
        <path d="M6.5 17.5 17.5 6.5" />
      </svg>
    );
  if (value === 'reverse')
    return (
      <svg viewBox="0 0 24 24" className="uno-sym" aria-hidden="true">
        <path d="M5 9h11l-3-3M19 15H8l3 3" />
      </svg>
    );
  if (value === 'draw2') return <>+2</>;
  if (value === 'wild4') return <>+4</>;
  return (
    <svg viewBox="0 0 24 24" className="uno-sym wild" aria-hidden="true">
      <path d="M12 4a8 8 0 0 1 8 8h-8z" fill="#d5332a" />
      <path d="M20 12a8 8 0 0 1-8 8v-8z" fill="#1f47c4" />
      <path d="M12 20a8 8 0 0 1-8-8h8z" fill="#1b8a5c" />
      <path d="M4 12a8 8 0 0 1 8-8v8z" fill="#e0ad00" />
    </svg>
  );
}

/** A card: coloured face, a tilted white oval with the symbol in the card's colour, small corner marks. */
function Face({
  card,
  active,
  onClick,
  className = '',
  style,
  onPointerDown,
  drag,
}: {
  card: UnoCard;
  active?: boolean;
  onClick?: () => void;
  className?: string;
  style?: React.CSSProperties;
  onPointerDown?: (e: React.PointerEvent) => void;
  drag?: boolean;
}) {
  const cls = `uno-card ${card.color ?? 'wild'}${isWild(card) ? ' is-wild' : ''}${active ? ' lit' : ''} ${className}`;
  const inner = (
    <>
      <i className="uno-corner tl">
        <CardSymbol value={card.value} />
      </i>
      <span className="uno-oval">
        <b>
          <CardSymbol value={card.value} />
        </b>
      </span>
      <i className="uno-corner br">
        <CardSymbol value={card.value} />
      </i>
    </>
  );
  return onClick ? (
    <button
      type="button"
      aria-label={`Play ${name(card)}`}
      className={cls}
      style={style}
      onClick={onClick}
      onPointerDown={onPointerDown}
      data-drag={drag ? '' : undefined}
    >
      {inner}
    </button>
  ) : (
    <span role="img" aria-label={name(card)} className={cls} style={style}>
      {inner}
    </span>
  );
}

export default function Uno() {
  const [players, setPlayers] = usePersistentState<PlayerCount>('uno:players', 2, isPlayerCount);
  return <UnoMatch key={players} players={players} onPlayers={setPlayers} />;
}

function UnoMatch({ players, onPlayers }: { players: PlayerCount; onPlayers: (n: PlayerCount) => void }) {
  const [level, levelPicker] = useLevel('uno');
  const engine = useMemo(() => createUno(players), [players]);
  const pickMove = useMemo(() => (s: UnoState) => chooseMove(s, level), [level]);
  const seats = seatList(players);
  const m = useMatch(engine, {
    pickMove,
    delayMs: 900,
    seats,
    isCpu: (p: SeatId) => p !== 1,
    persistId: players === 2 ? 'uno' : `uno:${players}`,
    pointsFor: (s: UnoState) => s.points,
  });
  const { game, isCpuTurn } = m;
  const { state, status, player, play } = game;
  const names = m.seatNames(Object.fromEntries(seats.map((p) => [p, `Player ${p}`])));
  const pvp = m.mode === 'pvp';
  const over = status.state !== 'playing';
  const viewer: SeatId = pvp ? player : 1;
  const [wildAt, setWildAt] = useState<number | null>(null);
  const [called, setCalled] = useState(false);
  const canAct = !over && !isCpuTurn && viewer === player;
  const hand = handOf(state, viewer);
  const playable = new Set(canAct && !state.pending ? playableIndexes(state, viewer) : []);
  if (state.drawn !== null) for (const i of [...playable]) if (i !== state.drawn) playable.delete(i);
  const mustDraw = canAct && !state.pending && state.drawn === null && playable.size === 0;
  const champion = seats.find((p) => (m.scores[p] ?? 0) >= MATCH_POINTS);
  const needsCall = hand.length === 2;

  const send = (index: number, color?: Color) => {
    play({ kind: 'play', index, color, uno: needsCall ? called : undefined });
    setWildAt(null);
    setCalled(false);
  };
  const dnd = useDragDrop<number>((i, target) => {
    if (target === 'discard') clickCard(i);
    if (target === 'draw' && mustDraw) play({ kind: 'draw' });
  });
  const clickCard = (i: number) => {
    if (!canAct || !playable.has(i)) return;
    if (isWild(hand[i])) setWildAt(i);
    else send(i);
  };

  return (
    <GameShell id="uno" title="Uno-style">
      <ModeToggle
        mode={m.mode}
        onChange={(x) => {
          setWildAt(null);
          m.changeMode(x);
        }}
      />
      {m.mode === 'vs-cpu' && levelPicker}
      <PlayerCountPicker count={players} onChange={onPlayers} />
      <Scoreboard names={names} scores={m.scores} markers={seats.map((p) => `p${p}`)} />
      <TurnBanner>
        {state.last && `${state.last} `}
        {!over && (isCpuTurn ? `${names[player]} is thinking…` : `${possessive(names[player])} turn.`)}
        {status.state === 'won' && `${names[status.winner]} wins the round and ${state.points} points!`}
      </TurnBanner>

      <BoardFrame>
        <div onClickCapture={dnd.guard}>
          <RoundTable
            className={`uno ${state.color}`}
            seats={seats
              .filter((p) => p !== viewer)
              .sort((a, b) => ((a - viewer + players) % players) - ((b - viewer + players) % players))
              .map((p) => {
                const n = handOf(state, p).length;
                return {
                  key: p,
                  name: `${names[p]} · ${n} ${n === 1 ? 'card' : 'cards'}`,
                  active: p === player && !over,
                  body: (
                    <>
                      <BackFan count={n} max={9} />
                      {n === 1 && <b className="uno-flag">UNO!</b>}
                    </>
                  ),
                };
              })}
            centre={
              <div className="uno-centre">
                <span className={`uno-dir ${state.direction === 1 ? 'cw' : 'ccw'}`} aria-hidden="true" />
                <button
                  type="button"
                  className={`uno-deck${mustDraw ? ' can' : ''}${dnd.over === 'draw' ? ' drop-over' : ''}`}
                  data-drop={mustDraw ? 'draw' : undefined}
                  disabled={!mustDraw}
                  onClick={() => play({ kind: 'draw' })}
                  aria-label={`Draw pile, ${state.drawPile.length} cards${mustDraw ? ': draw a card' : ''}`}
                >
                  <span className="uno-card back" />
                  <span className="uno-card back" />
                  <span className="uno-card back" />
                  <small>{mustDraw ? 'Draw' : state.drawPile.length}</small>
                </button>
                <div
                  className={`uno-discard${dnd.over === 'discard' ? ' drop-over' : ''}`}
                  data-drop={canAct && playable.size > 0 ? 'discard' : undefined}
                >
                  {state.discard
                    .map((c, pos) => ({ c, pos }))
                    .slice(-3)
                    .map(({ c, pos }) => (
                      <Face
                        key={`pile-${pos}`}
                        card={c}
                        className={pos === state.discard.length - 1 ? 'top card-deal' : 'under'}
                        style={{ rotate: `${((pos * 37) % 30) - 15}deg` }}
                      />
                    ))}
                </div>
                <span className={`uno-colour ${state.color}`}>{state.color}</span>
              </div>
            }
          />
        </div>
      </BoardFrame>

      <BelowBoard>
        <PassGate player={viewer} name={names[viewer]} enabled={pvp && !over}>
          <div className="hand-dock" onClickCapture={dnd.guard}>
            {canAct && state.unoDue !== null && state.drawn === null && !state.pending && (
              <button
                type="button"
                className="px-4 py-2 rounded border bg-neutral-900 text-white"
                onClick={() => play({ kind: 'catch' })}
              >
                Catch {names[state.unoDue]}: no UNO called!
              </button>
            )}
            {canAct && state.pending?.kind === 'color' && (
              <div className="uno-choose">
                <span>Choose the starting colour:</span>
                {COLORS.map((color) => (
                  <button
                    key={color}
                    type="button"
                    className={`uno-swatch ${color}`}
                    onClick={() => play({ kind: 'color', color })}
                  >
                    {color}
                  </button>
                ))}
              </div>
            )}
            {canAct && state.pending?.kind === 'wild4' && (
              <div className="uno-choose">
                <span>
                  {names[state.pending.by]} played a Wild Draw Four. Accept and draw four, or challenge it: if
                  they held a card of the colour before, they draw four instead; if not, you draw six.
                </span>
                <button
                  type="button"
                  className="px-4 py-2 rounded border bg-neutral-900 text-white"
                  onClick={() => play({ kind: 'accept' })}
                >
                  Accept (draw 4)
                </button>
                <button
                  type="button"
                  className="px-4 py-2 rounded border bg-white"
                  onClick={() => play({ kind: 'challenge' })}
                >
                  Challenge
                </button>
              </div>
            )}
            <p className="hand-title">
              {possessive(names[viewer])} hand · {hand.length} {hand.length === 1 ? 'card' : 'cards'}
              {canAct && playable.size > 0 && !state.pending && ' · drag a lit card onto the pile, or tap it'}
            </p>
            <div className="uno-hand">
              {hand.map((c, i) => {
                const can = playable.has(i);
                return (
                  <Face
                    // biome-ignore lint/suspicious/noArrayIndexKey: hand positions are the move indexes
                    key={i}
                    card={c}
                    active={can}
                    drag={can}
                    className={dnd.dragging === i ? 'is-dragging' : ''}
                    style={{
                      rotate: `${(i - (hand.length - 1) / 2) * Math.min(4, 40 / Math.max(hand.length, 1))}deg`,
                    }}
                    onPointerDown={can ? (e) => dnd.start(e, i, <Face card={c} />) : undefined}
                    onClick={can ? () => clickCard(i) : undefined}
                  />
                );
              })}
            </div>
            {wildAt !== null && canAct && (
              <div className="uno-choose">
                <span>Choose a colour:</span>
                {COLORS.map((color) => (
                  <button
                    key={color}
                    type="button"
                    className={`uno-swatch ${color}`}
                    onClick={() => send(wildAt, color)}
                  >
                    {color}
                  </button>
                ))}
              </div>
            )}
            <div className="uno-actions">
              {canAct && needsCall && playable.size > 0 && (
                <button
                  type="button"
                  aria-pressed={called}
                  className={`uno-call${called ? ' on' : ''}`}
                  onClick={() => setCalled((v) => !v)}
                >
                  {called ? 'UNO!' : 'Say UNO'}
                </button>
              )}
              {canAct && state.drawn !== null && (
                <button
                  type="button"
                  className="px-4 py-2 rounded border bg-white"
                  onClick={() => play({ kind: 'pass' })}
                >
                  Keep it (end turn)
                </button>
              )}
            </div>
          </div>
        </PassGate>
        {dnd.layer}
      </BelowBoard>

      <p className="text-sm">
        Points to win the match: {MATCH_POINTS}.
        {champion !== undefined && ` ${names[champion]} has won the match!`}
      </p>
      {champion !== undefined && (
        <button
          type="button"
          className="px-4 py-2 rounded border bg-neutral-900 text-white"
          onClick={() => {
            m.resetScores();
            game.reset();
          }}
        >
          New match
        </button>
      )}
      <GameControls
        canUndo={game.canUndo && !isCpuTurn}
        canRedo={game.canRedo && !isCpuTurn}
        onUndo={m.undo}
        onRedo={() => game.redo()}
        onRestart={game.reset}
        restartLabel="New round"
      />
    </GameShell>
  );
}
