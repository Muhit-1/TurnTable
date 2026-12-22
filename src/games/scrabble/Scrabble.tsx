import { useEffect, useMemo, useState } from 'react';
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
import { type Dictionary, dictionaryFromText } from './dictionary';
import { checkPlay, createScrabble, LETTER_VALUES, type Placement, PREMIUMS, SIZE } from './engine';

const PREMIUM_STYLE: Record<string, string> = {
  TW: 'sc-tw',
  DW: 'sc-dw',
  TL: 'sc-tl',
  DL: 'sc-dl',
};

export default function Scrabble() {
  const [dict, setDict] = useState<Dictionary | null>(null);
  const [failed, setFailed] = useState(false);
  useEffect(() => {
    let live = true;
    // The word list is large (2.7 MB), so it is a plain text file fetched on demand (cached by the service worker)
    // rather than JavaScript the browser has to parse.
    import('./words.txt?url')
      .then((m) => fetch(m.default))
      .then((r) => r.text())
      .then((text) => live && setDict(dictionaryFromText(text)))
      .catch(() => live && setFailed(true));
    return () => {
      live = false;
    };
  }, []);
  if (!dict) {
    return (
      <GameShell id="scrabble" title="Scrabble-style word building">
        <p className="text-sm text-neutral-600" role="status">
          {failed
            ? 'Could not load the word list. Check your connection and reload.'
            : 'Loading the dictionary…'}
        </p>
        <BoardFrame>
          <div className="board-paper max-w-full overflow-hidden" aria-hidden="true">
            <div
              className="grid gap-px bg-amber-900/40 p-px"
              style={{ gridTemplateColumns: `repeat(${SIZE}, 2rem)` }}
            >
              {PREMIUMS.map((prem, i) => (
                <div
                  // biome-ignore lint/suspicious/noArrayIndexKey: fixed board squares
                  key={i}
                  className={`w-8 h-8 text-[10px] flex items-center justify-center ${prem ? PREMIUM_STYLE[prem] : 'sc-cell'}`}
                >
                  {prem}
                </div>
              ))}
            </div>
          </div>
        </BoardFrame>
      </GameShell>
    );
  }
  return <Seats dict={dict} />;
}

function Seats({ dict }: { dict: Dictionary }) {
  const [players, setPlayers] = usePersistentState<PlayerCount>('scrabble:players', 2, isPlayerCount);
  return <Match key={players} dict={dict} players={players} onPlayers={setPlayers} />;
}

interface Pending extends Placement {
  rackIndex: number;
}

