import {
  Children,
  type CSSProperties,
  createContext,
  isValidElement,
  type ReactNode,
  type RefObject,
  useContext,
  useEffect,
  useLayoutEffect,
  useRef,
  useState,
} from 'react';
import type { PlayerCount, SeatId } from './engine';
import { IconEqual, IconRedo, IconRestart, IconTrophy, IconUndo } from './icons';
import { useMatchInfo } from './matchInfo';
import { MODES, type Mode } from './modes';
import { notify } from './notify';
import { PenDefs } from './PenDefs';
import { applyPaper, loadPaper } from './paper';
import { MAX_NAME_LENGTH, setPlayerName, usePlayerNames } from './playerNames';
import { RulesDialog } from './RulesPanel';
import { rememberRecent } from './recent';
import { isMuted, setMuted, sfx } from './sound';
import { Tally } from './Tally';
import { TopBar } from './TopBar';

export type { Mode } from './modes';

/** How many people are playing, for the games that seat more than two. Changing it starts a new game. */
export function PlayerCountPicker({
  count,
  onChange,
  options = [2, 3, 4],
}: {
  count: number;
  onChange: (n: PlayerCount) => void;
  options?: readonly PlayerCount[];
}) {
  return (
    <div className="level">
      <span className="level-label">Players</span>
      <div className="level-row">
        {options.map((n) => (
          <button
            key={n}
            type="button"
            aria-pressed={count === n}
            className={`px-3 py-1 rounded border ${count === n ? 'bg-neutral-900 text-white' : 'bg-white'}`}
            onClick={() => onChange(n)}
          >
            {n}
          </button>
        ))}
      </div>
    </div>
  );
}

/** The switch between the ways to play (see `modes.ts`). Games with no computer opponent do not show it. */
export function ModeToggle({ mode, onChange }: { mode: Mode; onChange: (m: Mode) => void }) {
  return (
    <fieldset className="seg">
      <legend className="sr-only">How to play</legend>
      {MODES.map((m) => (
        <button
          key={m.id}
          type="button"
          title={m.hint}
          aria-pressed={mode === m.id}
          onClick={() => onChange(m.id)}
        >
          {m.label}
        </button>
      ))}
    </fieldset>
  );
}

/** Which marker each game gives its two players. Every marker has a shape as well as a colour. */
const TOKENS: Record<string, [string, string]> = {
  chess: ['w', 'b'],
  'tic-tac-toe': ['x', 'o'],
  'connect-4': ['ruby', 'ivory'],
  checkers: ['ruby', 'ivory'],
  reversi: ['b', 'w'],
  go: ['b', 'w'],
  gomoku: ['b', 'w'],
  hex: ['ruby', 'ivory'],
  'dots-and-boxes': ['ruby', 'ivory'],
  ludo: ['ruby', 'ivory'],
  'snakes-and-ladders': ['ruby', 'ivory'],
  backgammon: ['w', 'b'],
  'nine-mens-morris': ['w', 'b'],
};
const GameContext = createContext('');

