import {
  type ReactNode,
  type PointerEvent as ReactPointerEvent,
  useCallback,
  useEffect,
  useRef,
  useState,
} from 'react';
import { createPortal } from 'react-dom';

/** The `data-drop` value of the target under a point, or null. */
const targetAt = (x: number, y: number) =>
  (document.elementFromPoint(x, y)?.closest('[data-drop]') as HTMLElement | null)?.dataset.drop ?? null;

/**
 * Drag and drop that works the same with a mouse, a pen or a finger (pointer events, not the HTML5 drag API,
 * which does nothing on phones).
 *
 *  - Call `start(event, item, picture)` from a piece's onPointerDown. Nothing happens until the pointer has
 *    moved a few pixels, so a plain tap still counts as a click.
 *  - Drop targets are any element with `data-drop="..."`; the value is passed to `onDrop`.
 *  - While dragging, `over` is the value of the target under the pointer (to highlight it).
 *  - Render `layer` once; it draws the piece following the pointer.
 *  - Put `onClickCapture={guard}` on the area, so the click that ends a drag is not also taken as a tap.
 */
export function useDragDrop<T>(onDrop: (item: T, target: string) => void) {
  const [ghost, setGhost] = useState<{ x: number; y: number; node: ReactNode } | null>(null);
  const [over, setOver] = useState<string | null>(null);
  const [dragging, setDragging] = useState<T | null>(null);
  const dropRef = useRef(onDrop);
  dropRef.current = onDrop;
  const justDropped = useRef(false);
  const cleanup = useRef<(() => void) | null>(null);

  useEffect(() => () => cleanup.current?.(), []);

  const start = useCallback((e: ReactPointerEvent, item: T, node: ReactNode) => {
    if (e.button !== 0) return;
    const sx = e.clientX;
    const sy = e.clientY;
    let active = false;
    const move = (ev: PointerEvent) => {
      if (!active) {
        if (Math.hypot(ev.clientX - sx, ev.clientY - sy) < 6) return;
        active = true;
        setDragging(item);
      }
      ev.preventDefault();
      setGhost({ x: ev.clientX, y: ev.clientY, node });
      setOver(targetAt(ev.clientX, ev.clientY));
    };
    const end = (ev: PointerEvent) => {
      done();
      if (!active) return;
      justDropped.current = true;
      setTimeout(() => {
        justDropped.current = false;
      }, 0);
      const target = ev.type === 'pointerup' ? targetAt(ev.clientX, ev.clientY) : null;
      setGhost(null);
      setOver(null);
      setDragging(null);
      if (target !== null) dropRef.current(item, target);
    };
    const done = () => {
      window.removeEventListener('pointermove', move);
      window.removeEventListener('pointerup', end);
      window.removeEventListener('pointercancel', end);
      cleanup.current = null;
    };
    cleanup.current?.();
    window.addEventListener('pointermove', move, { passive: false });
    window.addEventListener('pointerup', end);
    window.addEventListener('pointercancel', end);
    cleanup.current = done;
  }, []);

  const guard = useCallback((e: { stopPropagation(): void; preventDefault(): void }) => {
    if (justDropped.current) {
      e.stopPropagation();
      e.preventDefault();
    }
  }, []);

  const layer = ghost
    ? createPortal(
        <div className="drag-ghost" style={{ left: ghost.x, top: ghost.y }} aria-hidden="true">
          {ghost.node}
        </div>,
        document.body,
      )
    : null;

  return { start, over, dragging, layer, guard };
}
