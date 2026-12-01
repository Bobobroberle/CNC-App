import {
  checkWorkspace,
  interpret,
  parseProgram,
  type ParsedLine,
  type Segment,
  type Vec4,
  type Workspace,
  type WorkspaceViolation,
} from '@lowrider/gcode-core';
import type { MachineProfile } from './profile';

type TravelProfile = Pick<MachineProfile, 'travel' | 'hasRotary'>;

const vec = (v: readonly number[]): Vec4 => ({
  x: v[0] ?? 0,
  y: v[1] ?? 0,
  z: v[2] ?? 0,
  a: v[3] ?? 0,
});

const boxOf = ({ travel }: TravelProfile): Workspace => ({
  min: { x: travel.x.min, y: travel.y.min, z: travel.z.min },
  max: { x: travel.x.max, y: travel.y.max, z: travel.z.max },
});

const boxKey = (b: Workspace) =>
  `${b.min.x},${b.min.y},${b.min.z},${b.max.x},${b.max.y},${b.max.z}`;

const offsetsOf = (offset: Vec4) => Array.from({ length: 6 }, () => offset);

/** The check as it always was: one pass over the whole program from the given start. */
function wholeProgram(
  text: string,
  rotary: boolean,
  offset: Vec4,
  start: Vec4,
  box: Workspace,
): WorkspaceViolation[] {
  const { segments } = interpret(text, {
    initialPosition: start,
    wcsOffsets: offsetsOf(offset),
    rotaryAxis: rotary,
  });
  return checkWorkspace(segments, box);
}

/**
 * checkWorkspace keeps one entry per axis and side: the first segment that crosses the limit and
 * the furthest value. The entries of the two halves of a program give the entries of the whole,
 * in the order the whole would have made them.
 */
function joinViolations(
  head: readonly WorkspaceViolation[],
  tail: readonly WorkspaceViolation[],
): WorkspaceViolation[] {
  const found = head.map((v) => ({ ...v }));
  for (const v of tail) {
    const own = found.find((f) => f.axis === v.axis && f.side === v.side);
    if (!own) found.push({ ...v });
    else if (v.side === 'min' ? v.value < own.value : v.value > own.value) own.value = v.value;
  }
  return found;
}

/**
 * What the start position decides about a segment: a position that was NaN at the start and has
 * not been set by the program yet is still NaN in it (so is every arc that begins there).
 */
const startDecides = (s: Segment): boolean => {
  const ends = [s.from.x, s.from.y, s.from.z, s.to.x, s.to.y, s.to.z];
  if (s.arc)
    ends.push(s.arc.center[0], s.arc.center[1], s.arc.radius, s.arc.startAngle, s.arc.sweep);
  return ends.some((v) => !Number.isFinite(v));
};

/** The observable result of running some lines: how many segments and what was said about them. */
const signature = (
  segments: number,
  diagnostics: readonly { severity: string; code: string; lineIndex: number }[],
) => `${segments}|${diagnostics.map((d) => `${d.severity}:${d.code}:${d.lineIndex}`).join(',')}`;

/**
 * A program against one work offset and travel, prepared once: where the machine starts decides
 * only the first moves – a position is whatever the program last set it to. The lines up to the
 * last move that depends on the start (`head`) are run again for every start; everything after
 * them is the same for all starts and was checked once, here (`tail`).
 */
interface Plan {
  text: string;
  rotary: boolean;
  offset: Vec4;
  box: string;
  /** Null where the start decides most of the program (it moves by G91 from where it stands): every start runs it whole */
  split: {
    head: ParsedLine[];
    /** What the head did from an unknown start: a start that makes it do otherwise voids the split */
    signature: string;
    /** What the rest of the program leaves of the travel, for every start */
    tail: WorkspaceViolation[];
  } | null;
}

/**
 * Programs kept prepared: the loaded one as a whole and as the parts the SD list asks about, the
 * section flow's. A plan is small (the lines of the head, a few violations) and holds the text it was
 * made from, so the bound is what the texts add up to; the newest is always kept.
 */
