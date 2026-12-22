import { type CSSProperties, useMemo, useState } from 'react';
import {
  BoardFrame,
  Die,
  GameControls,
  GameShell,
  ModeToggle,
  possessive,
  Scoreboard,
  TurnBanner,
} from '../../shared/components';
import type { SeatId } from '../../shared/engine';
import { IconDice } from '../../shared/icons';
import { useLevel } from '../../shared/level';
import { usePersistentState } from '../../shared/storage';
import { useMatch } from '../../shared/useMatch';
import { chooseMove } from './ai';
import {
  BANGLA_RULES,
  COLOUR_NAMES,
  type Colour,
  createLudo,
  currentSeat,
  DEFAULT_SETUP,
  HOME,
  LAST_TRACK,
  type LudoMove,
  type LudoRules,
  type LudoSetup,
  type LudoState,
  movesFor,
  STARS,
  START,
  seatsOf,
  TRACK,
  YARD,
} from './engine';

/** The 52 track squares on a 15 x 15 grid as [row, column], from red's start square, clockwise. */
const PATH: [number, number][] = (() => {
  const p: [number, number][] = [];
  for (let c = 1; c <= 5; c++) p.push([6, c]);
  for (let r = 5; r >= 0; r--) p.push([r, 6]);
  p.push([0, 7]);
  for (let r = 0; r <= 5; r++) p.push([r, 8]);
  for (let c = 9; c <= 14; c++) p.push([6, c]);
  p.push([7, 14]);
  for (let c = 14; c >= 9; c--) p.push([8, c]);
  for (let r = 9; r <= 14; r++) p.push([r, 8]);
  p.push([14, 7]);
  for (let r = 14; r >= 9; r--) p.push([r, 6]);
  for (let c = 5; c >= 0; c--) p.push([8, c]);
  p.push([7, 0]);
  p.push([6, 0]);
  return p;
})();

/** Each colour's home column, outside in. */
const HOME_COLUMN: [number, number][][] = [
  [1, 2, 3, 4, 5].map((c) => [7, c] as [number, number]),
  [1, 2, 3, 4, 5].map((r) => [r, 7] as [number, number]),
  [13, 12, 11, 10, 9].map((c) => [7, c] as [number, number]),
  [13, 12, 11, 10, 9].map((r) => [r, 7] as [number, number]),
];
/** Top-left corner of each yard. */
const YARD_AT: [number, number][] = [
  [0, 0],
  [0, 9],
  [9, 9],
  [9, 0],
];
const CLASS = ['red', 'green', 'yellow', 'blue'] as const;
const MARKER = ['lr', 'lg', 'ly', 'lb'] as const;

const RULE_TEXT: { key: keyof LudoRules; label: string; hint: string }[] = [
  {
    key: 'pairs',
    label: 'Pairs (জোড়)',
    hint: 'Two of your tokens on one square cannot be passed or landed on. A pair moves on an even roll, half each.',
  },
  {
    key: 'captureBonus',
    label: 'Capture earns a roll',
    hint: 'Capturing a token gives another roll (মারতি দান).',
  },
  {
    key: 'threeSixes',
    label: 'Three sixes pass the turn',
    hint: 'A third six in a row is not played (দান বাতিল).',
  },
  {
    key: 'twoToCapture',
    label: 'Two out to capture',
    hint: 'With only one token out on the board you cannot capture.',
  },
  {
    key: 'playOn',
    label: 'Play on for places',
    hint: 'After the winner, the others play on for second and third.',
  },
];

const setupKey = (s: LudoSetup) =>
  `${s.players}${s.twoColours ? 'x2' : ''}-${RULE_TEXT.map((r) => (s.rules[r.key] ? 1 : 0)).join('')}`;

const isSetup = (v: unknown): v is LudoSetup => {
  const s = v as LudoSetup;
  return (
    !!s &&
    [2, 3, 4].includes(s.players) &&
    typeof s.twoColours === 'boolean' &&
    !!s.rules &&
    RULE_TEXT.every((r) => typeof s.rules[r.key] === 'boolean')
  );
};

