import { describe, expect, it } from 'vitest';
import {
  chipLoad,
  DEFAULT_MATERIALS,
  DEFAULT_TOOLS,
  learn,
  learnedFactor,
  learningKey,
  suggestCutting,
  suggestFor,
  toolByNumber,
  toolOwnValues,
  toolShape,
  validateMaterial,
  validateTool,
  type Material,
  type Tool,
} from '../src';

const t1 = DEFAULT_TOOLS[0]!;
const mdf = DEFAULT_MATERIALS.find((m) => m.id === 'mdf')!;
const spindle = { rpmMin: 10000, rpmMax: 30000, maxFeed: 5000 };

describe('tools', () => {
  it('accepts the defaults', () => {
    for (const t of DEFAULT_TOOLS) expect(validateTool(t)).toBe(t);
  });

  it('rejects broken tools', () => {
    const bad: unknown[] = [
      null,
      'x',
      { ...t1, id: '' },
      { ...t1, id: 3 },
      { ...t1, name: ' ' },
      { ...t1, name: 1 },
      { ...t1, number: -1 },
      { ...t1, number: 1.5 },
      { ...t1, kind: 'saw' },
      { ...t1, diameter: 0 },
      { ...t1, stickout: Number.NaN },
      { ...t1, flutes: 0 },
      { ...t1, flutes: 1.5 },
      { ...t1, kind: 'vbit' },
      { ...t1, kind: 'chamfer', angle: -1 },
      { ...t1, holder: 5 },
    ];
    for (const b of bad) expect(validateTool(b)).toBeNull();
    expect(validateTool({ ...t1, kind: 'vbit', angle: 60 })).not.toBeNull();
  });

  it('maps tool kinds to simulation shapes', () => {
    expect(toolShape(t1)).toEqual({ kind: 'flat', diameter: 8 });
    expect(toolShape(DEFAULT_TOOLS[1]!)).toEqual({ kind: 'ball', diameter: 6 });
    expect(toolShape({ ...t1, kind: 'vbit', angle: 60 })).toEqual({
      kind: 'vbit',
      diameter: 8,
      angle: 60,
    });
    expect(toolShape({ ...t1, kind: 'chamfer', angle: 90 }).kind).toBe('vbit');
    expect(toolShape({ ...t1, kind: 'drill' }).kind).toBe('flat');
  });

  it('finds tools by T number', () => {
    expect(toolByNumber(DEFAULT_TOOLS, 2)?.id).toBe('t2');
    expect(toolByNumber(DEFAULT_TOOLS, 9)).toBeUndefined();
    expect(toolByNumber(DEFAULT_TOOLS, undefined)).toBeUndefined();
  });
});

describe('materials', () => {
  it('accepts the defaults', () => {
    for (const m of DEFAULT_MATERIALS) expect(validateMaterial(m)).toBe(m);
  });

  it('rejects broken materials', () => {
    const bad: unknown[] = [
      null,
      7,
      { ...mdf, id: '' },
      { ...mdf, name: '' },
      { ...mdf, group: 'stone' },
      { ...mdf, vc: 0 },
      { ...mdf, fz6: 'a' },
      { ...mdf, depthFactor: 1.5 },
      { ...mdf, plungeFactor: 0 },
    ];
    for (const b of bad) expect(validateMaterial(b)).toBeNull();
  });
});

describe('cutting values', () => {
  it('scales the chip load with the diameter within limits', () => {
    expect(chipLoad(mdf, 6)).toBeCloseTo(0.08);
    expect(chipLoad(mdf, 1)).toBeCloseTo(0.08 * 0.3);
    expect(chipLoad(mdf, 20)).toBeCloseTo(0.16);
  });

  it('computes speed and feed from vc and fz', () => {
    const s = suggestCutting(t1, mdf, spindle);
    // n = 600·1000/(π·8) ≈ 23873, f = 0.1067·2·n ≈ 5093 → machine limit
    expect(s.rpm).toBe(23873);
    expect(s.feed).toBe(5000);
    expect(s.limits).toEqual(['feed-machine']);
    expect(s.plunge).toBe(1500);
    expect(s.depthPerPass).toBe(4);
    expect(s.stepover).toBe(3.2);
    expect(s.learnedFactor).toBe(1);
  });

  it('clamps the spindle speed and reports it', () => {
    const alu = DEFAULT_MATERIALS.find((m) => m.id === 'aluminium')!;
    const slow = suggestCutting(t1, alu, spindle);
    expect(slow.rpm).toBe(10000);
    expect(slow.limits).toContain('rpm-high');
    const tiny: Tool = { ...t1, diameter: 2 };
    const fast = suggestCutting(tiny, mdf, spindle, 0.8);
    expect(fast.rpm).toBe(30000);
    expect(fast.limits).toEqual(['rpm-low']);
    expect(fast.learnedFactor).toBe(0.8);
  });

  it('uses at most two flutes for V-bits', () => {
    const v: Tool = { ...t1, kind: 'vbit', angle: 90, flutes: 4, diameter: 6 };
    const s = suggestCutting(v, mdf, { ...spindle, maxFeed: 1e6 });
    expect(s.chipLoad).toBeCloseTo(0.08, 3);
    expect(s.feed).toBe(Math.round(0.08 * 2 * s.rpm));
  });
});