const MAX_PLANS = 48;
const MAX_TEXT = 16_000_000;
const plans: Plan[] = [];

/** Runs the program once from an unknown start and finds the lines the start decides. */
function makePlan(text: string, rotary: boolean, offset: Vec4, box: Workspace): Plan {
  const plan: Plan = { text, rotary, offset, box: boxKey(box), split: null };
  const parsed = parseProgram(text);
  // `a` never reaches X, Y or Z (no arc is drawn in a plane with it), so it can be a number.
  const unknown: Vec4 = { x: NaN, y: NaN, z: NaN, a: 0 };
  const { segments, diagnostics } = interpret(parsed, {
    initialPosition: unknown,
    wcsOffsets: offsetsOf(offset),
    rotaryAxis: rotary,
  });
  let last = -1;
  for (const s of segments) if (startDecides(s)) last = s.index;
  const headEnd = last < 0 ? 0 : segments[last]!.lineIndex + 1;
  if (headEnd * 2 > parsed.length) return plan;
  plan.split = {
    head: parsed.slice(0, headEnd),
    signature: signature(
      last + 1,
      diagnostics.filter((d) => d.lineIndex < headEnd),
    ),
    tail: checkWorkspace(segments.slice(last + 1), box),
  };
  return plan;
}

function planFor(text: string, rotary: boolean, offset: Vec4, box: Workspace): Plan {
  const key = boxKey(box);
  const i = plans.findIndex(
    (p) =>
      p.rotary === rotary &&
      p.box === key &&
      p.offset.x === offset.x &&
      p.offset.y === offset.y &&
      p.offset.z === offset.z &&
      p.offset.a === offset.a &&
      p.text === text,
  );
  const plan = i >= 0 ? plans.splice(i, 1)[0]! : makePlan(text, rotary, offset, box);
  plans.unshift(plan);
  let kept = 0;
  let size = 0;
  for (const p of plans) {
    size += p.text.length;
    if (kept > 0 && (kept >= MAX_PLANS || size > MAX_TEXT)) break;
    kept++;
  }
  plans.length = kept;
  return plan;
}

/** The last answer (read only): every caller of one render asks the same question. */
let answered: { plan: Plan; start: string; result: WorkspaceViolation[] } | null = null;

/**
 * Checks a program against the machine travel with the controller's current
 * work offset. WCO already contains the active work offset plus G92 and tool
 * length offset, so it applies to every coordinate system the job uses.
 *
 * The answer is the one a run of the whole program from `mpos` gives, but the program is
 * prepared once per work offset and travel: moving the machine only runs the lines its position
 * decides (usually the first two moves), never the whole program again. The returned list is
 * shared between callers and must not be changed.
 */
export function travelViolations(
  text: string,
  profile: TravelProfile,
  wco: readonly number[],
  /** Current machine position: where the first move starts */
  mpos: readonly number[],
): WorkspaceViolation[] {
  const box = boxOf(profile);
  const start = vec(mpos);
  const plan = planFor(text, profile.hasRotary, vec(wco), box);
  const startKey = `${start.x},${start.y},${start.z},${start.a}`;
  if (answered && answered.plan === plan && answered.start === startKey) return answered.result;
  let result: WorkspaceViolation[] | null = null;
  const { split } = plan;
  if (split) {
    const run = interpret(split.head, {
      initialPosition: start,
      wcsOffsets: offsetsOf(plan.offset),
      rotaryAxis: plan.rotary,
    });
    // The same lines said the same (no arc the start made impossible): the rest of the program is as it was.
    if (signature(run.segments.length, run.diagnostics) === split.signature) {
      result = joinViolations(checkWorkspace(run.segments, box), split.tail);
    }
  }
  result ??= wholeProgram(text, plan.rotary, plan.offset, start, box);
  answered = { plan, start: startKey, result };
  return result;
}

/** Forgets what was prepared (tests). */
export function forgetTravelPlans(): void {
  plans.length = 0;
  answered = null;
}
