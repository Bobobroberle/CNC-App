import { circle, rectangle } from '@lowrider/cam';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import {
  barState,
  BAR_KINDS,
  depthLockedByGroup,
  mixesEngraving,
  rowSummary,
  type BarState,
} from '../src/lib/camBar';
import { cam, items, resetTools, scene } from './camToolsFixtures';

/** What the bar says now, for the selection the store has */
const bar = (): BarState => {
  const p = cam().project;
  return barState(p?.items, cam().selected, p?.colors, cam().settings);
};
/** The bar of a state that is a bar for parts */
function parts(): Extract<BarState, { state: 'parts' }> {
  const b = bar();
  if (b.state !== 'parts') throw new Error(`the bar is "${b.state}", not for parts`);
  return b;
}
const edit = () => {
  const d = parts().depth;
  if (d.mode !== 'edit') throw new Error(`the depth is "${d.mode}", not to edit`);
  return d;
};

let plate = 0;
let hole = 0;
let text = 0;
/** A plate (outside), a small circle (a hole to drill) and a text "Hi" (engraved), nothing selected */
function drawing() {
  scene();
  cam().add([rectangle(0, 0, 40, 30)]);
  cam().add([circle(20, 15, 4)]);
  cam().addText('Hi', { height: 8 });
  [plate, hole, text] = items().map((i) => i.id) as [number, number, number];
  cam().select(null);
}
const group = (id: number) => items().find((i) => i.id === id)!.group;

afterEach(resetTools);

describe('the bar when there is no part to edit', () => {
  it('says that nothing is drawn, for an empty drawing – and for a drawing that is not there at all', () => {
    scene();
    expect(bar()).toEqual({ state: 'empty' });
    expect(barState(undefined, null, undefined, cam().settings)).toEqual({ state: 'empty' });
  });

  it('says what the drawing cuts with, while nothing is selected', () => {
    drawing();
    expect(bar()).toEqual({
      state: 'none',
      defaults: { depth: 6, engraveDepth: 1, toolId: 't3' },
    });
    cam().setSettings({ depth: 4.5, engraveDepth: 0.4, toolId: 'f2' });
    expect(bar()).toMatchObject({
      state: 'none',
      defaults: { depth: 4.5, engraveDepth: 0.4, toolId: 'f2' },
    });
  });

  it('is for registration holes alone when only they are selected – they have no operation of their own', () => {
    drawing();
    cam().setTwoSided({ thickness: 10 });
    const holes = items().filter((i) => i.registration !== undefined);
    expect(holes).toHaveLength(2);
    cam().select(holes[0]!.group);
    expect(bar()).toEqual({ state: 'holes', count: 1 });
    // a hole beside a part is left out of what the bar edits
    cam().select('all');
    const b = parts();
    expect(b.ids).toEqual([plate, hole, text]);
    expect(b.numbers).toEqual([1, 2, 3]);
  });
});

