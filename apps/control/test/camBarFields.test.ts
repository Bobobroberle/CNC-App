import { circle, rectangle, SKETCH_LIMITS, type AnySketch } from '@lowrider/cam';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import {
  selectedParts,
  sizeChange,
  sizeOf,
  toolOf,
  type BarSize,
  type SizeField,
} from '../src/lib/camBarFields';
import { START } from '../src/lib/camStart';
import { useWorkshop } from '../src/store/workshop';
import { cam, items, resetTools, scene, SMALL, VBIT } from './camToolsFixtures';

/** What the size fields say for the selection the store has */
const size = (): BarSize => sizeOf(items(), cam().selected);
/** The fields of a bar that is there to type into (or closed with its reason) */
function fields(): SizeField[] {
  const s = size();
  if (s === null) throw new Error('no size fields');
  return s.fields;
}
const words = () => fields().map((f) => f.word);
const values = () => fields().map((f) => f.value);
const group = (n: number) => items()[n - 1]!.group;

const tool = (colors?: Parameters<typeof toolOf>[2]) =>
  toolOf(
    selectedParts(items(), cam().selected),
    useWorkshop.getState().tools,
    colors,
    cam().settings,
  );

beforeEach(scene);
afterEach(resetTools);

describe('the size of one part with a shape of its own: its own measures, as the card of the selection has them', () => {
  it('is a rectangle’s two sides, with the sketch to write back to and a key for the part', () => {
    cam().addSketch(START.rect);
    const s = size();
    expect(s).toMatchObject({ mode: 'edit', evenly: false, key: `i${items()[0]!.id}` });
    expect(words()).toEqual(['w', 'h']);
    expect(values()).toEqual([100, 60]);
    expect(fields().map((f) => f.min)).toEqual([0.01, 0.01]);
    expect(fields()[0]!.write).toEqual({
      via: 'sketch',
      id: items()[0]!.id,
      sketch: START.rect,
      field: 'w',
    });
    expect(fields()[1]!.write).toMatchObject({ via: 'sketch', field: 'h' });
  });

  it('is a circle’s diameter alone – one field, no height', () => {
    cam().addSketch(START.circle);
    expect(words()).toEqual(['d']);
    expect(values()).toEqual([20]);
  });

  it('is a slot’s length and width, in that order', () => {
    cam().addSketch(START.slot);
    expect(words()).toEqual(['l', 'w']);
    expect(values()).toEqual([60, 10]);
  });

  it('is an ellipse’s two radii, held to the smallest radius a shape can have', () => {
    cam().addSketch(START.ellipse);
    expect(words()).toEqual(['rx', 'ry']);
    expect(values()).toEqual([40, 25]);
    expect(fields().map((f) => f.min)).toEqual([
      SKETCH_LIMITS.radius.min,
      SKETCH_LIMITS.radius.min,
    ]);
  });

  it('shows a measure as it is drawn: a rectangle with a radius for each corner has its sides as ever', () => {
    cam().addSketch({ type: 'rect', w: 80, h: 50, r: 0, radii: [5, 0, 0, 5] });
    expect(values()).toEqual([80, 50]);
  });
});

