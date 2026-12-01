import { describe, expect, it } from 'vitest';
import { hasKey } from '../src/i18n';
import { en } from '../src/i18n/en';
import { de } from '../src/i18n/de';
import {
  LEGEND_ROOM,
  legendEntries,
  legendKey,
  legendResultOf,
  legendRoomFor,
  legendStateOf,
  NO_DRAWING,
  NO_RESULT,
  type LegendEntry,
  type LegendResult,
  type LegendState,
} from '../src/lib/legend';

/** What an entry is, in one line: id · key · pattern · colour (a group entry: its letters) */
const shape = (entries: readonly LegendEntry[]) =>
  entries.map((e) =>
    e.id === 'groups'
      ? `${e.id} ${e.key} ${e.groups.join('')}`
      : `${e.id} ${e.key} ${e.line} ${e.color}`,
  );

const MATERIAL = [
  'rapid job.legendRapid dash rapid',
  'air job.legendAir solid air',
  'cut job.legendCut solid cut',
];
const PROGRESS = ['done job.legendDone solid done', 'current job.legendCurrent solid current'];
/** The five colours of the toolpath: the legend of old */
const TOOLPATH = [...MATERIAL, ...PROGRESS];

const state = (over: Partial<LegendState> = {}): LegendState => ({
  ...NO_DRAWING,
  program: false,
  progress: false,
  ...over,
});

