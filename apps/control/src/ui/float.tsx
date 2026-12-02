import { XIcon } from 'lucide-react';
import { useEffect, useRef, type ReactNode } from 'react';
import { registerFold } from '../lib/reveal';
import { SymbolButton } from './name-hint';
import { cn } from './utils';

/**
 * Things that lie over the picture of the drawing workspace and are no dialogs (Layout M, Stage 3.2).
 *
 * **`FloatWindow`** is a window: a header with its name and a close button, a body that scrolls. It does not trap the focus,
 * hides nothing but what lies under it, never takes the Esc key (the abort dialog owns it, `store/keys.ts`) and never
 * lets a press through to the table below (`data-no-gesture`: the gesture layer leaves a control of this kind alone).
 * **`Flyout`** is the small popup of one button: a menu or a few more tools, beside its button, closed by a tap
 * anywhere else or by a choice.
 *
 * **Both stay in the page while closed (`hidden`), like a `Fold`, and register how they are opened (`registerFold`)** – the
 * quick search finds an element that lies in a closed window, opens it and only then scrolls to it and outlines it (a
 * layout reveal, never a click for the operator, never a focus). A test that wants a window's content therefore asks for
 * it after opening it (`useUi.camDrawer`): jsdom role queries skip `hidden`.
 *
 * Styles: `float.css` (`.float-window`, `.flyout`). Where a window lies is its parent's business (the stage's canvas:
 * `CamDrawers`); where a flyout lies is `data-side` (`right` of its button or `top` of it, aligned to the right).
 */

/** Whether a closed part is opened for the quick search: reports whether it was closed */
function useOpenForSearch(
  ref: React.RefObject<HTMLElement | null>,
  open: boolean,
  onOpen: () => void,
) {
  const state = useRef({ open, onOpen });
  state.current = { open, onOpen };
  useEffect(() => {
    const el = ref.current;
    if (!el) return;
    return registerFold(el, () => {
      if (state.current.open) return false;
      state.current.onOpen();
      return true;
    });
  }, [ref]);
}

export function FloatWindow({
  open,
  onOpen,
  onClose,
  title,
  closeLabel,
  testId,
  find,
  className,
  bodyClassName,
  children,
}: {
  open: boolean;
  /** How the quick search opens it (the store's flag) */
  onOpen: () => void;
  onClose: () => void;
  title: ReactNode;
  /** The accessible name of the close button – the app's text, so the window has no text of its own */
  closeLabel: string;
  testId: string;
  /** What the quick search calls the window itself (`data-find`) */
  find?: string;
  className?: string;
  /** Classes of the scrolling body, beside `panel-body` – the contract of every scroller of the panels */
  bodyClassName?: string;
  children: ReactNode;
}) {
  const root = useRef<HTMLElement>(null);
  useOpenForSearch(root, open, onOpen);
  return (
    <section
      ref={root}
      hidden={!open}
      className={cn('float-window', className)}
      aria-label={typeof title === 'string' ? title : undefined}
      data-testid={testId}
      data-find={find}
      data-no-gesture=""
      data-open={open ? '' : undefined}
    >
      <header className="float-window-head">
        <h2 className="float-window-title">{title}</h2>
        {/* a symbol: its name is what a long press shows (`name-hint.tsx`) */}
        <SymbolButton
          variant="outline"
          size="icon"
          side="bottom"
          name={closeLabel}
          data-testid={`${testId}-close`}
          onClick={onClose}
        >
          <XIcon aria-hidden="true" className="size-5" />
        </SymbolButton>
      </header>
      <div className={cn('panel-body float-window-body', bodyClassName)}>{children}</div>
    </section>
  );
}

/**
 * The popup of a button. `trigger` draws the button from `{ open, toggle, ref }` (the ref goes on the button, so the
 * outside tap does not count a tap on it as outside); `children` get `close` for the choices that end it.
 */
export function Flyout({
  open,
  onOpenChange,
  trigger,
  children,
  side = 'right',
  testId,
  find,
  className,
  label,
}: {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  trigger: (props: {
    open: boolean;
    toggle: () => void;
    ref: React.RefObject<HTMLButtonElement | null>;
  }) => ReactNode;
  children: ReactNode | ((close: () => void) => ReactNode);
  side?: 'right' | 'top';
  testId?: string;
  find?: string;
  className?: string;
  /** The accessible name of the popup */
  label: string;
}) {
  const host = useRef<HTMLDivElement>(null);
  const button = useRef<HTMLButtonElement>(null);
  const popup = useRef<HTMLDivElement>(null);
  useOpenForSearch(popup, open, () => onOpenChange(true));
  // A tap anywhere else ends it. Capture phase: a part that stops its pointer events cannot keep it open.
  useEffect(() => {
    if (!open) return;
    const away = (e: PointerEvent) => {
      const target = e.target as Node | null;
      if (target && host.current?.contains(target)) return;
      onOpenChange(false);
    };
    document.addEventListener('pointerdown', away, true);
    return () => document.removeEventListener('pointerdown', away, true);
  }, [open, onOpenChange]);
  const close = () => onOpenChange(false);
  return (
    <div ref={host} className="flyout-host" data-no-gesture="">
      {trigger({ open, toggle: () => onOpenChange(!open), ref: button })}
      <div
        ref={popup}
        hidden={!open}
        role="group"
        aria-label={label}
        className={cn('flyout', className)}
        data-side={side}
        data-testid={testId}
        data-find={find}
        data-open={open ? '' : undefined}
      >
        {typeof children === 'function' ? children(close) : children}
      </div>
    </div>
  );
}