describe('the size of everything else: the box of the selection, evenly', () => {
  it('is the box of a part that has no sketch – a part of an imported file', () => {
    cam().add([rectangle(0, 0, 40, 30)]);
    const s = size();
    expect(s).toMatchObject({ mode: 'edit', evenly: true });
    expect(words()).toEqual(['w', 'h']);
    expect(values()).toEqual([40, 30]);
    expect(fields().map((f) => f.write)).toEqual([
      { via: 'scale', current: 40 },
      { via: 'scale', current: 30 },
    ]);
  });

  it('is the box of a star, a gear and a spiral, a grid of holes and a text – none has a width or a height among its measures', () => {
    for (const shape of ['star', 'gear', 'spiral', 'grid'] as const) {
      scene();
      cam().addSketch(START[shape]);
      expect(size(), shape).toMatchObject({ mode: 'edit', evenly: true });
      expect(words(), shape).toEqual(['w', 'h']);
      expect(fields()[0]!.write.via, shape).toBe('scale');
      expect(
        fields().every((f) => f.value! > 0),
        shape,
      ).toBe(true);
    }
    scene();
    cam().addText('Hi', { height: 8 });
    expect(size()).toMatchObject({ mode: 'edit', evenly: true });
    expect(fields()[0]!.write.via).toBe('scale');
    expect(fields()[0]!.value).toBeGreaterThan(0);
  });

  it('is the union box of several parts: 80 × 30 for two rectangles, one key for the selection', () => {
    cam().add([rectangle(0, 0, 40, 30)]);
    cam().add([rectangle(60, 10, 20, 20)]);
    cam().select([group(1), group(2)]);
    expect(size()).toMatchObject({ mode: 'edit', evenly: true, key: `g${group(1)},${group(2)}` });
    expect(values()).toEqual([80, 30]);
    cam().select('all');
    expect(size()).toMatchObject({ key: 'gall' });
    expect(values()).toEqual([80, 30]);
  });

  it('is the box of a group of contours as one thing', () => {
    // (the circle is given by its diameter: 5 mm at x = 60 reaches 62.5)
    cam().add([rectangle(0, 0, 40, 30), circle(60, 15, 5)]);
    cam().select(group(1));
    expect(values()).toEqual([62.5, 30]);
  });

  it('shows 0 for a part of no width – no factor turns that into a size, so a number typed asks for nothing', () => {
    cam().add([rectangle(5, 5, 0, 0)]);
    expect(values()).toEqual([0, 0]);
    expect(sizeChange(fields()[0]!, 10)).toBeNull();
    expect(sizeChange(fields()[1]!, 10)).toBeNull();
  });

  it('is the shape’s box where a drawn shape is selected with another part: several are never "one part with a sketch"', () => {
    cam().addSketch(START.rect);
    cam().addSketch(START.circle);
    cam().select([group(1), group(2)]);
    expect(fields().map((f) => f.write.via)).toEqual(['scale', 'scale']);
  });
});

describe('where there is nothing to size', () => {
  it('is none for nothing selected, for an empty drawing – and for registration holes alone', () => {
    expect(sizeOf([], null)).toBeNull();
    expect(sizeOf([], 'all')).toBeNull();
    cam().addSketch(START.rect);
    cam().select(null);
    expect(size()).toBeNull();
    cam().setTwoSided({ thickness: 10 });
    const hole = items().find((i) => i.registration !== undefined)!;
    cam().select(hole.group);
    expect(size()).toBeNull();
  });

  it('is closed, with the reason, where parts and registration holes are selected together – `scale` refuses them', () => {
    cam().addSketch(START.rect);
    cam().setTwoSided({ thickness: 10 });
    cam().select('all');
    const s = size();
    expect(s).toMatchObject({ mode: 'closed', reason: 'holes', evenly: true });
    expect(words()).toEqual(['w', 'h']);
    // (the number is the selection's own: it is shown, only not typed – and the store really does refuse it)
    const before = items().map((i) => i.placement);
    cam().scale(2);
    expect(items().map((i) => i.placement)).toEqual(before);
  });
});

