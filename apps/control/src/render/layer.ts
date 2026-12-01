import type { Viewport } from './draw';

/** How far a cached layer may be shifted or scaled before it is redrawn. */
const MAX_SHIFT = 1 / 3;
const MIN_SCALE = 0.25;
const MAX_SCALE = 4;

/**
 * The frames of a zoom that are further apart than this, as the middle of the last `SLOW_WINDOW`, are slow (ms): the layers
 * then stop smoothing what they scale, for the rest of that zoom. A 60 Hz frame is 16.7 ms; a canvas drawn in software that
 * smooths three layers makes every other frame take two (the middle is then 25). A frame – or two in six – that took long
 * among the 60 Hz ones (a garbage collection) moves the middle not at all.
 */
export const SLOW_FRAME_MS = 22;
/** The last this many frames of a zoom are looked at – and judged once there are as many */
export const SLOW_WINDOW = 6;
/** A zoom is over this long after the last scaled copy, ms (a wheel's notches are further apart than a frame, not than this) */
export const ZOOM_PAUSE_MS = 200;

/**
 * How fast the frames of a zoom come, whatever makes them: while pictures are being scaled, a callback of the browser's own
 * frames is looked at – the time between two of them is the time a frame took (or a frame, where it takes less). The time
 * between the scaled copies themselves would be the rate of the wheel's notches or the fingers' events. One for the page.
 */
class ZoomFrames {
  /** The times between the last frames of this zoom, ms */
  private gaps: number[] = [];
  /** Frames seen in this zoom */
  frames = 0;
  /** Judged slow, for the rest of this zoom */
  slow = false;
  private last = 0;
  private until = 0;
  private running = false;

  /** The middle one of the times between the last frames of this zoom, ms; 0 before the first two – one slow frame does not move it */
  get gap(): number {
    if (this.gaps.length === 0) return 0;
    const sorted = [...this.gaps].sort((a, b) => a - b);
    const middle = sorted.length >> 1;
    return sorted.length % 2 ? sorted[middle]! : (sorted[middle - 1]! + sorted[middle]!) / 2;
  }

  /** A scaled copy is being made at `now`: watch the frames until a zoom's pause after the last one */
  touch(now: number): void {
    this.until = now + ZOOM_PAUSE_MS;
    if (this.running) return;
    this.running = true;
    this.begin();
    requestAnimationFrame(this.tick);
  }

  /** Forgets everything, and stops watching (for the tests, which share the page's one) */
  reset(): void {
    this.begin();
    this.until = 0;
    this.running = false;
  }

  private begin(): void {
    this.gaps = [];
    this.frames = 0;
    this.slow = false;
    this.last = 0;
  }

  private tick = (time: number) => {
    if (this.last > 0) {
      this.gaps.push(time - this.last);
      if (this.gaps.length > SLOW_WINDOW) this.gaps.shift();
      this.frames++;
      if (this.gaps.length === SLOW_WINDOW && this.gap > SLOW_FRAME_MS) this.slow = true;
    }
    this.last = time;
    if (performance.now() < this.until) requestAnimationFrame(this.tick);
    else this.running = false;
  };
}

/** The page's frames while it zooms (exported for the tests) */
export const zoomFrames = new ZoomFrames();

/** The largest bitmap a layer is made for (device pixels): a layer gets the margin that fits – Safari's canvas limit is 16.7 M */
export const MAX_LAYER_PIXELS = 14_000_000;
/** Less margin than this (a share of the view) is not worth a bitmap of its own: none */
export const MIN_MARGIN = 0.05;

export interface LayerOptions {
  /**
   * Room around the view that the bitmap covers too, as a share of the view's width and height on each side. A layer with a
   * margin is moved over the view without showing an empty strip until the view has gone further than the margin – and a
   * view that was only moved stays as it is when it rests, no redraw. Without one (the default) the strip shows from the
   * first step, the layer is redrawn once the shift is a third of the view and again when the view rests.
   */
  margin?: number;
  /** The range of zoom a bitmap is scaled over before it is redrawn */
  scale?: readonly [number, number];
  /**
   * The bitmap is never shown with an empty strip: a view that leaves it is drawn again at once (for a layer that is cheap to
   * draw, where a strip is worse than a frame that takes a little longer)
   */
  strict?: boolean;
}