export function Scoreboard({
  names,
  scores,
  markers,
  active,
}: {
  /** names by seat; one row per seat */
  names: Record<number, string>;
  scores: Record<number, number>;
  /** the marker class for each seat, in seat order (default: the game's pair from TOKENS) */
  markers?: readonly string[];
  /** seats to show as "to move" (default: the seat whose turn it is) */
  active?: readonly number[];
}) {
  const gameId = useContext(GameContext);
  const tokens = markers ?? TOKENS[gameId] ?? ['p1', 'p2'];
  const info = useMatchInfo();
  const chosen = usePlayerNames();
  const [editing, setEditing] = useState<SeatId | null>(null);
  const seats = Object.keys(names).map(Number) as SeatId[];
  const isActive = (p: number) => (active ? active.includes(p) : !!info && !info.over && info.player === p);
  return (
    <div className="players">
      {seats.map((p) => (
        <div key={p} className={`player${isActive(p) ? ' active' : ''}`} data-tok={tokens[p - 1]}>
          <i className={`tok ${tokens[p - 1]}`} aria-hidden="true" />
          <span className="pn">
            {editing === p ? (
              <input
                className="pname pname-input"
                aria-label={`Name for player ${p}`}
                defaultValue={chosen[p]}
                placeholder={names[p]}
                maxLength={MAX_NAME_LENGTH}
                // biome-ignore lint/a11y/noAutofocus: the field appears because the player asked to type a name
                autoFocus
                onBlur={(e) => {
                  setPlayerName(p, e.target.value);
                  setEditing(null);
                }}
                onKeyDown={(e) => {
                  if (e.key === 'Enter') e.currentTarget.blur();
                  else if (e.key === 'Escape') setEditing(null);
                }}
              />
            ) : info?.editable ? (
              <button
                type="button"
                className="pname pname-edit"
                title="Change this name"
                aria-label={`${names[p]}. Change this name`}
                onClick={() => setEditing(p)}
              >
                {names[p]}
              </button>
            ) : (
              <span className="pname">{names[p]}</span>
            )}
            {/* a ring drawn round the name of the player to move */}
            <svg className="pen-ring" viewBox="0 0 120 50" preserveAspectRatio="none" aria-hidden="true">
              <path
                pathLength="100"
                d="M14 26 C10 8 48 3 74 5 C102 7 116 16 110 30 C104 44 62 48 34 45 C14 43 6 34 16 20"
              />
            </svg>
          </span>
          <Tally n={scores[p] ?? 0} />
        </div>
      ))}
    </div>
  );
}

export function TurnBanner({ children }: { children: ReactNode }) {
  return (
    <p className="who" role="status" aria-live="polite">
      {children}
    </p>
  );
}

/** The sheet every board is drawn on, taped down a little crooked; tags name the two seats and the one to move is highlighted. */
export function BoardFrame({
  children,
  className = '',
  frame,
  plaques = true,
}: {
  children: ReactNode;
  className?: string;
  frame?: [string, string];
  /** name tags for seats 1 and 2 at the bottom and top edges; boards with more seats label them on the board */
  plaques?: boolean;
}) {
  const style = frame ? ({ '--frame-1': frame[0], '--frame-2': frame[1] } as CSSProperties) : undefined;
  const info = useMatchInfo();
  return (
    <div className={`board-frame ${className}`} style={style}>
      <i className="tape t1" aria-hidden="true" />
      <i className="tape t2" aria-hidden="true" />
      {info && plaques && Object.keys(info.names).length <= 2 && (
        <>
          <span className={`plaque top${!info.over && info.player === 2 ? ' on' : ''}`}>{info.names[2]}</span>
          <span className={`plaque bot${!info.over && info.player === 1 ? ' on' : ''}`}>{info.names[1]}</span>
        </>
      )}
      {children}
    </div>
  );
}

const PIPS: Record<number, number[]> = {
  1: [4],
  2: [0, 8],
  3: [0, 4, 8],
  4: [0, 2, 6, 8],
  5: [0, 2, 4, 6, 8],
  6: [0, 2, 3, 5, 6, 8],
};

/** A die face with pips. `rollKey` changes (e.g. a roll counter) replay the tumble animation. */
export function Die({
  value,
  size = '2.6rem',
  rollKey,
  held,
}: {
  value: number;
  size?: string;
  rollKey?: string | number;
  held?: boolean;
}) {
  const on = new Set(PIPS[value] ?? []);
  return (
    <span
      key={rollKey}
      role="img"
      aria-label={`die showing ${value}`}
      className={`die-face dice-tumble${held ? ' held' : ''}`}
      style={{ '--d': size } as CSSProperties}
    >
      {Array.from({ length: 9 }, (_, i) => (
        // biome-ignore lint/suspicious/noArrayIndexKey: fixed 3x3 pip grid
        <i key={i} style={{ visibility: on.has(i) ? 'visible' : 'hidden' }} />
      ))}
    </span>
  );
}

/**
 * The same three controls on every game, in the same place (under the scoreboard).
 * `undo={false}` hides Undo and Redo, for games where stepping back would show a hidden word.
 */
