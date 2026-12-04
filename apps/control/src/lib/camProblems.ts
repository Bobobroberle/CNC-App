import { MIN_PECK, PROBLEM_EFFECT, SPIRAL_MAX_STEPOVER } from '@lowrider/cam';
import { t } from '../i18n';
import { blocksFlip, type CamFlipNote, type CamProblem } from '../store/cam';
import { TOOL_NOTE_EFFECT, type ToolNote } from './camTools';
import { formatNumber } from './format';

/** A problem of one part in words, the way the Problems window lists it ("Kontur 2: Werkzeug zu groß dafür.") */
export function problemText(p: CamProblem): string {
  return t(`cam.problems.${p.code}`, {
    n: p.row + 1,
    min: formatNumber(MIN_PECK, 2),
    // the most the spiral takes as a stepover, in percent of the cutter's diameter (the library's own constant)
    max: formatNumber(SPIRAL_MAX_STEPOVER * 100),
  });
}

/**
 * What the drawing's program cannot do or does differently, sorted the way the Problems window shows it and the strip
 * counts it – ONE function for both, so the number on the button is the number of things in the window.
 *
 * `notCut` – a contour the library cannot cut at all (a cutter too large, an open contour, a hole too small …);
 * `toolRefused` – a tool list no program can be made from (a T number twice, a number that is none …);
 * `flipBlocking` – a note of the two-sided job that keeps the job from being handed over;
 * `differently` / `toolDifferent` – cut, but not as asked: notes, no faults, and not counted.
 * `count` is what is wrong: not cut + refused tools + blocking notes of the two sides.
 */
export interface Problems {
  notCut: CamProblem[];
  differently: CamProblem[];
  toolRefused: ToolNote[];
  toolDifferent: ToolNote[];
  flipBlocking: CamFlipNote[];
  count: number;
}

export function splitProblems(
  problems: readonly CamProblem[],
  toolNotes: readonly ToolNote[],
  flipNotes: readonly CamFlipNote[],
): Problems {
  const notCut = problems.filter((p) => PROBLEM_EFFECT[p.code] === 'not-cut');
  const differently = problems.filter((p) => PROBLEM_EFFECT[p.code] === 'cut-differently');
  const toolRefused = toolNotes.filter((n) => TOOL_NOTE_EFFECT[n.code] === 'refused');
  const toolDifferent = toolNotes.filter((n) => TOOL_NOTE_EFFECT[n.code] === 'cut-differently');
  const flipBlocking = flipNotes.filter(blocksFlip);
  return {
    notCut,
    differently,
    toolRefused,
    toolDifferent,
    flipBlocking,
    count: notCut.length + toolRefused.length + flipBlocking.length,
  };
}
