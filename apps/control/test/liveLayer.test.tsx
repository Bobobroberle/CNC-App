// @vitest-environment jsdom
import type { MachineStatus } from '@lowrider/fluidnc-client';
import { act, cleanup, render } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import {
  liveSceneOf,
  useLiveLayer,
  type LiveBits,
  type LiveEnv,
} from '../src/components/useLiveLayer';
import type { Colors, Viewport } from '../src/render/draw';
import { useJob } from '../src/store/job';
import { useMachine } from '../src/store/machine';
import { startTrackingEngine, useTrack } from '../src/store/track';

// The hook that paints the live layer: a report that moves the machine asks for ONE frame however many come before it, what is
// painted is the newest position, the table's own frame paints the layer itself (and then the layer's frame stands aside),
// and nothing of it renders React.

const vp: Viewport = { width: 200, height: 200, dpr: 1, scale: 2, originX: 0, originY: 200 };
const colors = { live: 'SELECT', danger: 'CUT', current: 'CURRENT' } as unknown as Colors;
const bits: LiveBits = {
  project: (p) => [p.x, p.y],
  toolDiameter: 6,
  surfaceZ: 0,
  footprintAt: null,
  segments: [],
  chunkSize: 256,
};

/** Frames waiting to run, the way the browser holds them */
let frames: Map<number, FrameRequestCallback>;
let next: number;
/** What the 2D context of the live canvas was told */
let log: string[];

beforeEach(() => {
  frames = new Map();
  next = 1;
  log = [];
  vi.stubGlobal('requestAnimationFrame', (cb: FrameRequestCallback) => {
    frames.set(next, cb);
    return next++;
  });
  vi.stubGlobal('cancelAnimationFrame', (id: number) => frames.delete(id));
  const ctx = new Proxy(
    {},
    {
      get:
        (_, name) =>
        (...args: unknown[]) =>
          log.push(`${String(name)}(${args.join(',')})`),
      set: () => true,
    },
  );
  vi.spyOn(HTMLCanvasElement.prototype, 'getContext').mockReturnValue(
    ctx as unknown as CanvasRenderingContext2D,
  );
  useTrack.setState({ live: null });
});
afterEach(() => {
  cleanup();
  vi.restoreAllMocks();
  vi.unstubAllGlobals();
});

/** Runs the frames that are waiting */
function runFrames() {
  const waiting = [...frames.values()];
  frames.clear();
  for (const cb of waiting) cb(0);
}

const marks = () => log.filter((l) => l.startsWith('arc('));

function mount(own: Partial<LiveEnv> = {}) {
  let hook!: ReturnType<typeof useLiveLayer>;
  const env: LiveEnv = {
    viewport: () => vp,
    colors: () => colors,
    bits: () => bits,
    mainPending: () => false,
    ...own,
  };
  function Probe() {
    hook = useLiveLayer(env);
    return <canvas ref={hook.canvas} />;
  }
  const view = render(<Probe />);
  return { view, hook: () => hook };
}

const at = (x: number) => ({ x, y: 20, z: 5, a: 0 });

