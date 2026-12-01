import { IDENTITY, circle, rectangle, type Bounds, type Contour } from '@lowrider/cam';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { isSelected, place, type CamItem, type Selection } from '../src/lib/camItems';
import {
  frameGrab,
  pressCursor,
  pressTakes,
  selectedHit,
  type FrameDeps,
  type PressFacts,
} from '../src/lib/camPress';
import { rectSelection } from '../src/lib/camSelect';
import { useCam } from '../src/store/cam';

/** No key, nothing under the finger, nothing on: the press of a finger on an empty table of a drawing with parts */
const rest: PressFacts = {
  series: false,
  parts: true,
  measure: false,
  onPoint: false,
  placing: false,
  onTab: false,
  onTabLine: false,
  hand: false,
  handle: false,
  onSelected: false,
  oneFinger: 'frame',
};
const press = (over: Partial<PressFacts>) => pressTakes({ ...rest, ...over });
const SHIFT = { shift: true, ctrl: false };
const CTRL = { shift: false, ctrl: true };

describe('what a press on the table of the drawing takes – in the order DESIGN.md §5 says', () => {
  it('empty table, inside a shape or the line of a part that is not selected: a frame – the finger draws one', () => {
    expect(press({})).toBe('frame');
    // (what is under the finger – a part that is not selected – is no fact: it takes nothing)
  });

  it('Shift or Ctrl turns that frame into one that adds – on every device setting', () => {
    expect(press({ keys: SHIFT })).toBe('frame-add');
    expect(press({ keys: CTRL })).toBe('frame-add');
    expect(press({ keys: SHIFT, oneFinger: 'view' })).toBe('frame-add');
    // Alt alone is no key of this kind
    expect(press({ keys: { shift: false, ctrl: false, alt: true } })).toBe('frame');
  });

  it('the device setting "view" gives the empty table to the view (a drag moves it)', () => {
    expect(press({ oneFinger: 'view' })).toBe('view');
  });

  it('a selected part takes hold – before a frame, with or without keys, and whatever the setting', () => {
    expect(press({ onSelected: true })).toBe('move');
    expect(press({ onSelected: true, keys: SHIFT })).toBe('move');
    expect(press({ onSelected: true, oneFinger: 'view' })).toBe('move');
  });

  it('a handle of the selected part comes before the part', () => {
    expect(press({ handle: true, onSelected: true })).toBe('handle');
    expect(press({ handle: true, keys: SHIFT })).toBe('handle');
  });

  it('the hand: the view anywhere – handles and parts are not taken, Shift draws no frame either', () => {
    expect(press({ hand: true })).toBe('view');
    expect(press({ hand: true, handle: true, onSelected: true })).toBe('view');
    expect(press({ hand: true, keys: SHIFT })).toBe('view');
  });

  it('measuring: only a point of the measurement – everything else is the view’s, no frame, no part, no handle', () => {
    const measuring = { measure: true, handle: true, onSelected: true, keys: SHIFT };
    expect(press(measuring)).toBe('view');
    expect(press({ ...measuring, onPoint: true })).toBe('point');
    expect(press({ measure: true })).toBe('view');
  });

  it('putting tabs by hand: a tab first; on the part’s own line the view; elsewhere no frame', () => {
    expect(press({ placing: true, onTab: true, onTabLine: true })).toBe('tab');
    expect(press({ placing: true, onTabLine: true })).toBe('view');
    // the hand is behind the tab (a tab on the finger is taken whatever the hand does)
    expect(press({ placing: true, onTab: true, hand: true })).toBe('tab');
    expect(press({ placing: true, hand: true })).toBe('view');
    // beside the line there is no frame: the mode has its own use of the finger – a drag moves the view
    expect(press({ placing: true })).toBe('view');
    expect(press({ placing: true, keys: SHIFT })).toBe('view');
    // a small selected part is still taken anywhere in its frame (as it always was)
    expect(press({ placing: true, onSelected: true })).toBe('move');
  });

  it('no frame in the series flow (its cards replace the ones a frame shows its card in) and none on an empty drawing', () => {
    expect(press({ series: true })).toBe('view');
    expect(press({ series: true, keys: SHIFT })).toBe('view');
    expect(press({ parts: false })).toBe('view');
    // …but a selected part and a handle are taken there as ever
    expect(press({ series: true, onSelected: true })).toBe('move');
    expect(press({ series: true, handle: true })).toBe('handle');
  });
});

