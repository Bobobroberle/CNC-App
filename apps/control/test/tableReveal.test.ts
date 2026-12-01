import { rectangle } from '@lowrider/cam';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { askingForReveal } from '../src/components/tableReveal';
import type { StageViewHost, ViewGrab } from '../src/components/usePanZoom';
import { useCam } from '../src/store/cam';

/**
 * When a gesture on the table asks the panel to show the card of the selection (`askingForReveal`): once the finger that
 * took hold of something is LIFTED – or a tap is made – and the selection is another one than when the finger came down,
 * and not an empty one.
 */
const cam = () => useCam.getState();
// (the counter is never reset: what a test asked is what it changed)
let base = 0;
const ticks = () => cam().revealTick - base;
const flush = () => new Promise<void>((resolve) => queueMicrotask(resolve));

let a = 0;
let b = 0;
beforeEach(() => {
  cam().close();
  cam().open();
  cam().add([rectangle(0, 0, 10, 10)]);
  cam().add([rectangle(30, 0, 40, 10)]);
  [a, b] = cam().project!.items.map((i) => i.group) as [number, number];
  cam().select(null);
  base = cam().revealTick;
});
afterEach(() => cam().close());

/** A host whose grab selects `groups` the moment the finger comes down, and whose tap selects `onTap` */
function host(opts: {
  atDown?: number | null;
  onTap?: number | null;
  tap?: ViewGrab['tap'];
  grabs?: boolean;
}): StageViewHost {
  const gone = {
    read: () => null,
    write: () => undefined,
    limits: () => ({
      minScale: 1,
      maxScale: 2,
      origin: () => ({ x: { min: 0, max: 0 }, y: { min: 0, max: 0 } }),
    }),
    size: () => ({ width: 1, height: 1 }),
  };
  return {
    ...gone,
    tap() {
      if (opts.onTap !== undefined) cam().select(opts.onTap);
      return undefined;
    },
    grab: () => {
      if (opts.atDown !== undefined) cam().select(opts.atDown);
      return opts.grabs === false
        ? null
        : {
            move: () => undefined,
            end: () => undefined,
            tap: opts.tap,
          };
    },
  };
}
const point = { x: 1, y: 1 };

