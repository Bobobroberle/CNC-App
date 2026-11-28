import { readdirSync, readFileSync, statSync } from 'node:fs';
import { join, relative } from 'node:path';
import { describe, expect, it } from 'vitest';

/**
 * Only a gesture on the table asks the panel to bring the card of the selection into view (`lib/camReveal.ts`): the one
 * caller of `requestReveal` is `components/tableReveal.ts`, the host wrapper of the table's gesture layer. A tick, a name, an eye,
 * a tile, a chip, a key, undo, "Alles auswählen" – none of them may, whatever someone adds later: this reads the sources.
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

describe('who calls requestReveal', () => {
  const src = join(__dirname, '..', 'src');
  const callers = sources(src)
    .filter((file) => /\brequestReveal\b/.test(code(file)))
    .map((file) => relative(src, file).split('\\').join('/'))
    .sort();

  it("is the table's gesture wrapper, and the store that holds the counter", () => {
    expect(callers).toEqual(['components/tableReveal.ts', 'store/cam.ts']);
  });

  it('is called from one place only', () => {
    const calls = sources(src)
      .map((file) => code(file).match(/\.requestReveal\(\)/g)?.length ?? 0)
      .reduce((a, b) => a + b, 0);
    expect(calls).toBe(1);
  });
});
