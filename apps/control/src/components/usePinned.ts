import { useCallback, useRef } from 'react';

/** The custom property on the scrolling panel that carries the height of what is pinned at its top */
export const PINNED_VAR = '--cam-pinned';

/**
 * The height of what is pinned at the top of a scrolling panel – the sticky head of the drawing workspace – in px.
 * Everything that brings something into view (the quick search, the focus of a field, the number pad, the panel of
 * a part's tabs, a text's fields, the reveal after a tap on the table) must stop below it: one reader for them
 * all, and the same number the style sheet reads as `var(--cam-pinned)`.
 */
export function pinnedHeight(scroller: Element | null): number {
  return scroller?.querySelector('.workspace-head')?.getBoundingClientRect().height ?? 0;
}

/**
 * A callback ref for the sticky head of a workspace: while it shows, the panel that scrolls it
 * (`.panel-body`) carries its height as `--cam-pinned`, kept up to date by a ResizeObserver (the head grows when its
 * content wraps, when a bar is added to it). The style sheet turns that into the scroll padding of the panel – so
 * what is brought into view lands below the head, not under it – and takes it away again with the head, because the
 * panel outlives the workspace. Where there is no ResizeObserver (a test) the height is read once.
 */
export function usePinnedHead(): (head: HTMLElement | null) => void {
  const stop = useRef<(() => void) | null>(null);
  return useCallback((head: HTMLElement | null) => {
    stop.current?.();
    stop.current = null;
    const scroller = head?.closest<HTMLElement>('.panel-body');
    if (!head || !scroller) return;
    const write = () =>
      scroller.style.setProperty(PINNED_VAR, `${head.getBoundingClientRect().height}px`);
    write();
    const observer = typeof ResizeObserver === 'undefined' ? null : new ResizeObserver(write);
    observer?.observe(head);
    stop.current = () => {
      observer?.disconnect();
      scroller.style.removeProperty(PINNED_VAR);
    };
  }, []);
}
