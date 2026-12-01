import type { Segment, Vec4 } from '@lowrider/gcode-core';
import { drawToolMark, setWorld, worldToScreen, type Colors, type Viewport } from './draw';
import { traceSegment, type Projection } from './paths';

/**
 * The live layer: what moves with every status report – the machine's marker on the table, the frame the camera looks
 * at and how far the job has come – painted on a canvas of its own over the table picture. A report used to make React
 * render the table view and paint the whole scene again (grid, clamps, the drawing, the job's layer, every overlay); the
 * marker is a ring and a cross, the progress at most a chunk of the job's moves, so what a report costs now is those
 * and the rectangle they stood in. The table picture paints this layer once more at the end of each of its own frames,
 * because the view moves under it.
 */

/** How far the job has come: the part of it that is not in the table's cached layer (`cachedDoneCount`) */
export interface LiveProgress {
  segments: readonly Segment[];
  /** Segments before this index are done */
  done: number;
  /** Segments per chunk of the job's layer: the full chunks below `done` are the layer's, the rest is painted here */
  chunkSize: number;
  /** The move the machine is on, and how far along it: highlighted */
  current: { index: number; t: number } | null;
}

/** What the layer paints, as it is at the moment of painting */
export interface LiveScene {
  /** The machine's position in work coordinates as it was REPORTED (`useTrack().live`); null: no machine, no marker */
  at: Vec4 | null;
  /**
   * Where the marker is drawn: `at` itself, or – while the cross glides to the newest report (`lib/glide.ts`) – a point on
   * the way to it, never beyond it. Absent: at `at`. What is decided by the position (the colour of danger) reads `at`.
   */
  drawn?: Vec4 | null;
  /** Work position → the picture's coordinates (top view, side view, unwrapped) */
  project: Projection;
  toolDiameter: number;
  /** Top of the material: the marker is the colour of danger below it */
  surfaceZ: number;
  /** The corners of where the camera looks, work XY (top view); null where it is not shown */
  footprint: readonly [number, number][] | null;
  /** The job's progress from the last full chunk on, and the move it is on; null: no job */
  progress: LiveProgress | null;
}

/** A rectangle in CSS px */
export interface Box {
  x0: number;
  y0: number;
  x1: number;
  y1: number;
}

/** The colours the layer paints with */
export type LiveColors = Pick<Colors, 'live' | 'danger' | 'current' | 'done'>;

/** The strokes are up to 3 px (+ round joins and the aliasing at the edge): a few pixels more than the geometry */
const BLEED = 4;
/** The cross reaches this far beyond the middle, px (`drawToolMark`) */
const CROSS_PX = 6;
/** The ring is never smaller than this, px (`drawToolMark`) */
const MIN_RING_PX = 4;

const union = (a: Box | null, b: Box | null): Box | null =>
  !a || !b
    ? (a ?? b)
    : {
        x0: Math.min(a.x0, b.x0),
        y0: Math.min(a.y0, b.y0),
        x1: Math.max(a.x1, b.x1),
        y1: Math.max(a.y1, b.y1),
      };

/** The screen room the marker takes, CSS px, strokes included */
export function markerBox(
  vp: Viewport,
  live: Pick<LiveScene, 'at' | 'drawn' | 'project' | 'toolDiameter'>,
): Box | null {
  const place = live.drawn ?? live.at;
  if (!place) return null;
  const [u, v] = live.project(place);
  const [x, y] = worldToScreen(vp, u, v);
  const reach = Math.max((live.toolDiameter / 2) * vp.scale, MIN_RING_PX, CROSS_PX) + BLEED;
  return { x0: x - reach, y0: y - reach, x1: x + reach, y1: y + reach };
}

/** The screen room the camera's frame takes, CSS px, strokes included */
export function frameBox(vp: Viewport, footprint: LiveScene['footprint']): Box | null {
  if (!footprint || footprint.length < 2) return null;
  let box: Box | null = null;
  for (const [u, v] of footprint) {
    const [x, y] = worldToScreen(vp, u, v);
    box = union(box, { x0: x - BLEED, y0: y - BLEED, x1: x + BLEED, y1: y + BLEED });
  }
  return box;
}

/**
 * A path that remembers how far it reaches (in the picture's coordinates) while moves are traced into it – `traceSegment`
 * only ever calls `moveTo` and `lineTo`, so the room the progress takes is known without walking the points a second time.
 */
class Reach {
  readonly path = new Path2D();
  private minU = Infinity;
  private maxU = -Infinity;
  private minV = Infinity;
  private maxV = -Infinity;

  moveTo(u: number, v: number): void {
    this.grow(u, v);
    this.path.moveTo(u, v);
  }

  lineTo(u: number, v: number): void {
    this.grow(u, v);
    this.path.lineTo(u, v);
  }

  private grow(u: number, v: number): void {
    this.minU = Math.min(this.minU, u);
    this.maxU = Math.max(this.maxU, u);
    this.minV = Math.min(this.minV, v);
    this.maxV = Math.max(this.maxV, v);
  }

