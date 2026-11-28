import { useCallback, useRef } from 'react';

/** The custom property on the scrolling panel that carries the height of what is pinned at its top */
export const PINNED_VAR = '--cam-pinned';

/**
 * What a head pins at the top of its panel: its height where it is `position: sticky` – and nothing where it is not.
 * In a sheet narrower than 700 px at its half rest on a short screen (`shell.css`) the two-line head is `static` and
 * scrolls away with the rest: counting its two lines there (more than the 130 px of the body) would put what is
 * brought into view below the fold. The height is what the page says now, never a number kept from before: the position changes with the
 * container's width and with the sheet's rest, which do not resize the head.
 */
function pinnedBy(head: Element | null): number {
  if (!head || getComputedStyle(head).position !== 'sticky') return 0;
  return head.getBoundingClientRect().height;
}

/**
 * The height of what is pinned at the top of a scrolling panel – the sticky head of the drawing workspace – in px,
 * 0 where the head is not sticky. Everything that brings something into view (the quick search, the focus of a field,
 * the number pad, the panel of a part's tabs, a text's fields, the reveal after a tap on the table) must stop below it:
 * one reader for them all, and the same number the style sheet reads as `var(--cam-pinned)`.
 */
export function pinnedHeight(scroller: Element | null): number {
  return pinnedBy(scroller?.querySelector('.workspace-head') ?? null);
}

/**
 * A callback ref for the sticky head of a workspace: while it shows, the panel that scrolls it
 * (`.panel-body`) carries what the head pins as `--cam-pinned` – its height, or `0px` where it is not sticky (written,
 * never left out: the style sheet's fallback is the head with its bar in the side column). It is kept up to date by
 * observing what changes it: the head (it grows when its content wraps, when a bar is added to it), the panel (its
 * width is the workspace's width, which decides whether the head has one row or two and whether it stays pinned) and
 * the `data-level` of the bottom sheet the panel may lie in (the half rest unpins a two-line head; neither size has to
 * change with that). The style sheet turns the number into the scroll margin of the things that are scrolled to – so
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
    const write = () => scroller.style.setProperty(PINNED_VAR, `${pinnedBy(head)}px`);
    write();
    const resize = typeof ResizeObserver === 'undefined' ? null : new ResizeObserver(write);
    resize?.observe(head);
    resize?.observe(scroller);
    const sheet = scroller.closest('[data-slot="sheet"]');
    const level =
      sheet && typeof MutationObserver !== 'undefined' ? new MutationObserver(write) : null;
    if (sheet) level?.observe(sheet, { attributes: true, attributeFilter: ['data-level'] });
    stop.current = () => {
      resize?.disconnect();
      level?.disconnect();
      scroller.style.removeProperty(PINNED_VAR);
    };
  }, []);
}
