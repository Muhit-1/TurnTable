/** Message shapes shared by the page and a worker created with createWorkerRpc. */
export interface RpcRequest<Req> {
  id: number;
  req: Req;
}
export interface RpcResponse<Res> {
  id: number;
  res: Res;
  /** set instead of `res` when the worker's handler threw; the page then computes the answer itself */
  failed?: true;
}

/**
 * Turns a Web Worker into an async function. If the browser has no Worker, the worker fails, or it does not
 * answer in time, the request is computed on the main thread with `fallback` instead.
 */
export function createWorkerRpc<Req, Res>(
  spawn: () => Worker,
  fallback: (req: Req) => Res | Promise<Res>,
  timeoutMs = 20000,
): (req: Req) => Promise<Res> {
  let worker: Worker | null = null;
  let failed = false;
  let nextId = 1;
  /** Each request still in flight: how to answer it, and how to fall back if the worker cannot. */
  const waiting = new Map<number, { done: (res: Res) => void; fail: () => void }>();

  const get = (): Worker | null => {
    if (failed || typeof Worker === 'undefined') return null;
    if (worker) return worker;
    try {
      const w = spawn();
      w.onmessage = (e: MessageEvent<RpcResponse<Res>>) => {
        const entry = waiting.get(e.data.id);
        waiting.delete(e.data.id);
        if (e.data.failed) entry?.fail();
        else entry?.done(e.data.res);
      };
      // A worker that fails to load or crashes will not answer: compute every waiting request here right away
      // instead of letting each one sit until its timeout.
      w.onerror = () => {
        failed = true;
        worker = null;
        w.terminate();
        const pending = [...waiting.values()];
        waiting.clear();
        for (const p of pending) p.fail();
      };
      worker = w;
    } catch {
      failed = true;
    }
    return worker;
  };

  return (req: Req) => {
    const w = get();
    if (!w) return Promise.resolve(fallback(req));
    return new Promise<Res>((resolve, reject) => {
      const id = nextId++;
      const local = () => {
        clearTimeout(timer);
        try {
          resolve(fallback(req));
        } catch (err) {
          reject(err);
        }
      };
      const timer = setTimeout(() => {
        waiting.delete(id);
        local();
      }, timeoutMs);
      waiting.set(id, {
        done: (res) => {
          clearTimeout(timer);
          resolve(res);
        },
        fail: local,
      });
      const message: RpcRequest<Req> = { id, req };
      w.postMessage(message);
    });
  };
}

/** Wires a worker's onmessage to a pure handler (call this inside the worker file). */
export function serveRpc<Req, Res>(
  scope: { onmessage: unknown; postMessage: (m: unknown) => void },
  handle: (req: Req) => Res,
) {
  scope.onmessage = (event: MessageEvent<RpcRequest<Req>>) => {
    let response: RpcResponse<Res>;
    try {
      response = { id: event.data.id, res: handle(event.data.req) };
    } catch {
      // Tell the page at once, so it computes the answer itself instead of waiting for the timeout.
      response = { id: event.data.id, res: undefined as Res, failed: true };
    }
    scope.postMessage(response);
  };
}