describe('the live layer follows the machine', () => {
  it('asks for one frame for a burst of reports and paints the newest position', () => {
    mount();
    expect(frames.size).toBe(0);
    act(() => {
      for (let x = 1; x <= 30; x++) useTrack.setState({ live: at(x) });
    });
    expect(frames.size).toBe(1);
    runFrames();
    // one marker, at the last place of the burst (the 30 mm: 60 px, 3 mm round the point – the arc is in mm)
    expect(marks()).toEqual(['arc(30,20,3,0,6.283185307179586)']);
    // nothing is waiting any more, and a quiet machine asks for nothing
    expect(frames.size).toBe(0);
  });

  it('asks for nothing where the track changed but neither the machine nor the job moved', () => {
    mount();
    act(() => useTrack.setState({ live: at(1) }));
    runFrames();
    log.length = 0;
    act(() => useTrack.setState({ maxDeviation: 0.2, speed: 600 }));
    expect(frames.size).toBe(0);
    runFrames();
    expect(log).toEqual([]);
  });

  it('asks for a frame when the job comes on – done, the move it is on, how far along it', () => {
    mount();
    for (const change of [{ done: 4 }, { index: 4 }, { t: 0.5 }]) {
      act(() => useTrack.setState(change));
      expect(frames.size).toBe(1);
      runFrames();
    }
  });

  it('paints the marker away when the machine goes: live is null', () => {
    mount();
    act(() => useTrack.setState({ live: at(5) }));
    runFrames();
    log.length = 0;
    act(() => useTrack.setState({ live: null }));
    runFrames();
    expect(log.filter((l) => l.startsWith('clearRect'))).toHaveLength(1);
    expect(marks()).toEqual([]);
  });

  it('stands aside for a frame of the table picture that is waiting – it paints this layer after itself', () => {
    let pending = true;
    mount({ mainPending: () => pending });
    act(() => useTrack.setState({ live: at(1) }));
    // nothing is asked for: the table's frame will come
    expect(frames.size).toBe(0);
    // …and a frame that was asked for before the table's own, which then came, paints nothing
    pending = false;
    act(() => useTrack.setState({ live: at(2) }));
    expect(frames.size).toBe(1);
    pending = true;
    runFrames();
    expect(marks()).toEqual([]);
    // the table's frame calls the layer at its end
    pending = false;
    const { hook } = mount();
    act(() => hook().paint());
    expect(marks()).toEqual(['arc(2,20,3,0,6.283185307179586)']);
  });

  it('paints nothing before the table picture has its colours and a view – and says nothing about it', () => {
    mount({ colors: () => null });
    act(() => useTrack.setState({ live: at(1) }));
    runFrames();
    expect(log).toEqual([]);
    cleanup();
    mount({ viewport: () => null });
    act(() => useTrack.setState({ live: at(2) }));
    runFrames();
    expect(log).toEqual([]);
    cleanup();
    mount({ viewport: () => ({ ...vp, width: 0 }) });
    act(() => useTrack.setState({ live: at(3) }));
    runFrames();
    expect(log).toEqual([]);
    cleanup();
    mount({ bits: () => null });
    act(() => useTrack.setState({ live: at(4) }));
    runFrames();
    expect(log).toEqual([]);
  });

  it('cancels the frame it waits for when it goes, and listens to nothing after that', () => {
    const { view } = mount();
    act(() => useTrack.setState({ live: at(1) }));
    expect(frames.size).toBe(1);
    view.unmount();
    expect(frames.size).toBe(0);
    useTrack.setState({ live: at(2) });
    expect(frames.size).toBe(0);
  });

  it('renders nothing of React for a report: the component renders once, whatever comes', () => {
    let renders = 0;
    function Probe() {
      renders += 1;
      const hook = useLiveLayer({
        viewport: () => vp,
        colors: () => colors,
        bits: () => bits,
        mainPending: () => false,
      });
      return <canvas ref={hook.canvas} />;
    }
    render(<Probe />);
    const first = renders;
    act(() => {
      for (let x = 1; x <= 30; x++) useTrack.setState({ live: at(x) });
    });
    runFrames();
    expect(renders).toBe(first);
  });
});

describe('the scene the layer paints', () => {
  const status = (x: number, y: number) =>
    ({
      state: 'Idle',
      mpos: [x, y, 0],
      wpos: [x, y, 0],
      wco: [0, 0, 0],
    }) as unknown as MachineStatus;

  it("is the machine's place from the track, the view from the table – and the camera's frame for the machine XY of the newest report", () => {
    useTrack.setState({ live: at(7) });
    useMachine.setState({ status: status(100, 50) });
    const asked: [number, number][] = [];
    const frame: [number, number][] = [
      [0, 0],
      [1, 0],
    ];
    const scene = liveSceneOf({
      ...bits,
      footprintAt: (x, y) => {
        asked.push([x, y]);
        return frame;
      },
    });
    expect(scene.at).toEqual(at(7));
    expect(scene.footprint).toBe(frame);
    expect(asked).toEqual([[100, 50]]);
    expect(scene.toolDiameter).toBe(6);
    expect(scene.surfaceZ).toBe(0);
  });

  it("carries the job's progress from the track – on the moves the table was last rendered with", () => {
    useJob.getState().load('a.nc', 'G21 G90\nG0 X0 Y0 Z5\nG1 Z-1 F300\nG1 X10 F600\n');
    const segments = useJob.getState().analysis!.segments;
    useTrack.setState({ done: 2, index: 2, t: 0.25 });
    const scene = liveSceneOf({ ...bits, segments, chunkSize: 128 });
    expect(scene.progress).toEqual({
      segments,
      done: 2,
      chunkSize: 128,
      current: { index: 2, t: 0.25 },
    });
    // a table that has not rendered the new job yet has the moves of the one before: no progress is painted on them
    expect(liveSceneOf({ ...bits, segments: [...segments], chunkSize: 128 }).progress).toBeNull();
    // and with no job there is none
    expect(liveSceneOf(bits).progress).toBeNull();
    useJob.getState().unload();
    expect(liveSceneOf({ ...bits, segments, chunkSize: 128 }).progress).toBeNull();
  });

  it('has no frame where the view shows none, or no report has come', () => {
    useMachine.setState({ status: status(1, 2) });
    expect(liveSceneOf(bits).footprint).toBeNull();
    useMachine.setState({ status: null });
    expect(liveSceneOf({ ...bits, footprintAt: () => [[0, 0]] }).footprint).toBeNull();
  });
});

