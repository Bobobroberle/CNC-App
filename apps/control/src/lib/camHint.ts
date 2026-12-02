import type { MessageKey } from '../i18n';
import { originSaid, type OriginReading } from './camOrigin';

/**
 * What the hint line under the picture of the drawing workspace says (Layout M, `components/cam/CamHint.tsx`): ONE line
 * of fixed height, so the decision which of the things to say wins is made here – pure, by hand-checked cases – and the
 * component only draws the answer.
 *
 * In this order, the first that applies wins:
 * 1. **Measuring with a point set**: the numbers of the measurement (distance, ΔX, ΔY, angle) and the way to clear it –
 *    the mode is the thing the operator is doing, and it must read its result where he looks.
 * 2. **Measuring, nothing set**: what a tap does now.
 * 3. **The notes of the last file** (empty, skipped, `notes`) while they are fresh – the result of the "Datei" tool.
 * 4. **The sentence of the table**: another program lies on it, or the drawing is ahead of its own – with the button
 *    that puts the drawing there. It stays as long as the state does (it is a state, not a message): a running
 *    measurement and a fresh note are the only things in front of it, and a function used does not hide it – the
 *    operator must never have to wait for a message to fade before he can take the drawing to the table.
 * 5. **The function used last** ("Rechteck hinzugefügt") for `USED_MS`, then it fades back to the standing sentence.
 * 6. **A mode that gives a drag another meaning**: the hand, putting tabs by hand.
 * 7. **What stands in the way** (`attention`): while the selection is a group whose depth cannot be typed (an imported file
 *    with an open line beside closed contours) the way out – "Gruppierung aufheben" in the properties window, which the bar
 *    has no control for –; while a part is not cut, or no program can be made, the number of them and where to look. A
 *    fault must not wait for the operator to open a window: the strip's "Probleme" shows a number only.
 * 8. **Where the parts lie from the zero** (`origin`, Stage 4: the switch "Bezugspunkt der Zeichnung" of the strip's "Anzeigen"
 *    menu, `useUi.aids.origin`, off until the operator switches it on): "Auswahl ab Nullpunkt: X 12 … 62 · Y 5 … 35 mm" – the
 *    selected parts in sight, else all of them (`lib/camOrigin.ts`; the drawing's own numbers, the machine is not asked). Its own
 *    kind, neither `attention` nor `group`. Below the table's sentence and `attention` it can neither delay "Zeichnung auf den Tisch
 *    legen" nor hide a fault – the two written rules above –; above `group` and the standing sentence because the operator switched
 *    it on himself and a standing sentence would hide it for exactly the case it is for (a raster, a selection). **The price: it
 *    shows only while nothing in front of it applies** (another program on the table, a part that is not cut, a hand or tabs by
 *    hand, a measurement – a switch that is on can say nothing for as long as one of those stands), and while it shows, **it is
 *    the `group` sentence's and the frame sentence's place that it takes** (the way to one contour of a group, "Gruppierung
 *    aufheben", is said again as soon as the switch is off). Skipped with nothing drawn and where every part is hidden.
 * 9. **A group is selected** (`group`): the selection is exactly ONE group of two or more parts – a raster, a file's contours, parts
 *    grouped by hand. Tapping one hole took the whole raster, and a drag moves all of it; nothing else says so, nor how to get
 *    to one contour ("Gruppierung aufheben"). Its own kind, not `attention`: that one is "what stands in the way", which specs
 *    and the strip's "Probleme" tell apart – a group is neither a fault nor in the way.
 * 10. **The standing sentence**: what a tap and a drag on the table do – with nothing drawn, what the tools in the column
 *    do; with parts, the frame (its words follow the device setting `useUi.oneFinger`: it never claims that a drag draws
 *    a frame where the setting moves the view). Never a drag-to-draw: the shape tools put the shape on the table at once.
 *
 * The things that fade carry the time they were said at, and the caller passes `now`: the function reads no clock.
 */

