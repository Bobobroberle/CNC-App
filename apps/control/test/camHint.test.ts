import { describe, expect, it } from 'vitest';
import {
  hintOf,
  IMPORT_NOTICE_MS,
  importSaid,
  nextChange,
  tableNotice,
  USED_MS,
  type HintState,
  type TableFacts,
} from '../src/lib/camHint';

const NOW = 100_000;
const table: TableFacts = {
  fileName: null,
  owns: true,
  visibleParts: true,
  ahead: false,
  running: false,
  noProgram: false,
};
const quiet: HintState = {
  now: NOW,
  drawn: true,
  oneFinger: 'frame',
  measuring: { on: false, a: null, b: null },
  hand: false,
  placing: false,
  importNote: null,
  used: null,
  table,
  attention: { groupLocked: false, notCut: 0, blocked: 0 },
  group: 0,
  origin: null,
};
const hint = (over: Partial<HintState>) => hintOf({ ...quiet, ...over });
const A = { x: 0, y: 0 };
const B = { x: 30, y: 40 };

describe("the sentence about the program on the table – what the drawing's card decided before the layout moved", () => {
  it("says nothing while the drawing's own program lies there, or none does", () => {
    expect(tableNotice(table)).toBeNull();
    expect(tableNotice({ ...table, fileName: 'zeichnung.nc', owns: true })).toBeNull();
    // a program of another job, but nothing in sight to put on the table: nothing to say
    expect(
      tableNotice({ ...table, fileName: 'teil.nc', owns: false, visibleParts: false }),
    ).toBeNull();
  });

  it('says another program lies there, with the file name, and the whole sentence for the tooltip', () => {
    const other = tableNotice({ ...table, fileName: 'teil.nc', owns: false });
    expect(other).toEqual({
      why: 'other',
      short: { key: 'camChrome.hint.other', params: { file: 'teil.nc' } },
      full: { key: 'cam.otherJob', params: { file: 'teil.nc' } },
      closed: null,
    });
    // while a job runs the button is closed – and the whole sentence says the job runs
    expect(
      tableNotice({ ...table, fileName: 'teil.nc', owns: false, running: true }),
    ).toMatchObject({
      why: 'other',
      full: { key: 'cam.otherJobRunning' },
      closed: 'running',
    });
  });

  it('says the drawing is ahead of its own program – four sentences, by whether a program lies there and a job runs', () => {
    const ahead = { ...table, ahead: true };
    expect(tableNotice({ ...ahead, fileName: 'zeichnung.nc' })).toMatchObject({
      why: 'behind',
      short: { key: 'camChrome.hint.behind' },
      full: { key: 'cam.ahead.done', params: { file: 'zeichnung.nc' } },
      closed: null,
    });
    expect(tableNotice({ ...ahead, fileName: 'zeichnung.nc', running: true })).toMatchObject({
      full: { key: 'cam.ahead.running' },
      closed: 'running',
    });
    expect(tableNotice({ ...ahead, fileName: null })).toMatchObject({
      full: { key: 'cam.ahead.empty' },
    });
    expect(tableNotice({ ...ahead, fileName: null, running: true })).toMatchObject({
      full: { key: 'cam.ahead.nothing' },
    });
  });

  it('prefers "another program" to "ahead" when both are so, and closes the button for a drawing that makes no program', () => {
    const both = tableNotice({ ...table, fileName: 'teil.nc', owns: false, ahead: true });
    expect(both?.why).toBe('other');
    expect(
      tableNotice({ ...table, fileName: 'teil.nc', owns: false, noProgram: true })?.closed,
    ).toBe('noProgram');
    // a running job is the reason that is named first
    expect(
      tableNotice({ ...table, fileName: 'teil.nc', owns: false, noProgram: true, running: true })
        ?.closed,
    ).toBe('running');
  });
});

