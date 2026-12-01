import type { MachineStatus } from '@lowrider/fluidnc-client';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { useJob } from '../src/store/job';
import { useMachine } from '../src/store/machine';
import { startRecorder, useRecorder } from '../src/store/recorder';
import { startTrackingEngine } from '../src/store/track';

// The job history keeps how far the tool was from the path (mean, 95th percentile, worst; a trend over the job's time) – from one
// sample for every status report, a stand-still in a job counted as often as the reports it lasts. The track store tells its
// readers only what moved (`store/track.ts`), so the recorder asks for the deviation at every report instead of waiting
// to be told: the history of jobs before and after the status went to ten reports a second keeps meaning the same.

const report = (x: number, y: number, z: number, state: MachineStatus['state'] = 'Run') =>
  ({
    state,
    mpos: [x, y, z],
    wpos: [x, y, z],
    wco: [0, 0, 0],
    feed: 600,
    spindle: 10000,
    overrides: { feed: 100, rapid: 100, spindle: 100 },
    accessories: { spindle: 'cw', flood: false, mist: false },
    pins: '',
    updatedAt: 0,
  }) as MachineStatus;

let stops: (() => void)[];
beforeEach(() => {
  useJob.getState().load('a.nc', 'G21 G90\nG0 X0 Y0 Z5\nG1 Z-1 F300\nG1 X50 F600\n');
  useMachine.setState({ connection: 'connected', status: null, fileJob: null, alarm: null });
  // in the order of main.tsx: the track first, the recorder after it
  stops = [startTrackingEngine(), startRecorder()];
});
afterEach(() => {
  stops.forEach((stop) => stop());
  useMachine.setState({ connection: 'disconnected', status: null, fileJob: null });
  useJob.getState().unload();
  useRecorder.setState({ active: false });
});

/** Runs a job of the given reports and returns the record that was made of it */
function runJob(reports: MachineStatus[]) {
  useMachine.setState({ status: reports[0]! });
  useMachine.setState({ fileJob: { name: 'a.nc', startedAt: Date.now() } });
  for (const r of reports.slice(1)) useMachine.setState({ status: r });
  useMachine.setState({ fileJob: null, lastFileResult: 'done' });
  return useRecorder.getState().last!;
}

describe('the deviation the job history keeps', () => {
  it('is one sample for every report that arrives while the job runs – the one that stands still included', () => {
    // 10 reports at one place on the path, then 10 more at another: a dwell does not take its samples away
    const along = (x: number) => report(x, 0, -1);
    const reports = [
      ...Array.from({ length: 10 }, () => along(10)),
      ...Array.from({ length: 10 }, () => along(30)),
    ];
    const record = runJob(reports);
    // the first report began the job: the 19 after it were all asked
    expect(record.deviation!.samples).toBe(19);
    // on the path: no deviation to speak of
    expect(record.deviation!.max).toBeLessThan(0.01);
  });

  it('counts a dwell off the path as often as the reports it lasts: the mean says how long the tool was off', () => {
    // 5 reports on the path, 15 at the same place 2 mm beside it
    const reports = [
      ...Array.from({ length: 5 }, () => report(10, 0, -1)),
      ...Array.from({ length: 15 }, () => report(20, 2, -1)),
    ];
    const record = runJob(reports);
    expect(record.deviation!.samples).toBe(19);
    // 15 of the 19 samples are 2 mm off: the mean is the weight of the time spent there, not of the moves made
    expect(record.deviation!.mean).toBeGreaterThan(1.4);
    expect(record.deviation!.max).toBeCloseTo(2, 1);
  });

  it('samples nothing while the tool is not tracked on the job: a machine that only reports "Idle"', () => {
    const record = runJob([
      report(10, 0, -1, 'Idle'),
      report(10, 0, -1, 'Idle'),
      report(10, 0, -1, 'Idle'),
    ]);
    expect(record.deviation).toBeNull();
  });

  it('samples nothing before a job runs: the reports of a machine at work with no job are no record', () => {
    for (let i = 0; i < 5; i++) useMachine.setState({ status: report(10, 0, -1) });
    expect(useRecorder.getState().active).toBe(false);
    expect(useRecorder.getState().trend).toEqual([]);
  });
});