/** How long the name of the function used last stays (ms) */
export const USED_MS = 4000;
/** How long the notes of the last file stay in the line (ms; the Problems window keeps them as long as the drawing) */
export const IMPORT_NOTICE_MS = 8000;

export interface Point {
  x: number;
  y: number;
}

export interface Said {
  key: MessageKey;
  params?: Record<string, string | number>;
}

export interface HintState {
  now: number;
  /** Anything drawn at all (the drawing has items) */
  drawn: boolean;
  /** `useUi.oneFinger`: what one finger does on empty table */
  oneFinger: 'frame' | 'view';
  /** "Messen": on, and the points set so far */
  measuring: { on: boolean; a: Point | null; b: Point | null };
  hand: boolean;
  /** Putting tabs by hand is on */
  placing: boolean;
  /** What the last file said, with the time it was said at (0 or missing: nothing); null where it said nothing */
  importNote: (Said & { at: number }) | null;
  /** The function used last, with the time */
  used: (Said & { at: number }) | null;
  /** The facts of the table's sentence */
  table: TableFacts;
  /** What stands in the way (see `attention` of the order above) */
  attention: Attention;
  /**
   * How many parts the selected group has, where the selection is exactly ONE group of two or more parts; 0 otherwise (nothing
   * selected, one part, several groups) – see `group` of the order above
   */
  group: number;
  /**
   * Where the parts lie from the zero (`lib/camOrigin.ts`): null while the switch is off or there is nothing in sight to say it of –
   * see `origin` of the order above
   */
  origin: OriginReading | null;
}

/** What the line says while something stands in the way */
export interface Attention {
  /** The selection is a group of engraving and cutting: its depth is read-only until it is ungrouped */
  groupLocked: boolean;
  /** Parts the program does not hold (`splitProblems(…).notCut`) */
  notCut: number;
  /** Things that keep a program from being made (a refused tool list, a blocking note of the two sides) */
  blocked: number;
}

/** What `tableNotice` needs: the facts that the card of the drawing used to read from the stores */
export interface TableFacts {
  /** The file name of the program on the table, null where there is none */
  fileName: string | null;
  /** That program is the drawing's own (`ownsTable`) */
  owns: boolean;
  /** The drawing has a part that is not hidden */
  visibleParts: boolean;
  /** The drawing has moved on while a job was under way */
  ahead: boolean;
  /** A job is under way */
  running: boolean;
  /** No program can be made from the drawing as it stands (a refused tool list, a two-sided job with a cutter of a part's own) */
  noProgram: boolean;
}

export interface TableNotice {
  /** `other`: another program lies on the table; `behind`: the drawing's own is behind the drawing */
  why: 'other' | 'behind';
  /** The short sentence of the line, with the file name where it names one */
  short: Said;
  /** The whole sentence – the one the Problems window says – for the tooltip */
  full: Said;
  /** The button is closed: a job runs, or no program can be made */
  closed: 'running' | 'noProgram' | null;
}

/**
 * The sentence about the program on the table – the decision the drawing's card made before the layout moved: another
 * program that is not the drawing's own lies there (and there is something to put on the table), or the drawing's own is
 * behind the drawing because a job was under way. Null where neither is so.
 */
export function tableNotice(f: TableFacts): TableNotice | null {
  const other = f.fileName !== null && !f.owns && f.visibleParts;
  const behind = f.ahead && !other;
  if (!other && !behind) return null;
  const file = f.fileName ?? '';
  const full: Said = other
    ? { key: f.running ? 'cam.otherJobRunning' : 'cam.otherJob', params: { file } }
    : f.fileName === null
      ? { key: f.running ? 'cam.ahead.nothing' : 'cam.ahead.empty' }
      : { key: f.running ? 'cam.ahead.running' : 'cam.ahead.done', params: { file } };
  return {
    why: other ? 'other' : 'behind',
    short: other
      ? { key: 'camChrome.hint.other', params: { file } }
      : { key: 'camChrome.hint.behind' },
    full,
    closed: f.running ? 'running' : f.noProgram ? 'noProgram' : null,
  };
}

