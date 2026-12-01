import type { Bounds } from '@lowrider/cam';
import { isSelected, itemAt, type CamItem, type Selection } from './camItems';
import { additive, type Modifiers, type Point } from './gesture';
import { rectSelection } from './camSelect';
import type { ViewGrab } from '../components/usePanZoom';
import type { OneFinger } from '../store/ui';

/**
 * What a press – a finger, a pen or the main mouse button coming down – on the table of the drawing workspace takes
 * hold of, in ONE place: the table's `grab` acts on the answer and so does the pointer's shape over it. Pure.
 *
 * In this order (DESIGN.md §5, `docs/cam-umbau-entscheidungen.md` 1 and 10):
 *  1. "Messen": a point of the measurement – anything else is the view's (a tap there sets a point).
 *  2. Putting tabs by hand: a tab, taken first; on the part's own line the view (a tap puts a tab there).
 *  3. "Hand": the view, anywhere (a tap still selects).
 *  4. A handle of the selected part: its corners and sides, the dot for turning.
 *  5. A selected part – its line, a text by its box, a small selected part anywhere in its frame: it takes hold, and a
 *     drag moves ALL that is selected. Nothing is selected by a press.
 *  6. Everything else – empty table, inside a closed shape, the line of a part that is NOT selected: a frame that
 *     takes what it touches (Shift or Ctrl: it adds to the selection), or, where the device says so (`oneFinger`
 *     'view'), the view. Not in the series flow (it replaces the cards a frame shows its card in), not with nothing
 *     drawn, and not while measuring or putting tabs.
 * The middle mouse button, two fingers, the wheel and a trackpad pinch move the view before any of this (the gesture layer,
 * `components/usePanZoom.ts`).
 */
export type Press = 'point' | 'tab' | 'handle' | 'move' | 'frame' | 'frame-add' | 'view';

export interface PressFacts {
  /** The series flow is open: it takes the place of the drawing's cards – no frame, a drag moves the view */
  series: boolean;
  /** The drawing has parts (a frame on nothing would show nothing and take the view from the finger) */
  parts: boolean;
  /** "Messen" is on, and a point of the measurement lies under the finger */
  measure: boolean;
  onPoint: boolean;
  /** Tabs are being put by hand, a tab of the part lies under the finger, or its line does */
  placing: boolean;
  onTab: boolean;
  onTabLine: boolean;
  /** "Hand" is on */
  hand: boolean;
  /** A handle of the selected part lies under the finger */
  handle: boolean;
  /** A selected part takes the finger (`takesHold`) */
  onSelected: boolean;
  /** What one finger does on empty table: the device's setting */
  oneFinger: OneFinger;
  /** The keys held as the finger came down (only where one is) */
  keys?: Modifiers;
}

export function pressTakes(f: PressFacts): Press {
  if (f.measure) return f.onPoint ? 'point' : 'view';
  if (f.placing) {
    if (f.onTab) return 'tab';
    if (f.onTabLine) return 'view';
  }
  if (f.hand) return 'view';
  if (f.handle) return 'handle';
  if (f.onSelected) return 'move';
  // A frame needs a drawing with parts, and a finger that is not otherwise spoken for
  if (f.series || !f.parts || f.placing) return 'view';
  if (additive(f.keys)) return 'frame-add';
  return f.oneFinger === 'frame' ? 'frame' : 'view';
}

/**
 * The shape of the pointer over the table (a mouse only): what a press at that place would take. `handle` is the cursor
 * the handle under the pointer has.
 */
export function pressCursor(
  press: Press,
  facts: Pick<PressFacts, 'measure' | 'hand'>,
  handle = '',
): string {
  if (facts.measure) return 'crosshair';
  switch (press) {
    case 'handle':
      return handle;
    case 'move':
      return 'move';
    case 'frame':
    case 'frame-add':
      return 'crosshair';
    case 'view':
      return facts.hand ? 'grab' : '';
    default:
      return '';
  }
}

/**
 * The selected part a press at `at` takes hold of: of the selected parts alone, the one whose line is nearest within `reach`
 * (a text by its box) – a part that is not selected, however near its line, does not turn the press into something else.
 * Hidden parts are never found. Null where no selected part is there.
 */
export function selectedHit(
  items: readonly CamItem[],
  selected: Selection,
  at: Point,
  reach: number,
): CamItem | null {
  if (selected === null) return null;
  return itemAt(
    items.filter((i) => isSelected(i, selected)),
    at,
    reach,
    false,
  );
}

/** What the frame draws – the table shows it, the tests read it */
export interface FrameDeps {
  /** Where the finger came down, work mm */
  from: Point;
  /** A point of the screen (CSS px inside the view) as work mm */
  toWork(p: Point): [number, number];
  /** The frame adds to the selection (Shift or Ctrl held as the finger came down) */
  add: boolean;
  /** The drawing and the selection as they are now – a frame lasts a while, so they are read at every move */
  items(): readonly CamItem[];
  selected(): Selection;
  /** The frame is let go of: select what it touches (the store's `selectRect`) */
  select(rect: Bounds, add: boolean): void;
  /** What the table shows: the frame and the groups it would take – `null` when it is gone */
  show(rect: Bounds | null, hits: readonly number[]): void;
  /** Lifted on the spot, never moved: a tap – `time` is when the finger lifted, by the event's clock (`ViewGrab.tap`) */
  tap(time?: number): void;
}

/**
 * A finger that draws a frame across the table: it takes what it touches when it is LIFTED – a second finger, a lost
 * touch or leaving the app only take the frame away – and shows what that is while it is drawn. The hits it shows and the
 * selection it makes are one answer (`rectSelection`). The corner of the frame is under the finger itself (a part moves by how
 * far the finger went from where it left the tap slop – a corner that lagged behind by that would not be where it is drawn to).
 */
export function frameGrab(d: FrameDeps): ViewGrab {
  let frame: Bounds | null = null;
  return {
    move(q, finger) {
      const [u, v] = d.toWork(finger ?? q);
      frame = {
        minX: Math.min(d.from.x, u),
        minY: Math.min(d.from.y, v),
        maxX: Math.max(d.from.x, u),
        maxY: Math.max(d.from.y, v),
      };
      d.show(frame, rectSelection(d.selected(), d.items(), frame, d.add).found);
    },
    end(lifted) {
      d.show(null, []);
      if (lifted && frame) d.select(frame, d.add);
    },
    tap: d.tap,
    yields: true,
  };
}