describe('the entries of the legend, per state', () => {
  it('names nothing where there is no program and no drawing – only the grid, which the table writes', () => {
    expect(legendEntries(state())).toEqual([]);
    expect(legendEntries(state({ cam: true }))).toEqual([]);
  });

  it('names the five colours of the toolpath where a program lies on the table, in every place outside the drawing workspace – the legend of old', () => {
    expect(shape(legendEntries(state({ program: true })))).toEqual(TOOLPATH);
    expect(shape(legendEntries(state({ program: true, progress: true })))).toEqual(TOOLPATH);
  });

  it('names gefahren and aktuell in the drawing workspace only while a job’s progress is on the picture – nothing else paints them there', () => {
    // a program that nobody runs: the lines of the material, the others colour nothing
    expect(shape(legendEntries(state({ program: true, cam: true })))).toEqual(MATERIAL);
    // a job that runs, or has come some way: all five
    expect(shape(legendEntries(state({ program: true, cam: true, progress: true })))).toEqual(
      TOOLPATH,
    );
    // progress without a program is nothing to name
    expect(legendEntries(state({ cam: true, progress: true }))).toEqual([]);
  });

  it('names the drawn line and the selection as soon as the drawing has a part in sight – with or without a program', () => {
    const drawn = [
      'drawn stage.legendDrawn solid text',
      'selected stage.legendSelected solid select',
    ];
    expect(shape(legendEntries(state({ cam: true, drawn: true })))).toEqual(drawn);
    expect(shape(legendEntries(state({ cam: true, drawn: true, program: true })))).toEqual([
      ...drawn,
      ...MATERIAL,
    ]);
  });

  it('draws the swatches of the thin lines thin: the drawn line and the finished contour, not the selection or the toolpath', () => {
    const entries = legendEntries(
      state({
        cam: true,
        drawn: true,
        program: true,
        progress: true,
        result: { kind: 'one', diameter: 6 },
      }),
    );
    const thin = entries.filter((e) => e.id !== 'groups' && e.thin).map((e) => e.id);
    expect(thin).toEqual(['drawn', 'result']);
  });

  it('names a hidden part only where one is hidden, dotted and in the muted colour', () => {
    const hidden = state({ cam: true, drawn: true, hidden: true });
    expect(shape(legendEntries(hidden))).toContain('hidden stage.legendHidden dotted muted');
    expect(legendEntries(state({ cam: true, drawn: true })).map((e) => e.id)).not.toContain(
      'hidden',
    );
  });

  it('names the back of a two-sided part only where one is cut from the back, dashed', () => {
    const back = state({ cam: true, drawn: true, back: true });
    expect(shape(legendEntries(back))).toContain('back stage.legendBack dash text');
    expect(legendEntries(state({ cam: true, drawn: true })).map((e) => e.id)).not.toContain('back');
  });

  it('draws the swatch of the back in the group colour the picture draws it in – where all the back parts have the same one', () => {
    const swatch = (over: Partial<LegendState>) =>
      legendEntries(state({ cam: true, drawn: true, back: true, ...over })).find(
        (e) => e.id === 'back',
      );
    expect(swatch({})).toMatchObject({ line: 'dash', color: 'text' });
    expect(swatch({ backColor: 'b' })).toMatchObject({ line: 'dash', color: 'b' });
  });

  it('names the colour groups in use as one entry that carries their letters, in the order of the groups', () => {
    const entries = legendEntries(state({ cam: true, drawn: true, groups: ['a', 'c', 'd'] }));
    expect(shape(entries)).toContain('groups stage.legendGroups acd');
    expect(entries.filter((e) => e.id === 'groups')).toHaveLength(1);
    expect(legendEntries(state({ cam: true, drawn: true })).map((e) => e.id)).not.toContain(
      'groups',
    );
  });

  it('names the finished contour by the cutter, or by each part’s own cutter where they differ, as a phantom line – and the word is all the explanation it has', () => {
    const one = legendEntries(
      state({ cam: true, drawn: true, result: { kind: 'one', diameter: 6 } }),
    ).find((e) => e.id === 'result');
    expect(one).toMatchObject({
      key: 'stage.legendResult',
      params: { d: '6' },
      line: 'phantom',
      color: 'text',
    });
    const many = legendEntries(state({ cam: true, drawn: true, result: { kind: 'many' } })).find(
      (e) => e.id === 'result',
    );
    expect(many).toMatchObject({ key: 'stage.legendResultMany', line: 'phantom' });
    expect(many && 'params' in many ? many.params : undefined).toBeUndefined();
    // (a sentence in a title on a box that takes no pointer is reached by nobody: no entry carries one)
    for (const e of [one, many]) expect(e && 'note' in e).toBe(false);
    const none = legendEntries(state({ cam: true, drawn: true, result: NO_RESULT }));
    expect(none.map((e) => e.id)).not.toContain('result');
  });

  it('says it in the words of the machinist: the finished contour, with the cutter’s size – in both languages', () => {
    expect(de.stage.legendResult).toBe('Fertige Kontur (Fräser Ø {d} mm)');
    expect(de.stage.legendResultMany).toBe('Fertige Kontur (Radius je Fräser)');
    expect(de.stage.legendSelected).toBe('ausgewählt');
    expect(en.stage.legendResult).toBe('Finished contour (cutter Ø {d} mm)');
    expect(en.stage.legendResultMany).toBe('Finished contour (radius per cutter)');
    expect(en.stage.legendSelected).toBe('selected');
  });

  it('writes the cutter’s diameter as it is typed in the language: no zeros, up to three decimals', () => {
    const d = (diameter: number) => {
      const e = legendEntries(
        state({ cam: true, drawn: true, result: { kind: 'one', diameter } }),
      ).find((x) => x.id === 'result');
      return e && 'params' in e ? e.params?.d : undefined;
    };
    expect(d(6)).toBe('6');
    expect(d(3.175)).toBe('3,175');
    expect(d(1.5)).toBe('1,5');
    expect(d(0.8)).toBe('0,8');
  });

  it('lists everything in one order: drawn, selected, hidden, back, groups, result, then the toolpath', () => {
    const all = legendEntries(
      state({
        cam: true,
        drawn: true,
        hidden: true,
        back: true,
        groups: ['a', 'b'],
        result: { kind: 'one', diameter: 3 },
        program: true,
        progress: true,
      }),
    );
    expect(all.map((e) => e.id)).toEqual([
      'drawn',
      'selected',
      'hidden',
      'back',
      'groups',
      'result',
      'rapid',
      'air',
      'cut',
      'done',
      'current',
    ]);
  });

  it('keeps every other place as it was: whatever the drawing holds, outside the drawing workspace only the toolpath', () => {
    // the store keeps the drawing when the workspace is left; the legend must not name its lines elsewhere
    const away = state({
      cam: false,
      drawn: true,
      hidden: true,
      back: true,
      groups: ['a'],
      result: { kind: 'many' },
      program: true,
    });
    expect(shape(legendEntries(away))).toEqual(TOOLPATH);
    expect(legendEntries({ ...away, program: false })).toEqual([]);
  });

  it('names nothing twice and keeps every entry’s id its own', () => {
    const all = legendEntries(
      state({
        cam: true,
        drawn: true,
        hidden: true,
        back: true,
        groups: ['a', 'b', 'c', 'd'],
        result: { kind: 'many' },
        program: true,
        progress: true,
      }),
    );
    expect(new Set(all.map((e) => e.id)).size).toBe(all.length);
  });

  it('has a German and an English text for every key it hands out', () => {
    const all = legendEntries(
      state({
        cam: true,
        drawn: true,
        hidden: true,
        back: true,
        groups: ['a'],
        result: { kind: 'one', diameter: 6 },
        program: true,
        progress: true,
      }),
    );
    const keys = all.map((e) => e.key);
    const at = (dict: unknown, key: string) =>
      key
        .split('.')
        .reduce<unknown>((node, part) => (node as Record<string, unknown>)?.[part], dict);
    for (const key of keys) {
      expect(hasKey(key), key).toBe(true);
      expect(typeof at(de, key), `de ${key}`).toBe('string');
      expect(typeof at(en, key), `en ${key}`).toBe('string');
    }
  });
});

