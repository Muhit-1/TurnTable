import { useSyncExternalStore } from 'react';

/** Who is playing and whose turn it is, published by `useMatch` so the page chrome (board plaques, player rows) can show it. */
export interface MatchInfo {
  /** names by seat number (1, 2, and 3 and 4 in games with more seats) */
  names: Record<number, string>;
  player: number;
  over: boolean;
  /** true when two people are playing, so each may put their own name on their seat */
  editable?: boolean;
}

let info: MatchInfo | null = null;
const listeners = new Set<() => void>();

export function publishMatch(next: MatchInfo | null): void {
  const same =
    (next === null && info === null) ||
    (next !== null &&
      info !== null &&
      next.player === info.player &&
      next.over === info.over &&
      next.editable === info.editable &&
      JSON.stringify(next.names) === JSON.stringify(info.names));
  if (same) return;
  info = next;
  for (const l of listeners) l();
}

export function useMatchInfo(): MatchInfo | null {
  return useSyncExternalStore(
    (fn) => {
      listeners.add(fn);
      return () => listeners.delete(fn);
    },
    () => info,
    () => null,
  );
}