describe('the bar for one part', () => {
  beforeEach(drawing);

  it('names the part by its number in the list and carries its kind', () => {
    cam().select(group(hole));
    const b = parts();
    expect(b).toMatchObject({ who: 'part', n: 2, ids: [hole], numbers: [2], kind: 'drill' });
  });

  it('shows the depth the part is cut to and where it comes from: the drawing, a colour, itself', () => {
    cam().select(group(plate));
    let d = edit();
    expect(d).toMatchObject({
      word: 'mill',
      value: undefined,
      placeholder: '6',
      varies: false,
      source: 'Wie die Zeichnung: 6 mm',
      reset: { enabled: false },
    });
    expect(d.info).toMatchObject({ source: 'drawing', own: false });
    expect(d.reset.reason).toBe('Kein eigener Wert eingetragen – es gilt der Wert der Zeichnung.');
    cam().setColor('a', [plate]);
    cam().setColorValue('a', { depth: 3 });
    d = edit();
    expect(d).toMatchObject({ placeholder: '3', source: 'Wie Farbe A: 3 mm' });
    expect(d.reset.reason).toBe('Kein eigener Wert eingetragen – es gilt der Wert von Farbe A.');
    cam().setItem(plate, { depth: 4 });
    d = edit();
    expect(d).toMatchObject({
      value: 4,
      placeholder: '3',
      source: 'Eigener Wert · Farbe A hat 3 mm',
      reset: { enabled: true, reason: null },
    });
  });

  it('names the depth by the kind of cut: a hole is drilled, a line is engraved, a text is engraved', () => {
    cam().select(group(hole));
    expect(edit().word).toBe('drill');
    cam().setItem(hole, { kind: 'inside' });
    expect(edit().word).toBe('mill');
    cam().setItem(hole, { kind: 'on' });
    expect(edit()).toMatchObject({
      word: 'engrave',
      placeholder: '1',
      source: 'Wie die Zeichnung: 1 mm',
    });
    // a text
    cam().select(group(text));
    expect(parts()).toMatchObject({ who: 'part', n: 3, kind: 'on' });
    expect(edit()).toMatchObject({ word: 'engrave', placeholder: '1' });
  });

  it('says that a part that is not cut has no depth, and why', () => {
    cam().setItem(plate, { kind: 'none', depth: 5 });
    cam().select(group(plate));
    const b = parts();
    expect(b.kind).toBe('none');
    const reason = 'Nicht fräsen – dieses Teil hat keine Tiefe.';
    expect(b.depth).toEqual({ mode: 'none', reason, reset: { enabled: false, reason } });
  });
});

