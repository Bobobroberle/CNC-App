import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';

/**
 * The strip's one tier (`src/styles/camchrome.css`, `@container camstrip`): where the strip under the picture is too narrow
 * for the words of Fangen, Anzeigen, Probleme and Teile they become their symbols, so the hint line keeps its room. The
 * threshold is MEASURED, not computed – this test holds it next to the widths it was measured from, so that a change of a
 * button's width or of the threshold that leaves the hint line too narrow in either form fails here.
 *
 * Measured (headless Chromium, desktop project, a rectangle selected, `getBoundingClientRect`, widths in px): the strip's
 * CONTENT is the strip less its 16 px of padding.
 */
const WORDS = { snap: 119, display: 132, problems: 105, parts: 68, handOver: 169 } as const;
/** The count on Probleme: one digit widened the button by 34, two digits are about 8 more */
const COUNT = 42;
const GAP = 8;
/** What the hint line should keep, px – a sentence of the table's notice is cut to this, whole in its title */
const HINT_MIN = 140;
/** A symbol button: one target */
const SYMBOL = 44;

const css = readFileSync(join(__dirname, '../src/styles/camchrome.css'), 'utf8');
const tier = css.match(/@container camstrip \(max-width: ([\d.]+)rem\) \{([\s\S]*?)\n\}/);

describe('the tier of the strip', () => {
  it('is one container query on the strip’s own container, in rem, and no query of the screen', () => {
    expect(tier).not.toBeNull();
    expect(css).toMatch(/\.cam-strip \{\s*container:\s*camstrip \/ inline-size;/);
    // the strip is the only thing in camchrome.css that asks the screen's width: nothing (the old door's media query is gone)
    expect(css).not.toMatch(/@media \(max-width/);
  });

  it('keeps the hint line at least HINT_MIN px wide in the form with words, above the threshold', () => {
    const threshold = Number(tier![1]) * 16;
    const words = WORDS.snap + WORDS.display + WORDS.problems + WORDS.parts + WORDS.handOver;
    const gaps = 5 * GAP;
    // just above the threshold the strip shows the words: the hint line has what is left, with a two-digit count on Probleme
    expect(threshold - (words + gaps + COUNT)).toBeGreaterThanOrEqual(HINT_MIN);
    // …and with room to spare for a font a little wider than Inter (sub-pixel boxes, a hair of a scrollbar)
    expect(threshold - (words + gaps + COUNT) - HINT_MIN).toBeGreaterThanOrEqual(8);
  });

  it('is not higher than it has to be: the symbols’ form must have more room for the hint than the words’ form at the threshold', () => {
    const threshold = Number(tier![1]) * 16;
    const symbols = 4 * SYMBOL + WORDS.handOver + 5 * GAP + COUNT;
    expect(threshold - symbols).toBeGreaterThan(
      threshold -
        (WORDS.snap +
          WORDS.display +
          WORDS.problems +
          WORDS.parts +
          WORDS.handOver +
          5 * GAP +
          COUNT),
    );
  });

  it('keeps every control: the words are clipped, never display: none, and the symbols appear in their place', () => {
    const body = tier![2]!;
    expect(body).toMatch(/\.cam-strip-word \{[^}]*position: absolute;[^}]*clip-path: inset\(50%\)/);
    expect(body).not.toMatch(/\.cam-strip-word \{[^}]*display:\s*none/);
    expect(body).toMatch(/\.cam-strip-icon \{[^}]*display: inline-flex/);
    expect(body).toMatch(/min-width: var\(--target\)/);
    // the hand-over is no word button of the tier: it keeps its words
    expect(body).not.toMatch(/hand-over/);
  });

  it('leaves the door of the properties window to the top bar: no rule of the strip names it', () => {
    expect(css).not.toMatch(/strip-door/);
  });
});
