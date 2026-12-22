// @vitest-environment jsdom
import { describe, expect, it } from 'vitest';
import { createWorkerRpc, serveRpc } from './workerRpc';

describe('createWorkerRpc', () => {
  it('uses the fallback when the browser has no Worker', async () => {
    expect(typeof Worker).toBe('undefined');
    const call = createWorkerRpc<number, number>(
      () => {
        throw new Error('should not spawn');
      },
      (n) => n * 2,
    );
    expect(await call(21)).toBe(42);
  });

  it('uses a worker when there is one, and falls back if it never answers', async () => {
    const posted: unknown[] = [];
    class Silent {
      onmessage: unknown = null;
      onerror: unknown = null;
      postMessage(m: unknown) {
        posted.push(m);
      }
    }
    (globalThis as { Worker?: unknown }).Worker = Silent;
    try {
      const call = createWorkerRpc<number, number>(
        () => new Silent() as unknown as Worker,
        (n) => n + 1,
        30,
      );
      expect(await call(1)).toBe(2); // timed out, computed locally
      expect(posted).toEqual([{ id: 1, req: 1 }]);
    } finally {
      (globalThis as { Worker?: unknown }).Worker = undefined;
      delete (globalThis as { Worker?: unknown }).Worker;
    }
  });

  it('resolves with the worker response when it answers', async () => {
    class Echo {
      onmessage: ((e: MessageEvent) => void) | null = null;
      onerror: unknown = null;
      postMessage(m: { id: number; req: number }) {
        queueMicrotask(() => this.onmessage?.({ data: { id: m.id, res: m.req * 10 } } as MessageEvent));
      }
    }
    (globalThis as { Worker?: unknown }).Worker = Echo;
    try {
      const call = createWorkerRpc<number, number>(
        () => new Echo() as unknown as Worker,
        () => -1,
      );
      expect(await call(4)).toBe(40);
    } finally {
      delete (globalThis as { Worker?: unknown }).Worker;
    }
  });

  it('falls back at once for every waiting request when the worker crashes', async () => {
    let live: { onerror: (() => void) | null } | null = null;
    class Crashy {
      onmessage: unknown = null;
      onerror: (() => void) | null = null;
      constructor() {
        live = this;
      }
      postMessage() {}
      terminate() {}
    }
    (globalThis as { Worker?: unknown }).Worker = Crashy;
    try {
      const call = createWorkerRpc<number, number>(
        () => new Crashy() as unknown as Worker,
        (n) => n * 3,
        60_000,
      );
      const a = call(1);
      const b = call(2);
      (live as { onerror: (() => void) | null } | null)?.onerror?.();
      expect(await Promise.all([a, b])).toEqual([3, 6]);
      expect(await call(5)).toBe(15); // later requests skip the dead worker
    } finally {
      delete (globalThis as { Worker?: unknown }).Worker;
    }
  });

  it('falls back at once when the worker handler throws', async () => {
    const scope: { onmessage: unknown; postMessage: (m: unknown) => void } = {
      onmessage: null,
      postMessage: () => {},
    };
    serveRpc<number, number>(scope, () => {
      throw new Error('search failed');
    });
    class Relay {
      onmessage: ((e: MessageEvent) => void) | null = null;
      onerror: unknown = null;
      postMessage(m: unknown) {
        scope.postMessage = (res) => queueMicrotask(() => this.onmessage?.({ data: res } as MessageEvent));
        (scope.onmessage as (e: MessageEvent) => void)({ data: m } as MessageEvent);
      }
    }
    (globalThis as { Worker?: unknown }).Worker = Relay;
    try {
      const call = createWorkerRpc<number, number>(
        () => new Relay() as unknown as Worker,
        (n) => n - 1,
        60_000,
      );
      expect(await call(10)).toBe(9);
    } finally {
      delete (globalThis as { Worker?: unknown }).Worker;
    }
  });
});
