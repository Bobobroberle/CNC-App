import { readdirSync, readFileSync, statSync } from 'node:fs';
import { join, relative } from 'node:path';
import { describe, expect, it } from 'vitest';

/**
 * The line of the result (`lib/camResult.ts`) can lie PAST the drawn part: the relief of a hole or a pocket cuts beyond its walls
 * (a dogbone 0.29 r, a T-bone r), so a box, a snap target, a measured corner or a view made from it would be wrong. It is for the
 * picture alone: `TableView` asks for it and hands it to `render/shapes.ts`, which draws it. Nothing that snaps, measures,
 * selects, fits or finds a part by a finger may use it – whatever someone adds later: this reads the sources.
 */
function sources(dir: string): string[] {
  return readdirSync(dir).flatMap((name) => {
    const path = join(dir, name);
    return statSync(path).isDirectory() ? sources(path) : /\.(ts|tsx)$/.test(name) ? [path] : [];
  });
}

/** The code of a file without its comments (they talk about it) */
const code = (file: string) =>
  readFileSync(file, 'utf8')
    .replace(/\/\*[\s\S]*?\*\//g, '')
    .replace(/\/\/[^\n]*/g, '');

const src = join(__dirname, '..', 'src');
const all = sources(src);
const rel = (file: string) => relative(src, file).split('\\').join('/');

describe('who uses the line of the result', () => {
  it('is the table view and the shapes it draws – nothing else imports the module', () => {
    const importers = all
      .filter((file) => /from '(?:\.\.?\/)+(?:lib\/)?camResult'/.test(code(file)))
      .map(rel)
      .sort();
    expect(importers).toEqual(['components/TableView.tsx', 'render/shapes.ts']);
  });

  it('is the one module that asks the library for it', () => {
    const callers = all
      .filter((file) =>
        /\b(finishedPart|finishedLoops|finishedStretches|stretchesOf)\b/.test(code(file)),
      )
      .map(rel)
      .sort();
    expect(callers).toEqual(['lib/camResult.ts']);
  });

  it('is not named in anything that snaps, measures, selects, takes by a finger or fits a view', () => {
    const measuring = [
      'lib/camSnap.ts',
      'lib/camMeasure.ts',
      'lib/camGaps.ts',
      'lib/camSelect.ts',
      'lib/camItems.ts',
      'lib/tableBox.ts',
      'lib/camEdit.ts',
      'lib/camPress.ts',
      'lib/camArrange.ts',
      'lib/camNest.ts',
      'lib/camReveal.ts',
      'lib/gesture.ts',
      'render/hits.ts',
      'render/ghosts.ts',
    ];
    for (const name of measuring) {
      const text = code(join(src, name));
      expect(text, name).not.toMatch(
        /camResult|ContourResult|ResultCache|resultPath|resultLegend|finishedPart|finishedLoops|finishedStretches|stretchesOf|finishKey/,
      );
    }
  });

  it('is not in what the view of the table is fitted to or limited by', () => {
    const view = code(join(src, 'components/TableView.tsx'));
    const between = (from: string, to: string) => {
      const a = view.indexOf(from);
      const b = view.indexOf(to, a);
      expect(a, from).toBeGreaterThan(-1);
      expect(b, to).toBeGreaterThan(a);
      return view.slice(a, b);
    };
    // the extent of everything on the table, what the view may show, "Einpassen"
    for (const part of [
      between('const jobExtent = union(', 'const hasExtent'),
      between('const content = union(', 'const fitted = () =>'),
      between('const fitted = () =>', '\n  );'),
    ]) {
      expect(part).not.toMatch(/result/i);
    }
    // … and the drawing's extent is the drawn parts' box, as it was
    expect(view).toMatch(/const all = itemsBounds\(project\.items\);/);
    expect(view).toMatch(/extent: all \? boundsExtent\(all\) : null,/);
  });
});
