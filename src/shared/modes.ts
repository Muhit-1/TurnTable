/**
 * How a match is played. This is the one place the list lives: the mode switch on every game page,
 * the match hook and the saved settings all read it.
 *
 *  - `pvp`     two people take turns on the same device (hot-seat)
 *  - `vs-cpu`  one person against the computer (only for games that pass `pickMove` to `useMatch`)
 *
 * A third mode, two people on two devices, is planned but not built. When it is added it becomes a third entry
 * here (`online`), and `useMatch` gets its moves from the room instead of from `pickMove`.
 */
export type Mode = 'pvp' | 'vs-cpu';

export interface ModeInfo {
  id: Mode;
  /** the text on the switch */
  label: string;
  /** one line for the tooltip and for screen readers */
  hint: string;
}

export const MODES: readonly ModeInfo[] = [
  { id: 'pvp', label: 'Same device', hint: 'Two players take turns on this screen' },
  { id: 'vs-cpu', label: 'Vs Computer', hint: 'Play against the computer' },
];

export const DEFAULT_MODE: Mode = 'pvp';
export const isMode = (v: unknown): v is Mode => MODES.some((m) => m.id === v);
