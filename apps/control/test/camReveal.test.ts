import { rectangle } from '@lowrider/cam';
import { describe, expect, it } from 'vitest';
import type { CamItem } from '../src/lib/camItems';
import {
  REVEAL_GAP,
  revealDecision,
  sameSelection,
  selectionMoved,
  type RevealCase,
  type RevealOrigin,
  type RevealWhy,
} from '../src/lib/camReveal';
import { useCam } from '../src/store/cam';

/**
 * The scroll of the panel after a tap on the table (R1–R7 of the design): what is allowed – and, as one table, what
 * never is. A panel 400 px high (page y 100 – 500) with a pinned head of 52 px: what lies at y ≥ 152 and ≤ 500 is in
 * view.
 */
const room = { top: 100, bottom: 500 };
const pinned = 52;

/** A case that reveals: the card's title far above the view, nothing in the way */
const reveals: RevealCase = {
  origin: 'table',
  selected: 3,
  holds: 0,
  fingers: 0,
  panelTouched: false,
  sheet: null,
  tableDown: false,
  shown: true,
  geometry: {
    room,
    pinned,
    title: { top: -300, bottom: -260 },
    field: { top: -250, bottom: -190 },
  },
};

const geometry = (title: [number, number], field: [number, number] | null = null) => ({
  room,
  pinned,
  title: { top: title[0], bottom: title[1] },
  field: field ? { top: field[0], bottom: field[1] } : null,
});

describe('revealDecision: what is allowed', () => {
  it('puts the title row a little under the pinned head when it lies above the view', () => {
    const d = revealDecision(reveals);
    // the title is at y −300; it should be at room.top + pinned + gap = 160 → the panel scrolls up by 460
    expect(d).toEqual({ reveal: true, by: -300 - (100 + pinned + REVEAL_GAP) });
    expect(d.reveal && d.by).toBeLessThan(0);
  });

  it('scrolls down when the card lies below the fold', () => {
    const d = revealDecision({ ...reveals, geometry: geometry([620, 660], [670, 730]) });
    expect(d).toEqual({ reveal: true, by: 620 - (100 + pinned + REVEAL_GAP) });
    expect(d.reveal && d.by).toBeGreaterThan(0);
  });

  it('scrolls when the title is under the pinned head, though it is inside the scroller', () => {
    // y 120–150 is inside the panel's box, but the head (100–152) covers it
    const d = revealDecision({ ...reveals, geometry: geometry([120, 150], [160, 220]) });
    expect(d.reveal).toBe(true);
  });

  it('scrolls when the title is in view but the first row of fields is not whole in it', () => {
    // the title at 440–480 is in view; the fields at 490–550 reach below the fold
    const d = revealDecision({ ...reveals, geometry: geometry([440, 480], [490, 550]) });
    expect(d).toEqual({ reveal: true, by: 440 - (100 + pinned + REVEAL_GAP) });
  });

  it('scrolls for a card that has no row of fields, by its title alone', () => {
    expect(revealDecision({ ...reveals, geometry: geometry([-50, -10]) }).reveal).toBe(true);
  });

  it('does nothing where title and fields are in view already', () => {
    expect(revealDecision({ ...reveals, geometry: geometry([200, 240], [250, 320]) })).toEqual({
      reveal: false,
      why: 'in-view',
    });
    // (the edges count as inside: boxes are rounded)
    expect(revealDecision({ ...reveals, geometry: geometry([152, 192], [200, 500]) })).toEqual({
      reveal: false,
      why: 'in-view',
    });
  });

  it('does nothing where the title already is where a scroll would put it (a first row that cannot fit does not fit any better)', () => {
    const top = 100 + pinned + REVEAL_GAP;
    expect(
      revealDecision({ ...reveals, geometry: geometry([top, top + 40], [top + 50, 560]) }),
    ).toEqual({ reveal: false, why: 'in-view' });
  });

  it('reveals in the bottom sheet at half and at full, and in a column (sheet null)', () => {
    for (const sheet of ['half', 'full', null] as const) {
      expect(revealDecision({ ...reveals, sheet }).reveal, String(sheet)).toBe(true);
    }
  });

  it('reveals for one group, several groups and everything alike', () => {
    for (const selected of [3, [1, 2], 'all'] as const) {
      expect(revealDecision({ ...reveals, selected }).reveal).toBe(true);
    }
  });
});

