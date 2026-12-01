import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { STATUS_INTERVAL_MS } from '../../../packages/fluidnc-client/src';
import { FluidNCRelay, type Clock, type RelayClient, type Upstream } from '../src/relay';

// The app asks FluidNC for its status ten times a second (`STATUS_INTERVAL_MS`, 100 ms) – twice what it did. The relay is
// what every device's `?` passes and every report comes back through: this holds that it keeps its shape at that rate with
// several devices and a stamp for each – one query upstream per query sent, every report to every device in the order it
// came, a stamp before each report, no queue that grows. A fake FluidNC and fake devices on a virtual clock: this says
// nothing of a real Pi, its CPU, the WLAN or the Jackpot's own load at that rate.

class FakeFluidNC implements Upstream {
  binaryType = 'blob';
  readyState = 1;
  queries = 0;
  onopen: ((ev: unknown) => void) | null = null;
  onmessage: ((ev: { data: unknown }) => void) | null = null;
  onclose: ((ev: unknown) => void) | null = null;
  onerror: ((ev: unknown) => void) | null = null;
  /** One status report per query, numbered: the X in it says which */
  send(d: string | Uint8Array) {
    if (d !== '?') return;
    this.queries += 1;
    this.onmessage?.({
      data: new TextEncoder().encode(`<Run|MPos:${this.queries},0,0|FS:600,0>\n`).buffer,
    });
  }
  close() {
    this.readyState = 3;
  }
}

class Device implements RelayClient {
  readonly frames: [string | Uint8Array, boolean][] = [];
  constructor(readonly stamp: boolean) {}
  send(data: string | Uint8Array, options: { binary: boolean }) {
    this.frames.push([data, options.binary]);
  }
  close() {}
  /** The numbers of the reports it got, in order */
  reports(): number[] {
    return this.frames
      .filter(([, binary]) => binary)
      .map(([d]) => Number(/MPos:(\d+),/.exec(new TextDecoder().decode(d as Uint8Array))![1]));
  }
  stamps(): number[] {
    return this.frames
      .filter(([d]) => typeof d === 'string' && d.startsWith('STAMP:'))
      .map(([d]) => Number((d as string).split(':')[1]));
  }
}

/** A clock that moves with the virtual time: 1 ms of it per ms */
function clockAt(now: () => number): Clock {
  return () => ({ mono: 5000 + now(), wall: 1_700_000_000_000 + now() });
}

beforeEach(() => vi.useFakeTimers());
afterEach(() => vi.useRealTimers());

describe("the relay at the app's rate of status queries", () => {
  it('is ten a second: the interval the app asks with', () => {
    expect(1000 / STATUS_INTERVAL_MS).toBe(10);
  });

  it('carries a minute of it for three devices: every query upstream, every report to every device, in order, stamped', () => {
    let t = 0;
    const up = new FakeFluidNC();
    const relay = new FluidNCRelay(
      'ws://x:81',
      () => up,
      5000,
      10_000,
      clockAt(() => t),
    );
    const controller = new Device(true);
    const viewerA = new Device(true);
    const viewerB = new Device(false);
    for (const d of [controller, viewerA, viewerB]) relay.attach(d);
    up.onopen?.({});

    const rounds = (60 * 1000) / STATUS_INTERVAL_MS;
    for (let i = 0; i < rounds; i++) {
      t += STATUS_INTERVAL_MS;
      vi.setSystemTime(t);
      // each device asks, as the app does at every tick: a viewer may look, the controller does the same
      relay.fromClient('?', controller);
      relay.fromClient('?', viewerA);
      relay.fromClient('?', viewerB);
    }
    // 3 devices × 600 queries: none dropped, none merged – FluidNC answers each, and the answers are what the devices count on
    expect(up.queries).toBe(3 * rounds);
    // every device got every report, once, in the order FluidNC made them
    const all = Array.from({ length: 3 * rounds }, (_, i) => i + 1);
    expect(controller.reports()).toEqual(all);
    expect(viewerA.reports()).toEqual(all);
    expect(viewerB.reports()).toEqual(all);
    // a device that asked for stamps has one right before each report, from a clock that only goes forward; a plain one has none
    for (const d of [controller, viewerA]) {
      expect(d.stamps()).toHaveLength(3 * rounds);
      expect(d.stamps().every((s, i, a) => i === 0 || s >= a[i - 1]!)).toBe(true);
      // ROLE first, then a stamp and its report, again and again
      const kinds = d.frames
        .slice(1)
        .map(([data]) => (typeof data === 'string' ? 'stamp' : 'report'));
      expect(kinds.every((k, i) => k === (i % 2 === 0 ? 'stamp' : 'report'))).toBe(true);
    }
    expect(viewerB.stamps()).toEqual([]);
    // the relay keeps nothing back: the client's role frame, then a report (and a stamp) per answer
    expect(viewerB.frames).toHaveLength(1 + 3 * rounds);
    expect(controller.frames).toHaveLength(1 + 2 * 3 * rounds);
    // nothing waits for an upstream that is open, and a controller that speaks every 100 ms is never taken for silent
    expect(relay.connected).toBe(true);
  });

  it('a viewer that polls ten times a second does not take control from a controller that polls as often – and takes it when that one goes quiet', () => {
    let t = 0;
    vi.setSystemTime(0);
    const up = new FakeFluidNC();
    const sent: (string | Uint8Array)[] = [];
    const send = up.send.bind(up);
    up.send = (d) => {
      sent.push(d);
      send(d);
    };
    const relay = new FluidNCRelay(
      'ws://x:81',
      () => up,
      5000,
      10_000,
      clockAt(() => t),
    );
    const controller = new Device(false);
    const viewer = new Device(false);
    relay.attach(controller);
    relay.attach(viewer);
    up.onopen?.({});
    // 30 s of both polling every 100 ms: the controller is never silent for the 10 s that would hand control on
    for (let i = 0; i < 300; i++) {
      t += STATUS_INTERVAL_MS;
      vi.setSystemTime(t);
      relay.fromClient('?', controller);
      relay.fromClient('?', viewer);
    }
    // the viewer's commands are refused (only a look and a stop pass), the controller's pass
    relay.fromClient('G0 X1\n', viewer);
    relay.fromClient('G0 X2\n', controller);
    expect(sent.filter((d) => typeof d === 'string' && d.startsWith('G0'))).toEqual(['G0 X2\n']);
    // the controller falls silent (a tablet put to sleep): the viewer that keeps asking is the controller after 10 s
    for (let i = 0; i < 101; i++) {
      t += STATUS_INTERVAL_MS;
      vi.setSystemTime(t);
      relay.fromClient('?', viewer);
    }
    relay.fromClient('G0 X3\n', viewer);
    expect(sent.filter((d) => typeof d === 'string' && d.startsWith('G0'))).toEqual([
      'G0 X2\n',
      'G0 X3\n',
    ]);
  });
});
