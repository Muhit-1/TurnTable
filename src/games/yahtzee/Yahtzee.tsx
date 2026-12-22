import { type CSSProperties, useMemo } from 'react';
import {
  BoardFrame,
  Die,
  GameControls,
  GameShell,
  ModeToggle,
  PlayerCountPicker,
  possessive,
  Scoreboard,
  TurnBanner,
} from '../../shared/components';
import { isPlayerCount, type PlayerCount, type SeatId, seatList } from '../../shared/engine';
import { IconDice } from '../../shared/icons';
import { useLevel } from '../../shared/level';
import { usePersistentState } from '../../shared/storage';
import { useMatch } from '../../shared/useMatch';
import { chooseMove } from './ai';
import {
  CATEGORIES,
  type Category,
  createYahtzee,
  openCategories,
  potentialScore,
  ROLLS_PER_TURN,
  totalScore,
  UPPER,
  UPPER_BONUS,
  UPPER_BONUS_THRESHOLD,
  upperBonus,
  upperTotal,
  type YahtzeeState,
} from './engine';

const LABEL: Record<Category, string> = {
  ones: 'Ones',
  twos: 'Twos',
  threes: 'Threes',
  fours: 'Fours',
  fives: 'Fives',
  sixes: 'Sixes',
  threeKind: '3 of a kind',
  fourKind: '4 of a kind',
  fullHouse: 'Full house (25)',
  smallStraight: 'Small straight (30)',
  largeStraight: 'Large straight (40)',
  yahtzee: 'Yahtzee (50)',
  chance: 'Chance',
};

export default function Yahtzee() {
  const [players, setPlayers] = usePersistentState<PlayerCount>('yahtzee:players', 2, isPlayerCount);
  return <YahtzeeMatch key={players} players={players} onPlayers={setPlayers} />;
}

function YahtzeeMatch({ players, onPlayers }: { players: PlayerCount; onPlayers: (n: PlayerCount) => void }) {
  const [level, levelPicker] = useLevel('yahtzee');
  const engine = useMemo(() => createYahtzee(undefined, players), [players]);
  const pickMove = useMemo(() => (s: YahtzeeState) => chooseMove(s, level), [level]);
  const seats = seatList(players);
  const m = useMatch(engine, {
    pickMove,
    delayMs: 550,
    seats,
    isCpu: (p: SeatId) => p !== 1,
    persistId: players === 2 ? 'yahtzee' : `yahtzee:${players}`,
  });
  const { game, isCpuTurn } = m;
  const { state, status, player, play } = game;
  const names = m.seatNames(Object.fromEntries(seats.map((p) => [p, `Player ${p}`])));
  const rolled = state.rollsLeft < ROLLS_PER_TURN;
  const humanTurn = status.state === 'playing' && !isCpuTurn;
  const card = (p: number) => state.cards[p];

  const allowed = openCategories(state);
  const row = (k: Category) => (
    <tr key={k} className="border-t">
      <th scope="row" className="text-left font-normal pr-4 py-1">
        {LABEL[k]}
      </th>
      {seats.map((p) => {
        const v = card(p).scores[k];
        const canPick = humanTurn && rolled && p === player && v === null && allowed.includes(k);
        return (
          <td key={p} className="text-center">
            {v !== null ? (
              v
            ) : canPick ? (
              <button
                type="button"
                className="px-2 rounded border bg-amber-100 hover:bg-amber-200"
                onClick={() => play({ kind: 'score', category: k })}
              >
                +{potentialScore(state, k)}
              </button>
            ) : (
              <span className="text-neutral-300">–</span>
            )}
          </td>
        );
      })}
    </tr>
  );

  return (
    <GameShell id="yahtzee" title="Yahtzee">
      <ModeToggle mode={m.mode} onChange={m.changeMode} />
      {m.mode === 'vs-cpu' && levelPicker}
      <PlayerCountPicker count={players} onChange={onPlayers} />
      <Scoreboard names={names} scores={m.scores} markers={seats.map((p) => `p${p}`)} />
      <TurnBanner>
        {status.state === 'playing' &&
          (isCpuTurn
            ? `${names[player]} is playing…`
            : !rolled
              ? `${possessive(names[player])} turn: roll the dice`
              : state.rollsLeft > 0
                ? `${possessive(names[player])} turn: click dice to keep them, roll again, or pick a box (${state.rollsLeft} roll${state.rollsLeft > 1 ? 's' : ''} left)`
                : `${possessive(names[player])} turn: pick a box to score`)}
        {status.state === 'won' &&
          `${names[status.winner]} wins with ${totalScore(card(status.winner))} points!`}
        {status.state === 'draw' && "It's a draw!"}
      </TurnBanner>

      <BoardFrame>
        <div className="board-paper flex flex-col items-center gap-3 p-5">
          <div className="flex gap-2">
            {state.dice.map((d, i) => (
              <button
                // biome-ignore lint/suspicious/noArrayIndexKey: fixed dice slots
                key={i}
                type="button"
                aria-label={
                  d ? `Die ${i + 1}: ${d}${state.held[i] ? ', kept' : ''}` : `Die ${i + 1}: not rolled`
                }
                aria-pressed={state.held[i]}
                disabled={!humanTurn || !rolled || state.rollsLeft === 0}
                onClick={() => play({ kind: 'hold', index: i })}
                className="rounded-xl bg-transparent p-1 disabled:cursor-default"
              >
                {d ? (
                  <Die
                    value={d}
                    size="3.6rem"
                    held={state.held[i]}
                    rollKey={state.held[i] ? 'held' : state.rollsLeft}
                  />
                ) : (
                  <span className="die-face" style={{ '--d': '3.6rem', opacity: 0.35 } as CSSProperties} />
                )}
              </button>
            ))}
          </div>
          <button
            type="button"
            className="px-6 py-3 rounded border bg-neutral-900 text-white disabled:opacity-40"
            disabled={!humanTurn || state.rollsLeft === 0}
            onClick={() => play({ kind: 'roll' })}
          >
            <IconDice /> Roll ({state.rollsLeft} left)
          </button>
        </div>
      </BoardFrame>

      <table className="sheet text-sm">
        <thead>
          <tr>
            <th className="text-left p-1">Scorecard</th>
            {seats.map((p) => (
              <th key={p} className={player === p && status.state === 'playing' ? 'bg-amber-100' : ''}>
                {names[p]}
              </th>
            ))}
          </tr>
        </thead>
        <tbody>
          {UPPER.map(row)}
          <tr className="border-t bg-neutral-50">
            <th scope="row" className="text-left font-normal">
              Upper bonus (+{UPPER_BONUS} at {UPPER_BONUS_THRESHOLD})
            </th>
            {seats.map((p) => (
              <td key={p} className="text-center">
                {upperTotal(card(p))}/{UPPER_BONUS_THRESHOLD}
                {upperBonus(card(p)) ? ` +${UPPER_BONUS}` : ''}
              </td>
            ))}
          </tr>
          {CATEGORIES.filter((k) => !UPPER.includes(k)).map(row)}
          <tr className="border-t bg-neutral-50">
            <th scope="row" className="text-left font-normal">
              Extra Yahtzee bonus
            </th>
            {seats.map((p) => (
              <td key={p} className="text-center">
                {card(p).bonuses ? `+${card(p).bonuses * 100}` : 0}
              </td>
            ))}
          </tr>
          <tr className="border-t font-bold">
            <th scope="row" className="text-left">
              Total
            </th>
            {seats.map((p) => (
              <td key={p} className="text-center">
                {totalScore(card(p))}
              </td>
            ))}
          </tr>
        </tbody>
      </table>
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
