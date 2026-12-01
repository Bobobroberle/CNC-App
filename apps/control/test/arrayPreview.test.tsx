// @vitest-environment jsdom
import { rectangle } from '@lowrider/cam';
import { act, cleanup, renderHook } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { useArrayPreview, type PreviewCause } from '../src/components/useArrayPreview';
import type { Ghosts } from '../src/render/draw';
import { useCam } from '../src/store/cam';
import { useCamArray } from '../src/store/camArray';
import { openCam } from '../src/store/camPlace';
import { useFlip } from '../src/store/flip';
import { useJob } from '../src/store/job';

class FakePath {
  moveTo() {}
  lineTo() {}
  arc() {}
  closePath() {}
}

const cam = () => useCam.getState();
const draft = () => useCamArray.getState();

describe('the ghosts kept for the table while the panel is open', () => {
  let shown: ReturnType<
    typeof vi.fn<(ghosts: Ghosts | null, summary: string, cause: PreviewCause) => void>
  >;
  beforeEach(() => {
    vi.stubGlobal('Path2D', FakePath);
    shown = vi.fn();
    cam().close();
    useJob.getState().unload();
    useFlip.getState().cancel();
    useCamArray.setState({
      open: false,
      columns: 2,
      rows: 1,
      mode: 'gap',
      gap: 10,
      pitch: undefined,
    });
    openCam();
    cam().add([rectangle(0, 0, 40, 20)]);
    cam().select(cam().project!.items[0]!.group);
  });
  afterEach(() => {
    cleanup();
    vi.unstubAllGlobals();
    cam().close();
  });

  const last = () => shown.mock.calls.at(-1)!;

  it('says there are none while it is switched off or the panel is closed – and tells the table only when that changes', () => {
    const { rerender } = renderHook(({ on }) => useArrayPreview(on, shown), {
      initialProps: { on: false },
    });
    expect(shown).toHaveBeenCalledTimes(1);
    expect(last()).toEqual([null, '', 'draft']);
    // a switched-off hook does not look at what is typed
    act(() => draft().setOpen(true));
    act(() => draft().set({ columns: 3 }));
    expect(shown).toHaveBeenCalledTimes(1);
    // switched on with the panel open: the ghosts are there at once
    rerender({ on: true });
    expect(last()[0]!.offsets).toHaveLength(2);
    expect(JSON.parse(last()[1]).count).toBe(3);
  });

  it('follows every number typed, the spacing and its mode – the same ghosts are not told again', () => {
    renderHook(() => useArrayPreview(true, shown));
    // closed: nothing (told once, at the start)
    expect(last()[0]).toBeNull();
    act(() => draft().setOpen(true));
    expect(last()[0]!.offsets).toEqual([{ x: 50, y: 0 }]);
    act(() => draft().set({ columns: 3, rows: 2 }));
    expect(last()[0]!.offsets).toHaveLength(5);
    act(() => draft().set({ gap: 20 }));
    expect(last()[0]!.offsets[0]).toEqual({ x: 60, y: 0 });
    act(() => draft().set({ mode: 'pitch', pitch: 45 }));
    expect(last()[0]!.offsets[0]).toEqual({ x: 45, y: 0 });
    const calls = shown.mock.calls.length;
    // the same numbers again are no change; a number the plan reads the same (2.4 columns are 2) is the plan it was
    act(() => draft().set({ pitch: 45 }));
    act(() => draft().set({ columns: 3.2 }));
    expect(shown.mock.calls.length).toBe(calls);
    // a raster that is refused has no ghosts: the ones before it are gone
    act(() => draft().set({ columns: 31, rows: 20 }));
    expect(last()[0]).toBeNull();
    act(() => draft().set({ columns: 3, rows: 2 }));
    expect(last()[0]!.offsets).toHaveLength(5);
  });

  it('follows the drawing: the part moved, the selection changed or gone, the panel closed', () => {
    renderHook(() => useArrayPreview(true, shown));
    act(() => draft().setOpen(true));
    const before = last()[0]!;
    expect(before.box).toEqual({ minU: 0, maxU: 40, minV: 0, maxV: 20 });
    // what a typed number does is told as the draft's, what the drawing does as the drawing's – the table goes out to the
    // first and never to the second (a part that is moved must not take the view from under the finger)
    expect(last()[2]).toBe('draft');
    act(() => cam().moveTo(100, 50));
    expect(last()[0]!.box).toEqual({ minU: 100, maxU: 140, minV: 50, maxV: 70 });
    expect(last()[2]).toBe('drawing');
    // (a size changed: the same)
    act(() => cam().scale(1.5));
    expect(last()[2]).toBe('drawing');
    expect(last()[0]!.box.maxU - last()[0]!.box.minU).toBeCloseTo(60);
    act(() => draft().set({ columns: 3 }));
    expect(last()[2]).toBe('draft');
    // another selection closes the panel (the draft does), and the ghosts with it
    act(() => cam().select(null));
    expect(draft().open).toBe(false);
    expect(last()[0]).toBeNull();
    act(() => cam().select('all'));
    expect(last()[0]).toBeNull();
    act(() => draft().setOpen(true));
    expect(last()[0]).not.toBeNull();
    act(() => draft().setOpen(false));
    expect(last()[0]).toBeNull();
  });

  it('lets go of the stores when it is switched off or the view goes, and the table keeps no ghosts', () => {
    const { rerender, unmount } = renderHook(({ on }) => useArrayPreview(on, shown), {
      initialProps: { on: true },
    });
    act(() => draft().setOpen(true));
    expect(last()[0]).not.toBeNull();
    rerender({ on: false });
    expect(last()).toEqual([null, '', 'draft']);
    const calls = shown.mock.calls.length;
    act(() => draft().set({ columns: 5 }));
    expect(shown.mock.calls.length).toBe(calls);
    rerender({ on: true });
    expect(last()[0]!.offsets).toHaveLength(4);
    unmount();
    expect(last()).toEqual([null, '', 'draft']);
    const after = shown.mock.calls.length;
    act(() => draft().set({ columns: 6 }));
    expect(shown.mock.calls.length).toBe(after);
  });
});
