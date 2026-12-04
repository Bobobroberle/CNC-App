import { PROBLEM_EFFECT } from '@lowrider/cam';
import { describe, expect, it } from 'vitest';
import { de } from '../src/i18n/de';
import { en } from '../src/i18n/en';
import { problemText, splitProblems } from '../src/lib/camProblems';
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

describe('the spiral that could not be cut', () => {
  it('is a note, not a fault: cut differently, never counted – its part is listed with the others', () => {
    expect(PROBLEM_EFFECT['spiral-not-possible']).toBe('cut-differently');
    const p = splitProblems(
      [problem('spiral-not-possible', 2), problem('tool-too-large', 0)],
      [],
      [],
    );
    expect(p.differently.map((x) => [x.code, x.row])).toEqual([['spiral-not-possible', 2]]);
    expect(p.notCut.map((x) => x.code)).toEqual(['tool-too-large']);
    expect(p.count).toBe(1);
  });

  it('has ONE text in both languages that names the contour and the limit the spiral asks – and no word of the library', () => {
    // the contour's number is row + 1, as for every other problem; 50 is the library's own SPIRAL_MAX_STEPOVER in percent
    expect(problemText(problem('spiral-not-possible', 2))).toBe(
      'Kontur 3: Die Spirale geht hier nicht – die Tasche wird in Ringen ausgeräumt. Die Spirale gibt es für Taschen ohne Inseln und ohne Engstellen und bei einem Bahnabstand bis 50 % des Fräserdurchmessers.',
    );
    expect(en.cam.problems['spiral-not-possible'].replace('{n}', '3').replace('{max}', '50')).toBe(
      'Contour 3: the spiral is not possible here – the pocket is cleared in rings. The spiral is for pockets without islands and without narrow necks, with a stepover up to 50 % of the cutter’s diameter.',
    );
    for (const text of [
      de.cam.problems['spiral-not-possible'],
      en.cam.problems['spiral-not-possible'],
    ]) {
      expect(text).not.toMatch(/clipper|polygon|offset/i);
    }
  });

  it("every code the library can say has a text in German and in English with the part's number", () => {
    for (const code of Object.keys(PROBLEM_EFFECT)) {
      for (const dictionary of [de, en]) {
        const text = (dictionary.cam.problems as Record<string, string>)[code];
        expect(text, code).toBeTruthy();
        expect(text, code).toContain('{n}');
      }
    }
  });
});