describe("a tool's own cutting values", () => {
  const own = { rpm: 18000, feed: 1800, plungeFeed: 600, stepdown: 2.5, stepover: 0.4 };

  it('are accepted when each is a positive number, the stepover a fraction up to one', () => {
    expect(validateTool({ ...t1, cutting: own })).not.toBeNull();
    expect(validateTool({ ...t1, cutting: {} })).not.toBeNull();
    expect(validateTool({ ...t1, cutting: { feed: 900 } })).not.toBeNull();
    expect(validateTool({ ...t1, cutting: { stepover: 1 } })).not.toBeNull();
    // the entry angle: above 0 and up to 90 (straight down), the ends of the range included
    expect(validateTool({ ...t1, cutting: { rampAngle: 3.5 } })).not.toBeNull();
    expect(validateTool({ ...t1, cutting: { rampAngle: 90 } })).not.toBeNull();
    expect(validateTool({ ...t1, cutting: { rampAngle: 0.1 } })).not.toBeNull();
    // a shared profile goes through the same check: nothing broken gets in
    const bad: unknown[] = [
      null,
      'fast',
      5,
      { rpm: 0 },
      { rpm: -1 },
      { feed: Number.NaN },
      { feed: Number.POSITIVE_INFINITY },
      { feed: '900' },
      { plungeFeed: 0 },
      { stepdown: -2 },
      { stepover: 0 },
      { stepover: 1.5 },
      { rampAngle: 0 },
      { rampAngle: -5 },
      { rampAngle: 90.1 },
      { rampAngle: 91 },
      { rampAngle: 1000 },
      { rampAngle: Number.NaN },
      { rampAngle: Number.POSITIVE_INFINITY },
      { rampAngle: '5' },
    ];
    for (const cutting of bad) expect(validateTool({ ...t1, cutting }), String(cutting)).toBeNull();
    // the tools of the library stay as they are
    expect(toolOwnValues(t1, spindle)).toEqual({});
  });

  it('are what the tool says, within the spindle and the machine – and nothing for what is empty', () => {
    expect(toolOwnValues({ ...t1, cutting: own }, spindle)).toEqual({
      rpm: 18000,
      feed: 1800,
      plunge: 600,
      depthPerPass: 2.5,
      stepover: 3.2,
    });
    expect(toolOwnValues({ ...t1, cutting: { feed: 900 } }, spindle)).toEqual({ feed: 900 });
    // beyond what the machine does: cut to it
    expect(toolOwnValues({ ...t1, cutting: { rpm: 60000, feed: 9000 } }, spindle)).toEqual({
      rpm: 30000,
      feed: 5000,
    });
    expect(toolOwnValues({ ...t1, cutting: { rpm: 5000 } }, spindle)).toEqual({ rpm: 10000 });
    // a stepdown so small it would round to nothing stays at what the CAM can take
    expect(toolOwnValues({ ...t1, cutting: { stepdown: 0.004 } }, spindle)).toEqual({
      depthPerPass: 0.01,
    });
    // a plunge feed faster than the machine cuts is cut to it as well
    expect(toolOwnValues({ ...t1, cutting: { plungeFeed: 9000 } }, spindle)).toEqual({
      plunge: 5000,
    });
  });

  it('say the entry angle in tenths of a degree, between 0.1° and straight down – and nothing where none is typed', () => {
    const angle = (rampAngle: number) =>
      toolOwnValues({ ...t1, cutting: { rampAngle } }, spindle).rampAngle;
    expect(angle(5)).toBe(5);
    expect(angle(3.5)).toBe(3.5);
    expect(angle(90)).toBe(90);
    // rounded to a tenth …
    expect(angle(2.26)).toBe(2.3);
    expect(angle(2.24)).toBe(2.2);
    // … and never below the 0.1° the CAM takes: 0.04 would round to a ramp that never arrives
    expect(angle(0.04)).toBe(0.1);
    // a tool that was not checked, with an angle beyond straight down, is held to it
    expect(angle(120)).toBe(90);
    // the spindle's limits have nothing to say about it
    expect(toolOwnValues({ ...t1, cutting: { rampAngle: 8 } }, spindle)).toEqual({ rampAngle: 8 });
    expect(toolOwnValues({ ...t1, cutting: { feed: 900 } }, spindle).rampAngle).toBeUndefined();
    expect(toolOwnValues({ ...t1, cutting: own }, spindle)).toEqual({
      rpm: 18000,
      feed: 1800,
      plunge: 600,
      depthPerPass: 2.5,
      stepover: 3.2,
    });
    expect(toolOwnValues({ ...t1, cutting: { ...own, rampAngle: 4 } }, spindle)).toEqual({
      rpm: 18000,
      feed: 1800,
      plunge: 600,
      depthPerPass: 2.5,
      stepover: 3.2,
      rampAngle: 4,
    });
  });

  it('go over the suggestion of the material, field by field', () => {
    const base = suggestCutting(t1, mdf, spindle, 0.8);
    // nothing typed: the suggestion as it was
    expect(suggestFor(t1, mdf, spindle, 0.8)).toEqual(base);
    // only the feed typed: the plunge feed keeps the material's ratio, learning does not scale it
    const feed = suggestFor({ ...t1, cutting: { feed: 1000 } }, mdf, spindle, 0.8);
    expect(feed.feed).toBe(1000);
    expect(feed.plunge).toBe(Math.round(1000 * mdf.plungeFactor));
    expect(feed.learnedFactor).toBe(1);
    expect(feed.rpm).toBe(base.rpm);
    expect(feed.depthPerPass).toBe(base.depthPerPass);
    expect(feed.stepover).toBe(base.stepover);
    expect(feed.chipLoad).toBeCloseTo(1000 / (t1.flutes * base.rpm), 4);
    // everything typed
    const all = suggestFor({ ...t1, cutting: own }, mdf, spindle);
    expect(all).toMatchObject({
      rpm: 18000,
      feed: 1800,
      plunge: 600,
      depthPerPass: 2.5,
      stepover: 3.2,
      learnedFactor: 1,
    });
    expect(all.chipLoad).toBeCloseTo(1800 / (t1.flutes * 18000), 4);
    // the entry angle is no suggestion of the material: it is not in the answer, whatever the tool says
    const ramp = suggestFor({ ...t1, cutting: { rampAngle: 8 } }, mdf, spindle, 0.8);
    expect(ramp).toEqual(base);
    expect('rampAngle' in ramp).toBe(false);
    // a typed rpm without a typed feed: the feed follows the speed (the chip load stays the
    // material's) and learning keeps scaling it – a feed for 18 000 rpm at 12 000 would break the bit
    const rpm = suggestFor({ ...t1, cutting: { rpm: 12000 } }, mdf, spindle, 0.8);
    expect(rpm.rpm).toBe(12000);
    expect(rpm.feed).toBe(Math.round((base.feed * 12000) / base.rpm));
    expect(rpm.feed).toBeLessThan(base.feed);
    expect(rpm.plunge).toBe(Math.round(rpm.feed * mdf.plungeFactor));
    expect(rpm.chipLoad).toBeCloseTo(base.chipLoad, 3);
    expect(rpm.learnedFactor).toBe(0.8);
    expect(rpm.limits).toEqual([]);
    // a faster spindle than the material asks for lifts the feed – up to what the machine does
    const fast = suggestFor({ ...t1, cutting: { rpm: 30000 } }, mdf, { ...spindle, maxFeed: 1000 });
    expect(fast.feed).toBe(1000);
    expect(fast.limits).toEqual(['feed-machine']);
    // the speed the operator chose is not "too low" or "too high" for the material
    expect(suggestCutting(t1, mdf, spindle, 1, 12345).rpm).toBe(12345);
    expect(suggestCutting(t1, mdf, spindle, 1, 12345).limits).toEqual([]);
    // a V-bit counts two flutes for the chip load of what was typed
    const v: Tool = {
      ...t1,
      kind: 'vbit',
      angle: 90,
      flutes: 4,
      cutting: { feed: 800, rpm: 20000 },
    };
    expect(suggestFor(v, mdf, spindle).chipLoad).toBeCloseTo(800 / (2 * 20000), 4);
  });
});

