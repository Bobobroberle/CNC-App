import type { MachineStatus } from '@lowrider/fluidnc-client';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { useJob } from '../src/store/job';
import { useMachine } from '../src/store/machine';
import { startTrackingEngine, useTrack } from '../src/store/track';

// The track store follows the machine: its `live` is the machine's place in work coordinates. A status report comes ten times a
// second (`STATUS_INTERVAL_MS`) and so do the readers' renders – the table's marker, the 3D tool, the gauge, the tiles – unless the
// store keeps quiet where nothing moved. What it promises, and what the readers build on:
//  · a report that says "still there" notifies nobody (no render, no frame, no repaint);
//  · `live` is a new object only when the position is a new one – a reader compares by identity;
//  · whatever else the machine store does (a log line, a state change at rest) notifies nobody either.

const report = (x: number, y: number, z = 0, state: MachineStatus['state'] = 'Idle') =>
  ({
    state,
    mpos: [x, y, z],
    wpos: [x, y, z],
    wco: [0, 0, 0],
    feed: 0,
    spindle: 0,
    overrides: { feed: 100, rapid: 100, spindle: 100 },
    accessories: { spindle: 'off', flood: false, mist: false },
    pins: '',
    updatedAt: 0,
  }) as MachineStatus;

let stop: () => void;
let notified: number;
let off: () => void;

beforeEach(() => {
  useJob.getState().unload();
  useMachine.setState({ connection: 'connected', status: null, log: [] });
  stop = startTrackingEngine();
  notified = 0;
  off = useTrack.subscribe(() => notified++);
});
afterEach(() => {
  off();
  stop();
  useMachine.setState({ connection: 'disconnected', status: null });
});

describe('the track store while the machine reports', () => {
  it('follows the machine: a new position is a new `live`, once', () => {
    useMachine.setState({ status: report(10, 20, 5) });
    expect(useTrack.getState().live).toEqual({ x: 10, y: 20, z: 5, a: 0 });
    expect(notified).toBe(1);
    const before = useTrack.getState().live;
    useMachine.setState({ status: report(11, 20, 5) });
    expect(useTrack.getState().live).toEqual({ x: 11, y: 20, z: 5, a: 0 });
    expect(useTrack.getState().live).not.toBe(before);
    expect(notified).toBe(2);
  });

  it('keeps quiet and keeps the same object for a report that says the machine has not moved', () => {
    useMachine.setState({ status: report(10, 20, 5) });
    const placed = useTrack.getState().live;
    const count = notified;
    // ten reports a second for a minute at rest: not one of them reaches a reader
    for (let i = 0; i < 600; i++) useMachine.setState({ status: report(10, 20, 5) });
    expect(notified).toBe(count);
    expect(useTrack.getState().live).toBe(placed);
  });

  it('keeps quiet for what else the machine store does: a log line, a field that is no position', () => {
    useMachine.setState({ status: report(1, 2, 3) });
    const count = notified;
    useMachine.getState().addLog('out', 'G4 P0');
    useMachine.getState().addLog('in', 'ok');
    useMachine.setState({ homed: true });
    expect(notified).toBe(count);
  });

  it('tells the readers when the machine goes away: the marker is gone', () => {
    useMachine.setState({ status: report(1, 2, 3) });
    const count = notified;
    useMachine.setState({ connection: 'disconnected', status: null });
    expect(useTrack.getState().live).toBeNull();
    expect(notified).toBe(count + 1);
    // …and a second change of the machine store says nothing more
    useMachine.getState().addLog('info', 'again');
    expect(notified).toBe(count + 1);
  });

  it('with a job on the table: progress is told when it moves, not when it stands', () => {
    useJob.getState().load('a.nc', 'G21 G90\nG0 X0 Y0 Z5\nG1 Z-1 F300\nG1 X50 F600\nG1 Y20\n');
    useMachine.setState({ status: report(0, 0, 5, 'Run') });
    const here = useTrack.getState();
    expect(here.mode).toBe('live');
    const count = notified;
    // the same place in the same state, again and again: no new object anywhere, no notice
    for (let i = 0; i < 20; i++) useMachine.setState({ status: report(0, 0, 5, 'Run') });
    expect(notified).toBe(count);
    expect(useTrack.getState().live).toBe(here.live);
    // along the cut: the line it is on and how far it has come
    useMachine.setState({ status: report(25, 0, -1, 'Run') });
    const along = useTrack.getState();
    expect(along.index).toBeGreaterThan(here.index);
    expect(along.live).toEqual({ x: 25, y: 0, z: -1, a: 0 });
    expect(notified).toBeGreaterThan(count);
  });

  it('a simulated tool that stands is as quiet: a position is compared by its numbers', () => {
    useJob.getState().load('a.nc', 'G21 G90\nG0 X0 Y0 Z5\nG1 Z-1 F300\nG1 X50 F600\n');
    useMachine.setState({ connection: 'disconnected', status: null });
    const count = notified;
    const tool = useTrack.getState().position;
    // the job's own clock asks for the same moment again (a re-render of the stage, a toggled setting that touches the job store)
    useJob.setState({ showRapids: !useJob.getState().showRapids });
    useJob.setState({ showRapids: !useJob.getState().showRapids });
    expect(useTrack.getState().position).toBe(tool);
    expect(notified).toBe(count);
  });
});