describe('the shape of the pointer over the table follows the same answer', () => {
  const cursor = (over: Partial<PressFacts>, handle?: string) => {
    const facts = { ...rest, ...over };
    return pressCursor(pressTakes(facts), facts, handle);
  };

  it('crosshair where a frame would start (also with Shift held), move only over a selected part', () => {
    expect(cursor({})).toBe('crosshair');
    expect(cursor({ keys: SHIFT })).toBe('crosshair');
    expect(cursor({ onSelected: true })).toBe('move');
  });

  it('the handle’s own cursor over a handle; the hand’s grab anywhere; measuring’s crosshair everywhere', () => {
    expect(cursor({ handle: true }, 'nwse-resize')).toBe('nwse-resize');
    expect(cursor({ hand: true })).toBe('grab');
    expect(cursor({ hand: true, onSelected: true })).toBe('grab');
    expect(cursor({ measure: true })).toBe('crosshair');
    expect(cursor({ measure: true, onPoint: true, onSelected: true })).toBe('crosshair');
  });

  it('the pointer’s own shape (none set) where the finger draws no frame and moves the view', () => {
    expect(cursor({ oneFinger: 'view' })).toBe('');
    expect(cursor({ series: true })).toBe('');
    expect(cursor({ placing: true })).toBe('');
    expect(cursor({ placing: true, onTab: true })).toBe('');
  });
});

// ---- what lies where -------------------------------------------------------------------------------------------

const make = (
  id: number,
  group: number,
  source: Contour[],
  extra: Partial<CamItem> = {},
): CamItem => ({
  id,
  group,
  source,
  placement: IDENTITY,
  contours: place(source, IDENTITY),
  kind: 'outside',
  tabs: false,
  relief: null,
  side: 'front',
  ...extra,
});

/** Plates 0–10 (group 1), 12–22 (group 2: 2 mm from the first), a hidden one and a text, two registration holes */
const plate = (id: number, group: number, x: number, extra: Partial<CamItem> = {}) =>
  make(id, group, [rectangle(x, 0, 10, 10)], extra);

describe('the selected part a press takes hold of', () => {
  const items = [plate(1, 1, 0), plate(2, 2, 12)];
  const reach = 4;

  it('is the selected part whose line is within reach – a part that is not selected takes nothing', () => {
    expect(selectedHit(items, 1, { x: 0, y: 5 }, reach)?.id).toBe(1);
    // (3 mm from the line of the second plate, which is not selected – and 4.5 from the first, beyond the reach)
    expect(selectedHit(items, 1, { x: 14.5, y: 5 }, reach)).toBeNull();
    expect(selectedHit(items, 1, { x: 40, y: 40 }, reach)).toBeNull();
    expect(selectedHit(items, null, { x: 0, y: 5 }, reach)).toBeNull();
  });

  it('a selected part wins where the line of one that is not selected is nearer', () => {
    // 11 lies between the plates: 1 mm from the first (x = 10), 1 mm from the second (x = 12) – 11.4 is nearer the second
    const at = { x: 11.4, y: 5 };
    expect(selectedHit(items, 1, at, reach)?.id).toBe(1);
    expect(selectedHit(items, 2, at, reach)?.id).toBe(2);
    expect(selectedHit(items, [1, 2], at, reach)?.id).toBe(2);
    expect(selectedHit(items, 'all', at, reach)?.id).toBe(2);
  });

  it('is only a line: the inside of a selected shape takes nothing – it is a frame there', () => {
    expect(selectedHit(items, 1, { x: 5, y: 5 }, reach)).toBeNull();
  });

  it('never a hidden part, and a text by its box (letters are mostly gaps)', () => {
    const hidden = [plate(1, 1, 0, { hidden: true })];
    expect(selectedHit(hidden, 1, { x: 0, y: 5 }, reach)).toBeNull();
    const word = [make(3, 3, [rectangle(0, 0, 2, 10), rectangle(8, 0, 2, 10)], { text: 'II' })];
    // between the two strokes: no line near, inside the box of the words
    expect(selectedHit(word, 3, { x: 5, y: 5 }, 2)?.id).toBe(3);
    expect(selectedHit(word, 3, { x: 5, y: 20 }, 2)).toBeNull();
  });
});