describe('the bar for several parts', () => {
  beforeEach(drawing);

  it('counts what it edits: parts, or contours where a group holds several, or one group', () => {
    cam().select([group(plate), group(hole)]);
    expect(parts()).toMatchObject({ who: 'parts', count: 2 });
    // a file's contours are ONE group: the bar edits all of them
    cam().close();
    scene();
    cam().add([rectangle(0, 0, 40, 30), circle(10, 10, 3), circle(30, 20, 3)]);
    expect(new Set(items().map((i) => i.group)).size).toBe(1);
    cam().select(items()[0]!.group);
    expect(parts()).toMatchObject({ who: 'group', count: 3, numbers: [1, 2, 3] });
    // a group of three and a part beside it: contours (the card counts two parts – here it is what is edited)
    cam().add([rectangle(100, 0, 140, 30)]);
    cam().select('all');
    expect(parts()).toMatchObject({ who: 'contours', count: 4 });
    // …without the group: the part
    cam().select(items()[3]!.group);
    expect(parts()).toMatchObject({ who: 'part', n: 4 });
  });

  it('shows the kind they share, or "mixed" where they differ', () => {
    cam().select([group(plate), group(hole)]);
    expect(parts().kind).toBe('mixed');
    cam().setItems([plate, hole], { kind: 'pocket' });
    expect(parts().kind).toBe('pocket');
  });

  it('shows one number where the parts agree on it and "verschieden" where they do not', () => {
    cam().select([group(plate), group(hole)]);
    // outside and drill: both the drawing's depth
    let d = edit();
    expect(d).toMatchObject({ word: 'cut', placeholder: '6', varies: false });
    expect(d.info).not.toBeNull();
    expect(d.source).toBe('Wie die Zeichnung: 6 mm');
    // one has its own: the same number, but not the same state
    cam().setItem(plate, { depth: 6 });
    d = edit();
    expect(d).toMatchObject({
      value: undefined,
      placeholder: 'verschieden',
      varies: true,
      info: null,
    });
    expect(d.source).toBe('Die Teile haben verschiedene Werte.');
    expect(d.reset.enabled).toBe(true);
    // both have the same own depth: the field says it
    cam().setItem(hole, { depth: 6 });
    d = edit();
    expect(d).toMatchObject({ value: 6, varies: false });
    // different own depths
    cam().setItem(hole, { depth: 2 });
    expect(edit()).toMatchObject({ value: undefined, placeholder: 'verschieden', varies: true });
    // the same own depth over different inherited ones (a colour on one part): the value IS the same – only what the parts
    // would fall back to differs – so the bar says so and does not call it "verschieden" (it did, until the one the
    // operator has just typed for the whole set contradicted it); there is no common source, so `info` stays null
    cam().setItem(hole, { depth: 6 });
    cam().setColor('a', [hole]);
    cam().setColorValue('a', { depth: 3 });
    d = edit();
    expect(d).toMatchObject({ value: 6, varies: false, info: null });
    expect(d.source).toBe('Eigener Wert bei allen Teilen: 6 mm');
    // …and the parts that do differ are still "verschieden": one own 6, the other inheriting 6 (the colour was taken away)
    cam().setColorValue('a', { depth: undefined });
    cam().setItem(hole, { depth: undefined });
    cam().setColor(null, [hole]);
    cam().setItem(plate, { depth: 6 });
    d = edit();
    expect(d).toMatchObject({ value: undefined, varies: true, info: null });
    expect(d.source).toBe('Die Teile haben verschiedene Werte.');
  });

  it('has a reset that is closed with a reason while no part has a number of its own', () => {
    cam().select([group(plate), group(hole)]);
    const d = edit();
    expect(d.reset).toEqual({
      enabled: false,
      reason: 'Kein eigener Wert eingetragen – es gilt der Wert der Zeichnung.',
    });
    // where the parts' defaults differ the reason cannot name one
    cam().setColor('a', [hole]);
    cam().setColorValue('a', { depth: 3 });
    expect(edit().reset.reason).toBe('Kein Teil der Auswahl hat einen eigenen Wert eingetragen.');
  });

  it('makes the depth read-only "verschieden" for an engraving beside cuts – with the reason – and keeps the reset', () => {
    cam().select([group(plate), group(text)]);
    expect(parts().kind).toBe('mixed');
    const d = parts().depth;
    expect(d).toMatchObject({ mode: 'mixed', reset: { enabled: false } });
    expect('reason' in d && d.reason).toContain('eigene Standardtiefe');
    cam().setItem(text, { depth: 0.5 });
    expect(parts().depth).toMatchObject({ mode: 'mixed', reset: { enabled: true, reason: null } });
  });

  describe('an imported file – one group with an engraving beside closed contours', () => {
    /** One group of a plate and a hole, the hole engraved: what an SVG with an open line beside closed contours comes to */
    function importedGroup() {
      cam().close();
      scene();
      cam().add([rectangle(0, 0, 40, 30), circle(10, 10, 3)]);
      const [a, b] = items().map((i) => i.id) as [number, number];
      cam().setItem(b, { kind: 'on' });
      cam().select(items()[0]!.group);
      return [a, b] as const;
    }

    it('names the way out – ungroup first – in the reason and in the short tag, where the parts are one group', () => {
      importedGroup();
      expect(new Set(items().map((i) => i.group)).size).toBe(1);
      const d = parts().depth;
      expect(d).toMatchObject({ mode: 'mixed', grouped: true });
      expect('reason' in d && d.reason).toContain('Gruppierung aufheben');
      expect('reason' in d && d.reason).toContain('Eigenschaften');
      expect(depthLockedByGroup(items(), cam().selected)).toBe(true);
    });

    it('does not send to "Gruppierung aufheben" where the group holds only cuts and the engraving is a part of its own – ungrouping would change nothing there', () => {
      // a file's group of two cuts, selected together with a text of its own (engraved)
      cam().add([rectangle(200, 0, 40, 30), circle(210, 10, 3)]);
      const file = items()
        .filter((i) => i.id !== plate && i.id !== hole && i.id !== text)
        .map((i) => i.group);
      expect(new Set(file).size).toBe(1);
      cam().select([file[0]!, group(text)]);
      const d = parts().depth;
      expect(d).toMatchObject({ mode: 'mixed', grouped: false });
      expect('reason' in d && d.reason).not.toContain('Gruppierung aufheben');
      expect(depthLockedByGroup(items(), cam().selected)).toBe(false);
    });

    it('says only that the parts are to be selected one by one where they are no group – nothing to ungroup', () => {
      cam().select([group(plate), group(text)]);
      const d = parts().depth;
      expect(d).toMatchObject({ mode: 'mixed', grouped: false });
      expect('reason' in d && d.reason).not.toContain('Gruppierung aufheben');
      expect(depthLockedByGroup(items(), cam().selected)).toBe(false);
    });

    it('is not locked once the group is ungrouped, for one part, for a group of cuts only and for no selection', () => {
      importedGroup();
      cam().ungroup();
      expect(depthLockedByGroup(items(), cam().selected)).toBe(false);
      cam().select(null);
      expect(depthLockedByGroup(items(), cam().selected)).toBe(false);
      expect(depthLockedByGroup(undefined, 'all')).toBe(false);
      // a group of cuts (no engraving beside them) has one depth to type
      cam().close();
      scene();
      cam().add([rectangle(0, 0, 40, 30), circle(10, 10, 3)]);
      cam().select(items()[0]!.group);
      expect(depthLockedByGroup(items(), cam().selected)).toBe(false);
    });
  });

  it('is only about the parts that are cut: one that is not cut is left out of what the depth shows', () => {
    cam().setItem(hole, { kind: 'none' });
    cam().select([group(plate), group(hole)]);
    expect(edit()).toMatchObject({ word: 'mill', placeholder: '6', varies: false });
    // every one of them not cut: no depth at all – and the sentence is for several
    cam().setItem(plate, { kind: 'none' });
    const reasonMany = 'Nicht fräsen – diese Teile haben keine Tiefe.';
    expect(parts().depth).toEqual({
      mode: 'none',
      reason: reasonMany,
      reset: { enabled: false, reason: reasonMany },
    });
    // an engraving beside a part that is not cut is no mix
    cam().setItem(text, { kind: 'on' });
    cam().select([group(plate), group(text)]);
    expect(edit().word).toBe('engrave');
  });

  it('counts a hidden part: the eye is no reason to leave it out of the edit', () => {
    cam().setHidden(plate, true);
    cam().select([group(plate), group(hole)]);
    expect(parts().ids).toEqual([plate, hole]);
  });
});

