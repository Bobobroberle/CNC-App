import { stateAtTime, type Vec4 } from '@lowrider/gcode-core';
import { create } from 'zustand';
import { axesToVec4, JobTracker } from '../lib/tracking';
import { useJob } from './job';
import { useMachine } from './machine';

export type TrackMode = 'sim' | 'live';

interface TrackStore {
  mode: TrackMode;
  /** Segment index and parameter of the current position on the job */
  index: number;
  t: number;
  /**
   * Segments before this index are done (green). Live it only grows while
   * the machine runs the job, like in the prototype.
   */
  done: number;
  /** Tool position on the path (simulation) */
  position: Vec4 | null;
  /** Real machine position (work coordinates) while connected */
  live: Vec4 | null;
  deviation: number | null;
  maxDeviation: number;
  /** Source line index (0-based) of the current segment */
  lineIndex: number | null;
  /** Current speed in mm/min (simulation) */
  speed: number | null;
}

export const useTrack = create<TrackStore>(() => ({
  mode: 'sim',
  index: 0,
  t: 0,
  done: 0,
  position: null,
  live: null,
  deviation: null,
  maxDeviation: 0,
  lineIndex: null,
  speed: null,
}));

const LIVE_STATES = new Set(['Run', 'Hold', 'Jog', 'Door']);

const sameVec = (a: Vec4 | null, b: Vec4 | null) =>
  a === b || (a !== null && b !== null && a.x === b.x && a.y === b.y && a.z === b.z && a.a === b.a);

/**
 * Sets what differs and notifies only if something does. zustand tells its listeners at every `setState`, and this
 * engine runs at every change of the machine store – a status report ten times a second, every line of the log – so
 * a plain `setState` repainted the table, the 3D picture and every card that reads the track ten times a second with
 * nothing moved. A position that is the same *value* keeps the object it had: `live` and `position` are compared by
 * identity by the readers (selectors, effects), so a reader that sees a new object knows the position moved.
 */
function publish(next: Partial<TrackStore>): void {
  const now = useTrack.getState();
  const patch: Record<string, unknown> = {};
  let changed = false;
  for (const key of Object.keys(next) as (keyof TrackStore)[]) {
    const before = now[key];
    const after = next[key];
    const same =
      key === 'live' || key === 'position'
        ? sameVec(before as Vec4 | null, after as Vec4 | null)
        : Object.is(before, after);
    if (same) continue;
    patch[key] = after;
    changed = true;
  }
  if (changed) useTrack.setState(patch);
}

/** Drops the live progress; the simulation takes over the stage again. */
export function resetProgress(): void {
  liveProgress = -1;
  publish({ done: 0, maxDeviation: 0 });
  update?.();
}

/** -1 = no live progress yet */
let liveProgress = -1;
let update: (() => void) | null = null;

/** Keeps the track store in sync with the job, the simulation clock and the machine. */
export function startTrackingEngine(): () => void {
  let tracker: JobTracker | null = null;
  let trackedAnalysis: unknown = null;
  let lastSimTime = 0;

  update = () => {
    const { analysis, simTime, toolDiameter } = useJob.getState();
    const { status, connection } = useMachine.getState();
    const live = connection === 'connected' && status ? axesToVec4(status.wpos) : null;

    if (analysis !== trackedAnalysis) {
      trackedAnalysis = analysis;
      tracker = analysis ? new JobTracker(analysis.segments) : null;
      liveProgress = -1;
      publish({ maxDeviation: 0, done: 0 });
    }
    // Touching the simulation hands the stage back to it.
    if (simTime !== lastSimTime) {
      lastSimTime = simTime;
      liveProgress = -1;
    }
    if (!analysis) {
      publish({
        mode: 'sim',
        position: null,
        live,
        lineIndex: null,
        deviation: null,
        speed: null,
      });
      return;
    }

    if (live && status && tracker && (LIVE_STATES.has(status.state) || liveProgress >= 0)) {
      const hit = tracker.locate(live, status.lineNumber);
      if (hit) {
        // Progress only advances while running and when the tool is really on the path.
        const onPath = hit.deviation === null || hit.deviation < Math.max(1, toolDiameter / 2);
        if (status.state === 'Run' && onPath) liveProgress = Math.max(liveProgress, hit.index);
        const prevMax = useTrack.getState().maxDeviation;
        publish({
          mode: 'live',
          index: hit.index,
          t: hit.t,
          done: Math.max(0, liveProgress),
          position: null,
          live,
          deviation: hit.deviation,
          maxDeviation: Math.max(prevMax, hit.deviation ?? 0),
          lineIndex: analysis.segments[hit.index]!.lineIndex,
          speed: status.feed,
        });
        return;
      }
    }

    const state = analysis.timeline
      ? stateAtTime(analysis.timeline, analysis.segments, simTime)
      : null;
    publish({
      mode: 'sim',
      index: state?.segmentIndex ?? 0,
      t: state?.t ?? 0,
      done: state?.segmentIndex ?? 0,
      position: state?.position ?? null,
      live,
      deviation: null,
      lineIndex: state ? analysis.segments[state.segmentIndex]!.lineIndex : null,
      speed: state?.speed ?? null,
    });
  };

  const offJob = useJob.subscribe(update);
  const offMachine = useMachine.subscribe(update);
  update();
  return () => {
    offJob();
    offMachine();
    update = null;
  };
}
