import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { useShallow } from 'zustand/react/shallow';
import { t } from '../i18n';
import { zoneHandles } from '../lib/clamps';
import { flipFor, nearestOnContour, pointInPolygon, type Bounds } from '@lowrider/cam';
import {
  frameAngle,
  frameCorners as selectionCorners,
  frameSize,
  handleAt,
  handleCursor,
  HANDLE_PX,
  insideFrame,
  selectionFrame,
} from '../lib/camEdit';
import { holeCentre, isSelected, itemsBounds, type CamItem } from '../lib/camItems';
import { frameGrab, pressCursor, pressTakes, selectedHit, type PressFacts } from '../lib/camPress';
import { MEASURE_SNAP_PX, measureFeatures, measurement, snapMeasure } from '../lib/camMeasure';
import { SNAP_PX, type SnapGuide } from '../lib/camSnap';
import { placeNear, tabNear } from '../lib/camTabs';
import { provideTableBox } from '../lib/tableBox';
import { provideViewControl } from '../lib/viewControl';
import { inView, type Clear } from '../lib/viewFit';
import { planZero, zeroFactsOf, ZeroMarkPlanner, type ZeroFacts } from '../lib/zeroMark';
import { formatNumber, formatSigned } from '../lib/format';
import {
  LEGEND_ROOM,
  legendResultOf,
  legendRoomFor,
  NO_RESULT,
  type LegendResult,
} from '../lib/legend';
import { jigsWithTag, tagCorners, tagLabel } from '../lib/jigs';
import { CHUNK_MM, frameCorners } from '../lib/photomap';
import {
  additive,
  clampTransform,
  DOUBLE_TAP_MS,
  DOUBLE_TAP_SLOP,
  sameView,
  zoomAround,
  type Limits,
  type Modifiers,
  type Point,
  type Transform,
} from '../lib/gesture';
import {
  cachedDoneCount,
  drawBackground,
  drawDoneChunks,
  drawJobBase,
  drawJobLayer,
  drawOverlay,
  drawPhotos,
  drawTable,
  drawZeroChip,
  fitViewport,
  gridStep,
  readColors,
  screenToWorld,
  type Colors,
  type BlankMark,
  type GapMark,
  type Ghosts,
  ghostsInside,
  ghostsSeen,
  type MeasureMark,
  type TagMark,
  type Scene,
  type Viewport,
  viewable,
} from '../render/draw';
import { LayerCache } from '../render/layer';
import { barsOf, outlineOf, shapesOf, StaticShapes } from '../render/shapes';
import { hitsOutline } from '../render/hits';
import { buildPaths, CHUNK_SIZE, projection, type Extent, type JobPaths } from '../render/paths';
import { useCam, type DragHints } from '../store/cam';
import { useCamArray } from '../store/camArray';
import { useCamCutters } from '../store/camTools';
import { drawnTabMarks } from '../lib/camTools';
import { RESULT_SLICE_MS, resultCache } from '../lib/camResult';
import { colorOf, colorsInUse, tabDefaultsOf } from '../lib/camGroups';
import { useClampHits, useWorkFixtures } from '../store/clamps';
import { cameraElement, pictureSize, useCamera } from '../store/camera';
import { useJigs } from '../store/jigs';
import { surfaceZ, useJob } from '../store/job';
import { useMachine } from '../store/machine';
import { cameraCalibrated, mapChunks, usePhotoMap } from '../store/photomap';
import { useSeries, useSeriesLoaded, useSeriesPlan } from '../store/series';
import { useStageTools } from '../store/tools';
import { useTrack } from '../store/track';
import { useJobUnderWay } from '../store/underway';
import { useUi } from '../store/ui';
import { useWorkshop } from '../store/workshop';
import { mm } from './camParts';
import { provideLoupe } from './Loupe';
import { StageLegend } from './StageLegend';
import { activeTool, grabStage, tapStage } from './StageTools';
import { usePanZoom, type StageViewHost } from './usePanZoom';
import { useArrayPreview, type PreviewCause } from './useArrayPreview';
import { useLegendEntries } from './useLegendEntries';
import { useLiveLayer, type LiveBits } from './useLiveLayer';
import { useSectionsOverlay } from './useSectionsOverlay';

/** The sharp redraw follows this long after the last pan/zoom step. */
const SETTLE_MS = 150;

/**
 * The bitmaps of the drawing (the parts that are not selected, their tabs) cover a quarter of the view on every side beyond
 * it, so a pan shows no empty strip until it has gone that far, and are scaled over a factor of two either way.
 */
const DRAWING_LAYER = { margin: 0.25, scale: [0.5, 2], strict: true } as const;

/** The plan of the result's lines is made from the selection only while a finger holds it: otherwise from this */
const NOBODY: ReadonlySet<number> = new Set();

/**
 * A job of this many chunks of moves (256 each – about 5 000 moves) has its layer made with room around the view too: drawing it
 * again takes 100 ms and more from there on (79 000 moves: 130 ms measured), a bigger bitmap costs memory and nothing else.
 */
const HEAVY_JOB_CHUNKS = 20;
const JOB_LAYER_MARGIN = 0.25;

const pathsIds = new WeakMap<JobPaths, number>();
let nextPathsId = 1;
function pathsId(paths: JobPaths): number {
  let id = pathsIds.get(paths);
  if (id === undefined) {
    id = nextPathsId++;
    pathsIds.set(paths, id);
  }
  return id;
}

/** Room the live inset takes in the top right corner (CSS px, with its gap) */
const INSET = { width: 156, height: 124 };

/**
 * What a frame that is drawn shows of the parts it would take (`showMarquee`): their outline is painted live up to this many
 * points of it (about 150 slots of 52 points: 5–8 ms of paint at 2.25 device pixels per pixel, software raster), and
 * once the frame has rested this long beyond that.
 */
const HITS_LIVE_POINTS = 8000;
const HITS_REST_MS = 80;

/** The parts a frame would take: the groups, their parts, whether the outline is cheap enough to follow the finger */
interface Hits {
  key: string | null;
  /** The list of parts `items` and `path` were made from: a drawing that changes under a held frame makes them anew */
  source: readonly CamItem[] | null;
  path: Path2D | null;
  label: string | null;
  items: readonly CamItem[];
  heavy: boolean;
}

/** A finger takes hold of a point or a clamp within this distance, CSS px (a 48 px target) */
export const GRAB_PX = 24;

/** A double tap on the fitted view zooms in by this much on the spot */
const DOUBLE_TAP_ZOOM = 2.5;
/** Closest zoom, px per mm */
const MAX_SCALE = 400;

const toTransform = (vp: Viewport): Transform => ({
  scale: vp.scale,
  x: vp.originX,
  y: vp.originY,
});

function union(a: Extent | null, b: Extent | null): Extent | null {
  if (!a || !b) return a ?? b;
  return {
    minU: Math.min(a.minU, b.minU),
    maxU: Math.max(a.maxU, b.maxU),
    minV: Math.min(a.minV, b.minV),
    maxV: Math.max(a.maxV, b.maxV),
  };
}

/**
 * The table from above: the photo map (once the camera has laid pictures
 * down) with grid, machine travel, stock, clamps, the job's toolpath, the
 * tool and where the camera looks – all in work coordinates. One finger
 * pans, two pinch, a double tap fits (`lib/gesture.ts`) – all of it moves
 * only the view; a tap gives the active stage tool a machine point, and a
 * finger that comes down on a tapped point or a clamp moves that instead of
 * the view. Seen from the side or unwrapped it shows the toolpath alone.
 */