describe('learning', () => {
  const base = { toolId: 't1', materialId: 'mdf', completed: true, chatter: false };

  it('follows the override the operator settled on', () => {
    let model = learn({}, { ...base, feedOverride: 120 });
    expect(model[learningKey('t1', 'mdf')]).toEqual({ factor: 1.06, jobs: 1 });
    model = learn(model, { ...base, feedOverride: 100, load: 30 });
    expect(learnedFactor(model, 't1', 'mdf')).toBeGreaterThan(1.06);
    expect(learnedFactor(model, 't2', 'mdf')).toBe(1);
  });

  it('pulls the factor down after chatter or an abort', () => {
    expect(
      learnedFactor(learn({}, { ...base, feedOverride: 130, chatter: true }), 't1', 'mdf'),
    ).toBe(0.97);
    expect(
      learnedFactor(learn({}, { ...base, feedOverride: 100, completed: false }), 't1', 'mdf'),
    ).toBe(0.97);
    expect(learnedFactor(learn({}, { ...base, feedOverride: 100, load: 80 }), 't1', 'mdf')).toBe(1);
  });

  it('stays within 0.5–1.5', () => {
    let model = {};
    for (let i = 0; i < 40; i++) model = learn(model, { ...base, feedOverride: 200 });
    expect(learnedFactor(model, 't1', 'mdf')).toBe(1.5);
    for (let i = 0; i < 60; i++) model = learn(model, { ...base, feedOverride: 10 });
    expect(learnedFactor(model, 't1', 'mdf')).toBe(0.5);
  });

  it('keeps unknown materials untouched', () => {
    const m: Material = { ...mdf, id: 'x' };
    expect(validateMaterial(m)).toEqual(m);
  });
});
