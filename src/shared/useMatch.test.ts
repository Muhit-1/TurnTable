// @vitest-environment jsdom
import { act, renderHook, waitFor } from '@testing-library/react';
import { describe, expect, it, vi } from 'vitest';
import { tttEngine } from '../games/tic-tac-toe/engine';
import { useMatch } from './useMatch';

/** Puts the match in vs-computer mode and has the human play the centre, so it is the computer's turn. */
async function cpuTurnWith(pickMove: (s: unknown) => number | Promise<number>) {
  const { result } = renderHook(() => useMatch(tttEngine, { pickMove, delayMs: 0 }));
  act(() => result.current.changeMode('vs-cpu'));
  act(() => void result.current.game.play(4));
  return result;
}

describe('useMatch computer turn', () => {
  it('plays a legal move when the move search throws, instead of getting stuck', async () => {
    const error = vi.spyOn(console, 'error').mockImplementation(() => {});
    const result = await cpuTurnWith(() => Promise.reject(new Error('worker gone')));
    await waitFor(() => expect(result.current.game.player).toBe(1));
    expect(result.current.game.state.cells.filter((c) => c === 2)).toHaveLength(1);
    error.mockRestore();
  });

  it('plays a legal move when the search answers with an illegal one', async () => {
    const result = await cpuTurnWith(() => 4); // the human already took the centre
    await waitFor(() => expect(result.current.game.player).toBe(1));
    expect(result.current.game.state.cells.filter((c) => c === 2)).toHaveLength(1);
  });
});
