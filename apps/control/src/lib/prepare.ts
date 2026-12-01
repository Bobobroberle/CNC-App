import { safeFileName } from '@lowrider/fluidnc-client';
import {
  analyzeProgram,
  ensureModalPreamble,
  removeToolLengthTable,
  splitAtToolChanges,
  toolChangeStarts,
  type Kinematics,
  type ProgramAnalysis,
} from '@lowrider/gcode-core';

export interface PreparedPart {
  number: number;
  tool: number | undefined;
  /** File name for the SD card */
  fileName: string;
  text: string;
  lineCount: number;
  /** Estimated run time, seconds */
  seconds: number;
  /** Errors left after repair (should be none) */
  errors: number;
}

export interface PreparedJob {
  /** Lines where G43 H was removed */
  repairedLines: number[];
  /** `G21 G90 G17 G94` was put in front because the file moves before setting them */
  addedPreamble: boolean;
  parts: PreparedPart[];
}

/**
 * Makes a CAM file safe to run from FluidNC's SD card: sets units and
 * absolute distance where the file does not (Estlcam), removes tool-table
 * offsets and splits at tool changes, which FluidNC would run through.
 */
export function prepareJob(text: string, fileName: string, kinematics: Kinematics): PreparedJob {
  const repaired = removeToolLengthTable(text);
  const safe = ensureModalPreamble(repaired.text);
  const parts = splitAtToolChanges(safe.text);
  const base = safeFileName(fileName.replace(/\.[^.]*$/, ''));
  return {
    repairedLines: repaired.changedLines,
    addedPreamble: safe.added,
    parts: parts.map((p) => {
      const analysis = analyzeProgram(p.text, { kinematics, rotaryAxis: false });
      const suffix =
        parts.length === 1
          ? ''
          : `_${p.number}of${parts.length}${p.tool === undefined ? '' : `_T${p.tool}`}`;
      return {
        number: p.number,
        tool: p.tool,
        fileName: `${base}${suffix}.nc`,
        text: p.text,
        lineCount: analysis.lineCount,
        seconds: analysis.timeline?.total ?? 0,
        errors: analysis.diagnostics.filter((d) => d.severity === 'error').length,
      };
    }),
  };
}

/**
 * What the job store knows about a program it analysed itself: the analysis, and what it was made with. Kept per
 * `lines` array (the one `splitLines` made of the text the program was loaded from), so it goes when the program does.
 */
export interface AnalysisOrigin {
  analysis: ProgramAnalysis;
  kinematics: Kinematics;
  /** The machine has a rotary axis: the analysis let A words through */
  rotary: boolean;
}

const origins = new WeakMap<readonly string[], AnalysisOrigin>();

/** The job store says: this analysis is of these lines (made by `splitLines` of the program's text). */
export function rememberAnalysis(lines: readonly string[], origin: AnalysisOrigin): void {
  origins.set(lines, origin);
}

/** Whether `rememberAnalysis` was told of these lines – a new analysis of them (a changed machine) replaces the old. */
export function analysedHere(lines: readonly string[]): boolean {
  return origins.has(lines);
}

/**
 * The prepared job of a program the store analysed itself, without reading it again – or null where that cannot be
 * told from the analysis alone. It can where the answer is a fact of that analysis:
 * - no diagnostics at all: no line was refused, so none holds a `G43` (the interpreter refuses every one, and a line
 *   the parser refused would stand in the list as well) – the repair changes nothing;
 * - a machine without a rotary axis: the analysis read the program the way `prepareJob` does (A words are errors),
 *   so the part's analysis *is* the analysis of the program, and with no diagnostics at all it has no error;
 * - the same kinematics: the time is the same estimate;
 * - the program sets units and distance before it moves (`ensureModalPreamble` puts nothing in front), and falls
 *   into one part at its tool changes (`toolChangeStarts` of the events – the same function `splitAtToolChanges` uses,
 *   and the same events: with no diagnostics, letting A words through or not made no difference).
 * Then the one part is the program itself, as `removeToolLengthTable` and `splitAtToolChanges` write it. Anything else
 * – a repair, a preamble, several tools, a rotary machine, an analysis made for other kinematics – is `prepareJob`.
 */
function preparedFromAnalysis(
  fileName: string,
  lines: readonly string[],
  kinematics: Kinematics,
): PreparedJob | null {
  const origin = origins.get(lines);
  if (!origin || origin.rotary || origin.kinematics !== kinematics) return null;
  const { analysis } = origin;
  if (analysis.diagnostics.length > 0) return null;
  const text = lines.join('\n');
  // (a line that ends in a carriage return of its own – a file written with two of them before the line feed – stays
  // in the text `prepareJob` writes only as far as it stays in these lines: not worth proving, the slow way is right)
  if (text.includes('\r') || ensureModalPreamble(text).added) return null;
  const starts = toolChangeStarts(analysis.events);
  if (starts.length !== 1) return null;
  // `splitLines` of the text: the last empty line of a program that ends in a newline is no line
  const last = lines.length - 1;
  return {
    repairedLines: [],
    addedPreamble: false,
    parts: [
      {
        number: 1,
        tool: starts[0]!.tool,
        fileName: `${safeFileName(fileName.replace(/\.[^.]*$/, ''))}.nc`,
        text,
        lineCount: last > 0 && lines[last] === '' ? last : lines.length,
        seconds: analysis.timeline?.total ?? 0,
        errors: 0,
      },
    ],
  };
}

/**
 * The program as the travel check reads it – tool-table offsets repaired, which `removeToolLengthTable` does:
 * of a program the store analysed itself without a diagnostic that is the program as it stands, and it is not read again.
 */
export function repairedText(lines: readonly string[]): string {
  const text = lines.join('\n');
  const origin = origins.get(lines);
  return origin && origin.analysis.diagnostics.length === 0 && !text.includes('\r')
    ? text
    : removeToolLengthTable(text).text;
}

let cache: {
  fileName: string;
  lines: readonly string[];
  kinematics: Kinematics;
  result: PreparedJob;
} | null = null;

/**
 * The prepared parts of the loaded job, computed once per job: the start,
 * the readiness check and the parts list all ask for them.
 */
export function preparedFor(
  fileName: string,
  lines: readonly string[],
  kinematics: Kinematics,
): PreparedJob {
  if (
    cache &&
    cache.fileName === fileName &&
    cache.lines === lines &&
    cache.kinematics === kinematics
  ) {
    return cache.result;
  }
  const result =
    preparedFromAnalysis(fileName, lines, kinematics) ??
    prepareJob(lines.join('\n'), fileName, kinematics);
  cache = { fileName, lines, kinematics, result };
  return result;
}