// ---- the frame that is drawn -----------------------------------------------------------------------------------

const cam = () => useCam.getState();
let a = 0;
let b = 0;
let c = 0;
let hid = 0;

beforeEach(() => {
  cam().close();
  cam().open();
  cam().add([rectangle(0, 0, 10, 10)]); // a
  cam().add([rectangle(30, 20, 20, 10)]); // b
  cam().add([rectangle(100, 5, 30, 40)]); // c
  cam().add([rectangle(200, 0, 10, 10)]); // hidden
  [a, b, c, hid] = cam().project!.items.map((i) => i.group) as [number, number, number, number];
  cam().setHidden(cam().project!.items.find((i) => i.group === hid)!.id, true);
  cam().select(null);
});
afterEach(() => cam().close());

/** A frame grab on the real drawing; what the table is shown and told is written down */
function frame(add = false) {
  const shown: { rect: Bounds | null; hits: readonly number[] }[] = [];
  const selects: { rect: Bounds; add: boolean }[] = [];
  const taps: string[] = [];
  const deps: FrameDeps = {
    from: { x: -5, y: 40 },
    toWork: (p) => [p.x, p.y],
    add,
    items: () => cam().project!.items,
    selected: () => cam().selected,
    select: (rect, adding) => {
      selects.push({ rect, add: adding });
      cam().selectRect(rect, adding);
    },
    show: (rect, hits) => void shown.push({ rect, hits }),
    tap: () => void taps.push('tap'),
  };
  return { grab: frameGrab(deps), shown, selects, taps };
}