describe('what the last file said', () => {
  it('is the empty file, else what was skipped, else the number of notes, else nothing', () => {
    expect(importSaid({ empty: true, skipped: { TEXT: 2 }, notes: 3 })).toEqual({
      key: 'cam.fileEmpty',
    });
    expect(importSaid({ empty: false, skipped: { TEXT: 2, HATCH: 1 }, notes: 3 })).toEqual({
      key: 'cam.skipped',
      params: { list: '2× TEXT, 1× HATCH' },
    });
    expect(importSaid({ empty: false, skipped: {}, notes: 3 })).toEqual({
      key: 'camChrome.hint.importNotes',
      params: { n: 3 },
    });
    expect(importSaid({ empty: false, skipped: {}, notes: 0 })).toBeNull();
  });

  it('says one note in the singular – "1 Hinweis", not "1 Hinweise"', () => {
    expect(importSaid({ empty: false, skipped: {}, notes: 1 })).toEqual({
      key: 'camChrome.hint.importNote',
    });
  });
});

describe('what the hint line says, in order', () => {
  it('says what a tap does where nothing is drawn, and the way to a frame where something is – in the words of the device setting', () => {
    expect(hint({ drawn: false })).toEqual({ kind: 'empty', say: { key: 'camChrome.hint.empty' } });
    expect(hint({})).toEqual({ kind: 'frame', view: false });
    expect(hint({ oneFinger: 'view' })).toEqual({ kind: 'frame', view: true });
  });

  it('says the measurement while measuring – the sentence while no point is set, the numbers from the first point on', () => {
    expect(hint({ measuring: { on: true, a: null, b: null } })).toEqual({
      kind: 'measure',
      say: { key: 'camChrome.hint.measure' },
    });
    expect(hint({ measuring: { on: true, a: A, b: null } })).toEqual({
      kind: 'measured',
      a: A,
      b: null,
    });
    expect(hint({ measuring: { on: true, a: A, b: B } })).toEqual({ kind: 'measured', a: A, b: B });
    // points left over while the mode is off say nothing
    expect(hint({ measuring: { on: false, a: A, b: B } }).kind).toBe('frame');
  });

  it("puts what is being measured in front of everything, even a fresh file note and the table's sentence", () => {
    const state: Partial<HintState> = {
      measuring: { on: true, a: A, b: B },
      importNote: { key: 'cam.fileEmpty', at: NOW },
      used: { key: 'camChrome.hint.added', at: NOW },
      table: { ...table, fileName: 'teil.nc', owns: false },
    };
    expect(hint(state).kind).toBe('measured');
  });

  it('says what the last file said while it is fresh – for IMPORT_NOTICE_MS – and then lets it go', () => {
    const importNote = { key: 'cam.fileEmpty' as const, at: NOW - IMPORT_NOTICE_MS + 1 };
    expect(hint({ importNote })).toEqual({ kind: 'import', say: { key: 'cam.fileEmpty' } });
    expect(hint({ importNote: { ...importNote, at: NOW - IMPORT_NOTICE_MS } }).kind).toBe('frame');
    // …in front of the table's sentence and the function used last
    expect(
      hint({
        importNote,
        used: { key: 'camChrome.hint.added', at: NOW },
        table: { ...table, fileName: 'teil.nc', owns: false },
      }).kind,
    ).toBe('import');
  });

  it("keeps the table's sentence until the state is gone: the function used last does not hide it", () => {
    const state: Partial<HintState> = {
      used: { key: 'camChrome.hint.added', params: { name: 'Rechteck' }, at: NOW },
      table: { ...table, fileName: 'teil.nc', owns: false },
    };
    expect(hint(state).kind).toBe('table');
    expect(hint({ ...state, table }).kind).toBe('used');
  });

  it('says the function used last for USED_MS, with its words, then fades back to the standing sentence', () => {
    const used = {
      key: 'camChrome.hint.added' as const,
      params: { name: 'Rechteck' },
      at: NOW - USED_MS + 1,
    };
    expect(hint({ used })).toEqual({
      kind: 'used',
      say: { key: 'camChrome.hint.added', params: { name: 'Rechteck' } },
    });
    expect(hint({ used: { ...used, at: NOW - USED_MS } })).toEqual({ kind: 'frame', view: false });
  });

  it('says what a drag means in a mode that changes it – the hand, tabs by hand – in front of the standing sentence only', () => {
    expect(hint({ hand: true })).toEqual({ kind: 'mode', say: { key: 'stage.view.handHint' } });
    expect(hint({ placing: true })).toEqual({
      kind: 'mode',
      say: { key: 'camChrome.hint.placing' },
    });
    // both: the hand moves the view, elsewhere than on a tab – the hand's sentence is the first
    expect(hint({ hand: true, placing: true })).toEqual({
      kind: 'mode',
      say: { key: 'stage.view.handHint' },
    });
    // a function used last is in front of a mode
    expect(hint({ hand: true, used: { key: 'camChrome.hint.added', at: NOW } }).kind).toBe('used');
  });

  describe('what stands in the way – a group that cannot be given one depth, a part that is not cut, no program', () => {
    const open = (over: Partial<HintState['attention']>): Partial<HintState> => ({
      attention: { ...quiet.attention, ...over },
    });

    it('says the way out of a group of engraving and cutting: ungroup it in the properties window', () => {
      expect(hint(open({ groupLocked: true }))).toEqual({
        kind: 'attention',
        say: { key: 'camChrome.hint.groupMixed' },
      });
    });

    it('says how many parts are not cut – in the singular for one – and where to look', () => {
      expect(hint(open({ notCut: 1 }))).toEqual({
        kind: 'attention',
        say: { key: 'camChrome.hint.notCutOne' },
      });
      expect(hint(open({ notCut: 3 }))).toEqual({
        kind: 'attention',
        say: { key: 'camChrome.hint.notCutMany', params: { n: 3 } },
      });
    });

    it('says that no program can be made where something blocks it and no part is the cause', () => {
      expect(hint(open({ blocked: 2 }))).toEqual({
        kind: 'attention',
        say: { key: 'camChrome.hint.noProgram' },
      });
    });

    it('puts the group before the parts that are not cut, and the parts before the blocks', () => {
      expect(hint(open({ groupLocked: true, notCut: 2, blocked: 1 }))).toMatchObject({
        say: { key: 'camChrome.hint.groupMixed' },
      });
      expect(hint(open({ notCut: 2, blocked: 1 }))).toMatchObject({
        say: { key: 'camChrome.hint.notCutMany', params: { n: 2 } },
      });
    });

    it('is in front of the standing sentence – with something drawn and with nothing – and behind everything fresher', () => {
      const stuck = open({ notCut: 1 });
      expect(hint({ ...stuck, drawn: false }).kind).toBe('attention');
      // behind: the measurement, a fresh file note, the table's sentence, the function used last, the hand and tabs by hand
      expect(hint({ ...stuck, measuring: { on: true, a: null, b: null } }).kind).toBe('measure');
      expect(hint({ ...stuck, importNote: { key: 'cam.fileEmpty', at: NOW } }).kind).toBe('import');
      expect(hint({ ...stuck, table: { ...table, fileName: 'teil.nc', owns: false } }).kind).toBe(
        'table',
      );
      expect(hint({ ...stuck, used: { key: 'camChrome.hint.added', at: NOW } }).kind).toBe('used');
      expect(hint({ ...stuck, hand: true }).kind).toBe('mode');
      expect(hint({ ...stuck, placing: true }).kind).toBe('mode');
      // the used function fades: back to the sentence about what is wrong
      expect(
        hint({ ...stuck, used: { key: 'camChrome.hint.added', at: NOW - USED_MS - 1 } }).kind,
      ).toBe('attention');
    });
  });
});