describe('what stays', () => {
  it('lists the six kinds a part can have, as the row always did', () => {
    expect(BAR_KINDS).toEqual(['outside', 'inside', 'on', 'pocket', 'drill', 'none']);
  });

  it('knows an engraving beside cuts, and nothing else, as a mix', () => {
    expect(mixesEngraving(['on', 'outside'])).toBe(true);
    expect(mixesEngraving(['on', 'drill', 'on'])).toBe(true);
    expect(mixesEngraving(['outside', 'inside', 'pocket', 'drill'])).toBe(false);
    expect(mixesEngraving(['on', 'on'])).toBe(false);
    // a part that is not cut has no depth: no mix
    expect(mixesEngraving(['on', 'none'])).toBe(false);
    expect(mixesEngraving(['none', 'none'])).toBe(false);
    expect(mixesEngraving([])).toBe(false);
  });
});

describe('what a row says of how its part is cut', () => {
  beforeEach(drawing);
  const say = (id: number) => {
    const p = cam().project!;
    return rowSummary(p.items.find((i) => i.id === id)!, p.colors, cam().settings);
  };

  it('tells the kind and the depth in force, in words', () => {
    expect(say(plate)).toBe('Außen · 6 mm tief');
    expect(say(hole)).toBe('Bohren · 6 mm tief');
    expect(say(text)).toBe('Linie gravieren · 1 mm tief');
  });

  it('follows the own value, a colour, and a depth that has digits', () => {
    cam().setItem(plate, { depth: 2.5 });
    expect(say(plate)).toBe('Außen · 2,5 mm tief');
    cam().setColor('a', [text]);
    cam().setColorValue('a', { engraveDepth: 0.25 });
    expect(say(text)).toBe('Linie gravieren · 0,25 mm tief');
  });

  it('says only the kind for a part that is not cut', () => {
    cam().setItem(plate, { kind: 'none', depth: 4 });
    expect(say(plate)).toBe('Nicht fräsen');
  });
});