describe('what a number typed into a size field asks for', () => {
  it('is the sketch with that measure for a shape’s own field – held to nothing here, `setSketch` holds it', () => {
    cam().addSketch(START.rect);
    const change = sizeChange(fields()[0]!, 55);
    expect(change).toEqual({
      via: 'sketch',
      id: items()[0]!.id,
      sketch: { type: 'rect', w: 55, h: 60, r: 0 },
      field: 'w',
    });
    expect(sizeChange(fields()[1]!, 12.5)).toMatchObject({
      sketch: { type: 'rect', w: 100, h: 12.5, r: 0 },
      field: 'h',
    });
  });

  it('writes a radius of an ellipse and the diameter of a circle by their own names', () => {
    cam().addSketch(START.ellipse);
    expect(sizeChange(fields()[1]!, 30)).toMatchObject({
      sketch: { type: 'ellipse', rx: 40, ry: 30 },
      field: 'ry',
    });
    scene();
    cam().addSketch(START.circle);
    expect(sizeChange(fields()[0]!, 25)).toMatchObject({
      sketch: { type: 'circle', d: 25 },
      field: 'd',
    });
  });

  it('is the factor over the size that stands now for a box: 80 over 40 is × 2, 20 over 40 is × 0,5', () => {
    cam().add([rectangle(0, 0, 40, 30)]);
    expect(sizeChange(fields()[0]!, 80)).toEqual({ via: 'scale', k: 2 });
    expect(sizeChange(fields()[0]!, 20)).toEqual({ via: 'scale', k: 0.5 });
    // the height is its own factor over its own size: 45 over 30
    expect(sizeChange(fields()[1]!, 45)).toEqual({ via: 'scale', k: 1.5 });
  });

  it('asks for nothing when nothing sensible was typed: no number, a number that is no size, a size that is not there', () => {
    cam().add([rectangle(0, 0, 40, 30)]);
    const w = fields()[0]!;
    for (const typed of [undefined, NaN, Infinity, 0, -5]) {
      expect(sizeChange(w, typed), String(typed)).toBeNull();
    }
    const flat: SizeField = { ...w, write: { via: 'scale', current: 0 } };
    expect(sizeChange(flat, 10)).toBeNull();
    // a measure of a sketch is passed on as typed (the store holds it to the range the shape can take)
    cam().close();
    scene();
    cam().addSketch(START.rect);
    expect(sizeChange(fields()[0]!, 0)).toMatchObject({ via: 'sketch', field: 'w' });
    expect(sizeChange(fields()[0]!, undefined)).toBeNull();
    expect(sizeChange(fields()[0]!, NaN)).toBeNull();
  });

  it('is what the store really does: a typed width through `scale` makes the box that wide, evenly', () => {
    cam().add([rectangle(0, 0, 40, 30)]);
    const change = sizeChange(fields()[0]!, 80)!;
    expect(change.via).toBe('scale');
    if (change.via === 'scale') cam().scale(change.k);
    expect(values()[0]).toBeCloseTo(80, 9);
    expect(values()[1]).toBeCloseTo(60, 9);
  });

  it('is what the store really does for a drawn shape: the measure typed is the measure kept', () => {
    cam().addSketch(START.rect);
    const change = sizeChange(fields()[0]!, 55)!;
    if (change.via === 'sketch') cam().setSketch(change.id, change.sketch, change.field);
    expect((items()[0]!.sketch as Extract<AnySketch, { type: 'rect' }>).w).toBe(55);
    expect(values()).toEqual([55, 60]);
  });
});