function Match({
  dict,
  players,
  onPlayers,
}: {
  dict: Dictionary;
  players: PlayerCount;
  onPlayers: (n: PlayerCount) => void;
}) {
  const engine = useMemo(() => createScrabble(dict, undefined, players), [dict, players]);
  const seats = seatList(players);
  const [level, levelPicker] = useLevel('scrabble');
  const pickMove = useMemo(
    () => (s: Parameters<typeof chooseMove>[0]) => chooseMove(s, dict, level),
    [dict, level],
  );
  const m = useMatch(engine, {
    pickMove,
    delayMs: 700,
    seats,
    isCpu: (p: SeatId) => p !== 1,
    persistId: players === 2 ? 'scrabble' : `scrabble:${players}`,
  });
  const { game, isCpuTurn } = m;
  const { state, status, player, play } = game;
  const names = m.seatNames(Object.fromEntries(seats.map((p) => [p, `Player ${p}`])));
  const pvp = m.mode === 'pvp';
  const over = status.state !== 'playing';
  const viewer: SeatId = pvp ? player : 1;
  const canAct = !over && !isCpuTurn && viewer === player;

  const [pending, setPending] = useState<Pending[]>([]);
  const [selected, setSelected] = useState<number | null>(null);
  const [exchanging, setExchanging] = useState<number[] | null>(null);
  const [blankFor, setBlankFor] = useState<number | null>(null);
  const [order, setOrder] = useState(0); // bumps to re-shuffle the displayed rack

  // clear any half-made play when the board or the player to move changes
  // biome-ignore lint/correctness/useExhaustiveDependencies: reset on turn change only
  useEffect(() => {
    setPending([]);
    setSelected(null);
    setExchanging(null);
    setBlankFor(null);
  }, [state.board, player]);

  const rack = state.racks[viewer];
  const usedIdx = new Set(pending.map((p) => p.rackIndex));
  const display = useMemo(() => {
    const idx = rack.map((_, i) => i);
    if (order > 0) idx.sort((a, b) => ((a * 7 + order * 13) % 11) - ((b * 7 + order * 13) % 11) || a - b);
    return idx;
  }, [rack, order]);

  const placements: Placement[] = pending.map(({ rackIndex: _r, ...p }) => p);
  const check = pending.length ? checkPlay(state.board, dict, placements) : null;

  /** Puts rack tile `index` on a square (tapping or dropping). */
  const putTile = (index: number, row: number, col: number) => {
    if (!canAct || state.board[row * SIZE + col] || pending.some((p) => p.row === row && p.col === col))
      return;
    const tile = rack[index];
    if (tile === '?') setBlankFor(index);
    setPending((p) => [
      ...p.filter((x) => x.rackIndex !== index),
      { row, col, letter: tile === '?' ? '' : tile, blank: tile === '?', rackIndex: index },
    ]);
    setSelected(null);
  };
  /** Moves a tile already put down this turn to another square. */
  const moveTile = (index: number, row: number, col: number) => {
    if (!canAct || state.board[row * SIZE + col] || pending.some((p) => p.row === row && p.col === col))
      return;
    setPending((p) => p.map((x) => (x.rackIndex === index ? { ...x, row, col } : x)));
  };
  const dnd = useDragDrop<{ from: 'rack' | 'board'; index: number }>((item, target) => {
    if (target === 'rack') {
      if (item.from === 'board') setPending((p) => p.filter((x) => x.rackIndex !== item.index));
      return;
    }
    const [, r, c] = target.split(':').map(Number);
    if (item.from === 'rack') putTile(item.index, r, c);
    else moveTile(item.index, r, c);
  });
  const tilePicture = (letter: string) => (
    <span className="sc-tile drag">
      {letter === '?' ? '' : letter}
      <sub>{LETTER_VALUES[letter] || ''}</sub>
    </span>
  );

  const placeAt = (row: number, col: number) => {
    if (
      !canAct ||
      selected === null ||
      state.board[row * SIZE + col] ||
      pending.some((p) => p.row === row && p.col === col)
    )
      return;
    const tile = rack[selected];
    if (tile === '?') {
      setBlankFor(selected);
      setPending((p) => [...p, { row, col, letter: '', blank: true, rackIndex: selected }]);
    } else setPending((p) => [...p, { row, col, letter: tile, blank: false, rackIndex: selected }]);
    setSelected(null);
  };

  const submit = () => {
    if (!check?.ok) return;
    if (play({ kind: 'play', placements })) setPending([]);
  };

  const last = state.last;

  return (
    <GameShell id="scrabble" title="Scrabble-style word building">
      <ModeToggle mode={m.mode} onChange={m.changeMode} />
      {m.mode === 'vs-cpu' && levelPicker}
      <PlayerCountPicker count={players} onChange={onPlayers} />
      <Scoreboard names={names} scores={m.scores} markers={seats.map((p) => `p${p}`)} />
      <div className="text-sm font-medium">
        Points: {seats.map((p) => `${names[p]} ${state.scores[p]}`).join(' · ')} · Tiles in the bag:{' '}
        {state.bag.length}
      </div>
      <TurnBanner>
        {last &&
          last.kind === 'play' &&
          `${names[last.player]} played ${last.words.join(', ')} for ${last.score}. `}
        {last && last.kind === 'pass' && `${names[last.player]} passed. `}
        {last && last.kind === 'exchange' && `${names[last.player]} exchanged tiles. `}
        {!over && (isCpuTurn ? `${names[player]} is thinking…` : `${possessive(names[player])} turn.`)}
        {status.state === 'won' &&
          `Game over: ${names[status.winner]} wins with ${state.scores[status.winner]} points!`}
        {status.state === 'draw' && 'Game over: a draw.'}
      </TurnBanner>

      <BoardFrame>
        <div className="sc-board board-paper" onClickCapture={dnd.guard}>
          {state.board.map((tile, i) => {
            const row = Math.floor(i / SIZE);
            const col = i % SIZE;
            const pend = pending.find((p) => p.row === row && p.col === col);
            const prem = PREMIUMS[i];
            const shown = tile ?? (pend ? { letter: pend.letter || '?', blank: pend.blank } : null);
            const target = `sq:${row}:${col}`;
            return (
              <button
                key={target}
                type="button"
                data-drop={tile ? undefined : target}
                data-drag={pend ? '' : undefined}
                aria-label={`Row ${row + 1}, column ${col + 1}${shown ? `, ${shown.letter}` : prem ? `, ${prem}` : ''}`}
                disabled={!canAct || (!!tile && !pend)}
                onPointerDown={
                  pend && canAct
                    ? (e) =>
                        dnd.start(
                          e,
                          { from: 'board', index: pend.rackIndex },
                          tilePicture(pend.letter || '?'),
                        )
                    : undefined
                }
                onClick={() => (pend ? setPending((p) => p.filter((x) => x !== pend)) : placeAt(row, col))}
                className={`sc-square ${shown ? (pend ? 'sc-tile pending' : 'sc-tile') : prem ? PREMIUM_STYLE[prem] : 'sc-cell'}${
                  dnd.over === target ? ' drop-over' : ''
                }${i === 7 * SIZE + 7 && !shown ? ' sc-star' : ''}`}
              >
                {shown ? (
                  <>
                    <span className={shown.blank ? 'blank' : ''}>{shown.letter}</span>
                    {!shown.blank && shown.letter !== '?' && <sub>{LETTER_VALUES[shown.letter]}</sub>}
                  </>
                ) : i === 7 * SIZE + 7 ? (
                  '★'
                ) : (
                  prem
                )}
              </button>
            );
          })}
        </div>
      </BoardFrame>

      <BelowBoard>
        <PassGate player={viewer} name={names[viewer]} enabled={pvp && !over}>
          <div className="sc-dock" onClickCapture={dnd.guard}>
            {check && (
              <p className={`sc-words ${check.ok ? 'ok' : 'bad'}`} role="status">
                {pending.some((p) => !p.letter)
                  ? 'Choose a letter for the blank tile.'
                  : check.ok
                    ? `${check.words.map((w) => `${w.word} ${w.score}`).join(' · ')}${check.bingo ? ' · bingo +50' : ''} = ${check.total} points`
                    : check.error}
              </p>
            )}
            {!check && canAct && (
              <p className="sc-words">
                {exchanging
                  ? 'Tap the tiles to swap, then press Swap.'
                  : 'Drag tiles onto the board, or tap a tile and then a square.'}
              </p>
            )}
            <div className="sc-rack" data-drop="rack">
              {display.map((i) => {
                const letter = rack[i];
                const used = usedIdx.has(i);
                const marked = exchanging?.includes(i);
                return (
                  <button
                    key={`${i}-${letter}`}
                    type="button"
                    data-drag={canAct && !used && !exchanging ? '' : undefined}
                    aria-label={`Tile ${letter === '?' ? 'blank' : letter}`}
                    disabled={!canAct || used}
                    onPointerDown={
                      canAct && !used && !exchanging
                        ? (e) => dnd.start(e, { from: 'rack', index: i }, tilePicture(letter))
                        : undefined
                    }
                    onClick={() => {
                      if (exchanging)
                        setExchanging((x) => (x?.includes(i) ? x.filter((y) => y !== i) : [...(x ?? []), i]));
                      else setSelected(selected === i ? null : i);
                    }}
                    className={`sc-tile big${used ? ' used' : ''}${selected === i ? ' chosen' : ''}${marked ? ' marked' : ''}${
                      dnd.dragging?.from === 'rack' && dnd.dragging.index === i ? ' is-dragging' : ''
                    }`}
                  >
                    {letter === '?' ? '' : letter}
                    <sub>{LETTER_VALUES[letter] || ''}</sub>
                  </button>
                );
              })}
            </div>

            {blankFor !== null && canAct && (
              <fieldset className="sc-blank">
                <legend>Which letter is the blank?</legend>
                {'ABCDEFGHIJKLMNOPQRSTUVWXYZ'.split('').map((L) => (
                  <button
                    key={L}
                    type="button"
                    onClick={() => {
                      setPending((p) => p.map((x) => (x.rackIndex === blankFor ? { ...x, letter: L } : x)));
                      setBlankFor(null);
                    }}
                  >
                    {L}
                  </button>
                ))}
              </fieldset>
            )}

            {canAct && (
              <div className="sc-actions">
                <button
                  type="button"
                  className="px-4 py-2 rounded border bg-neutral-900 text-white disabled:opacity-40"
                  disabled={!check?.ok || pending.some((p) => !p.letter)}
                  onClick={submit}
                >
                  Play word
                </button>
                <button
                  type="button"
                  className="px-3 py-2 rounded border bg-white"
                  disabled={!pending.length}
                  onClick={() => setPending([])}
                >
                  Take back
                </button>
                <button
                  type="button"
                  className="px-3 py-2 rounded border bg-white"
                  onClick={() => setOrder((o) => o + 1)}
                >
                  Shuffle
                </button>
                {exchanging === null ? (
                  <button
                    type="button"
                    className="px-3 py-2 rounded border bg-white"
                    disabled={state.bag.length < 7 || pending.length > 0}
                    onClick={() => setExchanging([])}
                  >
                    Swap tiles
                  </button>
                ) : (
                  <>
                    <button
                      type="button"
                      className="px-3 py-2 rounded border bg-neutral-900 text-white disabled:opacity-40"
                      disabled={exchanging.length === 0}
                      onClick={() => play({ kind: 'exchange', letters: exchanging.map((i) => rack[i]) })}
                    >
                      Swap {exchanging.length}
                    </button>
                    <button
                      type="button"
                      className="px-3 py-2 rounded border bg-white"
                      onClick={() => setExchanging(null)}
                    >
                      Cancel
                    </button>
                  </>
                )}
                <button
                  type="button"
                  className="px-3 py-2 rounded border bg-white"
                  onClick={() => play({ kind: 'pass' })}
                >
                  Pass
                </button>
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
