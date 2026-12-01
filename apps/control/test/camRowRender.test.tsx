// @vitest-environment jsdom
import { compose, IDENTITY, mirror, rotation, translation, type Matrix } from '@lowrider/cam';
import { cleanup, render } from '@testing-library/react';
import { createElement } from 'react';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { ItemRow, sameRow } from '../src/components/CamCard';
import { place, type CamItem } from '../src/lib/camItems';
import { START } from '../src/lib/camStart';
import { useCam } from '../src/store/cam';
import { cam, items, scene } from './camToolsFixtures';

/**
 * `sameRow` keeps a row from drawing again when only the place of a part changed – the claim is that the row would have
 * said the same. Here the rows are drawn: for every kind of sketch and a text, in every way a part is cut that gives a row
 * more to say (tabs, corners, direction), the row of the part as it was and of the part moved, turned and mirrored – the
 * markup is compared. Where `sameRow` says "the same" the markup must be. (The mirrored ones are drawn again whatever the markup says –
 * measured here, their rows came out the same too, for every sketch and kind: the guard is a precaution, `reliefCorners` may read the
 * way round of a contour.)
 */

/** React's generated ids differ from one render to the next (`:r1:`, `«r1»`, `_r_1_`): not what is compared */
const plain = (html: string) => html.replace(/(:r[0-9a-z]+:|«r[0-9a-z]+»|_r_[0-9a-z]+_)/g, '#');

const motions: Record<string, Matrix> = {
  moved: translation(30, 10),
  'turned a little': rotation(37),
  'turned a quarter': rotation(90),
  'mirrored across x': mirror('x'),
  'mirrored across y': mirror('y'),
  'mirrored and moved': compose(translation(5, -8), mirror('y')),
};

const placed = (item: CamItem, by: Matrix): CamItem => {
  const placement = compose(by, item.placement);
  return { ...item, placement, contours: place(item.source, placement) };
};

function row(item: CamItem) {
  const view = render(createElement('ul', null, createElement(ItemRow, { item, n: 1 })));
  const html = plain(view.container.innerHTML);
  view.unmount();
  return html;
}

beforeEach(() => {
  scene();
  useCam.setState({ settings: { ...cam().settings, depth: 6 } });
});
afterEach(cleanup);

describe('a row, drawn for a part and for the same part somewhere else', () => {
  it('says the same wherever `sameRow` says the row need not be drawn again', () => {
    const kinds = ['outside', 'inside', 'pocket', 'on'] as const;
    let compared = 0;
    let kept = 0;
    for (const type of Object.keys(START) as (keyof typeof START)[]) {
      for (const kind of kinds) {
        cam().close();
        scene();
        cam().addSketch(START[type]);
        const [id] = items().map((i) => i.id);
        cam().setItem(id!, { kind });
        const item = items()[0]!;
        const before = row(item);
        for (const [what, by] of Object.entries(motions)) {
          const after = placed(item, by);
          if (sameRow({ item, n: 1 }, { item: after, n: 1 })) {
            expect(row(after), `${type} as ${kind}, ${what}`).toBe(before);
            kept++;
          }
          compared++;
        }
      }
    }
    // a text, engraved and cut around
    for (const kind of ['on', 'outside'] as const) {
      cam().close();
      scene();
      cam().addText('Hi', { height: 12 });
      cam().setItem(items()[0]!.id, { kind });
      const item = items()[0]!;
      const before = row(item);
      for (const [what, by] of Object.entries(motions)) {
        const after = placed(item, by);
        if (sameRow({ item, n: 1 }, { item: after, n: 1 })) {
          expect(row(after), `text as ${kind}, ${what}`).toBe(before);
          kept++;
        }
        compared++;
      }
    }
    // (not nothing: half of the motions are ones the row need not follow – the mirrored ones are drawn again)
    expect(compared).toBe((Object.keys(START).length * kinds.length + 2) * 6);
    // the three motions that keep the way round of the contours, for every part
    expect(kept).toBe(compared / 2);
  });

  it('is drawn again for a mirrored part, whose contours run the other way round', () => {
    cam().addSketch(START.star);
    const item = items()[0]!;
    expect(sameRow({ item, n: 1 }, { item: placed(item, mirror('x')), n: 1 })).toBe(false);
    expect(sameRow({ item, n: 1 }, { item: placed(item, rotation(20)), n: 1 })).toBe(true);
    expect(sameRow({ item, n: 1 }, { item: placed(item, IDENTITY), n: 1 })).toBe(true);
  });
});