/**
 * What the notes of the last file come to – the facts are the drawing's (`project.skipped`, `project.notes`) and the
 * flag of the last import (`empty`) – as the one sentence of the line, or null where there is nothing to say.
 */
export function importSaid(f: {
  empty: boolean;
  skipped: Record<string, number>;
  notes: number;
}): Said | null {
  if (f.empty) return { key: 'cam.fileEmpty' };
  const skipped = Object.entries(f.skipped);
  if (skipped.length > 0) {
    return {
      key: 'cam.skipped',
      params: { list: skipped.map(([k, n]) => `${n}× ${k}`).join(', ') },
    };
  }
  if (f.notes === 1) return { key: 'camChrome.hint.importNote' };
  if (f.notes > 0) return { key: 'camChrome.hint.importNotes', params: { n: f.notes } };
  return null;
}

export type Hint =
  | { kind: 'measured'; a: Point; b: Point | null }
  | { kind: 'measure'; say: Said }
  | { kind: 'import'; say: Said }
  | { kind: 'table'; notice: TableNotice }
  | { kind: 'used'; say: Said }
  | { kind: 'mode'; say: Said }
  | { kind: 'attention'; say: Said }
  | { kind: 'origin'; say: Said }
  | { kind: 'group'; say: Said }
  | { kind: 'frame'; view: boolean }
  | { kind: 'empty'; say: Said };

export function hintOf(s: HintState): Hint {
  if (s.measuring.on) {
    if (s.measuring.a) return { kind: 'measured', a: s.measuring.a, b: s.measuring.b };
    return { kind: 'measure', say: { key: 'camChrome.hint.measure' } };
  }
  if (s.importNote && s.now - s.importNote.at < IMPORT_NOTICE_MS) {
    return { kind: 'import', say: { key: s.importNote.key, params: s.importNote.params } };
  }
  const notice = tableNotice(s.table);
  if (notice) return { kind: 'table', notice };
  if (s.used && s.now - s.used.at < USED_MS) {
    return { kind: 'used', say: { key: s.used.key, params: s.used.params } };
  }
  if (s.hand) return { kind: 'mode', say: { key: 'stage.view.handHint' } };
  if (s.placing) return { kind: 'mode', say: { key: 'camChrome.hint.placing' } };
  const { attention } = s;
  if (attention.groupLocked) {
    return { kind: 'attention', say: { key: 'camChrome.hint.groupMixed' } };
  }
  if (attention.notCut > 0) {
    return {
      kind: 'attention',
      say:
        attention.notCut === 1
          ? { key: 'camChrome.hint.notCutOne' }
          : { key: 'camChrome.hint.notCutMany', params: { n: attention.notCut } },
    };
  }
  if (attention.blocked > 0) return { kind: 'attention', say: { key: 'camChrome.hint.noProgram' } };
  // the switch is on, and there is a part in sight to say where it lies (the reading is null for none; the two flags are the
  // line's own rule: nothing drawn and nothing in sight fall through to the sentences below)
  if (s.origin && s.drawn && s.table.visibleParts) {
    return { kind: 'origin', say: originSaid(s.origin) };
  }
  if (s.group >= 2) {
    return { kind: 'group', say: { key: 'camChrome.hint.group', params: { n: s.group } } };
  }
  if (s.drawn) return { kind: 'frame', view: s.oneFinger === 'view' };
  return { kind: 'empty', say: { key: 'camChrome.hint.empty' } };
}

/**
 * The time from `now` at which what the line shows next changes by itself (a message fading), or null where nothing
 * fades: the component sets one timer for it – the line's height never changes with it.
 */
export function nextChange(s: HintState): number | null {
  const times: number[] = [];
  if (s.importNote) times.push(s.importNote.at + IMPORT_NOTICE_MS);
  if (s.used) times.push(s.used.at + USED_MS);
  const ahead = times.filter((at) => at > s.now);
  return ahead.length > 0 ? Math.min(...ahead) - s.now : null;
}