export function TableView({ follow, onPan }: { follow: boolean; onPan: () => void }) {
  const canvasRef = useRef<HTMLCanvasElement>(null);
  // Also kept in state: the gesture layer connects to the element when it appears.
  const [canvasEl, setCanvasEl] = useState<HTMLCanvasElement | null>(null);
  const setCanvas = useCallback((el: HTMLCanvasElement | null) => {
    canvasRef.current = el;
    setCanvasEl(el);
  }, []);
  const containerRef = useRef<HTMLDivElement>(null);
  const [size, setSize] = useState({ width: 0, height: 0, dpr: 1 });
  const viewportRef = useRef<Viewport | null>(null);

  const analysis = useJob((s) => s.analysis);
  const view = useJob((s) => s.projection);
  const rotaryDiameter = useJob((s) => s.rotaryDiameter);
  const toolDiameter = useJob((s) => s.toolDiameter);
  const fitRequest = useJob((s) => s.fitRequest);
  const showRapids = useJob((s) => s.showRapids);
  const profile = useJob((s) => s.profile);
  // What the scene draws of the track – not the machine's marker and not how far the job has come since the last full chunk:
  // those have a layer of their own (`useLiveLayer`) that a status report paints without this view rendering. `done` is
  // what the cached layer of the job holds (a whole number of chunks), so a report that moves the progress inside a chunk
  // renders nothing here. A position is the same object while it stands still (`store/track.ts`).
  const track = useTrack(
    useShallow((s) => ({
      done: Math.floor(s.done / CHUNK_SIZE) * CHUNK_SIZE,
      position: s.position,
    })),
  );
  // By its numbers: the simulator brings a new array with every report
  const wco = useMachine(useShallow((s) => s.status?.wco));
  // What the zero mark says (`lib/zeroMark.ts`) – primitives, so a change of system, a homing or a first report paints the
  // picture and a report that moves nothing renders nothing. The system's name only while a status exists: the app keeps the
  // last `$G` it read after a disconnect, and that may be stale
  const connected = useMachine((s) => s.status != null);
  const wcs = useMachine((s) => (s.status ? (s.parserState?.wcs ?? null) : null));
  const homed = useMachine((s) => s.homed);
  const top = view === 'top';
  const surface = surfaceZ(analysis, rotaryDiameter);

  // What lies on the table, in machine or work coordinates.
  const tiles = usePhotoMap((s) => s.tiles);
  usePhotoMap((s) => s.version);
  const photoExtent = usePhotoMap((s) => s.extent);
  const cameraOn = useCamera((s) => s.source !== null && s.size !== null);
  const calibration = useWorkshop((s) => s.settings.camera);
  const stock = useWorkshop((s) => s.setup.stock);
  const fixtures = useWorkFixtures();
  const clampHits = useClampHits();
  const points = useStageTools((s) => s.points);
  const toolId = useStageTools((s) => s.active);
  const zone = useStageTools((s) => s.zone);
  const drawingOpen = useUi((s) => s.place === 'cam');
  const project = useCam((s) => s.project);
  const selected = useCam((s) => s.selected);
  // The holding tabs are drawn with the drawing's defaults and follow them; putting them by hand is a mode
  const tabDefaults = useCam((s) => s.settings.tabs);
  // … with the colour of each part: its colour may set the count, width and height of its tabs
  const groupColors = useCam((s) => s.project?.colors);
  // … and the places of tabs kept off the corners are the cutter's – each part's own (`lib/camTools.ts`, the plan the
  // program is made from): the picture follows a choice of cutter and the diameter of it in the tool list
  const cutters = useCamCutters();
  const placing = useCam((s) => s.placing);
  // "Messen": a mode of the screen; its two points are places on the table
  const measuring = useCam((s) => s.measure);
  const measured = useCam((s) => s.measured);
  // The series flow takes the place of the cards of the drawing – and so of the switches of its modes
  const seriesOpen = useSeries((s) => s.open);
  /** What a finger is doing to the selected part of the drawing right now */
  const [held, setHeld] = useState<'size' | 'turn' | 'move' | null>(null);

  const paths = useMemo(
    () => buildPaths(analysis?.segments ?? [], projection(view, rotaryDiameter), surface),
    [analysis, view, rotaryDiameter, surface],
  );

  // Machine travel in work coordinates; only known with a WCO from the controller.
  const workspace = useMemo<Extent | null>(() => {
    if (!wco || view === 'unwrapped') return null;
    const { x, y, z } = profile.travel;
    const [ox = 0, oy = 0, oz = 0] = wco;
    const v = view === 'top' ? { r: y, o: oy } : { r: z, o: oz };
    return { minU: x.min - ox, maxU: x.max - ox, minV: v.r.min - v.o, maxV: v.r.max - v.o };
  }, [wco, view, profile]);

  // The zero mark: what it says is decided by `zeroFactsOf` (`lib/zeroMark.ts`, pure and table-tested): the label by what is
  // known, the machine's own zero where the machine is homed and the work zero has been moved off it, none for the rotary view
  const zeroFacts = useMemo<ZeroFacts | null>(
    () => zeroFactsOf({ view, connected, wcs, homed, wco }),
    [view, connected, wcs, homed, wco],
  );
  const zeroRef = useRef<ZeroFacts | null>(null);
  zeroRef.current = zeroFacts;
  const zeroPlanner = useRef(new ZeroMarkPlanner());
  // …and what the page's data attribute says now: written when the plan or the facts are new, not with every frame
  const zeroTold = useRef<{ plan: unknown; facts: unknown }>({ plan: undefined, facts: undefined });

  // What of the drawing is the same while a selection moves: kept between the renders below (`render/shapes.ts`)
  const staticShapes = useRef(new StaticShapes());
  // The line of the result (the part as the cutter leaves it, `lib/camResult.ts`): what is worked out stays with the contour it
  // was worked out for – in the page's own cache (`resultCache`), so it survives this view being mounted anew. Nothing is
  // worked out while a finger holds the selection (only then is the selection part of what the plan is made from); after an
  // edit that gives many parts a new result, or one of a large part, the rest is made in slices between the frames
  // (`resultTick` brings the picture once they are all done)
  const [resultTick, setResultTick] = useState(0);
  const holding = held !== null;
  const resultPlan = useMemo(() => {
    if (!drawingOpen || !project || !top) return null;
    return resultCache.plan({
      items: project.items,
      plan: cutters,
      twoSided: project.twoSided,
      selected: holding
        ? new Set(project.items.filter((i) => isSelected(i, selected)).map((i) => i.id))
        : NOBODY,
      held: holding,
    });
    // eslint-disable-next-line react-hooks/exhaustive-deps -- `resultTick`: the slices made since are found again; `selected`: only while held
  }, [drawingOpen, project, top, cutters, holding ? selected : null, holding, resultTick]);
  const resultsPending = resultPlan ? resultPlan.pending() : 0;
  useEffect(() => {
    if (!resultPlan || resultPlan.pending() === 0) return;
    let timer: ReturnType<typeof setTimeout>;
    const slice = () => {
      if (resultPlan.fill(RESULT_SLICE_MS) > 0) timer = setTimeout(slice, 0);
      else setResultTick((n) => n + 1);
    };
    timer = setTimeout(slice, 0);
    return () => clearTimeout(timer);
  }, [resultPlan]);
  // The drawing being edited, whatever program lies on the table: it is drawn over the picture and
  // taken by the finger as long as the drawing workspace shows – also while another program runs.
  const drawing = useMemo(() => {
    if (!drawingOpen || !project || !top) return null;
    const chosen = project.items.filter((i) => isSelected(i, selected));
    const box = itemsBounds(chosen);
    const frame = selectionFrame(chosen);
    // What the finger is changing, in numbers beside the part.
    let label: string | null = null;
    if (frame && box && held === 'size') {
      const { w, h } = frameSize(frame);
      label = t('cam.live.size', { w: mm(w), h: mm(h) });
    } else if (frame && held === 'turn') {
      label = t('cam.live.angle', { a: mm(frameAngle(frame)) });
    } else if (box && held === 'move') {
      label = t('cam.live.place', { x: mm(box.minX), y: mm(box.minY) });
    }
    // The holding tabs of every thing that has them – the places the toolpath is cut with
    const marks = drawnTabMarks(
      project.items,
      (i) => tabDefaultsOf(i, groupColors, tabDefaults),
      cutters,
    );
    const chosenIds = new Set(chosen.map((i) => i.id));
    const byItem = new Map<number, typeof marks>();
    for (const m of marks) byItem.set(m.item, [...(byItem.get(m.item) ?? []), m]);
    const fourth = (n: number) => Math.round(n * 1e4) / 1e4;
    const tabsData =
      marks.length > 0
        ? JSON.stringify(
            [...byItem].map(([item, ms]) => ({
              item,
              selected: chosenIds.has(item),
              sites: ms.map((m) => ({
                c: m.c,
                u: fourth(m.u),
                x: fourth(m.x),
                y: fourth(m.y),
                w: m.w,
                index: m.index,
              })),
            })),
          )
        : undefined;
    // Putting tabs by hand: the thing must still be the selected one
    const placingNow = placing !== null && chosenIds.has(placing);
    // Measuring (only where its switch can be seen): the two points and what lies between them
    const measureNow = measuring && !seriesOpen && project.items.length > 0;
    let measureMark: MeasureMark | null = null;
    let measureData: string | undefined;
    if (measureNow && measured.a) {
      const { a, b } = measured;
      const result = b ? measurement(a, b) : null;
      measureMark = {
        a,
        b,
        names: [t('cam.measure.pointA'), t('cam.measure.pointB')],
        label: result ? t('cam.measure.live', { d: formatNumber(result.distance, 2) }) : '',
        detail: result
          ? t('cam.measure.liveDetail', {
              dx: formatSigned(result.dx, 2, true),
              dy: formatSigned(result.dy, 2, true),
              a: formatSigned(result.angle, 1),
            })
          : '',
      };
      const r4 = (n: number) => Math.round(n * 1e4) / 1e4;
      measureData = JSON.stringify({
        a: { x: r4(a.x), y: r4(a.y) },
        b: b ? { x: r4(b.x), y: r4(b.y) } : null,
        ...(result
          ? {
              distance: r4(result.distance),
              dx: r4(result.dx),
              dy: r4(result.dy),
              angle: r4(result.angle),
            }
          : {}),
      });
    }
    const all = itemsBounds(project.items);
    const holes = project.items.filter((i) => i.registration !== undefined);
    // The flip line of a two-sided part: through the middle between its registration holes.
    let flipLine: [number, number, number, number] | null = null;
    if (project.twoSided && holes.length === 2 && all) {
      const { axis, at } = flipFor(project.twoSided.axis, {
        a: holeCentre(holes[0]!),
        b: holeCentre(holes[1]!),
      });
      flipLine =
        axis === 'x'
          ? [at, all.minY - 12, at, all.maxY + 12]
          : [all.minX - 12, at, all.maxX + 12, at];
    }
    // Hidden parts are drawn apart, faint and dashed (they are not cut); for the tests: where each one lies
    const hiddenItems = project.items.filter((i) => i.hidden === true);
    const hiddenBoxes = hiddenItems
      .map((i) => itemsBounds([i]))
      .map((b) => (b ? [b.minX, b.minY, b.maxX, b.maxY].map((n) => n.toFixed(1)).join() : ''))
      .join(';');
    // The parts that are selected are drawn from paths of their own, made anew with every change (a finger moves them):
    // plain outline, hidden, colour groups – a coloured part that is cut is drawn in its colour, a hidden one stays grey
    // and dashed – and the back of a two-sided part. The rest of the drawing, with the tabs, is drawn from what
    // `StaticShapes` keeps for as long as those parts are the same – a bitmap, so a view that moves or a finger that moves
    // the selection does not draw it again (`render/shapes.ts`). Each carries its letter, but not the selected one (its
    // handles sit there)
    const cut = project.items.filter((i) => i.hidden !== true);
    const colorGroups = colorsInUse(cut);
    // The lines of the result: those of the selected parts with their own shapes, those of the rest with the rest's
    const results = resultPlan?.results() ?? [];
    const own = shapesOf(
      chosen,
      results.filter((r) => chosenIds.has(r.item)),
    );
    const rest = project.items.filter((i) => !chosenIds.has(i.id));
    const statics = staticShapes.current.staticOf(
      rest,
      marks.filter((m) => !chosenIds.has(m.item)),
      results.filter((r) => !chosenIds.has(r.item)),
    );
    const r4 = (n: number) => Math.round(n * 1e4) / 1e4;
    const resultData =
      results.length > 0
        ? JSON.stringify(
            results.map((r) => ({
              part: r.item,
              c: r.contour,
              kind: r.kind,
              d: r.diameter,
              stretches: r.stretches.length,
              length: r4(r.length),
              first: { x: r4(r.first.x), y: r4(r.first.y) },
            })),
          )
        : undefined;
    const colorsData =
      colorGroups.length > 0
        ? JSON.stringify(
            colorGroups.map((color) => ({
              color,
              parts: cut.filter((i) => colorOf(i) === color).map((i) => i.id),
            })),
          )
        : undefined;
    return {
      outline: own.outline,
      back: own.back,
      colored: own.colored,
      letters: statics.letters,
      statics: { shapes: statics.shapes, tabs: statics.tabs, heavy: statics.heavy },
      colorsData,
      hidden: own.hidden,
      result: own.result ?? null,
      resultData,
      hiddenBoxes: hiddenItems.length > 0 ? hiddenBoxes : undefined,
      flipLine,
      selected:
        box && frame
          ? {
              outline: outlineOf(chosen),
              box: boundsExtent(box),
              frame,
              // A registration hole is only moved; while tabs are put by hand or a measurement is made the handles
              // stay away
              handles:
                !placingNow && !measureNow && !chosen.some((i) => i.registration !== undefined),
              label,
            }
          : null,
      tabs: barsOf(
        marks.filter((m) => chosenIds.has(m.item)),
        true,
      ),
      marks,
      tabsData,
      placing: placingNow,
      measure: measureMark,
      measureData,
      extent: all ? boundsExtent(all) : null,
    };
  }, [
    drawingOpen,
    project,
    selected,
    top,
    held,
    tabDefaults,
    groupColors,
    cutters,
    placing,
    measuring,
    measured,
    seriesOpen,
    resultPlan,
  ]);
  const drawingRef = useRef(drawing);
  // In the drawing workspace the tap tools and the clamps are out of reach of the finger.
  const drawingOpenRef = useRef(drawingOpen);
  drawingOpenRef.current = drawingOpen;
  drawingRef.current = drawing;

  // The blanks of a series: while it is being put together, and while its program is the job.
  const seriesLoaded = useSeriesLoaded();
  const seriesPlan = useSeriesPlan();
  const refused = useSeries((s) => s.refused);
  const [zx = 0, zy = 0] = wco ?? [];
  const blanks = useMemo<BlankMark[]>(() => {
    if (!top || !wco || !(seriesOpen || seriesLoaded)) return [];
    const work = (p: { x: number; y: number }): [number, number] => [p.x - zx, p.y - zy];
    return [
      ...(seriesPlan?.entries ?? []).map(
        (e): BlankMark => ({
          id: e.blank.id,
          outline: e.blank.outline.map(work),
          at: work(e.blank),
          label: e.n === null ? null : String(e.n),
          state: e.state !== 'cut' ? 'out' : e.fits ? 'cut' : 'misfit',
        }),
      ),
      ...refused.map(
        (r): BlankMark => ({
          id: -1,
          outline: r.outline.map(work),
          at: work(r),
          label: t(`series.refused.short.${r.reason}`),
          state: 'refused',
        }),
      ),
    ];
    // The work zero by its numbers: a status report brings a new array every time.
  }, [top, wco === undefined, zx, zy, seriesOpen, seriesLoaded, seriesPlan, refused]);
  // A part longer than the table: the whole of it around the section that is the job.
  const sections = useSectionsOverlay(top && wco ? { x: zx, y: zy } : null);
  // Printed tags the camera has seen, each with its number and the jig it belongs to.
  const seenTags = useJigs((s) => s.seen);
  const jigs = useWorkshop((s) => s.jigs);
  const tags = useMemo<TagMark[]>(() => {
    if (!top || !wco) return [];
    return (
      seenTags
        // A register mark of a part cut in sections is drawn as that, where it was measured.
        .filter((tag) => !sections.markIds.includes(tag.id))
        .map((tag) => ({
          outline: tagCorners(tag).map((p): [number, number] => [p.x - zx, p.y - zy]),
          label: tagLabel(jigs, tag.id, t('jigs.tagOne', { n: tag.id })),
          known: jigsWithTag(jigs, tag.id).length > 0,
        }))
    );
  }, [top, wco === undefined, zx, zy, seenTags, jigs, sections.markIds]);
  const blanksRef = useRef(blanks);
  blanksRef.current = blanks;
  const seriesOpenRef = useRef(seriesOpen);
  seriesOpenRef.current = seriesOpen;
  const blanksExtent = useMemo(
    () =>
      blanks.reduce<Extent | null>((e, b) => {
        const us = b.outline.map((p) => p[0]);
        const vs = b.outline.map((p) => p[1]);
        return union(e, {
          minU: Math.min(...us),
          maxU: Math.max(...us),
          minV: Math.min(...vs),
          maxV: Math.max(...vs),
        });
      }, null),
    [blanks],
  );

  // Track the canvas size.
  useEffect(() => {
    const el = containerRef.current!;
    const observer = new ResizeObserver(() => {
      const rect = el.getBoundingClientRect();
      setSize({ width: rect.width, height: rect.height, dpr: window.devicePixelRatio || 1 });
    });
    observer.observe(el);
    return () => observer.disconnect();
  }, []);

  // Clamps as the table draws them: yellow where the job is in their way, and
  // the selected one with its handles while the clamp tool is in the hand.
  const zones = useMemo(() => {
    if (!top) return [];
    const hit = new Set(clampHits.map((h) => h.fixture));
    return fixtures.map((f, i) => {
      // The drawing workspace has no tools in the hand: a clamp is shown, never taken.
      const selected = !drawingOpen && toolId === 'clamp' && zone === i;
      return {
        name: f.name,
        box: boxExtent(f),
        round: f.round,
        warned: hit.has(i),
        selected,
        handles: selected ? zoneHandles(f).map((h) => [h.x, h.y] as [number, number]) : undefined,
      };
    });
  }, [top, fixtures, clampHits, toolId, zone, drawingOpen]);
  const warned = useMemo(() => clampHits.flatMap((h) => h.segments), [clampHits]);

  const [ox = 0, oy = 0] = wco ?? [];
  const toWork = (p: { x: number; y: number }): [number, number] => [p.x - ox, p.y - oy];
  const picture = cameraOn ? cameraElement() : null;
  // The marker of the machine and where the camera looks: painted by the live layer, from the newest report
  const liveRef = useRef<LiveBits | null>(null);
  liveRef.current = {
    project: paths.project,
    toolDiameter,
    surfaceZ: surface,
    segments: analysis?.segments ?? [],
    chunkSize: paths.chunkSize,
    footprintAt:
      !drawingOpen && top && wco && picture && cameraCalibrated(calibration)
        ? (x, y) => frameCorners(calibration, { x, y }, pictureSize(picture), 1).map(toWork)
        : null,
  };

  // Everything the painter needs, refreshed on every React render.
  const sceneRef = useRef<Scene | null>(null);
  // The frame being drawn across the table: only the painter and the tests see it, while the finger is down – it is not part
  // of the drawing and never makes React render. With it, what it would take on release: the outline of those parts (made
  // anew only when the set changes, not with every move of the finger) and the count beside the frame
  const marqueeRef = useRef<Extent | null>(null);
  const hitsRef = useRef<Hits>({
    key: null,
    source: null,
    path: null,
    label: null,
    items: [],
    heavy: false,
  });
  // …and the timer that draws that outline once a frame over many parts rests
  const hitsRest = useRef<ReturnType<typeof setTimeout> | null>(null);
  // What a part that is dragged shows: the lines it snapped to and the gaps to its neighbours – like the frame
  // only while the finger is down, painted and told to the tests, never part of the drawing
  const hintsRef = useRef<{ guides: SnapGuide[]; gaps: GapMark[] } | null>(null);
  // The copies of a raster that is being typed: kept by `useArrayPreview` from the stores, never part of the drawing
  const previewRef = useRef<Ghosts | null>(null);
  // The opening of the Raster panel (`useCamArray.session`) in which a finger or the wheel last took the view: the table no
  // longer goes out to the ghosts for what is typed in that opening – a pan or zoom from before it counts for none
  const previewTaken = useRef(-1);
  // The last tap that a grab ended in: where (CSS px), when and how to take it back. A finger that comes down on
  // something the table takes hold of – a point of the measurement, a part, the frame that every empty press begins – is
  // the grab's, not the gesture layer's, which then never sees the second tap of a double tap – so the grab asks this
  // to tell the second tap from a new one (`tapOf`, `firstOfDouble`)
  const grabTapRef = useRef<{ p: Point; at: number; undo: () => void } | null>(null);
  sceneRef.current = {
    paths,
    segments: analysis?.segments ?? [],
    done: track.done,
    // the move the machine is on is the live layer's
    current: null,
    showRapids,
    surfaceZ: surface,
    tool: track.position,
    live: null,
    toolDiameter,
    workspace,
    // The points a tap tool holds belong to Einrichten: the drawing workspace shows none.
    marks: top && wco && !drawingOpen ? points.map(toWork) : [],
    marksLine: drawingOpen ? undefined : activeTool(toolId).line,
    marksLabel: drawingOpen ? undefined : activeTool(toolId).lineLabel?.(points),
    photos:
      top && wco && tiles > 0 ? { chunks: mapChunks, chunkMm: CHUNK_MM, offset: [ox, oy] } : null,
    footprint: null,
    stock: top && stock ? boxExtent(stock) : null,
    fixtures: zones,
    warned: top ? warned : [],
    blanks,
    tags,
    drawing: drawing?.outline,
    drawingBack: drawing?.back,
    drawingHidden: drawing?.hidden,
    drawingResult: drawing?.result,
    drawingColored: drawing?.colored,
    drawingLetters: drawing?.letters,
    flipLine: drawing?.flipLine,
    drawingSelected: drawing?.selected,
    drawingTabs: drawing?.tabs,
    drawingStatic: drawing?.statics,
    drawingTabsGrip: drawing?.placing,
    drawingPreview: previewRef.current,
    drawingMarquee: marqueeRef.current,
    drawingMarqueeHits: hitsRef.current.path,
    drawingMarqueeLabel: hitsRef.current.label,
    drawingGuides: hintsRef.current?.guides,
    drawingGaps: hintsRef.current?.gaps,
    drawingMeasure: drawing?.measure,
    sections: sections.mark,
  };
  const followRef = useRef(follow);
  followRef.current = follow;

  const gridLabel = useRef<HTMLLIElement>(null);
  const legendBox = useRef<HTMLUListElement>(null);
  // `legendClear` below, for the painter (the frame reads the legend's box before it writes the grid's line)
  const legendClearRef = useRef<() => Clear | null>(() => null);
  const shownStep = useRef(0);
  // What the legend names: the drawing's lines where the drawing shows (`lib/legend.ts`). `result` is asked of the lines that are
  // ON the picture (`resultPlan.results()`: only a contour with a stretch has one), so the word "Fertige Kontur" is there exactly
  // where a line of it is – a plain rectangle cut outside has none. A finger that holds the selection takes the selected parts'
  // lines away and lines that are still being worked out are not all there: the legend keeps what it said until they are, so the
  // entry does not blink with a drag or an edit of a big drawing.
  const resultSettled = useRef<LegendResult>(NO_RESULT);
  const resultSaid = useMemo(() => {
    if (!drawingOpen || !top || !project) return NO_RESULT;
    if (held !== null || !resultPlan || resultPlan.pending() > 0) return resultSettled.current;
    return legendResultOf(resultPlan.results());
  }, [drawingOpen, top, project, resultPlan, held]);
  resultSettled.current = resultSaid;
  // How far a job has come is on the picture – the drawing workspace names `gefahren` and `aktuell` only then. Booleans: a status
  // report that moves the job renders nothing here
  const jobRuns = useJobUnderWay();
  const moved = useTrack((s) => s.done > 0);
  const legend = useLegendEntries({
    cam: drawingOpen && top,
    program: analysis !== null,
    progress: jobRuns || moved,
    items: project?.items ?? null,
    result: resultSaid,
  });
  const layer = useRef(new LayerCache());
  const [drawingLayers] = useState(() => ({
    shapes: new LayerCache(DRAWING_LAYER),
    tabs: new LayerCache(DRAWING_LAYER),
  }));
  const colors = useRef<Colors | null>(null);
  const frame = useRef<number | null>(null);
  const settleTimer = useRef<ReturnType<typeof setTimeout> | null>(null);
  const lastMove = useRef(0);
  const { canvas: liveCanvas, paint: paintLive } = useLiveLayer({
    viewport: () => viewportRef.current,
    colors: () => colors.current,
    bits: () => liveRef.current,
    mainPending: () => frame.current !== null,
    // Following, the view is centred on the reported position: the cross there steps with the view (no glide)
    follow: () => followRef.current,
  });

  /** Draws one frame. Never triggers a React render. */
  const paint = useCallback(() => {
    frame.current = null;
    const canvas = canvasRef.current;
    const scene = sceneRef.current;
    let vp = viewportRef.current;
    if (!canvas || !scene?.paths || !vp || vp.width === 0) return;
    // Follow the simulated tool while simulating, the machine while it runs the job.
    const toolAt = scene.tool ?? useTrack.getState().live;
    if (followRef.current && toolAt) {
      // Keep the tool in the middle of the stage.
      const [u, v] = scene.paths.project(toolAt);
      const followed = {
        ...vp,
        originX: vp.width / 2 - u * vp.scale,
        originY: vp.height / 2 + v * vp.scale,
      };
      if (followed.originX !== vp.originX || followed.originY !== vp.originY) {
        vp = followed;
        viewportRef.current = vp;
        noteMove();
      }
    }
    const width = Math.round(vp.width * vp.dpr);
    const height = Math.round(vp.height * vp.dpr);
    // Resizing the canvas reallocates and clears it, so only do it when needed.
    if (canvas.width !== width) canvas.width = width;
    if (canvas.height !== height) canvas.height = height;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;
    colors.current ??= readColors(canvas);
    const c = colors.current;

    // The zero mark's places: made once per frame, painted by `drawTable` (under the drawing) and – for a zero out of the picture –
    // its chip last. The legend's box is read BEFORE this frame writes the grid's line (that would make the layout dirty)
    const zeroFacts = zeroRef.current;
    scene.zero = zeroFacts
      ? planZero(zeroPlanner.current, ctx, vp, zeroFacts, legendClearRef.current())
      : null;
    drawBackground(ctx, vp, c);
    if (scene.photos) drawPhotos(ctx, vp, scene.photos);
    const moving = performance.now() - lastMove.current < SETTLE_MS;
    // The rest of the drawing is painted from bitmaps; the tests switch that off to see both ways and compare them
    const direct = (globalThis as { lowriderDirectDraw?: boolean }).lowriderDirectDraw === true;
    drawTable(
      ctx,
      vp,
      scene,
      c,
      true,
      direct ? undefined : { shapes: drawingLayers.shapes, tabs: drawingLayers.tabs, moving },
    );
    // The job's layer holds every move; the chunks that are done are added to it as they are, not drawn all again
    const paths = scene.paths;
    const key = [pathsId(paths), scene.showRapids].join('|');
    const heavy = paths.chunks.length >= HEAVY_JOB_CHUNKS;
    layer.current.paint(
      ctx,
      vp,
      key,
      moving,
      (layerCtx, layerVp) => drawJobBase(layerCtx, layerVp, scene, c),
      {
        // A big job has room around the view, so a pan neither shows a bare strip nor draws it all again
        margin: heavy && !direct ? JOB_LAYER_MARGIN : 0,
        appended: {
          count: cachedDoneCount(scene) / paths.chunkSize,
          draw: (layerCtx, layerVp, from, to) =>
            drawDoneChunks(layerCtx, layerVp, paths, c, from, to),
        },
      },
    );
    drawOverlay(ctx, vp, scene, c);
    drawZeroChip(ctx, vp, scene.zero, c);
    // For the tests: what the view shows, written only when it changes.
    const shown = `${vp.scale.toFixed(4)},${vp.originX.toFixed(1)},${vp.originY.toFixed(1)}`;
    if (containerRef.current && containerRef.current.dataset.view !== shown) {
      containerRef.current.dataset.view = shown;
    }
    // …and what the zero mark said in this frame (`data-zero-mark`, JSON): absent where the picture has the plain cross
    const told = zeroTold.current;
    const plan = scene.zero ?? null;
    if (containerRef.current && (told.plan !== plan || told.facts !== zeroFacts)) {
      told.plan = plan;
      told.facts = zeroFacts;
      if (plan && zeroFacts) {
        containerRef.current.dataset.zeroMark = JSON.stringify({
          label: plan.label,
          wcs: zeroFacts.wcs,
          machine: plan.machine !== null,
          place: plan.place,
          onScreen: plan.onScreen,
          axes: plan.axes,
        });
      } else delete containerRef.current.dataset.zeroMark;
    }
    // The grid size stands in the legend; written only when it changes – or where its line is empty (a legend that was
    // mounted anew, `StageLegend`).
    const step = gridStep(vp.scale);
    if (gridLabel.current && (shownStep.current !== step || gridLabel.current.textContent === '')) {
      shownStep.current = step;
      gridLabel.current.textContent = t('stage.grid', {
        mm: formatNumber(step, step >= 1 ? 0 : -Math.log10(step)),
      });
    }
    // The machine's marker lies over all of this and follows the view
    paintLive();
  }, [paintLive]);

  const scheduleDraw = useCallback(() => {
    frame.current ??= requestAnimationFrame(paint);
  }, [paint]);

  /** The view moved: draw cheaply now, sharp once it rests. */
  function noteMove() {
    lastMove.current = performance.now();
    if (settleTimer.current) clearTimeout(settleTimer.current);
    settleTimer.current = setTimeout(scheduleDraw, SETTLE_MS + 10);
  }

  // The numbers drawn on the picture (the gaps, the measurement) are set in the bundled mono face; a canvas does
  // not wait for a webfont, so it is asked for once and the picture drawn again when it is there
  useEffect(() => {
    try {
      void document.fonts
        ?.load('600 14px "JetBrains Mono Variable"')
        .then(scheduleDraw, () => undefined);
    } catch {
      // a browser without the font API keeps the fallback face
    }
  }, [scheduleDraw]);

  useEffect(
    () => () => {
      if (frame.current !== null) cancelAnimationFrame(frame.current);
      // Cleared, so a remount (React's strict mode runs effects twice) can schedule again.
      frame.current = null;
      if (settleTimer.current) clearTimeout(settleTimer.current);
      if (hitsRest.current) clearTimeout(hitsRest.current);
      hitsRest.current = null;
    },
    [],
  );
  // The bitmaps of the layers are given back when the table goes (a canvas keeps its memory until it is freed)
  useEffect(
    () => () => {
      drawingLayers.shapes.release();
      drawingLayers.tabs.release();
      layer.current.release();
    },
    [drawingLayers],
  );

  // What "Einpassen" shows: the job; without one the pictures on the table,
  // else the machine's travel. Read when fitting, so a growing map does not
  // move the view by itself.
  // A drawing without a toolpath yet (nothing to cut so far) counts like the job it will be.
  // The blanks of a series belong to its picture, whichever of them are engraved just now.
  // A part cut in sections is shown whole, however little of it the job at hand cuts.
  const jobExtent = union(
    union(union(paths.extent, drawing?.extent ?? null), blanksExtent),
    sections.extent,
  );
  const fitSource = jobExtent ? 'job' : top && wco && photoExtent ? 'photos' : 'travel';
  const fitExtent = useRef<Extent | null>(null);
  fitExtent.current =
    fitSource === 'job'
      ? // With the clamps that hold the workpiece: they belong to the picture of the job.
        (top ? fixtures : []).reduce<Extent | null>((e, f) => union(e, boxExtent(f)), jobExtent)
      : fitSource === 'photos'
        ? {
            minU: photoExtent!.minX - ox,
            maxU: photoExtent!.maxX - ox,
            minV: photoExtent!.minY - oy,
            maxV: photoExtent!.maxY - oy,
          }
        : workspace;
  const hasExtent = fitExtent.current !== null;
  const cameraOnRef = useRef(cameraOn);
  cameraOnRef.current = cameraOn;

  // What the view may show: everything that lies on the table, never less than
  // half of it in the view, never closer than a hair.
  const content = union(
    union(fitExtent.current, workspace),
    top && stock ? boxExtent(stock) : null,
  );
  const contentRef = useRef(content);
  contentRef.current = content;
  const limits = (): Limits | null => {
    // (the copies of a raster that is being typed are content too: the view may go out to see them all)
    const c = union(contentRef.current, viewable(previewRef.current?.extent));
    const vp = viewportRef.current;
    if (!c || !vp || vp.width === 0) return null;
    const fit = Math.min(
      vp.width / Math.max(1, c.maxU - c.minU),
      vp.height / Math.max(1, c.maxV - c.minV),
    );
    return {
      minScale: Math.min(MAX_SCALE, fit / 2),
      maxScale: MAX_SCALE,
      // The middle of the view stays on the content (screen y runs against v).
      origin: (scale) => ({
        x: { min: vp.width / 2 - c.maxU * scale, max: vp.width / 2 - c.minU * scale },
        y: { min: vp.height / 2 + c.minV * scale, max: vp.height / 2 + c.maxV * scale },
      }),
    };
  };
  /**
   * The room the fit keeps at the top for the legend: 64 px where its box is one or two rows – every place, and the drawing
   * workspace unless it names a lot (`lib/legend.ts` `LEGEND_ROOM` says where) – and where it ends lower, that. It reads the box, not the state:
   * the entries and the picture's width decide, a tap decides nothing (what is selected is no entry). The grid's line says the
   * size of the grid, which a zoom changes, so the box is measured with the widest it can say – the room is the same at every
   * zoom, as the fit and the double tap that compares with it need it to be.
   */
  const legendRoom = (): number => {
    const box = legendBox.current;
    const grid = gridLabel.current;
    // (no box, or one that is not laid out – hidden at a short half rest – keeps the room of old)
    if (!box || !grid || box.offsetHeight === 0) return LEGEND_ROOM;
    const written = grid.textContent;
    grid.textContent = t('stage.grid', { mm: formatNumber(1000, 0) });
    const bottom = box.offsetTop + box.offsetHeight;
    grid.textContent = written;
    return legendRoomFor(bottom);
  };
  /**
   * Where the legend's box lies over the picture now, in the picture's pixels – null where it is not laid out (hidden at a short
   * half rest). The view stays across an edit only while no part of the job lies under it (`lib/viewFit.ts` `inView`).
   */
  const legendClear = (): Clear | null => {
    const box = legendBox.current;
    if (!box || box.offsetHeight === 0) return null;
    return {
      left: box.offsetLeft,
      top: box.offsetTop,
      right: box.offsetLeft + box.offsetWidth,
      bottom: box.offsetTop + box.offsetHeight,
    };
  };
  legendClearRef.current = legendClear;
  // "Einpassen" fits the copies of a raster that is being typed too – only when it is asked for: typing never moves the view
  const fitted = () =>
    fitViewport(
      union(fitExtent.current, viewable(previewRef.current?.extent)),
      size.width,
      size.height,
      size.dpr,
      cameraOnRef.current ? INSET : undefined,
      legendRoom(),
    );

  /**
   * What a tap does in the drawing workspace, at a work point: puts a tab where tabs are being put by hand,
   * else selects the part under it – also the one it is inside of – and a tap beside everything lets go of the
   * selection. With Shift/Ctrl held, a tap takes the part in or lets go of it, and a tap beside everything keeps
   * what is selected. Returns how to take it back if it turns out to be the first of a double tap. The one place
   * for it: a finger that lifted on a thing it had taken ends here too.
   */
  const tapDrawing = (vp: Viewport, u: number, v: number, modifiers?: Modifiers) => {
    const cam = useCam.getState();
    // Measuring: a tap sets a point (A, then B, then A again) – it selects nothing and changes nothing of the
    // drawing; taken back like every tap if it turns out to be the first of a double tap
    if (measureOn()) {
      const before = cam.measured;
      cam.measurePoint(measureSpot(vp, { x: u, y: v }, modifiers?.alt === true));
      return () => useCam.getState().restoreMeasure(before);
    }
    const more = additive(modifiers);
    // Putting tabs by hand: a tap on the line of that part puts a tab at the nearest place (taken
    // back, like every tap, if it turns out to be the first of a double tap); beside the line it
    // is a tap as ever.
    const placingItem = drawingRef.current?.placing
      ? cam.project?.items.find((i) => i.id === cam.placing)
      : undefined;
    const near = placingItem && placeNear(placingItem, { x: u, y: v }, GRAB_PX / vp.scale);
    if (placingItem && near) {
      return cam.addTab(placingItem.id, near.c, near.u)
        ? () => useCam.getState().undo()
        : undefined;
    }
    const before = cam.selected;
    if (cam.pick({ x: u, y: v }, GRAB_PX / vp.scale, true, more)) {
      return () => useCam.getState().select(before);
    }
    if (before !== null && !more) {
      cam.select(null);
      return () => useCam.getState().select(before);
    }
    return undefined;
  };

  /**
   * The ghosts of the raster being typed (null: gone): kept for the painter and told to the tests as a data attribute – a
   * keystroke in the panel paints the table in the next frame without this view rendering. They are drawn in the drawing
   * workspace seen from above, and not while the series flow has taken the place of the cards the panel is in.
   */
  const showPreview = (ghosts: Ghosts | null, summary: string, cause: PreviewCause) => {
    previewRef.current = ghosts;
    if (sceneRef.current) sceneRef.current.drawingPreview = ghosts;
    const el = containerRef.current;
    if (el) {
      if (ghosts) el.dataset.drawingPreview = summary;
      else delete el.dataset.drawingPreview;
    }
    // A preview that cannot be seen is none: for what is typed – and for the opening of the panel – the view goes out to
    // show the raster, with the drawing, in one glide (`fitted` counts the ghosts), where the raster does not lie in it,
    // whatever the view was before the panel opened. Until a finger or the wheel takes the view while the panel is open:
    // then it is the operator's, and it moves only where no copy at all is in view. Typing never zooms in, and a part
    // that is moved or resized (the ghosts follow it) never moves the view under the finger – nor does a number that is
    // refused (no ghosts for a moment) give the view back to the table
    const vp = viewportRef.current;
    const draft = useCamArray.getState();
    if (draft.open && ghosts && cause === 'draft' && vp && vp.width > 0) {
      const lies =
        previewTaken.current === draft.session ? ghostsSeen(ghosts, vp) : ghostsInside(ghosts, vp);
      if (!lies) gesture.glideTo(toTransform(fitted()));
    }
    scheduleDraw();
  };
  useArrayPreview(drawingOpen && top && !seriesOpen, showPreview);

  /**
   * The frame a finger draws across the table (null: gone) with the groups it would take on release (`hits`): painted, and
   * told to the tests – `data-drawing-marquee` the frame, `data-drawing-marquee-hits` the groups (JSON; `[]` while it touches
   * nothing), `data-drawing-marquee-outline` whether their outline is on the picture (`1`) yet. The count beside the frame and
   * the groups are live whatever the number; the outline is made again only where the set differs from the one before, and
   * painted at once for what is cheap to stroke – and, for what is not (`HITS_LIVE_POINTS`: a few hundred parts), once the
   * frame has rested for `HITS_REST_MS` (stroking 600 slots was 5 ms of paint per 100 of them: 8 → 40 ms a frame, measured).
   */
  const showMarquee = (rect: Bounds | null, hits: readonly number[] = []) => {
    if (hitsRest.current !== null) clearTimeout(hitsRest.current);
    hitsRest.current = null;
    const shown = rect ? boundsExtent(rect) : null;
    marqueeRef.current = shown;
    if (rect) {
      const key = hits.join(',');
      const source = useCam.getState().project?.items ?? [];
      if (hitsRef.current.key !== key || hitsRef.current.source !== source) {
        const taken = new Set(hits);
        const items = source.filter((i) => taken.has(i.group));
        const points = items.reduce(
          (sum, i) => sum + i.contours.reduce((n, c) => n + c.points.length, 0),
          0,
        );
        hitsRef.current = {
          key,
          source,
          path: null,
          label: t(
            hits.length === 0
              ? 'cam.live.hitsNone'
              : hits.length === 1
                ? 'cam.live.hitsOne'
                : 'cam.live.hitsMany',
            { n: hits.length },
          ),
          items,
          heavy: points > HITS_LIVE_POINTS,
        };
      }
      const now = hitsRef.current;
      if (now.items.length > 0 && now.path === null) {
        if (!now.heavy) now.path = hitsOutline(now.items);
        else {
          hitsRest.current = setTimeout(() => {
            hitsRest.current = null;
            // (still the frame of that set: another show of it would have taken this timer away)
            if (hitsRef.current !== now) return;
            now.path = hitsOutline(now.items);
            if (sceneRef.current) sceneRef.current.drawingMarqueeHits = now.path;
            if (containerRef.current) containerRef.current.dataset.drawingMarqueeOutline = '1';
            scheduleDraw();
          }, HITS_REST_MS);
        }
      }
    } else
      hitsRef.current = {
        key: null,
        source: null,
        path: null,
        label: null,
        items: [],
        heavy: false,
      };
    if (sceneRef.current) {
      sceneRef.current.drawingMarquee = shown;
      sceneRef.current.drawingMarqueeHits = hitsRef.current.path;
      sceneRef.current.drawingMarqueeLabel = hitsRef.current.label;
    }
    const el = containerRef.current;
    if (el) {
      if (rect) {
        el.dataset.drawingMarquee = [rect.minX, rect.minY, rect.maxX, rect.maxY]
          .map((n) => n.toFixed(1))
          .join();
        el.dataset.drawingMarqueeHits = JSON.stringify(hits);
        el.dataset.drawingMarqueeOutline = hitsRef.current.path ? '1' : '0';
      } else {
        delete el.dataset.drawingMarquee;
        delete el.dataset.drawingMarqueeHits;
        delete el.dataset.drawingMarqueeOutline;
      }
    }
    scheduleDraw();
  };

  /**
   * What a dragged part shows (null: gone): the guides of what it snapped to and the gaps to its neighbours,
   * painted and told to the tests as data attributes. Cleared when the finger lets go, whichever way it does.
   */
  const showHints = (hints: DragHints | null | undefined) => {
    const shown =
      hints && (hints.guides.length > 0 || hints.gaps.length > 0)
        ? {
            guides: hints.guides,
            gaps: hints.gaps.map(
              (g): GapMark => ({
                side: g.side,
                from: g.from,
                to: g.to,
                equal: g.equal,
                text: t(g.equal ? 'cam.gap.equal' : 'cam.gap.label', { mm: mm(g.gap) }),
              }),
            ),
          }
        : null;
    hintsRef.current = shown;
    if (sceneRef.current) {
      sceneRef.current.drawingGuides = shown?.guides;
      sceneRef.current.drawingGaps = shown?.gaps;
    }
    const el = containerRef.current;
    if (el) {
      const r3 = (n: number) => Math.round(n * 1e3) / 1e3;
      if (shown && shown.guides.length > 0) {
        el.dataset.drawingSnap = JSON.stringify(
          shown.guides.map((g) => ({ axis: g.axis, at: r3(g.at), from: r3(g.from), to: r3(g.to) })),
        );
      } else delete el.dataset.drawingSnap;
      if (shown && shown.gaps.length > 0) {
        el.dataset.drawingGaps = JSON.stringify(
          shown.gaps.map((g, i) => ({
            side: g.side,
            gap: r3(hints!.gaps[i]!.gap),
            equal: g.equal,
            text: g.text,
            from: { x: r3(g.from.x), y: r3(g.from.y) },
            to: { x: r3(g.to.x), y: r3(g.to.y) },
          })),
        );
      } else delete el.dataset.drawingGaps;
    }
    scheduleDraw();
  };

  /**
   * Whether a tap or a drag measures: the mode is on, and its switch can be seen – a drawing with parts on the
   * table, the series flow not open (it takes the place of the cards, the switch with them).
   */
  const measureOn = () =>
    useCam.getState().measure &&
    !seriesOpenRef.current &&
    (useCam.getState().project?.items.length ?? 0) > 0;

  /** A point of the measurement as the finger or the pointer puts it: snapped to a clear feature, else free */
  const measureSpot = (vp: Viewport, free: { x: number; y: number }, alt: boolean) => {
    const items = useCam.getState().project?.items ?? [];
    const near = alt ? null : snapMeasure(free, measureFeatures(items), MEASURE_SNAP_PX / vp.scale);
    return near ? { x: near.x, y: near.y } : free;
  };

  /**
   * The tap of the measurement that a tap at `p` now is the second of – a double tap – or null. It lies within the
   * gesture layer's own time and slop of the first.
   */
  const firstOfDouble = (p: Point, now = performance.now()) => {
    const first = grabTapRef.current;
    return first !== null &&
      now - first.at < DOUBLE_TAP_MS &&
      Math.hypot(p.x - first.p.x, p.y - first.p.y) < DOUBLE_TAP_SLOP
      ? first
      : null;
  };

  /**
   * The tap that a grab ended in – a finger that went down on something the table took hold of and came up on the spot –
   * is the gesture layer's tap too, and the layer, which never saw the first, could not tell a double tap: the second takes
   * the first back and the view answers (the whole picture, or closer – `fitOrZoom`); a double tap is a double tap, never two
   * taps. Otherwise `run` is the tap, and how to take it back is kept for the next. `time` is when the finger lifted, by the
   * event's clock: the page may be busy with the first tap (the selection draws the panel) when the second comes in.
   */
  const tapOf = (p: Point, time: number | undefined, run: () => void | (() => void)) => {
    const at = time ?? performance.now();
    const first = firstOfDouble(p, at);
    if (first) {
      grabTapRef.current = null;
      first.undo();
      fitOrZoom(p);
      return;
    }
    const undo = run();
    grabTapRef.current = { p, at, undo: undo ?? (() => undefined) };
  };

  /**
   * What lies under a press at `at` (work mm) and what is switched on: the facts `pressTakes` decides by (`lib/camPress.ts`) –
   * for the grab and for the pointer's shape alike – with the things the grab then needs. The pointer's shape (`forShape`)
   * leaves out taking the tab (it only asks whether one is there).
   */
  const lookAt = (vp: Viewport, at: Point, keys: Modifiers | undefined, forShape = false) => {
    const cam = useCam.getState();
    const drawn = drawingRef.current!;
    const reach = GRAB_PX / vp.scale;
    const measure = measureOn();
    // Measuring: only the two points can be taken – the nearest within reach
    const point = measure
      ? (['a', 'b'] as const)
          .filter((k) => cam.measured[k] !== null)
          .map((k) => ({ k, p: cam.measured[k]! }))
          .map((h) => ({ ...h, d: Math.hypot(h.p.x - at.x, h.p.y - at.y) }))
          .filter((h) => h.d <= reach)
          .sort((x, y) => x.d - y.d)[0]
      : undefined;
    // Putting tabs by hand: a tab is taken first – dragged along the line it stands on, taken back by a tap
    const placingItem = drawn.placing
      ? cam.project?.items.find((i) => i.id === cam.placing)
      : undefined;
    const tab = placingItem ? tabNear(drawn.marks, placingItem.id, at, reach) : null;
    const tabDrag =
      placingItem && tab && tab.index >= 0 && !forShape
        ? cam.dragTab(placingItem.id, tab.index)
        : null;
    // A handle of the selected part – and the part itself: its line, a text by its box, a small one anywhere in its frame
    // (its handles crowd its line)
    const sel = drawn.selected;
    const handle = sel?.handles ? handleAt(sel.frame, at, vp.scale) : null;
    const small =
      sel !== null &&
      sel !== undefined &&
      Math.min(...Object.values(frameSize(sel.frame))) * vp.scale < 4 * HANDLE_PX &&
      insideFrame(sel.frame, at);
    const hit = cam.project ? selectedHit(cam.project.items, cam.selected, at, reach) : null;
    const facts: PressFacts = {
      series: seriesOpenRef.current,
      parts: (cam.project?.items.length ?? 0) > 0,
      measure,
      onPoint: point !== undefined,
      placing: placingItem !== undefined,
      onTab: forShape ? tab !== null && tab.index >= 0 : tabDrag !== null,
      onTabLine: placingItem !== undefined && placeNear(placingItem, at, reach) !== null,
      // (the series flow shows the Hand off and closed: a switch left on must not take the handles and the part)
      hand: cam.hand && !seriesOpenRef.current,
      handle: handle !== null,
      onSelected: hit !== null || small,
      oneFinger: useUi.getState().oneFinger,
      keys,
    };
    return { facts, point, placingItem, tab, tabDrag, handle, hit };
  };

  // Fit on new job, view change or request; on resize only until the user pans or zooms.
  const userMoved = useRef(false);
  const host: StageViewHost = {
    read: () => (viewportRef.current ? toTransform(viewportRef.current) : null),
    write(t) {
      const vp = viewportRef.current;
      if (!vp) return;
      viewportRef.current = { ...vp, scale: t.scale, originX: t.x, originY: t.y };
      noteMove();
      scheduleDraw();
    },
    limits,
    size: () => ({
      width: viewportRef.current?.width ?? 0,
      height: viewportRef.current?.height ?? 0,
    }),
    grabbed(how) {
      userMoved.current = true;
      previewTaken.current = useCamArray.getState().session;
      if (how === 'pan' && followRef.current) onPan();
    },
    // A short tap on the table gives the stage tool a machine point.
    tap(p, _kind, modifiers) {
      const vp = viewportRef.current;
      const { status } = useMachine.getState();
      if (!vp) return;
      const [u, v] = screenToWorld(vp, p.x, p.y);
      if (seriesOpenRef.current) {
        // A series is being put together: a tap on a blank leaves it out or takes it in again.
        const reach = GRAB_PX / vp.scale;
        const hit =
          blanksRef.current.find((b) => b.id >= 0 && pointInPolygon({ x: u, y: v }, toPoints(b))) ??
          blanksRef.current.find((b) => b.id >= 0 && Math.hypot(b.at[0] - u, b.at[1] - v) < reach);
        if (hit) {
          useSeries.getState().toggle(hit.id);
          return () => useSeries.getState().toggle(hit.id);
        }
      }
      if (drawingRef.current) {
        // The second tap of a double tap whose first was a finger on something the table took hold of (the gesture
        // layer knows nothing of that one): the first is taken back and the view answers
        const first = firstOfDouble(p);
        if (first) {
          grabTapRef.current = null;
          first.undo();
          fitOrZoom(p);
          return;
        }
        const undo = tapDrawing(vp, u, v, modifiers);
        // This tap is the first of a double tap, if one follows on the spot with a finger that a grab takes (the gesture
        // layer itself takes the tap back where the second one is its own)
        grabTapRef.current = undo ? { p, at: performance.now(), undo } : null;
        return undo;
      }
      if (drawingOpenRef.current || !top || !status?.wco) return;
      // Taken back if this tap turns out to be the first of a double tap.
      return tapStage(
        { x: u + (status.wco[0] ?? 0), y: v + (status.wco[1] ?? 0) },
        p.y > vp.height / 2,
      );
    },
    // A finger on a tapped point or a clamp takes that, not the view; in the drawing workspace `pressTakes` says what
    // (`lib/camPress.ts`: the order of it is written there)
    grab(p, _kind, modifiers) {
      const vp = viewportRef.current;
      const { status } = useMachine.getState();
      if (!vp) return null;
      if (drawingRef.current) {
        const cam = useCam.getState();
        const [u0, v0] = screenToWorld(vp, p.x, p.y);
        const at = { x: u0, y: v0 };
        const reach = GRAB_PX / vp.scale;
        // Whole millimetres, finer once the view is close enough to place by eye.
        const step = vp.scale < 12 ? 1 : vp.scale < 40 ? 0.5 : 0.1;
        const done = (end: () => void) => () => {
          setHeld(null);
          // Whichever way the finger lets go (lifted, a second finger, a lost touch) the guides and gaps go
          showHints(null);
          end();
        };
        // What helps while a part is dragged: snapping (a threshold the same on the screen at every zoom) unless
        // the switch is off or Alt is held – at the start or at any move –, and the gaps unless their switch is off
        const aids = useUi.getState().aids;
        const assist = (keys?: Modifiers) => ({
          snap: aids.snap && modifiers?.alt !== true && keys?.alt !== true ? SNAP_PX / vp.scale : 0,
          gaps: aids.gaps,
        });
        const look = lookAt(vp, at, modifiers);
        const press = pressTakes(look.facts);
        // Measuring: only the two points can be taken – by a finger that comes down on one of them; it follows
        // the finger (from where it lies, not jumping to it) and snaps to a clear feature unless Alt is held.
        // Anything else is the view's (a tap there sets a point). Nothing is selected, and nothing moves.
        if (press === 'point') {
          const taken = look.point!;
          return {
            move(q, _finger, keys) {
              const [u, v] = screenToWorld(vp, q.x, q.y);
              const free = { x: taken.p.x + (u - u0), y: taken.p.y + (v - v0) };
              cam.moveMeasure(
                taken.k,
                measureSpot(vp, free, modifiers?.alt === true || keys?.alt === true),
              );
            },
            end: () => undefined,
            // Lifted on the spot: a tap. With A alone a tap that close to it is B – the only way to a line shorter
            // than a finger (the finger takes A first); with both set it leaves them where they are. The second
            // tap of a double tap is none of these: the first is taken back and the view answers, as everywhere
            tap: (time) =>
              tapOf(p, time, () => {
                const before = useCam.getState().measured;
                if (before.b === null) {
                  cam.measurePoint(measureSpot(vp, at, modifiers?.alt === true));
                }
                return () => useCam.getState().restoreMeasure(before);
              }),
            yields: true,
          };
        }
        // Putting tabs by hand: a tab is taken first – dragged along the line it stands on, taken
        // back by a tap. On the part's own line a finger then moves the view (and a tap puts a tab):
        // no handle and no dragging of the part itself gets in the way.
        if (press === 'tab') {
          const { placingItem, tab, tabDrag } = look;
          const contour = placingItem!.contours[tab!.c]!;
          return {
            move(q) {
              const [u, v] = screenToWorld(vp, q.x, q.y);
              // The tab follows the finger's way; it stays on its line, at the nearest place
              const near = nearestOnContour(contour, {
                x: tab!.x + (u - u0),
                y: tab!.y + (v - v0),
              });
              if (near) tabDrag!.move(near.u);
            },
            end: tabDrag!.end,
            tap: () => cam.removeTab(placingItem!.id, tab!.index),
            yields: true,
          };
        }
        // A handle of the selected part: its corners and sides, the dot for turning.
        const edit = press === 'handle' ? cam.edit(look.handle!, at) : null;
        if (edit) {
          setHeld(look.handle === 'turn' ? 'turn' : 'size');
          return {
            move(q) {
              const [u, v] = screenToWorld(vp, q.x, q.y);
              edit.move({ x: u, y: v }, step);
            },
            end: done(edit.end),
            // a handle that is tapped changes nothing – but the tap may be the second of a double tap
            tap: (time) => tapOf(p, time, () => undefined),
            yields: true,
          };
        }
        // A part that is selected takes hold, and a drag moves ALL that is selected (the part, or the several): a press
        // selects nothing – it is tapped first. Lifted on the spot it is a tap: the selection stays; with Shift or Ctrl the
        // part is taken out of it
        const drag = press === 'move' ? cam.drag() : null;
        if (drag) {
          setHeld('move');
          const before = cam.selected;
          return {
            move(q, _finger, keys) {
              const [u, v] = screenToWorld(vp, q.x, q.y);
              showHints(drag.move(u - u0, v - v0, step, assist(keys)));
            },
            end: done(drag.end),
            tap: (time) =>
              tapOf(p, time, () => {
                if (!additive(modifiers)) return;
                if (look.hit) cam.toggleSelect(look.hit.group);
                else void cam.pick(at, reach, true, true);
                return () => useCam.getState().select(before);
              }),
            yields: true,
          };
        }
        // Everything else: a frame that takes what it touches on release (it adds with Shift or Ctrl), or the view
        if (press === 'frame' || press === 'frame-add') {
          return frameGrab({
            from: at,
            // (the view as it is now: a wheel turned while the frame is held moves it under the finger)
            toWork: (q) => {
              const now = viewportRef.current ?? vp;
              return screenToWorld(now, q.x, q.y);
            },
            add: press === 'frame-add',
            items: () => useCam.getState().project?.items ?? [],
            selected: () => useCam.getState().selected,
            select: (rect, add) => useCam.getState().selectRect(rect, add),
            show: showMarquee,
            tap: (time) => tapOf(p, time, () => tapDrawing(vp, u0, v0, modifiers)),
          });
        }
        return null;
      }
      if (drawingOpenRef.current || !top || !status?.wco) return null;
      const [wx = 0, wy = 0] = status.wco;
      const machine = (q: { x: number; y: number }) => {
        const [u, v] = screenToWorld(vp, q.x, q.y);
        return { x: u + wx, y: v + wy };
      };
      const grab = grabStage(machine(p), GRAB_PX / vp.scale);
      return grab ? { move: (q) => grab.move(machine(q)), end: () => undefined } : null;
    },
    doubleTap(p) {
      grabTapRef.current = null;
      fitOrZoom(p);
    },
  };
  const gesture = usePanZoom(canvasEl, host);
  // Double tap: back to the whole picture – or, from there, closer to the spot.
  function fitOrZoom(p: Point) {
    const vp = viewportRef.current;
    if (!vp || size.width === 0) return;
    const fit = toTransform(fitted());
    const now = toTransform(vp);
    if (sameView(now, fit)) {
      userMoved.current = true;
      gesture.glideTo(zoomAround(now, p, DOUBLE_TAP_ZOOM));
    } else {
      userMoved.current = false;
      gesture.glideTo(fit);
    }
  }

  // With a mouse, the pointer says what a press would take: a handle, a selected part, a frame – or the view (the hand).
  // Over the table of the drawing it is the same decision as the grab's (`pressTakes`)
  useEffect(() => {
    const el = canvasEl;
    if (!el) return;
    const shape = (e: PointerEvent): string => {
      const vp = viewportRef.current;
      if (!vp || !drawingRef.current || !useCam.getState().project) return '';
      const r = el.getBoundingClientRect();
      const [u, v] = screenToWorld(vp, e.clientX - r.left, e.clientY - r.top);
      const keys: Modifiers | undefined =
        e.shiftKey || e.ctrlKey || e.metaKey
          ? { shift: e.shiftKey, ctrl: e.ctrlKey || e.metaKey }
          : undefined;
      const { facts, handle } = lookAt(vp, { x: u, y: v }, keys, true);
      const sel = drawingRef.current.selected;
      return pressCursor(
        pressTakes(facts),
        facts,
        sel && handle ? handleCursor(sel.frame, handle) : '',
      );
    };
    const set = (cursor: string) => {
      if (el.style.cursor !== cursor) el.style.cursor = cursor;
    };
    const hover = (e: PointerEvent) => {
      if (e.pointerType !== 'mouse' || e.buttons !== 0) return;
      set(shape(e));
    };
    // A press that only moves the view – the hand, the middle button – is a hand that holds on to the table
    const press = (e: PointerEvent) => {
      if (e.pointerType !== 'mouse') return;
      if (e.button === 1 || el.style.cursor === 'grab') set('grabbing');
    };
    const release = (e: PointerEvent) => {
      if (e.pointerType === 'mouse') set(shape(e));
    };
    el.addEventListener('pointermove', hover);
    el.addEventListener('pointerdown', press);
    el.addEventListener('pointerup', release);
    el.addEventListener('pointercancel', release);
    return () => {
      el.removeEventListener('pointermove', hover);
      el.removeEventListener('pointerdown', press);
      el.removeEventListener('pointerup', release);
      el.removeEventListener('pointercancel', release);
      el.style.cursor = '';
    };
  }, [canvasEl]);

  // The drawing workspace asks what is in view, so a new shape appears where the eye is.
  useEffect(
    () =>
      provideTableBox(() => {
        const vp = viewportRef.current;
        if (!vp || vp.width === 0) return null;
        const [minX, maxY] = screenToWorld(vp, 0, 0);
        const [maxX, minY] = screenToWorld(vp, vp.width, vp.height);
        return { minX, minY, maxX, maxY };
      }),
    [],
  );

  // The fixed buttons of the drawing workspace (Hand, Plus, Minus, Einpassen: `components/ViewCluster.tsx`) move this view only
  // through what it hands them here – never the gesture layer itself. A zoom by button is the operator's view like a wheel
  // turn is (`userMoved`: the program made anew after an edit does not take it back), glides like a double tap and keeps
  // within the view's limits; two presses in a row add up (the second starts from where the first goes). "Einpassen" is what the
  // stage head's button does: the whole picture, and "Folgen" off.
  const control = useRef<{ zoomBy(factor: number): void; fit(): void }>({
    zoomBy: () => undefined,
    fit: () => undefined,
  });
  control.current = {
    zoomBy(factor) {
      const vp = viewportRef.current;
      if (!vp || vp.width === 0) return;
      const centre = { x: vp.width / 2, y: vp.height / 2 };
      const from = gesture.gliding ?? toTransform(vp);
      userMoved.current = true;
      previewTaken.current = useCamArray.getState().session;
      gesture.glideTo(clampTransform(zoomAround(from, centre, factor), limits(), centre));
    },
    fit() {
      if (followRef.current) onPan();
      useJob.getState().requestFit();
    },
  };
  useEffect(
    () =>
      drawingOpen
        ? provideViewControl({
            zoomBy: (factor) => control.current.zoomBy(factor),
            fit: () => control.current.fit(),
          })
        : undefined,
    [drawingOpen],
  );

  // The loupe of the stage tools shows this table, magnified around a point.
  useEffect(
    () =>
      provideLoupe((ctx, centre, scale, side, dpr) => {
        const scene = sceneRef.current;
        const canvas = canvasRef.current;
        const { status } = useMachine.getState();
        if (!scene || !canvas || !status?.wco) return;
        colors.current ??= readColors(canvas);
        const [wx = 0, wy = 0] = status.wco;
        const vp: Viewport = {
          width: side,
          height: side,
          dpr,
          scale,
          originX: side / 2 - (centre.x - wx) * scale,
          originY: side / 2 + (centre.y - wy) * scale,
        };
        drawBackground(ctx, vp, colors.current);
        if (scene.photos) drawPhotos(ctx, vp, scene.photos);
        drawTable(ctx, vp, scene, colors.current, false);
        drawJobLayer(ctx, vp, scene, colors.current);
      }),
    [],
  );

  // "Einpassen" on the same picture glides there; everything else jumps.
  const lastFit = useRef({ fitRequest, paths });
  useEffect(() => {
    // The program the drawing makes anew after an edit is no new job (loading it counts a fit request too, but the picture
    // under the hand is the same): a view the operator moved – zoomed in on a detail, say – stays where it is. A request for
    // the whole picture on the same program ("Einpassen") and a program that is not the drawing's own bring it back.
    const again =
      lastFit.current.paths !== paths && (drawingRef.current !== null || seriesOpenRef.current);
    if (!again) userMoved.current = false;
  }, [fitRequest, paths]);
  useEffect(() => {
    if (size.width === 0) return;
    const vp = viewportRef.current;
    const requested = lastFit.current.fitRequest !== fitRequest && lastFit.current.paths === paths;
    const remade = lastFit.current.paths !== paths;
    lastFit.current = { fitRequest, paths };
    // While drawing, a part that was moved or changed stays where the eye left it,
    // as long as the whole job is still in view at a size one can work with – and none of it has grown under the legend's box
    // (a view that was fitted keeps the room free; one that stayed while the drawing grew into it is fitted anew).
    const steady =
      remade &&
      (drawingRef.current !== null || seriesOpenRef.current) &&
      vp !== null &&
      inView(vp, fitExtent.current, legendClear());
    if (vp && (userMoved.current || steady)) {
      viewportRef.current = { ...vp, width: size.width, height: size.height, dpr: size.dpr };
    } else {
      const target = fitted();
      gesture.stop();
      if (vp && requested) {
        viewportRef.current = { ...vp, width: size.width, height: size.height, dpr: size.dpr };
        gesture.glideTo(toTransform(target));
      } else {
        viewportRef.current = target;
      }
    }
    scheduleDraw();
  }, [fitRequest, paths, size, fitSource, hasExtent, cameraOn, scheduleDraw]);

  // Any React update (track, toggles, job, map) only schedules a frame.
  useEffect(() => scheduleDraw());

  // Following the machine, the view moves with every report: the whole picture is painted (the marker alone is not enough)
  useEffect(
    () =>
      useTrack.subscribe((s, prev) => {
        if (followRef.current && s.live !== prev.live) scheduleDraw();
      }),
    [scheduleDraw],
  );

  return (
    <div
      className="table-view"
      ref={containerRef}
      data-testid="table-view"
      data-photos={tiles > 0 && top ? tiles : 0}
      data-zones={zones.length}
      data-blanks={
        blanks.length > 0
          ? blanks
              .map((b) => `${b.id}:${b.state}:${b.at[0].toFixed(1)},${b.at[1].toFixed(1)}`)
              .join(';')
          : undefined
      }
      data-tags={
        tags.length > 0
          ? seenTags
              .map((s) => `${s.id}:${(s.x - zx).toFixed(1)},${(s.y - zy).toFixed(1)}`)
              .join(';')
          : undefined
      }
      data-sections={sections.state}
      data-warned={warned.length}
      data-drawing-selected={
        drawing?.selected
          ? [
              drawing.selected.box.minU,
              drawing.selected.box.minV,
              drawing.selected.box.maxU,
              drawing.selected.box.maxV,
            ]
              .map((n) => n.toFixed(1))
              .join()
          : undefined
      }
      data-drawing-frame={
        drawing?.selected?.handles
          ? selectionCorners(drawing.selected.frame)
              .map((p) => `${p.x.toFixed(2)},${p.y.toFixed(2)}`)
              .join(';')
          : undefined
      }
      data-drawing-label={drawing?.selected?.label ?? undefined}
      data-drawing-hidden={drawing?.hiddenBoxes}
      data-drawing-colors={drawing?.colorsData}
      data-drawing-tabs={drawing?.tabsData}
      data-drawing-placing={drawing?.placing ? '1' : undefined}
      data-drawing-measure={drawing?.measureData}
      data-drawing-result={drawing?.resultData}
      data-result-pending={resultsPending > 0 ? '' : undefined}
      data-zone={zones
        .filter((z) => z.selected)
        .map((z) => [z.box.minU, z.box.minV, z.box.maxU, z.box.maxV].map((n) => n.toFixed(1)))
        .join()}
    >
      <canvas ref={setCanvas} data-testid="stage-canvas" />
      {/* The machine's marker and the camera's frame: a layer of its own, never takes a touch */}
      <canvas ref={liveCanvas} className="live-layer" data-testid="stage-live" aria-hidden="true" />
      <StageLegend entries={legend} gridRef={gridLabel} boxRef={legendBox} cluster={drawingOpen} />
    </div>
  );
}

const toPoints = (b: BlankMark) => b.outline.map(([x, y]) => ({ x, y }));

const boundsExtent = (b: { minX: number; minY: number; maxX: number; maxY: number }): Extent => ({
  minU: b.minX,
  maxU: b.maxX,
  minV: b.minY,
  maxV: b.maxY,
});

function boxExtent(b: { min: { x: number; y: number }; max: { x: number; y: number } }): Extent {
  return { minU: b.min.x, maxU: b.max.x, minV: b.min.y, maxV: b.max.y };
}
