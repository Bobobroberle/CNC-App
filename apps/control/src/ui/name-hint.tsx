import {
  useCallback,
  useEffect,
  useLayoutEffect,
  useRef,
  useState,
  type MouseEvent as ReactMouseEvent,
  type PointerEvent as ReactPointerEvent,
  type ReactElement,
  type ReactNode,
} from 'react';
import { createPortal } from 'react-dom';
import {
  click,
  down,
  end,
  IDLE,
  kindOf,
  lingered,
  LONG_PRESS_MS,
  move,
  namePlace,
  NAME_LINGER_MS,
  time,
  up,
  type LongPressState,
  type NameSide,
  type Step,
} from '../lib/longPress';
import { Button, type ButtonProps } from './button';

/*
 * The name of a symbol button on a long press (Layout M, DESIGN.md §7/§8). A symbol has no word and "hover" is no way
 * for a finger, so a press of `LONG_PRESS_MS` (finger and mouse alike) shows the button's name in a bubble beside it and
 * does nothing else – the click that follows the lift is swallowed. The rules are the pure state machine of
 * `lib/longPress.ts`; this file drives it with the browser's events and its two timers and draws the bubble.
 *
 *   const { bind, bubble } = useNameHint('Rechteck');   // the hook, for a button of your own
 *   <SymbolButton name="Rechteck" …>                    // or the button that has it all: name, title, long press
 *
 * It registers nothing in `lib/holds.ts` (a long press moves and confirms nothing). The bubble is a portal into the
 * page with `position: fixed`, takes no pointer and is `aria-hidden` – the name is the button's `aria-label` already –;
 * it lies below the status bar, never over PAUSE and NOT-HALT (`namePlace`, like `ReasonLayer`). `contextmenu` is
 * prevented on the button: a long press on Android raises it, and it must not take the touch.
 */

/** The one name that is on show (two buttons never show theirs at once): how to take it away */
let showing: (() => void) | null = null;

/** The handlers that go on the button */
export interface NameHintBind {
  onPointerDown: (e: ReactPointerEvent<HTMLElement>) => void;
  onClickCapture: (e: ReactMouseEvent<HTMLElement>) => void;
  onContextMenu: (e: ReactMouseEvent<HTMLElement>) => void;
}

export function useNameHint(
  name: string,
  side: NameSide = 'right',
): { bind: NameHintBind; bubble: ReactElement | null } {
  const [rect, setRect] = useState<DOMRect | null>(null);
  const state = useRef<LongPressState>(IDLE);
  const button = useRef<HTMLElement | null>(null);
  const timer = useRef<{
    arm?: ReturnType<typeof setTimeout>;
    linger?: ReturnType<typeof setTimeout>;
  }>({});
  const listening = useRef<(() => void) | null>(null);

  const stopTimers = useCallback(() => {
    clearTimeout(timer.current.arm);
    clearTimeout(timer.current.linger);
    timer.current = {};
  }, []);

  // `apply` and the window listeners need each other: the listeners are built inside `apply`'s effect
  const apply = useRef<(step: Step) => void>(() => {});
  /** What the "one name at a time" rule calls to take THIS name away – one function for the life of the hook */
  const hide = useCallback(() => apply.current(end(state.current)), []);
  apply.current = (step: Step) => {
    state.current = step.state;
    switch (step.effect) {
      case 'arm':
        stopTimers();
        setRect(null);
        timer.current.arm = setTimeout(() => apply.current(time(state.current)), LONG_PRESS_MS);
        listen();
        break;
      case 'disarm':
        stopTimers();
        unlisten();
        break;
      case 'show': {
        clearTimeout(timer.current.arm);
        // one name at a time
        if (showing && showing !== hide) showing();
        showing = hide;
        setRect(button.current?.getBoundingClientRect() ?? null);
        break;
      }
      case 'linger':
        clearTimeout(timer.current.arm);
        unlisten();
        timer.current.linger = setTimeout(
          () => apply.current(lingered(state.current)),
          NAME_LINGER_MS,
        );
        break;
      case 'hide':
        stopTimers();
        unlisten();
        if (showing === hide) showing = null;
        setRect(null);
        break;
      default:
    }
  };

  /** Everything that ends or changes a press can happen anywhere in the window, so the window is listened to */
  function listen() {
    if (listening.current) return;
    const onMove = (e: PointerEvent) => {
      const box = button.current?.getBoundingClientRect();
      const outside =
        !box ||
        e.clientX < box.left ||
        e.clientX > box.right ||
        e.clientY < box.top ||
        e.clientY > box.bottom;
      apply.current(move(state.current, { id: e.pointerId, x: e.clientX, y: e.clientY }, outside));
    };
    const onUp = (e: PointerEvent) => apply.current(up(state.current, e.pointerId));
    const onCancel = () => apply.current(end(state.current));
    // another pointer comes down anywhere: a second finger
    const onDown = (e: PointerEvent) =>
      apply.current(
        down(state.current, {
          id: e.pointerId,
          kind: kindOf(e.pointerType),
          x: e.clientX,
          y: e.clientY,
        }),
      );
    const onHidden = () => {
      if (document.visibilityState !== 'visible') onCancel();
    };
    const capture = { capture: true } as const;
    window.addEventListener('pointermove', onMove, capture);
    window.addEventListener('pointerup', onUp, capture);
    window.addEventListener('pointercancel', onCancel, capture);
    window.addEventListener('pointerdown', onDown, capture);
    window.addEventListener('blur', onCancel);
    document.addEventListener('visibilitychange', onHidden);
    listening.current = () => {
      window.removeEventListener('pointermove', onMove, capture);
      window.removeEventListener('pointerup', onUp, capture);
      window.removeEventListener('pointercancel', onCancel, capture);
      window.removeEventListener('pointerdown', onDown, capture);
      window.removeEventListener('blur', onCancel);
      document.removeEventListener('visibilitychange', onHidden);
    };
  }
  function unlisten() {
    listening.current?.();
    listening.current = null;
  }

  // the component goes: no timer, no listener, no name
  useEffect(
    () => () => {
      stopTimers();
      unlisten();
      if (showing === hide) showing = null;
    },
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [stopTimers, hide],
  );

  const bind: NameHintBind = {
    onPointerDown(e) {
      button.current = e.currentTarget;
      // a name that still lingers – this button's or another's – goes as the next press begins
      if (e.button === 0 && showing) showing();
      apply.current(
        down(
          state.current,
          { id: e.pointerId, kind: kindOf(e.pointerType), x: e.clientX, y: e.clientY },
          e.button === 0,
        ),
      );
    },
    onClickCapture(e) {
      const answer = click(state.current, e.detail);
      state.current = answer.state;
      if (answer.swallow) {
        e.preventDefault();
        e.stopPropagation();
      }
    },
    onContextMenu(e) {
      e.preventDefault();
    },
  };

  return {
    bind,
    bubble: rect ? <NameBubble name={name} rect={rect} side={side} /> : null,
  };
}

