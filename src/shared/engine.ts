/**
 * Contract every turn-based game implements. Pure functions only: no React, no DOM,
 * no mutation. `applyMove` returns a new state, or null when the move is illegal.
 */
export type PlayerId = 1 | 2;
/** A seat at the table. Most games have two; a few (Ludo) seat up to four. */
export type SeatId = 1 | 2 | 3 | 4;
export const ALL_SEATS: readonly SeatId[] = [1, 2, 3, 4];
/** How many people can sit at a table that seats more than two. */
export type PlayerCount = 2 | 3 | 4;
/** The seats for a number of players: 1..n. */
export const seatList = (n: number): SeatId[] => ALL_SEATS.slice(0, n) as SeatId[];
/** The seat after `seat`, going round `n` seats. */
export const nextSeatOf = (seat: number, n: number): SeatId => ((seat % n) + 1) as SeatId;
export const isPlayerCount = (v: unknown): v is PlayerCount => v === 2 || v === 3 || v === 4;

export type Outcome<Line = unknown, P extends number = PlayerId> =
  | { state: 'playing' }
  | { state: 'won'; winner: P; line?: Line }
  | { state: 'draw' };

export interface GameEngine<State, Move, Line = unknown, P extends number = PlayerId> {
  initialState(): State;
  currentPlayer(state: State): P;
  legalMoves(state: State): Move[];
  /** Returns the next state, or null if the move is illegal or the game is over. */
  applyMove(state: State, move: Move): State | null;
  getStatus(state: State): Outcome<Line, P>;
}