describe('revealDecision: what never scrolls the panel', () => {
  const never = (c: Partial<RevealCase>, why: RevealWhy) =>
    expect(revealDecision({ ...reveals, ...c })).toEqual({ reveal: false, why });

  it('R1 – anything but a gesture on the table', () => {
    // every other way the selection changes: inside the panel (a tick, a name, an eye, a tile, a chip, a fold, a field,
    // a button, the bar), keys (Ctrl+A, Delete, arrows, Esc), undo and redo, "Alles auswählen"/"Auswahl umkehren", letting
    // go of the selection, the quick search (its own reveal)
    const others: RevealOrigin[] = ['panel', 'keys', 'history', 'bulk', 'deselect', 'search'];
    for (const origin of others) never({ origin }, 'origin');
  });

  it('R2 – an empty selection', () => never({ selected: null }, 'empty'));

  it('R3 – a hold, a second finger, a finger on the panel', () => {
    never({ holds: 1 }, 'hold');
    never({ holds: 3 }, 'hold');
    never({ fingers: 1 }, 'finger');
    never({ panelTouched: true }, 'panel');
  });

  it('R4 – the sheet at its peek has no panel to scroll', () => never({ sheet: 'peek' }, 'peek'));

  it('R6 – while a gesture on the table is still down', () =>
    never({ tableDown: true }, 'gesture'));

  it("R7 – while the drawing's cards are not on the screen (the series flow)", () =>
    never({ shown: false }, 'hidden'));

  it('no card to measure, no scroll', () => never({ geometry: null }, 'no-card'));

  it('the first rule that fails answers – an empty selection from a key is the origin', () => {
    expect(revealDecision({ ...reveals, origin: 'keys', selected: null, holds: 2 })).toEqual({
      reveal: false,
      why: 'origin',
    });
  });
});

/** Parts of a drawing: groups 1, 2, 3 (a file's two contours are one group, 4) */
function parts(): CamItem[] {
  const c = useCam.getState();
  c.close();
  c.open();
  c.add([rectangle(0, 0, 10, 10)]);
  c.add([rectangle(30, 0, 40, 10)]);
  c.add([rectangle(60, 0, 70, 10)]);
  return useCam.getState().project!.items;
}

describe('the selection is a SET of groups', () => {
  it('compares sets, not shapes: all against the list of every group is the same', () => {
    const items = parts();
    const [a, b, c] = items.map((i) => i.group) as [number, number, number];
    expect(sameSelection('all', [a, b, c], items)).toBe(true);
    expect(sameSelection([a, b], [b, a], items)).toBe(true);
    expect(sameSelection(a, [a], items)).toBe(true);
    expect(sameSelection(null, null, items)).toBe(true);
    expect(sameSelection(a, b, items)).toBe(false);
    expect(sameSelection([a, b], 'all', items)).toBe(false);
    expect(sameSelection(null, a, items)).toBe(false);
  });

  it('a gesture asks only for another selection that is not empty', () => {
    const items = parts();
    const [a, b] = items.map((i) => i.group) as [number, number];
    expect(selectionMoved(null, a, items)).toBe(true);
    expect(selectionMoved(a, b, items)).toBe(true);
    expect(selectionMoved(a, [a, b], items)).toBe(true);
    // a tap on what is selected already, a pan, a drag of a selected part: the same set
    expect(selectionMoved(a, a, items)).toBe(false);
    expect(selectionMoved('all', [a, b, items[2]!.group], items)).toBe(false);
    // letting go of the selection, or of the last of it: nothing to show
    expect(selectionMoved(a, null, items)).toBe(false);
    expect(selectionMoved(null, null, items)).toBe(false);
  });
});
