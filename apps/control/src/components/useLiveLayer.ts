import type { Segment, Vec4 } from '@lowrider/gcode-core';
import { useCallback, useEffect, useRef } from 'react';
import { Glider, type GlideContext } from '../lib/glide';
import { reducedMotion } from '../lib/spring';
import { LiveLayer, type LiveColors, type LiveScene } from '../render/live';
import type { Viewport } from '../render/draw';
import type { Projection } from '../render/paths';
import { useJob } from '../store/job';
import { useMachine } from '../store/machine';
import { useTrack } from '../store/track';

/** What the table view knows of the marker besides where the machine is: set on every React render, read at painting */
export interface LiveBits {
  project: Projection;
  toolDiameter: number;
  surfaceZ: number;
  /** The corners of where the camera looks for a machine XY (work XY), or null where the frame is not shown */
  footprintAt: ((x: number, y: number) => readonly [number, number][]) | null;
  /** The moves of the job the table shows (the progress is painted from them) and how many make a chunk of its layer */
  segments: readonly Segment[];
  chunkSize: number;
}

/** The scene the layer paints now: the machine's place from the stores, the rest from the view */
export function liveSceneOf(bits: LiveBits): LiveScene {
  const mpos = useMachine.getState().status?.mpos;
  const track = useTrack.getState();
  // The job may have been replaced since the table last rendered (the store is ahead of React for a moment): its progress is
  // not painted on the moves of the one before – the table's own frame follows and paints it right
  const shown = bits.segments.length > 0 && useJob.getState().analysis?.segments === bits.segments;
  return {
    at: track.live,
    project: bits.project,
    toolDiameter: bits.toolDiameter,
    surfaceZ: bits.surfaceZ,
    footprint: bits.footprintAt && mpos ? bits.footprintAt(mpos[0] ?? 0, mpos[1] ?? 0) : null,
    progress: shown
      ? {
          segments: bits.segments,
          done: track.done,
          chunkSize: bits.chunkSize,
          current: { index: track.index, t: track.t },
        }
      : null,
  };
}

export interface LiveEnv {
  viewport: () => Viewport | null;
  colors: () => LiveColors | null;
  bits: () => LiveBits | null;
  /** A frame of the table picture is waiting: it paints this layer at its end, so this one need not */
  mainPending: () => boolean;
  /** The view follows the machine: it is centred on the reported position, so the cross is drawn there, not on the way to it */
  follow?: () => boolean;
  /** The operator asked for less motion: no glide (default: `prefers-reduced-motion`) */
  reduce?: () => boolean;
  /** The clock of the glide, ms (default `performance.now`) – one that never goes back */
  now?: () => number;
}

/** The position as the tests read it from the canvas: work X, Y, Z in mm */
const placeText = (p: Vec4): string => `${p.x.toFixed(3)},${p.y.toFixed(3)},${p.z.toFixed(3)}`;

/**
 * The live layer of the table picture (`render/live.ts`): a canvas over it that follows the machine and the job. A status
 * report that moves the machine or the job's progress – the track's `live` is a new object only then, and `done`, `index`
 * and `t` are numbers – asks for one frame; a burst of reports asks for the same one, and what is painted is the newest
 * state. The table picture's own frames call `paint` at their end. Nothing here triggers a React render.
 *
 * **The glide** (`lib/glide.ts`, display only): while the machine moves, the cross is not drawn where the newest report says
 * but on the straight way to it, one report interval behind and never beyond it. That takes a frame at every animation
 * frame, so the layer has ONE loop of its own – asked for by a report that starts a glide, kept up by each paint that leaves
 * the cross short of its report, ended by the paint that draws it there – and a layer that is not gliding asks for nothing.
 * The loop paints this layer only, never the table picture. The stores are only read: the report, the track and the DRO keep
 * the reported position; the canvas carries both (`data-reported`, `data-drawn`) for the tests.
 */
export function useLiveLayer(env: LiveEnv) {
  const canvas = useRef<HTMLCanvasElement | null>(null);
  const layer = useRef(new LiveLayer());
  const glider = useRef(new Glider());
  const frame = useRef<number | null>(null);
  const attrs = useRef({ reported: '', drawn: '' });
  const envRef = useRef(env);
  envRef.current = env;

  const clock = () => (envRef.current.now ?? performance.now.bind(performance))();
  const following = () => envRef.current.follow?.() ?? false;
  const contextOf = (now: number): GlideContext => ({
    state: useMachine.getState().status?.state,
    now,
    reduce: (envRef.current.reduce ?? reducedMotion)(),
    follow: following(),
  });

  /** The cross is on its way to the newest report: it has to be painted again at the next frame */
  const gliding = () => !following() && glider.current.moving(clock());

  const tick = useRef<() => void>(() => undefined);

  /** Asks for the next frame of the glide, if there is one to come – the one frame that is ever waiting */
  const arm = useCallback(() => {
    if (frame.current === null && gliding()) frame.current = requestAnimationFrame(tick.current);
  }, []);

  /** Paints now – for the end of a frame of the table picture, which has just moved or cleared everything under it */
  const paint = useCallback(() => {
    const el = canvas.current;
    const { viewport, colors, bits } = envRef.current;
    const vp = viewport();
    const c = colors();
    const b = bits();
    if (!el || !vp || vp.width === 0 || !c || !b) return;
    const scene = liveSceneOf(b);
    const reported = scene.at;
    // Where the cross is drawn: on the way to the newest report – and only if that is the report the glide goes to
    const drawn =
      reported && !following() && glider.current.target === reported
        ? (glider.current.draw(clock()) ?? reported)
        : reported;
    if (drawn && reported && drawn !== reported) {
      scene.drawn = drawn;
      // the camera's frame goes with the cross: the same shift, so the two never part
      if (scene.footprint) {
        const dx = drawn.x - reported.x;
        const dy = drawn.y - reported.y;
        scene.footprint = scene.footprint.map(([u, v]) => [u + dx, v + dy] as [number, number]);
      }
    }
    layer.current.paint(el, vp, scene, c);
    // What the tests read: the report and the place the cross is drawn at, written together after the paint
    const now = {
      reported: reported ? placeText(reported) : '',
      drawn: drawn ? placeText(drawn) : '',
    };
    for (const key of ['reported', 'drawn'] as const) {
      if (attrs.current[key] === now[key]) continue;
      attrs.current[key] = now[key];
      if (now[key]) el.dataset[key] = now[key];
      else delete el.dataset[key];
    }
    arm();
  }, [arm]);

  tick.current = () => {
    frame.current = null;
    // The table picture is about to paint, and paints this layer after itself (and asks for the next frame then)
    if (envRef.current.mainPending()) arm();
    else paint();
  };

  const schedule = useCallback(() => {
    if (frame.current !== null) return;
    // The table picture is about to paint, and paints this layer after itself – unless a glide needs the next frame
    if (envRef.current.mainPending() && !gliding()) return;
    frame.current = requestAnimationFrame(tick.current);
  }, []);

  useEffect(() => {
    // a layer that comes while the machine is there draws it where it is
    glider.current.retarget(useTrack.getState().live, contextOf(clock()));
    return useTrack.subscribe((s, prev) => {
      if (s.live !== prev.live) glider.current.retarget(s.live, contextOf(clock()));
      if (s.live !== prev.live || s.done !== prev.done || s.index !== prev.index || s.t !== prev.t)
        schedule();
    });
  }, [schedule]);

  useEffect(
    () => () => {
      if (frame.current !== null) cancelAnimationFrame(frame.current);
      frame.current = null;
    },
    [],
  );

  return { canvas, paint };
}