describe('a group is selected – exactly one group of several parts: it moves as one, and the way to one contour (eyes:F3)', () => {
  it('says how many contours the group has and the way out – its own kind, never "attention"', () => {
    expect(hint({ group: 12 })).toEqual({
      kind: 'group',
      say: { key: 'camChrome.hint.group', params: { n: 12 } },
    });
    // the smallest group is two parts
    expect(hint({ group: 2 })).toMatchObject({ kind: 'group', say: { params: { n: 2 } } });
  });

  it('says nothing for no group: nothing selected, one part, several groups – the number is 0 or 1', () => {
    expect(hint({ group: 0 }).kind).toBe('frame');
    // (one part is a group of one: the component hands 0, and 1 – were it handed – is no group either)
    expect(hint({ group: 1 }).kind).toBe('frame');
    // the standing sentence is the other: its own words, the setting's
    expect(hint({ group: 0, oneFinger: 'view' })).toEqual({ kind: 'frame', view: true });
  });

  it('is behind what stands in the way – the group of engraving and cutting, parts not cut, no program – and in front of the standing sentence', () => {
    const stuck = (over: Partial<HintState['attention']>): Partial<HintState> => ({
      group: 5,
      attention: { ...quiet.attention, ...over },
    });
    expect(hint(stuck({ groupLocked: true })).kind).toBe('attention');
    expect(hint(stuck({ notCut: 2 })).kind).toBe('attention');
    expect(hint(stuck({ blocked: 1 })).kind).toBe('attention');
    expect(hint(stuck({})).kind).toBe('group');
    expect(hint({ group: 5, drawn: true }).kind).toBe('group');
  });

  it('is behind everything fresher, as the standing sentence is: the measurement, a file note, the table, the function used, a mode', () => {
    const grouped: Partial<HintState> = { group: 3 };
    expect(hint({ ...grouped, measuring: { on: true, a: null, b: null } }).kind).toBe('measure');
    expect(hint({ ...grouped, measuring: { on: true, a: A, b: B } }).kind).toBe('measured');
    expect(hint({ ...grouped, importNote: { key: 'cam.fileEmpty', at: NOW } }).kind).toBe('import');
    expect(hint({ ...grouped, table: { ...table, fileName: 'teil.nc', owns: false } }).kind).toBe(
      'table',
    );
    expect(hint({ ...grouped, used: { key: 'camChrome.hint.added', at: NOW } }).kind).toBe('used');
    expect(hint({ ...grouped, hand: true }).kind).toBe('mode');
    expect(hint({ ...grouped, placing: true }).kind).toBe('mode');
    // the used function fades: the group's sentence is there again
    expect(
      hint({ ...grouped, used: { key: 'camChrome.hint.added', at: NOW - USED_MS - 1 } }).kind,
    ).toBe('group');
  });
});