describe('the state of the legend from the parts of a drawing', () => {
  const part = (over: Record<string, unknown> = {}) => ({ side: 'front' as const, ...over });

  it('is no drawing where the workspace is not open, or there are no items to read – the job’s progress is still said', () => {
    const items = [part({ hidden: true }), part({ side: 'back' as const, color: 'a' as const })];
    expect(legendStateOf({ cam: false, program: true, items })).toEqual({
      ...NO_DRAWING,
      program: true,
      progress: false,
    });
    expect(legendStateOf({ cam: true, program: false, items: null, progress: true })).toEqual({
      ...NO_DRAWING,
      program: false,
      progress: true,
    });
  });

  it('has a drawn line as soon as a part is in sight – a registration hole is one – and nothing hidden, back or coloured without them', () => {
    expect(legendStateOf({ cam: true, program: false, items: [] }).drawn).toBe(false);
    expect(legendStateOf({ cam: true, program: false, items: [part()] })).toEqual({
      cam: true,
      program: false,
      progress: false,
      drawn: true,
      hidden: false,
      back: false,
      backColor: null,
      groups: [],
      result: NO_RESULT,
    });
    expect(
      legendStateOf({ cam: true, program: false, items: [part({ registration: 1 })] }).drawn,
    ).toBe(true);
  });

  it('has no drawn line where every part is hidden: the only line is the dotted one, and that is what the legend names', () => {
    const items = [part({ hidden: true }), part({ hidden: true, color: 'a' as const })];
    const s = legendStateOf({ cam: true, program: false, items });
    expect(s).toMatchObject({ drawn: false, hidden: true, groups: [] });
    expect(legendEntries(s).map((e) => e.id)).toEqual(['hidden']);
    // one part in sight brings the drawn line and the selection back
    expect(
      legendEntries(legendStateOf({ cam: true, program: false, items: [...items, part()] })).map(
        (e) => e.id,
      ),
    ).toEqual(['drawn', 'selected', 'hidden']);
  });

  it('knows nothing of the selection: what a tap changes is no entry, so a tap moves no box and no room', () => {
    // the input has no selection and the state no field for one (a legend that followed it would reflow at every tap – the
    // first tap of a double tap included)
    expect(
      Object.keys(legendStateOf({ cam: true, program: false, items: [part()] })).sort(),
    ).toEqual([
      'back',
      'backColor',
      'cam',
      'drawn',
      'groups',
      'hidden',
      'program',
      'progress',
      'result',
    ]);
  });

  it('reads the parts as the table draws them: the back and the colours are those of the parts that are cut', () => {
    const items = [
      part({ side: 'back' as const, hidden: true, color: 'b' as const }),
      part({ hidden: true, color: 'c' as const }),
      part({ color: 'd' as const }),
    ];
    const s = legendStateOf({ cam: true, program: false, items });
    expect(s.hidden).toBe(true);
    // the hidden parts are drawn apart, grey and dashed: no back line, no colour of theirs on the picture
    expect(s.back).toBe(false);
    expect(s.groups).toEqual(['d']);
    expect(
      legendStateOf({
        cam: true,
        program: false,
        items: [part({ side: 'back' as const }), part({ hidden: true })],
      }),
    ).toMatchObject({ back: true, hidden: true });
  });

  it('gives the back the colour of its parts only where every part cut from the back has the same one', () => {
    const back = (...colors: (string | undefined)[]) =>
      legendStateOf({
        cam: true,
        program: false,
        items: colors.map((color) =>
          part({ side: 'back' as const, ...(color ? { color: color as 'a' } : {}) }),
        ),
      }).backColor;
    expect(back('c')).toBe('c');
    expect(back('c', 'c')).toBe('c');
    // a part without a colour is a line in the text colour on the picture; two colours are two lines: no one colour says it
    expect(back(undefined)).toBeNull();
    expect(back('c', undefined)).toBeNull();
    expect(back('c', 'd')).toBeNull();
    // no part cut from the back: nothing to colour (a hidden one is drawn grey, apart); a front part's colour is not the back's
    expect(back()).toBeNull();
    const state2 = (items: ReturnType<typeof part>[]) =>
      legendStateOf({ cam: true, program: false, items }).backColor;
    expect(
      state2([
        part({ side: 'back' as const, hidden: true, color: 'b' as const }),
        part({ color: 'a' as const }),
      ]),
    ).toBeNull();
    expect(
      state2([part({ side: 'back' as const, color: 'b' as const }), part({ color: 'a' as const })]),
    ).toBe('b');
  });

  it('lists the colours in the order of the groups, whatever the order of the parts, and never twice', () => {
    const items = [
      part({ color: 'd' as const }),
      part({ color: 'a' as const }),
      part({ color: 'd' as const }),
      part({ color: 'c' as const }),
    ];
    expect(legendStateOf({ cam: true, program: false, items }).groups).toEqual(['a', 'c', 'd']);
  });

  it('passes the result on as it is given', () => {
    const result: LegendResult = { kind: 'one', diameter: 4 };
    expect(legendStateOf({ cam: true, program: false, items: [part()], result }).result).toBe(
      result,
    );
  });
});

