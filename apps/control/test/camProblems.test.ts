import { describe, expect, it } from 'vitest';
import { splitProblems } from '../src/lib/camProblems';
import type { ToolNote } from '../src/lib/camTools';
import type { CamFlipNote, CamProblem } from '../src/store/cam';

/** Hand-sorted: which codes the library calls "not cut", which "cut differently" (`PROBLEM_EFFECT`), which notes block */
const problem = (code: CamProblem['code'], row = 0): CamProblem => ({ row, code });
const note = (code: ToolNote['code']): ToolNote => ({ code, rows: [0] });

describe('splitProblems: what the Problems window shows and the strip counts', () => {
  it('has nothing to say for a drawing that is cut as drawn', () => {
    expect(splitProblems([], [], [])).toEqual({
      notCut: [],
      differently: [],
      toolRefused: [],
      toolDifferent: [],
      flipBlocking: [],
      count: 0,
    });
  });

  it('counts what is not cut, a tool list no program can be made from and the notes that block', () => {
    const p = splitProblems(
      [problem('tool-too-large', 0), problem('open-contour', 2), problem('hole-too-small', 3)],
      [note('number'), note('clash'), note('gone')],
      [{ code: 'no-thickness' }, { code: 'askew' }, { code: 'hole-on-cut', hole: 1 }],
    );
    expect(p.notCut).toHaveLength(3);
    expect(p.toolRefused).toHaveLength(3);
    expect(p.flipBlocking).toHaveLength(3);
    expect(p.count).toBe(9);
  });

  it('keeps what is cut differently out of the count: a note, not a fault', () => {
    const p = splitProblems(
      [problem('helix-too-big'), problem('peck-not-possible'), problem('order-overridden')],
      [note('missing'), note('probe'), note('kind')],
      [{ code: 'no-back' }, { code: 'hole-in-part', hole: 2 }],
    );
    expect(p.differently).toHaveLength(3);
    expect(p.toolDifferent).toHaveLength(3);
    expect(p.notCut).toHaveLength(0);
    expect(p.toolRefused).toHaveLength(0);
    expect(p.flipBlocking).toHaveLength(0);
    expect(p.count).toBe(0);
  });

  it('sorts a mixed list: a note of the sides that blocks counts, one that only warns does not', () => {
    const flip: CamFlipNote[] = [{ code: 'tools', rows: [1] }, { code: 'no-back' }];
    const p = splitProblems(
      [problem('tool-too-large'), problem('helix-too-big')],
      [note('probe')],
      flip,
    );
    expect(p.notCut.map((x) => x.code)).toEqual(['tool-too-large']);
    expect(p.differently.map((x) => x.code)).toEqual(['helix-too-big']);
    expect(p.flipBlocking.map((x) => x.code)).toEqual(['tools']);
    expect(p.count).toBe(2);
  });
});