describe('where the parts lie from the zero – the switch "Bezugspunkt der Zeichnung" (Stage 4): its own kind, behind what stands in the way, in front of the group', () => {
  // the selected parts' box 12…62 × 5…35 (hand-picked): what the component hands over while the switch is on
  const reading = { subject: 'selection' as const, x0: 12, x1: 62, y0: 5, y1: 35 };
  const on: Partial<HintState> = { origin: reading };

  it('says where the selection lies, with the numbers as the sentence takes them, and where all parts lie where nothing is selected', () => {
    expect(hint(on)).toEqual({
      kind: 'origin',
      say: {
        key: 'camChrome.hint.originSelection',
        params: { x0: '12', x1: '62', y0: '5', y1: '35' },
      },
    });
    expect(hint({ origin: { ...reading, subject: 'all' } })).toMatchObject({
      kind: 'origin',
      say: { key: 'camChrome.hint.originAll' },
    });
  });

  it('is its own kind – neither "attention" nor "group" – and says nothing while the switch is off (the default state)', () => {
    expect(hint(on).kind).not.toBe('attention');
    expect(hint(on).kind).not.toBe('group');
    expect(hint({}).kind).toBe('frame');
    expect(hint({ origin: null, group: 4 }).kind).toBe('group');
  });

  it('is skipped with nothing drawn and where every part is hidden: the line says what it always said', () => {
    expect(hint({ ...on, drawn: false })).toEqual({
      kind: 'empty',
      say: { key: 'camChrome.hint.empty' },
    });
    expect(hint({ ...on, table: { ...table, visibleParts: false } })).toEqual({
      kind: 'frame',
      view: false,
    });
  });

  it('is behind everything that stands in front of the standing sentence: the measurement, a file note, the table, the function used, a mode, what stands in the way', () => {
    expect(hint({ ...on, measuring: { on: true, a: null, b: null } }).kind).toBe('measure');
    expect(hint({ ...on, measuring: { on: true, a: A, b: B } }).kind).toBe('measured');
    expect(hint({ ...on, importNote: { key: 'cam.fileEmpty', at: NOW } }).kind).toBe('import');
    expect(hint({ ...on, table: { ...table, fileName: 'teil.nc', owns: false } }).kind).toBe(
      'table',
    );
    expect(hint({ ...on, used: { key: 'camChrome.hint.originOn', at: NOW } }).kind).toBe('used');
    expect(hint({ ...on, hand: true }).kind).toBe('mode');
    expect(hint({ ...on, placing: true }).kind).toBe('mode');
    const stuck = (over: Partial<HintState['attention']>): Partial<HintState> => ({
      ...on,
      attention: { ...quiet.attention, ...over },
    });
    expect(hint(stuck({ groupLocked: true })).kind).toBe('attention');
    expect(hint(stuck({ notCut: 1 })).kind).toBe('attention');
    expect(hint(stuck({ blocked: 2 })).kind).toBe('attention');
    // the function used fades – the readout is there then, as the standing sentence is
    expect(
      hint({ ...on, used: { key: 'camChrome.hint.originOn', at: NOW - USED_MS - 1 } }).kind,
    ).toBe('origin');
  });

  it("is in front of the group's sentence and of the standing sentence: while it is on, a selected group says where it lies, not how to ungroup it", () => {
    expect(hint({ ...on, group: 5 }).kind).toBe('origin');
    expect(hint({ ...on, group: 0, oneFinger: 'view' }).kind).toBe('origin');
    // off again: the group's sentence is back
    expect(hint({ origin: null, group: 5 }).kind).toBe('group');
  });
});