describe('the frame a finger draws across the table', () => {
  it('is drawn from where the finger came down to where the finger really is – and says what it would take', () => {
    const { grab, shown } = frame();
    // the thing it carries goes where the finger left the slop, the corner of the frame is under the finger itself
    grab.move({ x: 0, y: 0 }, { x: 60, y: -1 });
    expect(shown.at(-1)).toEqual({
      rect: { minX: -5, minY: -1, maxX: 60, maxY: 40 },
      hits: [a, b],
    });
    grab.move({ x: 0, y: 0 }, { x: 5, y: 45 });
    // (a part is taken wherever the frame touches its own box: an edge counts)
    expect(shown.at(-1)!.hits).toEqual([]);
    grab.move({ x: 0, y: 0 }, { x: 0, y: 25 });
    expect(shown.at(-1)!.hits).toEqual([]);
    grab.move({ x: 0, y: 0 }, { x: 8, y: 10 });
    expect(shown.at(-1)!.hits).toEqual([a]);
  });

  it('takes what it touches when the finger is LIFTED: it replaces the selection, and shows nothing afterwards', () => {
    cam().select(c);
    const { grab, shown, selects } = frame();
    grab.move({ x: 0, y: 0 }, { x: 60, y: 0 });
    grab.end(true);
    expect(shown.at(-1)).toEqual({ rect: null, hits: [] });
    expect(selects).toHaveLength(1);
    expect(cam().selected).toEqual([a, b]);
  });

  it('adds with Shift or Ctrl: the groups that are selected stay, the hits are added', () => {
    cam().select(c);
    const { grab, shown } = frame(true);
    grab.move({ x: 0, y: 0 }, { x: 60, y: 0 });
    expect(shown.at(-1)!.hits).toEqual([a, b]);
    grab.end(true);
    expect(cam().selected).toEqual([a, b, c]);
  });

  it('a frame that touches nothing lets go of the selection – adding, it changes nothing', () => {
    cam().select(c);
    const replacing = frame();
    replacing.grab.move({ x: 0, y: 0 }, { x: 70, y: 60 });
    expect(replacing.shown.at(-1)!.hits).toEqual([]);
    replacing.grab.end(true);
    expect(cam().selected).toBeNull();
    cam().select(c);
    const adding = frame(true);
    adding.grab.move({ x: 0, y: 0 }, { x: 70, y: 60 });
    adding.grab.end(true);
    expect(cam().selected).toBe(c);
  });

  it('is only taken away – nothing selected – by a second finger, a lost touch or leaving the app', () => {
    cam().select(c);
    const { grab, shown, selects } = frame();
    grab.move({ x: 0, y: 0 }, { x: 60, y: 0 });
    grab.end();
    expect(shown.at(-1)).toEqual({ rect: null, hits: [] });
    expect(selects).toEqual([]);
    expect(cam().selected).toBe(c);
  });

  it('is a tap when it never moved: nothing is shown, nothing is selected by the frame, the tap is the host’s', () => {
    const { grab, shown, selects, taps } = frame();
    grab.end(true);
    grab.tap!();
    expect(selects).toEqual([]);
    expect(taps).toEqual(['tap']);
    expect(shown.every((s) => s.rect === null)).toBe(true);
    expect(grab.yields).toBe(true);
  });

  it('never takes a hidden part or a registration hole, and says "a group" for what a group of several parts is', () => {
    cam().setTwoSided({});
    const { grab, shown } = frame();
    grab.move({ x: 0, y: 0 }, { x: 300, y: -50 });
    const hits = shown.at(-1)!.hits;
    expect(hits).toEqual([a, b, c]);
    expect(hits).not.toContain(hid);
    grab.end(true);
    expect(cam().selected).toEqual([a, b, c]);
  });

  it('shows the same set as the selection it makes, for every frame, setting and selection – by one function', () => {
    // a ladder of frames across the drawing, from every side, replacing and adding, from several selections
    const starts: Selection[] = [null, a, [a, c], 'all'];
    const corners = [-5, 0, 9, 10, 25, 31, 50, 99, 100, 130, 150, 205, 300];
    let compared = 0;
    for (const start of starts) {
      for (const add of [false, true]) {
        for (const x of corners) {
          for (const y of corners) {
            cam().select(start);
            const before = cam().selected;
            const { grab, shown } = frame(add);
            grab.move({ x: 0, y: 0 }, { x, y });
            const hits = shown.at(-1)!.hits;
            const frameRect = shown.at(-1)!.rect!;
            grab.end(true);
            // what was shown is what the one function says…
            const answer = rectSelection(before, cam().project!.items, frameRect, add);
            expect(hits).toEqual(answer.found);
            // …and what is selected is that function's selection of it – the groups that are in
            const selectedNow = cam()
              .project!.items.filter((i) => isSelected(i, cam().selected))
              .map((i) => i.group);
            const wanted = cam()
              .project!.items.filter((i) => isSelected(i, answer.selection))
              .map((i) => i.group);
            expect(selectedNow).toEqual(wanted);
            if (!add) expect(hits.every((g) => selectedNow.includes(g))).toBe(true);
            // a frame that adds keeps what was there and adds the hits
            if (add) {
              const was = cam()
                .project!.items.filter((i) => isSelected(i, before))
                .map((i) => i.group);
              for (const g of [...new Set([...was, ...hits])]) expect(selectedNow).toContain(g);
            }
            compared++;
          }
        }
      }
    }
    expect(compared).toBe(starts.length * 2 * corners.length ** 2);
  });
});

describe('what a rectangle takes, and the selection it leaves', () => {
  const items = [
    plate(1, 1, 0),
    plate(2, 2, 12),
    plate(3, 3, 24, { hidden: true }),
    make(4, 8, [circle(40, 5, 3)], { registration: 1, kind: 'drill' }),
  ];

  it('gives the groups it touches and the selection: replacing, or added in the order of the list', () => {
    const frame = { minX: -1, minY: -1, maxX: 30, maxY: 11 };
    expect(rectSelection(null, items, frame, false)).toEqual({ found: [1, 2], selection: [1, 2] });
    expect(rectSelection(2, items, { ...frame, maxX: 5 }, false)).toEqual({
      found: [1],
      selection: 1,
    });
    expect(rectSelection(2, items, { ...frame, maxX: 5 }, true)).toEqual({
      found: [1],
      selection: [1, 2],
    });
  });

  it('a hidden part and a registration hole are never found – a rectangle on nothing lets go or keeps', () => {
    const only = { minX: 23, minY: 0, maxX: 45, maxY: 11 };
    expect(rectSelection(1, items, only, false)).toEqual({ found: [], selection: null });
    expect(rectSelection(1, items, only, true)).toEqual({ found: [], selection: 1 });
  });
});