export default function Ludo() {
  const [setup, setSetup] = usePersistentState<LudoSetup>('ludo:setup', DEFAULT_SETUP, isSetup);
  // a new match for each setup, so each keeps its own saved game and scores
  return <LudoMatch key={setupKey(setup)} setup={setup} onSetup={setSetup} />;
}

function LudoMatch({ setup, onSetup }: { setup: LudoSetup; onSetup: (s: LudoSetup) => void }) {
  const [level, levelPicker] = useLevel('ludo');
  const engine = useMemo(() => createLudo(setup), [setup]);
  const pickMove = useMemo(() => (s: LudoState) => chooseMove(s, level), [level]);
  const seats = seatsOf(setup);
  const m = useMatch(engine, {
    pickMove,
    delayMs: 600,
    seats,
    isCpu: (seat: SeatId) => seat !== 1,
    persistId: `ludo:${setupKey(setup)}`,
  });
  const { game, isCpuTurn } = m;
  const { state, status, play } = game;
  const [choice, setChoice] = useState<number | null>(null);

  const colour = state.colours[state.turn];
  const seat = currentSeat(state);
  const defaults: Record<number, string> = {};
  for (const p of seats) {
    defaults[p] = state.colours
      .filter((c) => state.owner[c] === p)
      .map((c) => COLOUR_NAMES[c])
      .join(' & ');
  }
  const names = m.seatNames(defaults);
  const seatColour = (p: number) => state.colours.find((c) => state.owner[c] === p) as Colour;
  const who = (c: Colour) =>
    setup.twoColours
      ? `${names[state.owner[c] as number]} (${COLOUR_NAMES[c]})`
      : names[state.owner[c] as number];

  const humanTurn = status.state === 'playing' && !isCpuTurn;
  const moves = state.dice !== null && humanTurn ? movesFor(state, state.dice) : [];
  /** the moves that a token standing at `progress` of the colour to play can make */
  const movesAt = (progress: number) => moves.filter((mv) => state.tokens[colour][mv.token] === progress);

  const pick = (token: number) => {
    const options = movesAt(state.tokens[colour][token]);
    if (options.length === 0) return;
    if (options.length === 1) {
      setChoice(null);
      play({ ...options[0], token });
      return;
    }
    setChoice(token);
  };
  const playChoice = (mv: LudoMove) => {
    setChoice(null);
    play(mv);
  };
  const changeSetup = (next: LudoSetup) => {
    setChoice(null);
    onSetup(next);
  };

  // which tokens stand on which grid cell
  const cells = new Map<string, { c: Colour; t: number }[]>();
  const place = (rc: [number, number], c: Colour, t: number) => {
    const k = `${rc[0]}-${rc[1]}`;
    cells.set(k, [...(cells.get(k) ?? []), { c, t }]);
  };
  const atHome: Record<number, number> = {};
  for (const c of state.colours) {
    state.tokens[c].forEach((p, t) => {
      if (p === HOME) atHome[c] = (atHome[c] ?? 0) + 1;
      else if (p > LAST_TRACK) place(HOME_COLUMN[c][p - LAST_TRACK - 1], c, t);
      else if (p >= 0) place(PATH[(START[c] + p) % TRACK], c, t);
    });
  }

  const token = (c: Colour, t: number, key: string) => {
    const p = state.tokens[c][t];
    const can = c === colour && movesAt(p).length > 0;
    const pair = state.tokens[c].filter((q) => q === p).length >= 2 && p >= 0 && setup.rules.pairs;
    return (
      <button
        key={key}
        type="button"
        className={`pawn ${CLASS[c]}${can ? ' can' : ''}${pair ? ' paired' : ''}${choice === t && c === colour ? ' chosen' : ''}`}
        disabled={!can}
        aria-label={`${COLOUR_NAMES[c]} token ${t + 1}${p === YARD ? ', in the yard' : ''}${can ? ', can move' : ''}`}
        onClick={() => pick(t)}
      />
    );
  };

  const grid: React.ReactNode[] = [];
  // yards
  state.colours.forEach((c) => {
    const [r, col] = YARD_AT[c];
    grid.push(
      <div
        key={`yard-${c}`}
        className={`ludo-yard ${CLASS[c]}${c === colour && status.state === 'playing' ? ' turn' : ''}`}
        style={{ gridRow: `${r + 1} / span 6`, gridColumn: `${col + 1} / span 6` }}
      >
        <div className="ludo-nest">
          {state.tokens[c].map((p, t) =>
            p === YARD ? (
              token(c, t, `y${c}${t}`)
            ) : (
              // biome-ignore lint/suspicious/noArrayIndexKey: four fixed token spots
              <i key={t} className="spot" />
            ),
          )}
        </div>
        <span className="ludo-name">{who(c)}</span>
      </div>,
    );
  });
  // unused yards (three players, or two players with one colour each) stay blank
  ([0, 1, 2, 3] as Colour[])
    .filter((c) => !state.colours.includes(c))
    .forEach((c) => {
      const [r, col] = YARD_AT[c];
      grid.push(
        <div
          key={`yard-${c}`}
          className={`ludo-yard ${CLASS[c]} unused`}
          style={{ gridRow: `${r + 1} / span 6`, gridColumn: `${col + 1} / span 6` }}
        />,
      );
    });
  // track and home columns
  const square = (rc: [number, number], cls: string, label: string) => {
    const here = cells.get(`${rc[0]}-${rc[1]}`) ?? [];
    return (
      <div
        key={`sq-${rc[0]}-${rc[1]}`}
        className={`ludo-sq ${cls}${here.length > 1 ? ' many' : ''}`}
        style={{ gridRow: rc[0] + 1, gridColumn: rc[1] + 1 }}
        title={label}
      >
        {here.map(({ c, t }) => token(c, t, `t${c}${t}`))}
      </div>
    );
  };
  PATH.forEach((rc, k) => {
    const startOf = START.indexOf(k);
    const star = STARS.includes(k);
    grid.push(
      square(
        rc,
        startOf >= 0 ? `start ${CLASS[startOf]}` : star ? 'star' : '',
        startOf >= 0 ? `${COLOUR_NAMES[startOf]} start (safe)` : star ? 'Star (safe)' : `Square ${k + 1}`,
      ),
    );
  });
  HOME_COLUMN.forEach((col, c) => {
    col.forEach((rc, i) => {
      grid.push(square(rc, `lane ${CLASS[c]}`, `${COLOUR_NAMES[c]} home column ${i + 1}`));
    });
  });

  const finishedText = state.finished
    .map((p, i) => `${['1st', '2nd', '3rd', '4th'][i]}: ${names[p]}`)
    .join(' · ');
  const chosenMoves = choice === null ? [] : movesAt(state.tokens[colour][choice]);

  return (
    <GameShell id="ludo" title="Ludo">
      <ModeToggle mode={m.mode} onChange={m.changeMode} />
      {m.mode === 'vs-cpu' && levelPicker}
      <div className="level">
        <span className="level-label">Players</span>
        <div className="level-row">
          {([2, 3, 4] as const).map((n) => (
            <button
              key={n}
              type="button"
              aria-pressed={setup.players === n}
              className={`px-3 py-1 rounded border ${setup.players === n ? 'bg-neutral-900 text-white' : 'bg-white'}`}
              onClick={() => changeSetup({ ...setup, players: n, twoColours: n === 2 && setup.twoColours })}
            >
              {n}
            </button>
          ))}
        </div>
      </div>
      {setup.players === 2 && (
        <label className="flex items-center gap-2 text-sm">
          <input
            type="checkbox"
            checked={setup.twoColours}
            onChange={(e) => changeSetup({ ...setup, twoColours: e.target.checked })}
          />
          Two colours each (eight tokens)
        </label>
      )}
      <Scoreboard names={names} scores={m.scores} markers={seats.map((p) => MARKER[seatColour(p)])} />
      <TurnBanner>
        {state.last && `${who(state.last.colour)} rolled ${state.last.roll}: ${state.last.note}. `}
        {status.state === 'playing' &&
          (isCpuTurn
            ? `${who(colour)} is playing…`
            : state.dice === null
              ? `${setup.twoColours ? who(colour) : possessive(names[seat])} turn: roll the die.`
              : `${setup.twoColours ? who(colour) : possessive(names[seat])} turn: pick a lit token.`)}
        {status.state === 'won' && `${names[status.winner]} wins!`}
      </TurnBanner>

      <BoardFrame plaques={false}>
        <div className="ludo-board" style={{ '--turn': `var(--ludo-${CLASS[colour]})` } as CSSProperties}>
          {grid}
          <div className="ludo-centre" style={{ gridRow: '7 / span 3', gridColumn: '7 / span 3' }}>
            {state.colours.map((c) =>
              atHome[c] ? (
                <span
                  key={c}
                  className={`home-count ${CLASS[c]}`}
                  title={`${COLOUR_NAMES[c]}: ${atHome[c]} home`}
                >
                  {atHome[c]}
                </span>
              ) : null,
            )}
          </div>
        </div>
      </BoardFrame>

      <div className="dice-tray">
        <div className="dice" aria-live="polite">
          {(state.dice ?? state.last?.roll) ? (
            <Die
              value={(state.dice ?? state.last?.roll) as number}
              size="3rem"
              rollKey={JSON.stringify(state.last)}
            />
          ) : (
            <span className="no-dice">no roll yet</span>
          )}
        </div>
        <button
          type="button"
          className="px-5 py-2 rounded border bg-neutral-900 text-white disabled:opacity-40"
          disabled={!humanTurn || state.dice !== null}
          onClick={() => play({ kind: 'roll' })}
        >
          <IconDice /> Roll
        </button>
      </div>
      {chosenMoves.length > 1 && choice !== null && (
        <fieldset className="flex flex-col gap-2">
          <legend className="sr-only">How to move</legend>
          {chosenMoves.map((mv) => (
            <button
              key={mv.pair ? 'pair' : 'one'}
              type="button"
              className="px-3 py-1 rounded border bg-white"
              onClick={() => playChoice({ ...mv, token: choice })}
            >
              {mv.pair ? `Move the pair ${(state.dice as number) / 2} each` : `Move one token ${state.dice}`}
            </button>
          ))}
        </fieldset>
      )}
      {finishedText && <p className="text-sm">{finishedText}</p>}
      <details className="activity">
        <summary>House rules</summary>
        <div className="flex flex-col gap-2 mt-2">
          {RULE_TEXT.map((r) => (
            <label key={r.key} className="flex items-start gap-2 text-sm" title={r.hint}>
              <input
                type="checkbox"
                className="mt-1"
                checked={setup.rules[r.key]}
                onChange={(e) =>
                  changeSetup({ ...setup, rules: { ...setup.rules, [r.key]: e.target.checked } })
                }
              />
              <span>
                <b>{r.label}</b>
                <br />
                <span className="text-xs">{r.hint}</span>
              </span>
            </label>
          ))}
          <button
            type="button"
            className="px-3 py-1 rounded border bg-white"
            onClick={() => changeSetup({ ...setup, rules: BANGLA_RULES })}
          >
            Bangla rules (all on)
          </button>
          <p className="text-xs">Changing the players or the rules starts a new game.</p>
        </div>
      </details>
      <GameControls
        canUndo={game.canUndo && !isCpuTurn}
        canRedo={game.canRedo && !isCpuTurn}
        onUndo={m.undo}
        onRedo={() => game.redo()}
        onRestart={() => {
          setChoice(null);
          game.reset();
        }}
      />
    </GameShell>
  );
}
