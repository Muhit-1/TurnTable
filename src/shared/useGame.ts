import { useCallback, useEffect, useRef, useState } from 'react';
import type { GameEngine, Outcome, PlayerId } from './engine';
import { notify } from './notify';
import { sfx } from './sound';
import { loadJson, saveJson } from './storage';

interface History<State> {
  past: State[];
  present: State;
  future: State[];
}

export interface UseGame<State, Move, Line, P extends number = PlayerId> {
  state: State;
  status: Outcome<Line, P>;
  player: P;
  legalMoves: Move[];
  canUndo: boolean;
  canRedo: boolean;
  play: (move: Move) => boolean;
  undo: (steps?: number) => void;
  /** Step back at least once, then keep stepping back while `keepGoing(candidate)` holds. */
  undoWhile: (keepGoing: (state: State) => boolean) => void;
  redo: () => void;
  reset: () => void;
}

export interface UseGameOptions {
  /**
   * Save the current position under this key in localStorage and resume it on the next visit,
   * together with the most recent undo steps.
   */
  persistKey?: string;
}

/** A saved position is only used if the engine can make sense of it. */
function restore<State, Move, Line, P extends number>(
  engine: GameEngine<State, Move, Line, P>,
  key: string | undefined,
): State | null {
  if (!key) return null;
  const saved = loadJson<State>(`${key}:state`);
  if (saved === null || typeof saved !== 'object') return null;
  try {
    const player = engine.currentPlayer(saved);
    engine.getStatus(saved);
    return Number.isInteger(player) && player >= 1 && player <= 4 ? saved : null;
  } catch {
    return null;
  }
}

/** How many undo steps are kept across a reload. Older ones are dropped so the save stays small. */
export const SAVED_UNDO_STEPS = 40;

/** The saved undo steps, oldest first. Anything the engine cannot read ends the list there. */
function restorePast<State, Move, Line, P extends number>(
  engine: GameEngine<State, Move, Line, P>,
  key: string | undefined,
): State[] {
  if (!key) return [];
  const saved = loadJson<State[]>(`${key}:past`);
  if (!Array.isArray(saved)) return [];
  const ok: State[] = [];
  for (const st of saved.slice(-SAVED_UNDO_STEPS).reverse()) {
    try {
      if (st === null || typeof st !== 'object') break;
      const player = engine.currentPlayer(st);
      engine.getStatus(st);
      if (!Number.isInteger(player) || player < 1 || player > 4) break;
      ok.unshift(st);
    } catch {
      break;
    }
  }
  return ok;
}

/** Binds a GameEngine to React state, with undo/redo history and optional save/resume. */
export function useGame<State, Move, Line = unknown, P extends number = PlayerId>(
  engine: GameEngine<State, Move, Line, P>,
  { persistKey }: UseGameOptions = {},
): UseGame<State, Move, Line, P> {
  const [history, setHistory] = useState<History<State>>(() => {
    const present = restore(engine, persistKey);
    return {
      past: present ? restorePast(engine, persistKey) : [],
      present: present ?? engine.initialState(),
      future: [],
    };
  });
  const { past, present, future } = history;

  useEffect(() => {
    if (persistKey) saveJson(`${persistKey}:state`, present);
  }, [persistKey, present]);
  useEffect(() => {
    if (persistKey) saveJson(`${persistKey}:past`, past.slice(-SAVED_UNDO_STEPS));
  }, [persistKey, past]);

  // Sound: a win or draw chime when a game ends during this visit (not when a finished game is resumed).
  const endState = engine.getStatus(present).state;
  const prevEnd = useRef(endState);
  useEffect(() => {
    if (prevEnd.current === 'playing') {
      if (endState === 'won') {
        sfx.win();
        notify.gameOver('won');
      } else if (endState === 'draw') {
        sfx.draw();
        notify.gameOver('draw');
      }
    }
    prevEnd.current = endState;
  }, [endState]);

  const play = useCallback(
    (move: Move) => {
      const next = engine.applyMove(present, move);
      if (next === null) {
        notify.toast("That move isn't allowed");
        return false;
      }
      sfx.move(engine.currentPlayer(present));
      setHistory({ past: [...past, present], present: next, future: [] });
      return true;
    },
    [engine, past, present],
  );

  const rewind = useCallback((pick: (past: State[]) => number) => {
    setHistory((h) => {
      const n = Math.min(pick(h.past), h.past.length);
      if (n <= 0) return h;
      const taken = h.past.slice(h.past.length - n);
      return {
        past: h.past.slice(0, h.past.length - n),
        present: taken[0],
        future: [...taken.slice(1), h.present, ...h.future],
      };
    });
  }, []);

  const undo = useCallback(
    (steps = 1) => {
      sfx.undo();
      rewind(() => steps);
    },
    [rewind],
  );

  const undoWhile = useCallback(
    (keepGoing: (state: State) => boolean) =>
      rewind((past) => {
        let n = 1;
        while (n < past.length && keepGoing(past[past.length - n])) n++;
        return n;
      }),
    [rewind],
  );

  const redo = useCallback(() => {
    setHistory((h) => {
      if (h.future.length === 0) return h;
      return {
        past: [...h.past, h.present],
        present: h.future[0],
        future: h.future.slice(1),
      };
    });
  }, []);

  const reset = useCallback(() => {
    setHistory({ past: [], present: engine.initialState(), future: [] });
  }, [engine]);
  useEffect(() => notify.registerReset(reset), [reset]);

  return {
    state: present,
    status: engine.getStatus(present),
    player: engine.currentPlayer(present),
    legalMoves: engine.legalMoves(present),
    canUndo: past.length > 0,
    canRedo: future.length > 0,
    play,
    undo,
    undoWhile,
    redo,
    reset,
  };
}