describe('the cutter of the selected parts', () => {
  const plate = () => cam().add([rectangle(0, 0, 40, 30)]);

  it('is "like the drawing" for a part that names none: the drawing’s cutter, every tool of the list but a probe', () => {
    plate();
    cam().select(group(1));
    const t = tool();
    if (t.mode !== 'edit') throw new Error('closed');
    expect(t.value).toBe('');
    expect(t.ids).toEqual([items()[0]!.id]);
    expect(t.gone).toBeNull();
    expect(t.like).toMatchObject({ same: true, from: 'drawing', letter: null, toolId: 't3' });
    expect(t.options.map((o) => o.tool.id)).toEqual(['t1', 't2', 't3', 'v1', 'f2']);
  });

  it('leaves out a probe', () => {
    useWorkshop.setState({
      tools: [...useWorkshop.getState().tools, { ...SMALL, id: 'probe', number: 9, probe: true }],
    });
    plate();
    cam().select(group(1));
    const t = tool();
    expect(t.mode === 'edit' && t.options.some((o) => o.tool.id === 'probe')).toBe(false);
  });

  it('opens a ball cutter and a V-bit only where the cut can be made with them: not for an outline, yes for an engraving', () => {
    plate();
    cam().select(group(1));
    let t = tool();
    if (t.mode !== 'edit') throw new Error('closed');
    expect(t.options.map((o) => [o.tool.id, o.fits, o.enabled])).toEqual([
      ['t1', true, true],
      ['t2', false, false],
      ['t3', true, true],
      ['v1', false, false],
      ['f2', true, true],
    ]);
    cam().setItem(items()[0]!.id, { kind: 'on' });
    t = tool();
    if (t.mode !== 'edit') throw new Error('closed');
    expect(t.options.every((o) => o.fits && o.enabled)).toBe(true);
    // a drill is no flat cutter either, and drilling is straight down: open
    cam().setItem(items()[0]!.id, { kind: 'drill' });
    t = tool();
    expect(t.mode === 'edit' && t.options.every((o) => o.enabled)).toBe(true);
  });

  it('keeps the choice the part has open even where it does not fit (a stored file), so the field never lies', () => {
    plate();
    cam().select(group(1));
    // (the store drops an own cutter that cannot make the cut; a drawing from elsewhere can name one)
    const part = { ...items()[0]!, toolId: VBIT.id };
    const t = toolOf([part], useWorkshop.getState().tools, undefined, cam().settings);
    if (t.mode !== 'edit') throw new Error('closed');
    expect(t.value).toBe('v1');
    expect(t.options.find((o) => o.tool.id === 'v1')).toMatchObject({ fits: false, enabled: true });
    expect(t.options.find((o) => o.tool.id === 't2')).toMatchObject({
      fits: false,
      enabled: false,
    });
  });

  it('names a cutter that is no longer in the list and keeps it chosen', () => {
    plate();
    const part = { ...items()[0]!, toolId: 'gone-1' };
    const t = toolOf([part], useWorkshop.getState().tools, undefined, cam().settings);
    if (t.mode !== 'edit') throw new Error('closed');
    expect(t).toMatchObject({ value: 'gone-1', gone: 'gone-1' });
  });

  it('is closed, with the reason, where no selected part is cut – one part and several in their own words', () => {
    plate();
    cam().select(group(1));
    cam().setItem(items()[0]!.id, { kind: 'none' });
    expect(tool()).toEqual({
      mode: 'closed',
      reason: 'Nicht fräsen – dieses Teil hat kein Werkzeug.',
    });
    cam().add([rectangle(60, 0, 20, 20)]);
    cam().setItem(items()[1]!.id, { kind: 'none' });
    cam().select('all');
    expect(tool()).toEqual({
      mode: 'closed',
      reason: 'Nicht fräsen – diese Teile haben kein Werkzeug.',
    });
  });

  it('counts only the parts that are cut for a set: a part that is not cut has no cutter and is not written to', () => {
    plate();
    cam().add([rectangle(60, 0, 20, 20)]);
    cam().add([rectangle(100, 0, 20, 20)]);
    cam().setItem(items()[1]!.id, { kind: 'none' });
    cam().select('all');
    const t = tool();
    if (t.mode !== 'edit') throw new Error('closed');
    expect(t.ids).toEqual([items()[0]!.id, items()[2]!.id]);
  });

  it('is "verschieden" where the parts name different cutters, one id where all name the same, "like the drawing" where none names one', () => {
    plate();
    cam().add([rectangle(60, 0, 20, 20)]);
    cam().select('all');
    expect(tool()).toMatchObject({ mode: 'edit', value: '' });
    cam().setItem(items()[0]!.id, { toolId: 'f2' });
    expect(tool()).toMatchObject({ mode: 'edit', value: 'mixed' });
    cam().setItem(items()[1]!.id, { toolId: 'f2' });
    expect(tool()).toMatchObject({ mode: 'edit', value: 'f2' });
  });

  it('opens a tool for a set only where it fits every part that is cut – an engraving beside an outline takes no V-bit', () => {
    plate();
    cam().addText('Hi', { height: 8 });
    cam().select('all');
    const t = tool();
    if (t.mode !== 'edit') throw new Error('closed');
    expect(t.options.map((o) => [o.tool.id, o.enabled])).toEqual([
      ['t1', true],
      ['t2', false],
      ['t3', true],
      ['v1', false],
      ['f2', true],
    ]);
  });

  it('says where the cutter comes from where the parts name none: the colour’s, else the drawing’s', () => {
    plate();
    cam().add([rectangle(60, 0, 20, 20)]);
    cam().setColor('a', [items()[0]!.id]);
    cam().setColorValue('a', { toolId: 'f2' });
    const colors = cam().project!.colors;
    cam().select(group(1));
    expect(tool(colors)).toMatchObject({
      like: { same: true, from: 'color', letter: 'a', toolId: 'f2', tool: SMALL },
    });
    cam().select(group(2));
    expect(tool(colors)).toMatchObject({ like: { same: true, from: 'drawing', toolId: 't3' } });
    // both: they inherit different cutters – said without a name
    cam().select('all');
    expect(tool(colors)).toMatchObject({ value: '', like: { same: false } });
  });

  describe('the first option names what the EMPTY choice gives – never the cutter the parts have chosen (eyes:F1)', () => {
    // The drawing's own cutter is T3 (id t3, the scene), the small flat cutter is f2 (T5), T1 is t1. Every expectation below is
    // read off that: taking a part's own `toolId` away leaves its colour's cutter, else the drawing's t3.
    const two = () => {
      plate();
      cam().add([rectangle(60, 0, 20, 20)]);
      cam().select('all');
    };

    it('every part names a cutter: the first option still says the drawing’s – picking it gives that cutter', () => {
      two();
      cam().setItems([items()[0]!.id, items()[1]!.id], { toolId: 'f2' });
      const t = tool();
      if (t.mode !== 'edit') throw new Error('closed');
      expect(t.value).toBe('f2');
      // (before the fix: toolId 'f2', "Wie die Zeichnung (T5 …)" – and a pick applied t3)
      expect(t.like).toEqual({
        same: true,
        from: 'drawing',
        letter: null,
        toolId: 't3',
        tool: useWorkshop.getState().tools.find((x) => x.id === 't3'),
      });
      // and it is what the empty choice really gives: the own cutter taken away, the program is cut with t3 again
      cam().setItems(t.ids, { toolId: undefined });
      expect(items().map((i) => i.toolId)).toEqual([undefined, undefined]);
      expect(tool()).toMatchObject({ value: '', like: { same: true, toolId: 't3' } });
    });

    it('the colour sets a cutter and the parts name another: the first option says the colour’s – "Wie Farbe A"', () => {
      two();
      cam().setColor('a', [items()[0]!.id, items()[1]!.id]);
      cam().setColorValue('a', { toolId: 'f2' });
      cam().setItems([items()[0]!.id, items()[1]!.id], { toolId: 't1' });
      expect(tool(cam().project!.colors)).toMatchObject({
        value: 't1',
        like: { same: true, from: 'color', letter: 'a', toolId: 'f2', tool: SMALL },
      });
    });

    it('parts that differ only in their own cutter inherit the same thing: one name, not the vague "Zeichnung oder Farbe"', () => {
      two();
      cam().setItem(items()[0]!.id, { toolId: 'f2' });
      cam().setItem(items()[1]!.id, { toolId: 't1' });
      expect(tool()).toMatchObject({
        value: 'mixed',
        like: { same: true, from: 'drawing', toolId: 't3' },
      });
    });

    it('parts that would inherit different things say so without a name – a colour on one, or two colours that each set one', () => {
      two();
      cam().setItems([items()[0]!.id, items()[1]!.id], { toolId: 't1' });
      // A sets f2 for the first part only: it would inherit f2, the second the drawing's t3
      cam().setColor('a', [items()[0]!.id]);
      cam().setColorValue('a', { toolId: 'f2' });
      expect(tool(cam().project!.colors)).toMatchObject({ value: 't1', like: { same: false } });
      // both coloured, each colour with the same cutter: the same cutter, but "Wie Farbe A" would be false for the part of B
      cam().setColor('b', [items()[1]!.id]);
      cam().setColorValue('b', { toolId: 'f2' });
      expect(tool(cam().project!.colors)).toMatchObject({ like: { same: false } });
    });

    it('two colours that set no cutter inherit the drawing’s alike: "like the drawing", with no letter', () => {
      two();
      cam().setColor('a', [items()[0]!.id]);
      cam().setColor('b', [items()[1]!.id]);
      // (a colour that sets a depth only: it has an entry, but no cutter)
      cam().setColorValue('a', { depth: 4 });
      cam().setColorValue('b', { depth: 5 });
      expect(tool(cam().project!.colors)).toMatchObject({
        like: { same: true, from: 'drawing', letter: null, toolId: 't3' },
      });
    });
  });

  it('leaves registration holes out of the parts the bar edits', () => {
    plate();
    cam().setTwoSided({ thickness: 10 });
    cam().select('all');
    expect(selectedParts(items(), cam().selected).map((i) => i.registration)).toEqual([undefined]);
  });
});
