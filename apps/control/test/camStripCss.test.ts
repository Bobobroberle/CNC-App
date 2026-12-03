import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';

/**
 * The strip's one tier and the height of the top row (`src/styles/camchrome.css`, `@container camstrip`; `cambar.css`): where the strip under the picture is too narrow
 * for the words of Fangen, Anzeigen, Probleme and Teile they become their symbols, so the hint line keeps its room. The
 * threshold is MEASURED, not computed – this test holds it next to the widths it was measured from, so that a change of a
 * button's width or of the threshold that leaves the hint line too narrow in either form fails here.
 *
 * Measured (headless Chromium, desktop project, a rectangle selected, `getBoundingClientRect`, widths in px): the strip's
 * CONTENT is the strip less its 16 px of padding.
 */
const WORDS = { snap: 119, display: 132, problems: 105, parts: 68, handOver: 169 } as const;
/** The count on Probleme: one digit widened the button by 34 (105 → 139), a second digit by 4.4 more – measured – so 42 has 3.6 px to spare */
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

  it('keeps the room of the problems’ count whether a count shows or not: the slot is as wide as the mark of one digit', () => {
    // (a button of the strip must not move by the width of a mark under a finger when a problem comes – `e2e/camchrome.spec.ts`)
    expect(css).toMatch(/\.cam-strip-count-slot \{[^}]*min-width:\s*1\.875rem/);
    expect(css).toMatch(/\.cam-strip-count-slot \{[^}]*margin-left:\s*0\.25rem/);
    // …and the mark itself has no margin of its own on top of it
    expect(css).not.toMatch(/\.cam-strip-count \{[^}]*margin-left/);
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

describe('the top row of the chrome', () => {
  const cambar = readFileSync(join(__dirname, '../src/styles/cambar.css'), 'utf8');
  const body = (text: string, head: string) => {
    const i = text.indexOf(head);
    expect(i, head).toBeGreaterThan(-1);
    return text.slice(text.indexOf('{', i) + 1, text.indexOf('}', i));
  };

  it('is one target high in every state – the fields and selects are a target plus their borders and must not make it taller', () => {
    // The fields and selects of the bar are 46 px (a target of 44 and the two borders of their shell); with parts selected
    // they made the row 2 px taller than the message of the empty states, and the picture below it moved and shrank by 2 px
    // with every change between "nothing selected" and "a part" (measured: top row 52 → 54 px, picture top 188.2 → 190.2).
    // (anchored: a `min-height` would not hold the row to one height)
    expect(body(cambar, '\n.cam-topbar-row {')).toMatch(/(?:^|[;{\s])height:\s*var\(--target\)/);
    // the top row itself has a minimum of a target and its margins and no height of its own
    expect(body(css, '\n.cam-top {')).toMatch(/min-height:\s*var\(--cam-row\)/);
    expect(body(css, '\n.cam-top {')).not.toMatch(/(?:^|[^-])height:/);
  });
});

describe('the menu "Anzeigen" (`src/styles/camtools.css`)', () => {
  const tools = readFileSync(join(__dirname, '../src/styles/camtools.css'), 'utf8');
  const rule = tools.match(/\.cam-display-menu \{\s*min-width:\s*([\d.]+)rem;\s*\}/);
  const menu = Number(rule?.[1]) * 16;

  // What a word beside its box has in the menu: the width less the flyout's border (1 px a side) and padding (0.5rem a side), the box
  // (`size-6`, 24 px) and the gap of the row (`gap-3`, 12 px) – read from `float.css`, `ui/checkbox.tsx` and the row's classes
  const roomFor = (width: number) => width - 2 * 1 - 2 * 8 - 24 - 12;
  /** The width the menu had until Stage 4's fix pass; E2's screenshot (headless Chromium, 1138 × 712) shows "Bezugspunkt der Zeichnung" broken in two in it */
  const WRAPPED_IN = 14 * 16;

  it('is one rule with a minimum width in rem (the width is the flyout’s own: its content decides above it)', () => {
    expect(rule).not.toBeNull();
    expect(Number.isFinite(menu)).toBe(true);
  });

  it('gives the third switch’s word more room than the 170 px at which it broke in two – computed, the word itself was not measured', () => {
    expect(roomFor(WRAPPED_IN)).toBe(170);
    expect(roomFor(menu)).toBeGreaterThan(roomFor(WRAPPED_IN));
  });

  it('does not reach past the strip’s left edge at 700 px, 820 px and 1138 px: the menu grows to the left from the right edge of its button', () => {
    // The strip's own width at those windows (lane W1a's readings, `legend.spec` names 742 and 1060) less what lies right of "Anzeigen":
    // the symbol form from 52 rem down (Probleme 80 with the room of its count – lane F1's reading –, Teile one target), the words above
    const rightOf = (problems: number, parts: number) =>
      GAP + problems + GAP + parts + GAP + WORDS.handOver + 8;
    const symbol = rightOf(80, SYMBOL);
    const words = rightOf(WORDS.problems + 34, WORDS.parts);
    expect(symbol).toBe(325);
    expect(words).toBe(408);
    for (const [window, strip, right] of [
      [700, 622, symbol],
      [820, 742, symbol],
      [1138, 1060, words],
    ] as const) {
      expect(strip - right - menu, `${window} px: room left of the menu`).toBeGreaterThanOrEqual(0);
    }
    // (700 px is the tight one: 25 px to spare at 17rem – a menu 25 px wider would reach over the tool column there)
  });
});