  /** The screen room it takes, strokes included; null while nothing was traced */
  box(vp: Viewport): Box | null {
    if (this.minU > this.maxU) return null;
    const [x0, y1] = worldToScreen(vp, this.minU, this.minV);
    const [x1, y0] = worldToScreen(vp, this.maxU, this.maxV);
    return { x0: x0 - BLEED, y0: y0 - BLEED, x1: x1 + BLEED, y1: y1 + BLEED };
  }
}

/** A move that is cut (not a rapid, not in machine coordinates): the only kind that counts as done */
const isCut = (s: Segment | undefined): s is Segment =>
  s !== undefined && s.motion !== 'rapid' && !s.machineCoordinates;

/**
 * How far the job has come, as the overlay of the table painted it: the moves done since the last full chunk (the layer holds
 * those below it) and the part of the current one in the colour of "done", then the current move in the colour of "now".
 * Returns the screen room it took.
 */
export function drawProgress(
  ctx: CanvasRenderingContext2D,
  vp: Viewport,
  project: Projection,
  p: LiveProgress,
  c: Pick<Colors, 'done' | 'current'>,
): Box | null {
  setWorld(ctx, vp);
  ctx.lineJoin = 'round';
  ctx.lineCap = 'round';
  const px = (n: number) => n / vp.scale;
  let box: Box | null = null;
  const partial = new Reach();
  for (let i = Math.floor(p.done / p.chunkSize) * p.chunkSize; i < p.done; i++) {
    const s = p.segments[i];
    if (isCut(s)) traceSegment(partial as unknown as Path2D, s, project);
  }
  const now = p.current ? p.segments[p.current.index] : undefined;
  if (p.current && p.current.index === p.done && isCut(now)) {
    traceSegment(partial as unknown as Path2D, now, project, p.current.t);
  }
  const doneBox = partial.box(vp);
  if (doneBox) {
    ctx.strokeStyle = c.done;
    ctx.lineWidth = px(2);
    ctx.stroke(partial.path);
    box = doneBox;
  }
  if (now && !now.machineCoordinates) {
    const move = new Reach();
    traceSegment(move as unknown as Path2D, now, project);
    ctx.strokeStyle = c.current;
    ctx.lineWidth = px(3);
    ctx.stroke(move.path);
    box = union(box, move.box(vp));
  }
  return box;
}

/**
 * Paints the live scene as the overlay of the table once did: the job's progress, the machine's marker, then the camera's
 * frame. Returns the screen room it took (null: nothing was painted) – the next paint clears exactly that.
 */
export function drawLive(
  ctx: CanvasRenderingContext2D,
  vp: Viewport,
  live: LiveScene,
  c: LiveColors,
): Box | null {
  let box: Box | null = live.progress
    ? drawProgress(ctx, vp, live.project, live.progress, c)
    : null;
  // Red as soon as the tool is in the material – by the REPORTED height, so a glide never delays the warning
  const place = live.drawn ?? live.at;
  if (live.at && place) {
    const inMaterial = live.at.z < live.surfaceZ - 1e-6;
    drawToolMark(
      ctx,
      vp,
      live.project,
      place,
      live.toolDiameter,
      inMaterial ? c.danger : c.live,
      false,
    );
    box = union(box, markerBox(vp, live));
  }
  const corners = live.footprint;
  if (corners && corners.length > 1) {
    setWorld(ctx, vp);
    ctx.lineJoin = 'round';
    ctx.lineCap = 'round';
    ctx.beginPath();
    corners.forEach(([u, v], i) => (i ? ctx.lineTo(u, v) : ctx.moveTo(u, v)));
    ctx.closePath();
    ctx.strokeStyle = c.current;
    ctx.lineWidth = 2 / vp.scale;
    ctx.stroke();
    box = union(box, frameBox(vp, corners));
  }
  return box;
}

/**
 * The canvas of the live layer: remembers the rectangle it painted, so the next paint clears that and nothing else –
 * the cost of a report does not grow with the size of the table picture.
 */
export class LiveLayer {
  private painted: Box | null = null;

  /** Clears what was painted last and paints `live` (null: nothing – the marker is gone). False: no 2D context */
  paint(canvas: HTMLCanvasElement, vp: Viewport, live: LiveScene | null, c: LiveColors): boolean {
    const ctx = canvas.getContext('2d');
    if (!ctx) return false;
    const width = Math.round(vp.width * vp.dpr);
    const height = Math.round(vp.height * vp.dpr);
    if (canvas.width !== width || canvas.height !== height) {
      // Resizing the canvas reallocates and clears it
      canvas.width = width;
      canvas.height = height;
    } else if (this.painted) {
      const b = this.painted;
      ctx.setTransform(1, 0, 0, 1, 0, 0);
      const x = Math.floor(b.x0 * vp.dpr) - 1;
      const y = Math.floor(b.y0 * vp.dpr) - 1;
      ctx.clearRect(x, y, Math.ceil(b.x1 * vp.dpr) + 1 - x, Math.ceil(b.y1 * vp.dpr) + 1 - y);
    }
    this.painted = live ? drawLive(ctx, vp, live, c) : null;
    return true;
  }
}
