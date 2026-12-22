import { useEffect, useRef, useState } from 'react';
import type { GameEngine, PlayerId } from './engine';
import { publishMatch } from './matchInfo';
import { DEFAULT_MODE, isMode, type Mode } from './modes';
import { usePlayerNames } from './playerNames';
import { loadJson, saveJson } from './storage';
import { type UseGame, useGame } from './useGame';

interface Options<State, Move, P extends number> {
  /** Computer's move for the current position. Omit for games with no computer opponent. */
  /** May return a promise (for example from a Web Worker); a stale answer is ignored if the position changed. */
  pickMove?: (state: State) => Move | Promise<Move>;
  cpu?: P;
  /** Seats the computer plays (default: just `cpu`). Ludo against the computer gives it every seat but 1. */
  isCpu?: (seat: P) => boolean;
  /** The seats in this match, in order (default 1 and 2). */
  seats?: readonly P[];
  delayMs?: number;
  /** Save and resume this match (position, mode and scores) under this id. Include any variant in the id. */
  persistId?: string;
  /** Points a finished game is worth to its winner (default 1), for games with scoring such as Backgammon. */
  pointsFor?: (state: State) => number;
}

export interface UseMatch<State, Move, Line, P extends number = PlayerId> {
  game: UseGame<State, Move, Line, P>;
  mode: Mode;
  changeMode: (m: Mode) => void;
  scores: Record<number, number>;
  isCpuTurn: boolean;
  /** Clears the match score (for games played to a points target, such as Uno to 500). */
  resetScores: () => void;
  /** Undo that also rewinds the computer's reply. */
  undo: () => void;
  names: (p1: string, p2: string) => Record<PlayerId, string>;
  /** Names for every seat, from the game's defaults and any names the players chose. */
  seatNames: (defaults: Record<number, string>) => Record<number, string>;
}

/** Wraps useGame with pvp / vs-computer mode, a computer-move effect, and a per-session scoreboard. */
export function useMatch<State, Move, Line = unknown, P extends number = PlayerId>(
  engine: GameEngine<State, Move, Line, P>,
  {
    pickMove,
    cpu = 2 as P,
    isCpu,
    seats = [1, 2] as unknown as readonly P[],
    delayMs = 450,
    persistId,
    pointsFor,
  }: Options<State, Move, P> = {},
): UseMatch<State, Move, Line, P> {
  const cpuSeat = isCpu ?? ((seat: P) => seat === cpu);
  const game = useGame(engine, { persistKey: persistId });
  // The saved mode and scores are read once, when the match first mounts.
  const [meta] = useState(() =>
    persistId ? loadJson<{ mode?: unknown; scores?: unknown }>(`${persistId}:meta`) : null,
  );
  const [mode, setMode] = useState<Mode>(() => (isMode(meta?.mode) ? meta.mode : DEFAULT_MODE));
  const zero = () => Object.fromEntries(seats.map((p) => [p, 0])) as Record<number, number>;
  const [scores, setScores] = useState<Record<number, number>>(() => {
    const s = meta?.scores as Record<number, number> | undefined;
    return s && seats.every((p) => Number.isFinite(s[p])) ? { ...zero(), ...s } : zero();
  });

  useEffect(() => {
    if (persistId) saveJson(`${persistId}:meta`, { mode, scores });
  }, [persistId, mode, scores]);
  const { state, status, player, play, reset } = game;
  const chosen = usePlayerNames();
  const lastNames = useRef<Record<number, string> | null>(null);
  // Let the page chrome show the player names and whose turn it is.
  useEffect(() => {
    if (lastNames.current)
      publishMatch({
        names: lastNames.current,
        player,
        over: status.state !== 'playing',
        editable: mode === 'pvp',
      });
  });
  useEffect(() => () => publishMatch(null), []);

  const isCpuTurn = !!pickMove && mode === 'vs-cpu' && cpuSeat(player) && status.state === 'playing';

  useEffect(() => {
    if (!isCpuTurn || !pickMove) return;
    let cancelled = false;
    const timer = setTimeout(async () => {
      let move: Move | null | undefined;
      try {
        move = await pickMove(state);
      } catch (err) {
        console.error('Computer move failed; playing the first legal move instead', err);
      }
      if (cancelled) return;
      // A failed or illegal answer must never leave the game stuck on the computer's turn.
      if (move == null || engine.applyMove(state, move) === null) move = engine.legalMoves(state)[0];
      if (move != null) play(move);
    }, delayMs);
    return () => {
      cancelled = true;
      clearTimeout(timer);
    };
  }, [isCpuTurn, pickMove, state, play, delayMs, engine]);

  // Count each finished position once; redo restores the same state object, so it is not re-counted.
  // A resumed finished game was already counted when it ended, so it must not be counted again.
  const winner = status.state === 'won' ? status.winner : null;
  const scored = useRef<unknown>(winner ? state : null);
  useEffect(() => {
    if (!winner || scored.current === state) return;
    scored.current = state;
    const points = Math.max(1, Math.round(pointsFor?.(state) ?? 1));
    setScores((s) => ({ ...s, [winner]: (s[winner] ?? 0) + points }));
  }, [winner, state, pointsFor]);

  return {
    game,
    mode,
    changeMode: (next) => {
      if (next === mode) return;
      setMode(next);
      setScores(zero());
      reset();
    },
    scores,
    resetScores: () => setScores(zero()),
    isCpuTurn,
    // Against the computer, rewind to the human's previous turn (the computer may have moved several times).
    undo: () =>
      mode === 'vs-cpu' && pickMove
        ? game.undoWhile((st) => cpuSeat(engine.currentPlayer(st)))
        : game.undo(1),
    names: (p1, p2) => {
      const n: Record<PlayerId, string> =
        mode === 'vs-cpu' ? { 1: 'You', 2: 'Computer' } : { 1: chosen[1] || p1, 2: chosen[2] || p2 };
      lastNames.current = n;
      return n;
    },
    seatNames: (defaults) => {
      const n: Record<number, string> = {};
      for (const p of seats) {
        const own = chosen[p as 1 | 2 | 3 | 4];
        n[p] =
          mode === 'vs-cpu'
            ? cpuSeat(p)
              ? `Computer${seats.length > 2 ? ` ${p - 1}` : ''}`
              : 'You'
            : own || defaults[p];
      }
      lastNames.current = n;
      return n;
    },
  };
}
