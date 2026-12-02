import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';

/**
 * The tiers of the top bar (`src/styles/cambar.css`): where the row of the bar is too narrow the style sheet drops items,
 * decided by the width of the bar's own container (`@container cambar`). The thresholds are MEASURED, not computed: this
 * test holds them next to the widths they were measured from, so that a change of an item's width or of a threshold that
 * leaves a tier too narrow for its items – an overflow nobody would see until a window of that width – fails here.
 *
 * Measured (headless Chromium, desktop project, the shared tree of Stage 3.2, a rectangle, an ellipse and a slot selected –
 * the same sums, the words of the size fields have one width; a circle has one field and needs 102 px less –,
 * `getBoundingClientRect` of every item and the 8 px gaps between them, summed): the width of the row's content in each tier. The room the bar has is
 * the viewport less 94 px (1280 → 1186, 1138 → 1044, 820 → 726, 600 → 506).
 */
const NEED = {
  /** back · kind · depth (word, short word, field) · reset (word) · size · cutter · copy · delete · "…" · undo · redo */
  wide: 1162,
  /** without the cutter; the reset is its icon */
  noCutter: 944,
  /** without copy and delete */
  noCopy: 840,
  /** the depth's word is the short word "Tiefe" (35 px), the kind select 8 rem – an iPad upright (726 px of room) holds it with 11 px to spare */
  shortWord: 715,
  /** without the size, the kind select 7.5 rem with a slimmer chevron, the depth's field 4 rem – what a window of 600 px (506 px of room) has to hold */
  narrowest: 495,
} as const;

/** What a threshold keeps of slack over the width the tier below it needs, px (sub-pixel boxes, a scrollbar's hair) */
const SLACK = 8;

const css = readFileSync(join(__dirname, '../src/styles/cambar.css'), 'utf8');
const tiers = [...css.matchAll(/@container cambar \(max-width: (\d+)px\) \{([\s\S]*?)\n\}/g)].map(
  (m) => ({ width: Number(m[1]), body: m[2]! }),
);

describe('the tiers of the top bar', () => {
  it('are four, widest first, each a container query on the bar’s own container', () => {
    expect(tiers.map((t) => t.width)).toEqual([1170, 952, 848, 723]);
    expect(css).toMatch(/\.cam-chrome \.cam-topbar \{[^}]*container:\s*cambar \/ inline-size/);
    // (no query of the panel's old container, no query of the screen)
    expect(css).not.toMatch(/@container cam-workspace|@media/);
  });

  it('keep room for what the tier below them needs – SLACK px more than the measured width', () => {
    const [t1, t2, t3, t4] = tiers.map((t) => t.width) as [number, number, number, number];
    // above t1 the whole row shows: it needs NEED.wide; between t1 and t2 the row without the cutter, and so on
    expect(t1 - SLACK).toBeGreaterThanOrEqual(NEED.wide);
    expect(t2 - SLACK).toBeGreaterThanOrEqual(NEED.noCutter);
    expect(t3 - SLACK).toBeGreaterThanOrEqual(NEED.noCopy);
    expect(t4 - SLACK).toBeGreaterThanOrEqual(NEED.shortWord);
    // the narrowest tier must hold in a window of 600 px: the viewport less 94 px of the picture's frame
    expect(600 - 94).toBeGreaterThanOrEqual(NEED.narrowest);
    // the tiers get narrower by what they drop, never wider
    expect(NEED.wide).toBeGreaterThan(NEED.noCutter);
    expect(NEED.noCutter).toBeGreaterThan(NEED.noCopy);
    expect(NEED.noCopy).toBeGreaterThan(NEED.shortWord);
    expect(NEED.shortWord).toBeGreaterThan(NEED.narrowest);
  });

  it('serve the targets of the machine’s screens: the whole row at 1280, without the cutter at 1138 and 1180, and so on', () => {
    // the room of the bar at some widths of the viewport (measured: the viewport less 94 px)
    const room = (viewport: number) => viewport - 94;
    const tierOf = (w: number) => tiers.filter((t) => w <= t.width).length;
    expect(tierOf(room(1280))).toBe(0);
    expect(tierOf(room(1366))).toBe(0);
    expect(tierOf(room(1138))).toBe(1);
    expect(tierOf(room(1180))).toBe(1);
    expect(tierOf(room(1024))).toBe(2);
    expect(tierOf(room(820))).toBe(3);
    expect(tierOf(room(600))).toBe(4);
  });

  it('drop the items named, and only the ones that can go: the way back, the kind, the depth’s field, "…", undo and redo stay at every width', () => {
    const [cutter, copy, word, narrow] = tiers.map((t) => t.body);
    expect(cutter).toMatch(/\.cam-bar-tool \{\s*display:\s*none/);
    expect(cutter).toMatch(/\.cam-bar-reset-text \{\s*display:\s*none/);
    expect(cutter).toMatch(/\.cam-bar-reset-icon \{\s*display:\s*block/);
    expect(copy).toMatch(/\.cam-bar-dup,\s*\.cam-bar-del \{\s*display:\s*none/);
    expect(word).toMatch(/\.cam-bar-dstack \{\s*display:\s*none/);
    expect(word).toMatch(/\.cam-bar-dshort \{\s*display:\s*block/);
    expect(word).toMatch(/\.cam-bar-kind \{\s*width:\s*8rem/);
    // (everything the group holds is gone by now: the group itself goes, so no empty gap of 16 px is left in the row)
    expect(narrow).toMatch(/\.cam-bar-extras \{\s*display:\s*none/);
    expect(narrow).toMatch(/\.cam-bar-kind \{\s*width:\s*7\.5rem/);
    expect(narrow).toMatch(/\.cam-bar-field \[data-slot='input-control'\] \{\s*width:\s*4rem/);
    for (const stays of [
      '.cam-head-back',
      '.cam-head-more',
      '.cam-head-undo',
      '.cam-head-redo',
      '.cam-bar-kind {\n    display',
      '.cam-bar-depth',
      '.cam-bar-reset {\n    display',
    ]) {
      for (const t of tiers) expect(t.body, stays).not.toContain(stays);
    }
    // the depth's field is never hidden or cut away by a tier (the narrowest only makes it a little narrower)
    for (const t of tiers) {
      expect(t.body).not.toMatch(/\.cam-bar-field[^{]*\{[^}]*display:\s*none/);
    }
  });

  it('never wrap and never grow the bar: items have fixed widths and the row never wraps', () => {
    expect(css).not.toMatch(/flex-wrap:\s*wrap/);
    expect(css).toMatch(/\.cam-bar-kind \{[^}]*width:\s*10\.5rem/);
    expect(css).toMatch(/\.cam-bar-tool \{[^}]*width:\s*9rem/);
    // the short word of a size field has one width for every word (B, H, Ø, L, Rx, Ry): the row never depends on the shape
    expect(css).toMatch(/\.cam-bar-cap \{[^}]*width:\s*1\.125rem/);
    expect(css).toMatch(/\.cam-bar-sizef \[data-slot='input-control'\] \{\s*width:\s*4\.5rem/);
  });
});