/** What is added to a layer that is already drawn without drawing it all again: the done chunks of a job */
export interface Appended {
  /** How many pieces there are now; fewer than before means the layer must be drawn anew */
  count: number;
  /** Draws pieces `from` to `to` (exclusive) onto the bitmap, in the bitmap's own viewport */
  draw: (layer: CanvasRenderingContext2D, vp: Viewport, from: number, to: number) => void;
}

/**
 * Bitmap cache for a layer of the table picture. While the operator pans or zooms the cached
 * image is only moved and scaled (cheap); it is redrawn sharp when the view rests (unless it was only
 * moved and the bitmap has the room), when its content changes or when it would leave too much empty space.
 */
export class LayerCache {
  private canvas: HTMLCanvasElement | null = null;
  /** The view the bitmap was drawn for, and the viewport of the bitmap itself (the view with its margin) */
  private view: Viewport | null = null;
  private vp: Viewport | null = null;
  private key = '';
  /** How many appended pieces the bitmap holds */
  private appended = 0;
  private readonly margin: number;
  private readonly minScale: number;
  private readonly maxScale: number;
  private readonly strict: boolean;

  constructor(options: LayerOptions = {}) {
    this.margin = options.margin ?? 0;
    [this.minScale, this.maxScale] = options.scale ?? [MIN_SCALE, MAX_SCALE];
    this.strict = options.strict ?? false;
  }

  /** Forget the bitmap, e.g. when colours change. */
  invalidate(): void {
    this.key = '';
  }

  /** Gives the bitmap's memory back (a layer that is not used any more: a canvas keeps what it was given until it is freed) */
  release(): void {
    if (this.canvas) {
      this.canvas.width = 0;
      this.canvas.height = 0;
    }
    this.canvas = null;
    this.view = this.vp = null;
    this.key = '';
    this.appended = 0;
  }

  /** How many times the layer was drawn from the start (not shifted, not added to): for the tests and the measuring */
  renders = 0;
  /**
   * Draws the bitmap scaled. A scaled picture is smoothed – on a graphics card that costs nothing, but a canvas drawn in
   * software spends 10 ms on 2560 × 1602 (2 ms without, measured), and three layers at 60 Hz are more than a frame. The call
   * itself returns at once (the drawing is deferred), so the signal is how fast the page's frames come while it zooms
   * (`ZoomFrames`): when they average more than `SLOW_FRAME_MS` the layers go on without smoothing until that zoom is over –
   * a picture is only scaled while the view is zooming and drawn sharp when it rests. Judged again at the next zoom.
   */
  private drawScaled(ctx: CanvasRenderingContext2D, x: number, y: number, w: number, h: number) {
    zoomFrames.touch(performance.now());
    const cheap = zoomFrames.slow;
    if (cheap) ctx.imageSmoothingEnabled = false;
    ctx.drawImage(this.canvas!, x, y, w, h);
    if (cheap) ctx.imageSmoothingEnabled = true;
  }