export function GameControls({
  canUndo,
  canRedo,
  onUndo,
  onRedo,
  onRestart,
  undo = true,
  restartLabel = 'Restart',
}: {
  canUndo: boolean;
  canRedo: boolean;
  onUndo: () => void;
  onRedo: () => void;
  onRestart: () => void;
  undo?: boolean;
  restartLabel?: string;
}) {
  return (
    <div className="controls-row">
      {undo && (
        <>
          <button type="button" className="act" disabled={!canUndo} onClick={onUndo}>
            <IconUndo /> Undo
          </button>
          <button type="button" className="act" disabled={!canRedo} onClick={onRedo}>
            <IconRedo /> Redo
          </button>
        </>
      )}
      <button type="button" className="act strong" onClick={onRestart}>
        <IconRestart /> {restartLabel}
      </button>
    </div>
  );
}

/**
 * Toast and end-of-game popup, driven by `notify`. The popup stays until the players choose: a new game, or a
 * look at the finished board (no timer, so nobody loses the final position or has to read against the clock).
 */
function Overlays() {
  const [toast, setToast] = useState<{ id: number; message: string } | null>(null);
  const [award, setAward] = useState<{ id: number; result: 'won' | 'draw'; text: string } | null>(null);
  const newGame = useRef<HTMLButtonElement>(null);
  const close = (startNew: boolean) => {
    setAward(null);
    if (startNew) notify.reset();
  };
  useEffect(
    () =>
      notify.subscribe((e) => {
        if (e.kind === 'toast') {
          const id = Date.now();
          setToast({ id, message: e.message });
          window.setTimeout(() => setToast((t) => (t?.id === id ? null : t)), 2400);
        } else {
          // The turn line already holds the result with the right player names ("Player 1 wins").
          window.setTimeout(() => {
            const text = document.querySelector('.who')?.textContent?.trim() || 'Game over';
            setAward({ id: Date.now(), result: e.result, text });
          }, 700);
        }
      }),
    [],
  );
  useEffect(() => {
    if (!award) return;
    newGame.current?.focus();
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setAward(null);
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [award]);
  return (
    <>
      {toast && (
        <div className="toast" role="status" key={toast.id}>
          {toast.message}
        </div>
      )}
      {award && (
        <div className="overlay dim" key={award.id}>
          <div className="award-card" role="dialog" aria-modal="true" aria-labelledby="award-title">
            <span className="medal" aria-hidden="true">
              {award.result === 'won' ? <IconTrophy /> : <IconEqual />}
            </span>
            <span className="kicker">{award.result === 'won' ? 'Game over' : 'Nobody wins'}</span>
            <span className="title" id="award-title">
              {award.text}
            </span>
            <span className="award-actions">
              <button type="button" className="act strong" ref={newGame} onClick={() => close(true)}>
                <IconRestart /> New game
              </button>
              <button type="button" className="act" onClick={() => close(false)}>
                See the board
              </button>
            </span>
          </div>
        </div>
      )}
    </>
  );
}

const ARROWS: Record<string, [number, number]> = {
  ArrowLeft: [-1, 0],
  ArrowRight: [1, 0],
  ArrowUp: [0, -1],
  ArrowDown: [0, 1],
};

/** Arrow keys move focus to the nearest enabled button in that direction, so any board can be played from the keyboard. */
function arrowFocus(e: KeyboardEvent, root: HTMLElement): void {
  const dir = ARROWS[e.key];
  const from = e.target;
  if (!dir || !(from instanceof HTMLButtonElement) || !root.contains(from)) return;
  const center = (el: Element) => {
    const r = el.getBoundingClientRect();
    return [r.left + r.width / 2, r.top + r.height / 2] as const;
  };
  const [fx, fy] = center(from);
  let best: HTMLElement | null = null;
  let bestScore = Number.POSITIVE_INFINITY;
  for (const el of root.querySelectorAll<HTMLButtonElement>('button:not(:disabled)')) {
    if (el === from) continue;
    const [x, y] = center(el);
    const along = (x - fx) * dir[0] + (y - fy) * dir[1];
    const across = Math.abs((x - fx) * dir[1]) + Math.abs((y - fy) * dir[0]);
    if (along <= 1 || across > along * 1.5 + 8) continue;
    const score = along + across * 2;
    if (score < bestScore) {
      bestScore = score;
      best = el;
    }
  }
  if (best) {
    e.preventDefault();
    best.focus();
  }
}

/**
 * Scales `el` (zoom) so the board fills the room it has, never causing the page to scroll.
 * `slot` is the grid cell that holds it; its size does not depend on the board.
 */
function useFit(slot: RefObject<HTMLElement | null>, el: RefObject<HTMLElement | null>, single: boolean) {
  // biome-ignore lint/correctness/useExhaustiveDependencies: `single` changes which elements exist, so the observers must be set up again
  useEffect(() => {
    const box = slot.current;
    const target = el.current;
    if (!box || !target) return;
    let raf = 0;
    const refit = () => {
      raf = 0;
      const room = box.getBoundingClientRect();
      const cs = getComputedStyle(box);
      const w = room.width - Number.parseFloat(cs.paddingLeft) - Number.parseFloat(cs.paddingRight);
      const h = room.height - Number.parseFloat(cs.paddingTop) - Number.parseFloat(cs.paddingBottom);
      // Text inside the board is kept readable by dividing its size by --fit (see notebook.css), which makes the
      // board itself a little bigger as it shrinks. So measure, scale, and measure again until it settles.
      let fit = 1;
      for (let pass = 0; pass < 4; pass++) {
        target.style.zoom = '1';
        target.style.setProperty('--fit', String(fit));
        const natural = target.firstElementChild?.getBoundingClientRect();
        if (!natural || natural.width === 0 || natural.height === 0) return;
        // Leave a margin around the board and never let it grow past a comfortable size.
        const fill = Math.min(w / natural.width, h / natural.height) * 0.97;
        const cap = 1100 / Math.max(natural.width, natural.height);
        const zoom = Math.max(0.3, Math.min(fill, cap));
        const settled = Math.abs(zoom - fit) < 0.01;
        fit = zoom;
        if (settled) break;
      }
      target.style.zoom = String(fit);
      target.style.setProperty('--fit', String(fit));
    };
    const schedule = () => {
      if (!raf) raf = requestAnimationFrame(refit);
    };
    refit();
    const ro = typeof ResizeObserver === 'undefined' ? null : new ResizeObserver(schedule);
    ro?.observe(box);
    const mo = new MutationObserver(schedule);
    mo.observe(target, { childList: true, subtree: true });
    window.addEventListener('resize', schedule);
    document.fonts?.ready.then(schedule);
    return () => {
      ro?.disconnect();
      mo.disconnect();
      window.removeEventListener('resize', schedule);
      if (raf) cancelAnimationFrame(raf);
    };
  }, [slot, el, single]);
}

export function GameShell({ id, title, children }: { id: string; title: string; children: ReactNode }) {
  const [rulesOpen, setRulesOpen] = useState(false);
  const stage = useRef<HTMLElement>(null);
  const slot = useRef<HTMLDivElement>(null);
  const fit = useRef<HTMLDivElement>(null);
  // The first BoardFrame is the board. What comes before it goes in the left panel, what comes after in the right one.
  const items = Children.toArray(children);
  const at = items.findIndex((c) => isValidElement(c) && c.type === BoardFrame);
  const before = at < 0 ? [] : items.slice(0, at);
  const board = at < 0 ? null : items[at];
  const rest = at < 0 ? items : items.slice(at + 1);
  const controls = rest.filter((c) => isValidElement(c) && c.type === GameControls);
  const below = rest.filter((c) => isValidElement(c) && c.type === BelowBoard);
  const after = rest.filter((c) => !controls.includes(c) && !below.includes(c));
  useFit(slot, fit, at < 0);
  const info = useMatchInfo();
  useEffect(() => {
    document.body.dataset.turn = info && !info.over ? String(info.player) : '';
  }, [info]);
  useEffect(() => {
    applyPaper(loadPaper());
  }, []);
  useEffect(() => {
    rememberRecent(id);
  }, [id]);
  // Keyboard: arrows move around the board, ? opens the rules, m mutes.
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      const t = e.target as HTMLElement;
      if (t.closest('input, textarea, select') || e.ctrlKey || e.metaKey || e.altKey) return;
      if (stage.current) arrowFocus(e, stage.current);
      if (e.key === '?') setRulesOpen((o) => !o);
      else if (e.key === 'm') setMuted(!isMuted());
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, []);
  return (
    <GameContext.Provider value={id}>
      <div className="gp-page" data-game={id}>
        <PenDefs />
        <a className="skip-link" href="#board">
          Skip to the board
        </a>
        <TopBar onRules={() => setRulesOpen(true)} />
        {/* A click on any button gets a soft tick; moves play their own (louder) note first and win the debounce. */}
        {/* biome-ignore lint/a11y/useKeyWithClickEvents: delegated sound only, the buttons inside handle keys */}
        <main
          id="board"
          tabIndex={-1}
          ref={stage}
          className={`ts-stage${at < 0 ? ' single' : ''}`}
          aria-label={`${title} board and controls`}
          onClick={(e) => {
            if ((e.target as HTMLElement).closest('button')) sfx.tick();
          }}
        >
          {at < 0 ? (
            <div className="ts-panel">{items}</div>
          ) : (
            <>
              <div className="ts-left">
                <div className="ts-panel left">
                  <FitTitle>{title}</FitTitle>
                  {before}
                </div>
                {controls.length > 0 && <div className="ts-panel controls">{controls}</div>}
              </div>
              <div className="ts-center-col">
                <div className="ts-center" ref={slot}>
                  <div className="ts-fit" ref={fit}>
                    {board}
                  </div>
                </div>
                {below.length > 0 && <div className="ts-below">{below}</div>}
              </div>
              <div className={`ts-panel right${after.length ? '' : ' empty'}`}>{after}</div>
            </>
          )}
        </main>
        <RulesDialog gameId={id} open={rulesOpen} onClose={() => setRulesOpen(false)} />
        <Overlays />
      </div>
    </GameContext.Provider>
  );
}