/** The bubble itself: laid out hidden once to measure it, then placed beside the button */
function NameBubble({ name, rect, side }: { name: string; rect: DOMRect; side: NameSide }) {
  const el = useRef<HTMLDivElement>(null);
  const [place, setPlace] = useState<{ left: number; top: number } | null>(null);
  useLayoutEffect(() => {
    const box = el.current;
    if (!box) return;
    setPlace(
      namePlace(
        rect,
        { width: box.offsetWidth, height: box.offsetHeight },
        {
          width: window.innerWidth,
          height: window.innerHeight,
          // never over PAUSE and NOT-HALT: the room begins below the status bar
          top: document.querySelector('.statusbar')?.getBoundingClientRect().bottom ?? 0,
        },
        side,
      ),
    );
  }, [rect, side, name]);
  return createPortal(
    <div
      ref={el}
      className="name-hint"
      aria-hidden="true"
      data-testid="name-hint"
      style={
        place ? { left: place.left, top: place.top } : { left: 0, top: 0, visibility: 'hidden' }
      }
    >
      {name}
    </div>,
    document.body,
  );
}

export interface SymbolButtonProps extends ButtonProps {
  /** The name: the accessible name, the tooltip and what a long press shows */
  name: string;
  /** Where the name lies beside the button */
  side?: NameSide;
  children?: ReactNode;
}

/**
 * A button that is only a symbol: its `name` is its accessible name (`aria-label`), its tooltip (`title`) and what a long
 * press shows beside it. A tap or click works as on any button – a press that was long is no click.
 */
export function SymbolButton({
  name,
  side = 'right',
  onPointerDown,
  onClickCapture,
  onContextMenu,
  children,
  ...props
}: SymbolButtonProps): ReactElement {
  const { bind, bubble } = useNameHint(name, side);
  return (
    <>
      <Button
        aria-label={name}
        title={name}
        {...props}
        onPointerDown={(e) => {
          onPointerDown?.(e);
          bind.onPointerDown(e);
        }}
        onClickCapture={(e) => {
          bind.onClickCapture(e);
          if (!e.isPropagationStopped()) onClickCapture?.(e);
        }}
        onContextMenu={(e) => {
          onContextMenu?.(e);
          bind.onContextMenu(e);
        }}
      >
        {children}
      </Button>
      {bubble}
    </>
  );
}