  /**
   * Draws the layer for `vp` onto `ctx`. `allowStale` permits reusing a
   * bitmap rendered for another viewport. Returns true if it re-rendered.
   * `render` gets the viewport of the bitmap – the view, with the margin around it. `margin` overrides the layer's own for
   * this call (a bitmap of another size is drawn anew), `appended` is what a job adds piece by piece.
   */
  paint(
    ctx: CanvasRenderingContext2D,
    vp: Viewport,
    key: string,
    allowStale: boolean,
    render: (layer: CanvasRenderingContext2D, vp: Viewport) => void,
    more: { margin?: number; appended?: Appended } = {},
  ): boolean {
    const viewW = Math.round(vp.width * vp.dpr);
    const viewH = Math.round(vp.height * vp.dpr);
    // A stage without room (a window being resized, a sheet lying over it): nothing to draw.
    if (viewW === 0 || viewH === 0) return false;
    // A bitmap larger than a canvas may be gets as much margin as fits (none, below `MIN_MARGIN`): it is the view with the
    // margin on each side, so it grows with the square of one plus twice the share
    let share = more.margin ?? this.margin;
    if (share > 0 && viewW * viewH * (1 + 2 * share) ** 2 > MAX_LAYER_PIXELS) {
      const fits = (Math.sqrt(MAX_LAYER_PIXELS / (viewW * viewH)) - 1) / 2;
      share = fits >= MIN_MARGIN ? fits : 0;
    }
    // In whole device pixels, so the bitmap lands on whole pixels where the view rests (no resampling)
    const marginX = Math.round(viewW * share);
    const marginY = Math.round(viewH * share);
    const width = viewW + 2 * marginX;
    const height = viewH + 2 * marginY;
    const own: Viewport = {
      ...vp,
      width: width / vp.dpr,
      height: height / vp.dpr,
      originX: vp.originX + marginX / vp.dpr,
      originY: vp.originY + marginY / vp.dpr,
    };
    const appended = more.appended;
    let reuse =
      this.canvas !== null &&
      this.vp !== null &&
      this.view !== null &&
      key === this.key &&
      this.canvas.width === width &&
      this.canvas.height === height &&
      // fewer pieces than the bitmap holds: the job was started over
      (appended?.count ?? 0) >= this.appended;
    if (reuse && !sameView(vp, this.view!)) {
      const k = vp.scale / this.view!.scale;
      // Where the bitmap's own corner lies on the screen now, CSS px: the view lies in it, or an edge of the view is bare
      const dx = vp.originX - this.vp!.originX * k;
      const dy = vp.originY - this.vp!.originY * k;
      const covered =
        marginX > 0 &&
        dx <= 0.5 &&
        dy <= 0.5 &&
        dx + this.vp!.width * k >= vp.width - 0.5 &&
        dy + this.vp!.height * k >= vp.height - 0.5;
      // How far the view has moved, as a share of it
      const shiftX = vp.originX - this.view!.originX * k;
      const shiftY = vp.originY - this.view!.originY * k;
      const inRange = k >= this.minScale && k <= this.maxScale;
      reuse =
        inRange &&
        (covered
          ? // moved only, and the bitmap has the room: what was drawn is what is shown, also when the view rests
            allowStale || k === 1
          : allowStale &&
            // (a strict layer that got no margin – the view is too big for one – is a layer like the job's)
            !(this.strict && marginX > 0) &&
            Math.abs(shiftX) < vp.width * MAX_SHIFT &&
            Math.abs(shiftY) < vp.height * MAX_SHIFT);
    }
    const rendered = !reuse;
    if (rendered) {
      this.canvas ??= document.createElement('canvas');
      // Assigning the size reallocates the bitmap: only when it is another size
      if (this.canvas.width !== width) this.canvas.width = width;
      if (this.canvas.height !== height) this.canvas.height = height;
      const layer = this.canvas.getContext('2d')!;
      layer.setTransform(1, 0, 0, 1, 0, 0);
      layer.clearRect(0, 0, width, height);
      // Whatever the last render left set (dash, alpha, transform) is not the next one's: it starts from the defaults
      layer.save();
      render(layer, own);
      layer.restore();
      if (appended && appended.count > 0) {
        layer.save();
        appended.draw(layer, own, 0, appended.count);
        layer.restore();
      }
      this.view = vp;
      this.vp = own;
      this.key = key;
      this.appended = appended?.count ?? 0;
      this.renders++;
    } else if (appended && appended.count > this.appended) {
      // Only the new pieces, on the bitmap as it is – in its own viewport, whatever the view is now
      const layer = this.canvas!.getContext('2d')!;
      layer.save();
      appended.draw(layer, this.vp!, this.appended, appended.count);
      layer.restore();
      this.appended = appended.count;
    }
    const k = vp.scale / this.view!.scale;
    let x = vp.dpr * (vp.originX - this.vp!.originX * k);
    let y = vp.dpr * (vp.originY - this.vp!.originY * k);
    // Moved without a change of scale, the bitmap goes to whole device pixels: a copy costs a sixth of what a picture
    // laid across the pixels does (2 ms against 12 on 2560 × 1602, measured), and half a pixel is not seen on a moving
    // picture. A layer without a margin is drawn again on the exact place where the view rests; one with a margin stays as it
    // is (what was drawn is what is shown: up to half a device pixel from where a straight drawing puts a line)
    if (k === 1) {
      x = Math.round(x);
      y = Math.round(y);
    }
    ctx.setTransform(1, 0, 0, 1, 0, 0);
    if (k === 1) {
      ctx.drawImage(this.canvas!, x, y, width, height);
    } else {
      this.drawScaled(ctx, x, y, width * k, height * k);
    }
    return rendered;
  }
}

function sameView(a: Viewport, b: Viewport): boolean {
  return a.scale === b.scale && a.originX === b.originX && a.originY === b.originY;
}