/** Things that belong right under the board (a hand of cards, a rack of tiles), in the centre column. */
export function BelowBoard({ children }: { children: ReactNode }) {
  return <div className="below-board">{children}</div>;
}

/** A heading that shrinks until it fits on one line. */
function FitTitle({ children }: { children: string }) {
  const el = useRef<HTMLHeadingElement>(null);
  // biome-ignore lint/correctness/useExhaustiveDependencies: a new title needs a new fit
  useLayoutEffect(() => {
    const h = el.current;
    if (!h) return;
    const refit = () => {
      h.style.fontSize = '';
      let size = Number.parseFloat(getComputedStyle(h).fontSize);
      while (h.scrollWidth > h.clientWidth + 1 && size > 12) {
        size -= 1;
        h.style.fontSize = `${size}px`;
      }
    };
    refit();
    document.fonts?.ready.then(refit);
    const ro = typeof ResizeObserver === 'undefined' ? null : new ResizeObserver(refit);
    ro?.observe(h);
    return () => ro?.disconnect();
  }, [children]);
  return (
    <h1 className="card-title" ref={el}>
      {children}
    </h1>
  );
}

/** A collapsible list of the moves played so far (newest last). Pass already-formatted lines. */
export function ActivityLog({ lines, title = 'Moves' }: { lines: string[]; title?: string }) {
  if (lines.length === 0) return null;
  return (
    <details className="activity" open>
      <summary>
        {title} ({lines.length})
      </summary>
      <ol>
        {lines.map((l, i) => (
          // biome-ignore lint/suspicious/noArrayIndexKey: a move list is positional
          <li key={i}>{l}</li>
        ))}
      </ol>
    </details>
  );
}

/** "You" → "Your", "Player 1" → "Player 1's". */
export const possessive = (name: string) => (name === 'You' ? 'Your' : `${name}'s`);