// The glide of the cross (`lib/glide.ts`): while the machine moves the layer draws the cross on its way to the newest report, one
// interval behind it, with one loop of animation frames that runs only while there is a way left. The clock is the test's own.
describe('the glide of the cross between two reports', () => {
  let clock: number;
  const run = (x: number, state: MachineStatus['state'] = 'Run', z = 5) =>
    Object.freeze({
      state,
      mpos: Object.freeze([x, 20, z]),
      wpos: Object.freeze([x, 20, z]),
      wco: Object.freeze([0, 0, 0]),
    }) as unknown as MachineStatus;
  /** A report as the engine hands it over: the machine store has the status, the track the place */
  const report = (x: number, state: MachineStatus['state'] = 'Run', z = 5) =>
    act(() => {
      useMachine.setState({ status: run(x, state, z) });
      useTrack.setState({ live: Object.freeze({ x, y: 20, z, a: 0 }) });
    });
  /** Runs the waiting frames at the clock's time, and says where the cross was drawn: the x of each ring, mm */
  const drawn = (now: number) => {
    clock = now;
    log.length = 0;
    runFrames();
    return marks().map((m) => Number(m.slice(4).split(',')[0]));
  };

  beforeEach(() => {
    clock = 0;
    useMachine.setState({ status: null });
  });

  it('draws the first report where it is, and then glides to each next one: a quarter, half, the whole – and stops asking for frames', () => {
    mount({ now: () => clock });
    report(0);
    expect(drawn(0)).toEqual([0]);
    expect(frames.size).toBe(0);
    clock = 100;
    report(10);
    // the cross has not left the old report yet; a frame is waiting and, drawn, asks for the next
    expect(frames.size).toBe(1);
    expect(drawn(100)).toEqual([0]);
    expect(frames.size).toBe(1);
    expect(drawn(125)).toEqual([2.5]);
    expect(drawn(150)).toEqual([5]);
    expect(frames.size).toBe(1);
    // one interval after the report it stands at the report – and nothing is waiting any more
    expect(drawn(200)).toEqual([10]);
    expect(frames.size).toBe(0);
    expect(drawn(1000)).toEqual([]);
  });

  it('never draws the cross beyond the newest report, nor back: not at any frame of a run of 20 reports a 60 Hz screen shows', () => {
    mount({ now: () => clock });
    report(0);
    drawn(0);
    let last = -Infinity;
    let newest = 0;
    let frameCount = 0;
    for (let ms = 1; ms <= 2000; ms++) {
      if (ms % 100 === 0) {
        newest = ms / 10;
        clock = ms;
        report(newest);
      }
      if (ms % 16 !== 0 && ms % 100 !== 0) continue;
      const [x] = drawn(ms);
      if (x === undefined) continue;
      frameCount++;
      expect(x).toBeLessThanOrEqual(newest);
      expect(x).toBeGreaterThanOrEqual(last);
      last = x;
    }
    // frames came at the pace of the screen while it glided
    expect(frameCount).toBeGreaterThan(100);
  });

  it('asks for one frame however many reports come – a burst in the middle of a glide too', () => {
    mount({ now: () => clock });
    report(0);
    drawn(0);
    clock = 100;
    act(() => {
      for (let x = 1; x <= 30; x++) {
        useMachine.setState({ status: run(x) });
        useTrack.setState({ live: { x, y: 20, z: 5, a: 0 } });
      }
    });
    expect(frames.size).toBe(1);
    expect(drawn(150)).toEqual([15]);
    expect(frames.size).toBe(1);
    clock = 160;
    act(() => {
      for (let x = 31; x <= 60; x++) {
        useMachine.setState({ status: run(x) });
        useTrack.setState({ live: { x, y: 20, z: 5, a: 0 } });
      }
    });
    expect(frames.size).toBe(1);
  });

  it('is one loop that paints this layer and nothing else: a frame draws one ring and one cross, whatever was asked', () => {
    mount({ now: () => clock });
    report(0);
    drawn(0);
    clock = 100;
    report(10);
    drawn(100);
    log.length = 0;
    drawn(150);
    expect(marks()).toHaveLength(1);
    expect(log.filter((l) => l.startsWith('clearRect'))).toHaveLength(1);
    expect(log.some((l) => l.startsWith('fillRect'))).toBe(false);
  });

  it('shows the report at once where the machine does not move, where reduced motion is asked for and where the view follows', () => {
    for (const [own, state] of [
      [{}, 'Idle'],
      [{}, 'Hold'],
      [{}, 'Alarm'],
      [{ reduce: () => true }, 'Run'],
      [{ follow: () => true }, 'Run'],
    ] as const) {
      cleanup();
      frames.clear();
      mount({ now: () => clock, ...own });
      clock = 0;
      report(0, 'Run');
      drawn(0);
      clock = 100;
      report(10, state);
      expect(drawn(100)).toEqual([10]);
      expect(frames.size).toBe(0);
    }
  });

  it('shows the reported height in danger red at once: the glide delays no warning', () => {
    // a context that writes down the colours too
    const painted: string[] = [];
    const ctx = new Proxy(
      {},
      {
        get:
          (_, name) =>
          (...args: unknown[]) =>
            log.push(`${String(name)}(${args.join(',')})`),
        set: (_, name, value) => {
          if (name === 'strokeStyle') painted.push(String(value));
          return true;
        },
      },
    );
    vi.spyOn(HTMLCanvasElement.prototype, 'getContext').mockReturnValue(
      ctx as unknown as CanvasRenderingContext2D,
    );
    mount({ now: () => clock });
    report(0, 'Run', 5);
    drawn(0);
    expect(painted).toEqual(['SELECT']);
    painted.length = 0;
    clock = 100;
    // the tool went into the material (the surface is at 0): the cross is still at the old place – and red
    report(10, 'Run', -1);
    expect(drawn(100)).toEqual([0]);
    expect(painted).toEqual(['CUT']);
    // and it stays red all the way
    painted.length = 0;
    expect(drawn(150)).toEqual([5]);
    expect(painted).toEqual(['CUT']);
  });

  it("takes the camera's frame along with the cross: the same shift, so the two never part", () => {
    const frame: [number, number][] = [
      [0, 0],
      [4, 0],
    ];
    const withFrame: LiveBits = { ...bits, footprintAt: () => frame };
    mount({ now: () => clock, bits: () => withFrame });
    report(0);
    drawn(0);
    clock = 100;
    report(10);
    // half way: the cross is 5 mm behind its report, and so is the frame
    clock = 150;
    log.length = 0;
    runFrames();
    expect(log).toContain('moveTo(-5,0)');
    expect(log).toContain('lineTo(-1,0)');
    expect(marks()).toEqual(['arc(5,20,3,0,6.283185307179586)']);
    // at the report, the frame is the camera's
    clock = 200;
    log.length = 0;
    runFrames();
    expect(log).toContain('moveTo(0,0)');
    expect(log).toContain('lineTo(4,0)');
  });

  it('keeps on while a frame of the table picture is waiting: it paints once that has painted – and the table paints it at its end too', () => {
    let pending = false;
    const { hook } = mount({ now: () => clock, mainPending: () => pending });
    report(0);
    drawn(0);
    clock = 100;
    report(10);
    pending = true;
    // the frame that was asked for comes while the table is about to paint: it paints nothing but asks for the next
    expect(drawn(116)).toEqual([]);
    expect(frames.size).toBe(1);
    pending = false;
    expect(drawn(133)[0]).toBeCloseTo(3.3, 12);
    // the table's own frame calls the layer at its end: it paints the place of that moment, and there is still just the one loop
    expect(frames.size).toBe(1);
    clock = 150;
    log.length = 0;
    act(() => hook().paint());
    expect(marks()).toEqual(['arc(5,20,3,0,6.283185307179586)']);
    expect(frames.size).toBe(1);
  });

  it('asks for its frames even while the table picture is about to paint – a glide that begins then does not wait for a report', () => {
    let pending = true;
    mount({ now: () => clock, mainPending: () => pending });
    report(0);
    // nothing is gliding yet: the table's frame will paint the first report
    expect(frames.size).toBe(0);
    clock = 100;
    report(10);
    expect(frames.size).toBe(1);
    pending = false;
    expect(drawn(150)).toEqual([5]);
  });

  it('goes to the reported place at once when the view starts to follow the machine in the middle of a glide', () => {
    let follow = false;
    mount({ now: () => clock, follow: () => follow });
    report(0);
    drawn(0);
    clock = 100;
    report(10);
    expect(drawn(150)).toEqual([5]);
    follow = true;
    // the view is centred on the report: the cross is there, and no frame is asked for
    expect(drawn(160)).toEqual([10]);
    expect(frames.size).toBe(0);
  });

  it('writes the report and the place the cross is drawn at on the canvas, together', () => {
    const { view } = mount({ now: () => clock });
    const el = view.container.querySelector('canvas')!;
    report(0);
    drawn(0);
    expect(el.dataset.reported).toBe('0.000,20.000,5.000');
    expect(el.dataset.drawn).toBe('0.000,20.000,5.000');
    clock = 100;
    report(10);
    drawn(150);
    expect(el.dataset.reported).toBe('10.000,20.000,5.000');
    expect(el.dataset.drawn).toBe('5.000,20.000,5.000');
    drawn(200);
    expect(el.dataset.drawn).toBe(el.dataset.reported);
    // the machine goes: no place
    clock = 300;
    act(() => {
      useMachine.setState({ status: null });
      useTrack.setState({ live: null });
    });
    runFrames();
    expect(el.dataset.reported).toBeUndefined();
    expect(el.dataset.drawn).toBeUndefined();
  });

  it('glides from the new place after the position was lost and came back: the first report is shown at once', () => {
    mount({ now: () => clock });
    report(0);
    drawn(0);
    clock = 100;
    report(10);
    drawn(150);
    clock = 160;
    act(() => useTrack.setState({ live: null }));
    runFrames();
    clock = 5000;
    report(40);
    expect(drawn(5000)).toEqual([40]);
    expect(frames.size).toBe(0);
  });

  it('only reads the stores: the status, its arrays and the track hold exactly what was reported, however many frames were painted', () => {
    const setStatus = vi.spyOn(useMachine, 'setState');
    const setTrack = vi.spyOn(useTrack, 'setState');
    mount({ now: () => clock });
    const first = run(0);
    const second = run(10);
    const place = Object.freeze({ x: 10, y: 20, z: 5, a: 0 });
    act(() => {
      useMachine.setState({ status: first });
      useTrack.setState({ live: Object.freeze({ x: 0, y: 20, z: 5, a: 0 }) });
    });
    drawn(0);
    clock = 100;
    act(() => {
      useMachine.setState({ status: second });
      useTrack.setState({ live: place });
    });
    setStatus.mockClear();
    setTrack.mockClear();
    for (let ms = 100; ms <= 250; ms += 8) drawn(ms);
    // not one write: the layer neither sets a store nor changes what it was given (frozen: an assignment would throw)
    expect(setStatus).not.toHaveBeenCalled();
    expect(setTrack).not.toHaveBeenCalled();
    expect(useMachine.getState().status).toBe(second);
    expect(useMachine.getState().status!.mpos).toEqual([10, 20, 5]);
    expect(useMachine.getState().status!.wpos).toEqual([10, 20, 5]);
    expect(useTrack.getState().live).toBe(place);
    // and the scene a reader gets is the reported one
    expect(liveSceneOf(bits).at).toBe(place);
  });

  it('leaves the DRO, the tap tools and the rest logic the reported place when it runs on the real track engine', () => {
    const stop = startTrackingEngine();
    try {
      useJob.getState().unload();
      useMachine.setState({ connection: 'connected', status: null });
      mount({ now: () => clock });
      const status = (x: number) =>
        ({
          ...run(x),
          wco: [100, 50, 0],
          mpos: [x + 100, 70, 5],
          wpos: [x, 20, 5],
        }) as unknown as MachineStatus;
      clock = 0;
      act(() => useMachine.setState({ status: status(0) }));
      drawn(0);
      clock = 100;
      const newest = status(10);
      act(() => useMachine.setState({ status: newest }));
      // half way across: the cross is drawn at 5, the stores say 10 – in machine and in work coordinates
      expect(drawn(150)).toEqual([5]);
      expect(useMachine.getState().status).toBe(newest);
      expect(useMachine.getState().status!.mpos).toEqual([110, 70, 5]);
      expect(useMachine.getState().status!.wpos).toEqual([10, 20, 5]);
      expect(useTrack.getState().live).toEqual({ x: 10, y: 20, z: 5, a: 0 });
      expect(liveSceneOf(bits).at).toEqual({ x: 10, y: 20, z: 5, a: 0 });
      expect(drawn(200)).toEqual([10]);
    } finally {
      stop();
      useMachine.setState({ connection: 'disconnected', status: null });
    }
  });
});