describe('when the line changes by itself', () => {
  it('is when the first message that fades is gone – none: null', () => {
    expect(nextChange(quiet)).toBeNull();
    expect(nextChange({ ...quiet, used: { key: 'camChrome.hint.added', at: NOW - 1000 } })).toBe(
      USED_MS - 1000,
    );
    expect(nextChange({ ...quiet, importNote: { key: 'cam.fileEmpty', at: NOW - 1000 } })).toBe(
      IMPORT_NOTICE_MS - 1000,
    );
    // the nearer of the two
    expect(
      nextChange({
        ...quiet,
        used: { key: 'camChrome.hint.added', at: NOW - 1000 },
        importNote: { key: 'cam.fileEmpty', at: NOW - 1000 },
      }),
    ).toBe(USED_MS - 1000);
  });

  it('has nothing left to wait for once a message is already gone', () => {
    expect(
      nextChange({ ...quiet, used: { key: 'camChrome.hint.added', at: NOW - USED_MS } }),
    ).toBeNull();
    expect(
      nextChange({
        ...quiet,
        used: { key: 'camChrome.hint.added', at: NOW - USED_MS - 5 },
        importNote: { key: 'cam.fileEmpty', at: NOW - 10 },
      }),
    ).toBe(IMPORT_NOTICE_MS - 10);
  });
});