describe('the table asks the panel to show the card', () => {
  it('after a tap that selects another part', () => {
    const wrapped = askingForReveal(host({ onTap: a }));
    wrapped.tap!(point, 'mouse');
    expect(ticks()).toBe(1);
  });

  it('not after a tap that leaves the same selection, or an empty one', () => {
    cam().select(a);
    askingForReveal(host({ onTap: a })).tap!(point, 'mouse');
    expect(ticks()).toBe(0);
    askingForReveal(host({ onTap: null })).tap!(point, 'mouse');
    expect(ticks()).toBe(0);
  });

  it('passes the modifiers on only where there are some, as the gesture layer does', () => {
    const seen: unknown[][] = [];
    const inner = {
      ...host({}),
      tap: (...args: unknown[]) => void seen.push(args),
    } as unknown as StageViewHost;
    const wrapped = askingForReveal(inner);
    wrapped.tap!(point, 'mouse');
    wrapped.tap!(point, 'mouse', { shift: true, ctrl: false });
    expect(seen.map((s) => s.length)).toEqual([2, 3]);
  });

  it('after a finger that took a part by its line is lifted: the part was selected as it came down', async () => {
    const wrapped = askingForReveal(host({ atDown: a }));
    const held = wrapped.grab!(point, 'touch')!;
    // selected at the press – but nothing is asked while the finger is down
    expect(cam().selected).toBe(a);
    expect(ticks()).toBe(0);
    held.end(true);
    expect(ticks()).toBe(0);
    await flush();
    expect(ticks()).toBe(1);
  });

  it('a finger that is not lifted – a second finger took the grab, the touch was lost – asks for nothing', async () => {
    const wrapped = askingForReveal(host({ atDown: a }));
    wrapped.grab!(point, 'touch')!.end();
    await flush();
    expect(ticks()).toBe(0);
  });

  it('a drag of a part that was selected already, lifted: the same set, nothing', async () => {
    cam().select(a);
    askingForReveal(host({ atDown: a })).grab!(point, 'touch')!.end(true);
    await flush();
    expect(ticks()).toBe(0);
  });

  it('a frame decides by letting go: lifted, it selects in `end` and the panel is asked once the whole of it has run', async () => {
    const frame = { minX: -1, minY: -1, maxX: 60, maxY: 20 };
    const wrapped = askingForReveal(host({ grabs: true }));
    const held = wrapped.grab!(point, 'touch')!;
    cam().selectRect(frame, false);
    held.end(true);
    expect(ticks()).toBe(0);
    await flush();
    expect(ticks()).toBe(1);
    expect(cam().selected).toEqual([a, b]);
  });

  it('a frame that is dropped (a second finger, a lost touch) or touches nothing, or the same set, asks for nothing', async () => {
    // dropped: end() without `lifted` – whatever the selection did meanwhile
    const dropped = askingForReveal(host({ grabs: true })).grab!(point, 'touch')!;
    cam().selectRect({ minX: -1, minY: -1, maxX: 60, maxY: 20 }, false);
    dropped.end();
    await flush();
    expect(ticks()).toBe(0);
    // touches nothing: an empty selection never asks
    cam().select(a);
    const nothing = askingForReveal(host({ grabs: true })).grab!(point, 'touch')!;
    cam().selectRect({ minX: 500, minY: 500, maxX: 510, maxY: 510 }, false);
    nothing.end(true);
    await flush();
    expect(ticks()).toBe(0);
    expect(cam().selected).toBeNull();
    // the same set again
    cam().select([a, b]);
    const same = askingForReveal(host({ grabs: true })).grab!(point, 'touch')!;
    cam().selectRect({ minX: -1, minY: -1, maxX: 60, maxY: 20 }, false);
    same.end(true);
    await flush();
    expect(ticks()).toBe(0);
  });

  it('decides after the tap that follows the end: a Shift tap and a frame select in it', async () => {
    const wrapped = askingForReveal(host({ tap: () => cam().select([a, b]) }));
    const held = wrapped.grab!(point, 'touch')!;
    // the gesture layer calls end(true) and then tap() in one go
    held.end(true);
    held.tap!();
    await flush();
    expect(ticks()).toBe(1);
  });

  it('asks once per gesture, however the selection changed in it', async () => {
    const wrapped = askingForReveal(host({ atDown: a, tap: () => cam().select(b) }));
    const held = wrapped.grab!(point, 'touch')!;
    held.end(true);
    held.tap!();
    await flush();
    expect(ticks()).toBe(1);
  });

  it("a press that takes nothing is the tap layer's: grab says no, the tap asks", () => {
    const wrapped = askingForReveal(host({ grabs: false, onTap: b }));
    expect(wrapped.grab!(point, 'mouse')).toBeNull();
    wrapped.tap!(point, 'mouse');
    expect(ticks()).toBe(1);
  });

  it('a host without a grab stays without one', () => {
    const bare = { ...host({}), grab: undefined } as StageViewHost;
    expect(askingForReveal(bare).grab).toBeUndefined();
  });
});

describe('who may ask', () => {
  it('nothing but a gesture on the table moves the counter: not selecting, undo, picking, drawing', () => {
    cam().select(a);
    cam().select([a, b]);
    cam().select('all');
    cam().selectAll();
    cam().toggleSelect(a);
    cam().invertSelection();
    cam().select(null);
    cam().pick({ x: 5, y: 5 }, 2, true);
    cam().pick({ x: 35, y: 5 }, 2, true, true);
    cam().selectRect({ minX: 0, minY: 0, maxX: 50, maxY: 50 }, false);
    cam().duplicate();
    cam().removeSelection();
    cam().undo();
    cam().redo();
    cam().addSketch({ type: 'rect', w: 10, h: 10, r: 0 });
    cam().openTabs(cam().project!.items[0]!.id);
    cam().closeTabs();
    expect(ticks()).toBe(0);
  });
});