describe('the key of a legend state', () => {
  const base = state({ cam: true, drawn: true, groups: ['a'] });

  it('is the same for the same legend and different for each fact that changes it', () => {
    expect(legendKey({ ...base, groups: ['a'] })).toBe(legendKey(base));
    const variants: LegendState[] = [
      { ...base, cam: false },
      { ...base, program: true },
      { ...base, progress: true },
      { ...base, drawn: false },
      { ...base, hidden: true },
      { ...base, back: true },
      { ...base, back: true, backColor: 'b' },
      { ...base, back: true, backColor: 'c' },
      { ...base, groups: ['a', 'b'] },
      { ...base, groups: ['b'] },
      { ...base, result: { kind: 'many' } },
      { ...base, result: { kind: 'one', diameter: 3 } },
      { ...base, result: { kind: 'one', diameter: 6 } },
    ];
    const keys = new Set([legendKey(base), ...variants.map(legendKey)]);
    expect(keys.size).toBe(variants.length + 1);
  });
});

describe('what the legend says of the finished contour', () => {
  it('says nothing where no line is on the picture: a part whose cut leaves no stretch has no line and no word', () => {
    expect(legendResultOf([])).toBe(NO_RESULT);
  });

  it('names the cutter where every line is of one – however many lines there are – and says "each cutter" where they differ', () => {
    expect(legendResultOf([{ diameter: 6 }])).toEqual({ kind: 'one', diameter: 6 });
    expect(legendResultOf([{ diameter: 6 }, { diameter: 6 }, { diameter: 6 }])).toEqual({
      kind: 'one',
      diameter: 6,
    });
    expect(legendResultOf([{ diameter: 6 }, { diameter: 8 }])).toEqual({ kind: 'many' });
    expect(legendResultOf([{ diameter: 3 }, { diameter: 6 }, { diameter: 3 }])).toEqual({
      kind: 'many',
    });
  });
});

describe('the room the fit keeps for the legend', () => {
  it('is 64 px for one row and for two (their boxes end at 37 and 60 px), the room of every place since the legend was made', () => {
    expect(LEGEND_ROOM).toBe(64);
    for (const bottom of [0, 29, 37, 60, 61, 62])
      expect(legendRoomFor(bottom), `${bottom}`).toBe(64);
  });

  it('is the box and 4 px, in steps of 4, where it ends lower: three rows (83 px) get 88', () => {
    expect(legendRoomFor(83)).toBe(88);
    expect(legendRoomFor(63)).toBe(68);
    expect(legendRoomFor(84)).toBe(88);
    expect(legendRoomFor(85)).toBe(92);
    // never less than the room of old, and never less than the box itself
    for (let bottom = 0; bottom < 300; bottom += 0.5) {
      expect(legendRoomFor(bottom)).toBeGreaterThanOrEqual(Math.max(LEGEND_ROOM, bottom));
    }
  });
});
