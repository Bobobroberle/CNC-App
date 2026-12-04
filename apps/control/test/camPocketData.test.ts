import { readFileSync } from 'node:fs';
import { PROBLEM_EFFECT, circle, rectangle } from '@lowrider/cam';
import { beforeEach, describe, expect, it } from 'vitest';
import type { CamItem } from '../src/lib/camItems';
import {
  PROJECT_VERSION,
  PROJECT_VERSION_MAX,
  parseProject,
  projectToFile,
  projectVersion,
} from '../src/lib/camProject';
import { itemOperation, useCam } from '../src/store/cam';
import { useFlip } from '../src/store/flip';
import { useJob } from '../src/store/job';
import { seriesMotif } from '../src/store/series';
import { useWorkshop } from '../src/store/workshop';
import '../src/store/underway';

/**
 * How a pocket is entered and cleared in the app and in its project file (the data layer of the pocket strategy,
 * decisions (39) to (43)).
 *
 * `CamItem.entry` absent is AUTOMATIC since project version 4 – the helix where one fits, else the ramp – and a pocket
 * that was saved before it had no key and was the ramp: a file older than 4 is read with `entry: 'ramp'` on every pocket
 * that names none, so its program is the one it always made. `fixtures/oldPocketsV3.*` is the proof: a version 3 file
 * and the program the app made from it BEFORE the change, written by the app of commit ee127cc through the real store –
 * never made again (the file is what an old app wrote; the program is what it cut). `strategy` absent is rings.
 */

const cam = () => useCam.getState();
const items = () => cam().project!.items;
const program = () => useJob.getState().lines.join('\n');
const codes = () => cam().problems.map((p) => `${p.row}:${p.code}`);
const fixture = (name: string) =>
  readFileSync(new URL(`./fixtures/${name}`, import.meta.url), 'utf8');

/** The settings the session started with – read before anything of this file has touched them */
const INITIAL = { ...useCam.getState().settings };

/** What a session starts with, as the app starts it, with the flat 6 mm cutter T3, nothing drawn and nothing on the table */
function fresh(settings: Partial<typeof INITIAL> = {}) {
  cam().close();
  cam().setPlacing(null);
  useJob.getState().unload();
  useFlip.getState().cancel();
  useWorkshop.getState().setSetup({ stock: null, fixtures: [], fixtureFrame: 'machine' });
  cam().setSettings({ ...INITIAL, toolId: 't3', depth: 6, stepdown: 3, ...settings });
  cam().open();
}
beforeEach(() => fresh());

interface SavedFile {
  version: number;
  settings: Record<string, unknown>;
  items: Record<string, unknown>[];
  colors?: Record<string, Record<string, unknown>>;
}
const saved = (): SavedFile => JSON.parse(cam().saveProject()!);

/** The program a drawing file gives in a session that starts as the app does */
function programOf(text: string): string {
  fresh();
  const opened = cam().openProject(text);
  expect(opened).toEqual({ toolMissing: false });
  return program();
}

const read = (file: unknown) => parseProject(JSON.stringify(file));
const ok = (file: unknown) =>
  read(file) as Exclude<ReturnType<typeof parseProject>, { error: string }>;

/** A rectangle pocket 60 × 40 at the zero – a helix fits it with the 6 mm cutter */
function pocket(): number {
  cam().add([rectangle(0, 0, 60, 40)]);
  const id = items().at(-1)!.id;
  cam().setItem(id, { kind: 'pocket', tabs: false });
  return id;
}
const has = (item: object, key: string) => key in item;
const arcs = (text: string) => (text.match(/\bG[23] /g) ?? []).length;

describe('a file of version 3 – written by the app before a pocket was entered automatically', () => {
  const text = fixture('oldPocketsV3.lowrider.json');
  const file = JSON.parse(text) as SavedFile;
  const pockets = <T extends object>(list: readonly T[]): T[] =>
    list.filter((i) => (i as { kind?: unknown }).kind === 'pocket');

  it('is what it says it is: version 3, pockets of several kinds – three name their entry, four name none', () => {
    expect(file.version).toBe(3);
    const named = pockets(file.items).filter((i) => has(i, 'entry'));
    const keyless = pockets(file.items).filter((i) => !has(i, 'entry'));
    expect(named.map((i) => i.entry)).toEqual(['helix', 'plunge', 'helix']);
    expect(keyless).toHaveLength(4);
    // the island of one pocket is an engraving of its own: no entry on it, and no strategy anywhere
    expect(file.items.filter((i) => i.kind === 'on')).toHaveLength(1);
    expect(file.items.some((i) => has(i, 'strategy'))).toBe(false);
    // a colour with a cutter of its own is in it (the 8 mm one)
    expect(file.colors?.a).toMatchObject({ toolId: 't1' });
  });

  it('opens with a ramp on every pocket that named none – and the program the old app made, byte for byte', () => {
    expect(programOf(text)).toBe(fixture('oldPocketsV3.nc'));
    const list = items();
    const asRead = pockets(list).map((i) => i.entry);
    expect(asRead).toEqual(['ramp', 'ramp', 'ramp', 'helix', 'plunge', 'ramp', 'helix']);
    expect(pockets(list).every((i) => !has(i, 'strategy'))).toBe(true);
    // what names its entry keeps it – the width of the hole too
    expect(list.find((i) => i.entry === 'helix' && i.helixDiameter !== undefined)).toBeDefined();
    // the island (an engraving) and everything that is no pocket have none
    expect(list.filter((i) => i.kind !== 'pocket').every((i) => !has(i, 'entry'))).toBe(true);
    // a file of the old kind says nothing in the log: no `directionRenamed`, nothing else – the program did not change
    fresh();
    expect(cam().openProject(text)).toEqual({ toolMissing: false });
  });

  it('saved again it is version 4, names the ramps it was given, and gives the same program once more', () => {
    programOf(text);
    const again = cam().saveProject()!;
    const file4 = JSON.parse(again) as SavedFile;
    expect(file4.version).toBe(4);
    expect(pockets(file4.items).map((i) => i.entry)).toEqual([
      'ramp',
      'ramp',
      'ramp',
      'helix',
      'plunge',
      'ramp',
      'helix',
    ]);
    expect(file4.items.filter((i) => i.kind !== 'pocket').every((i) => !has(i, 'entry'))).toBe(
      true,
    );
    expect(programOf(again)).toBe(fixture('oldPocketsV3.nc'));
    // and the next time round it is the same file
    const twice = JSON.parse(cam().saveProject()!) as SavedFile & { savedAt?: string };
    delete twice.savedAt;
    const first = structuredClone(file4) as SavedFile & { savedAt?: string };
    delete first.savedAt;
    expect(twice).toEqual(first);
  });

  it('is no empty proof: the same file with its number changed to 4 – no ramp given – cuts the pockets another way', () => {
    // (a version 4 file reads a pocket with no key as automatic: a helix where one fits)
    const relabelled = programOf(JSON.stringify({ ...file, version: 4 }));
    expect(relabelled).not.toBe(fixture('oldPocketsV3.nc'));
    expect(arcs(relabelled)).toBeGreaterThan(arcs(fixture('oldPocketsV3.nc')));
    // the pockets are read as they stand: no key
    expect(pockets(items()).filter((i) => i.entry === undefined)).toHaveLength(4);
  });

  it('the same file at version 1 or 2 is read the same way (older files have no ramp key either)', () => {
    for (const version of [1, 2]) {
      const read2 = ok({ ...file, version });
      expect(
        pockets(read2.project.items).map((i) => i.entry),
        `version ${version}`,
      ).toEqual(['ramp', 'ramp', 'ramp', 'helix', 'plunge', 'ramp', 'helix']);
    }
  });
});

describe('the ramp a file older than version 4 is given – one block of the reader, after the item readers', () => {
  const drawn = (): SavedFile => {
    fresh();
    const a = pocket();
    cam().add([rectangle(100, 0, 140, 40)]);
    const b = items().at(-1)!.id;
    cam().setItem(b, { kind: 'pocket', tabs: false });
    cam().setPath(b, { entry: 'helix' });
    cam().add([rectangle(200, 0, 240, 40)]);
    const c = items().at(-1)!.id;
    cam().setItem(c, { kind: 'outside' });
    cam().add([rectangle(300, 0, 340, 40)]);
    const d = items().at(-1)!.id;
    cam().setItem(d, { kind: 'pocket', tabs: false });
    cam().setPath(d, { entry: 'plunge' });
    expect([a, b, c, d]).toHaveLength(4);
    return saved();
  };

  it('every pocket with no entry gets the ramp at version 1, 2 and 3 – the others keep what they have', () => {
    const file = drawn();
    expect(file.items.map((i) => i.entry)).toEqual([undefined, 'helix', undefined, 'plunge']);
    for (const version of [1, 2, 3]) {
      const got = ok({ ...file, version }).project.items.map((i) => i.entry);
      expect(got, `version ${version}`).toEqual(['ramp', 'helix', undefined, 'plunge']);
    }
  });

  it('a file of version 4 is read as it stands – no key is the automatic entry, and nothing is made up', () => {
    const file = drawn();
    const got = ok(file).project.items;
    expect(got.map((i) => i.entry)).toEqual([undefined, 'helix', undefined, 'plunge']);
    expect(has(got[0]!, 'entry')).toBe(false);
    expect(has(got[2]!, 'entry')).toBe(false);
  });

  it('is applied to what the readers took: a ramp that is named stays one, an entry on a cut that is no pocket is none', () => {
    const file = drawn();
    file.items[0]!.entry = 'ramp';
    // a hand-made file: a way in on an outside cut is read and not kept, at every version
    file.items[2]!.entry = 'helix';
    for (const version of [1, 2, 3, 4]) {
      const got = ok({ ...file, version }).project.items.map((i) => i.entry);
      expect(got, `version ${version}`).toEqual(['ramp', 'helix', undefined, 'plunge']);
    }
  });

  it('does not make a file that was refused one: a wrong entry is refused at every version', () => {
    const file = drawn();
    for (const version of [1, 2, 3, 4]) {
      for (const bad of ['auto', 'spiral', 3, null, true]) {
        const f = structuredClone(file);
        f.version = version;
        f.items[0]!.entry = bad;
        expect(read(f), `version ${version}: ${String(bad)}`).toEqual({ error: 'invalid-project' });
      }
    }
  });

  it('gives the drawing’s hole width nowhere: a helix keeps its width, a ramp none', () => {
    const file = drawn();
    file.items[1]!.helixDiameter = 9;
    const got = ok({ ...file, version: 3 }).project.items;
    expect(got[1]).toMatchObject({ entry: 'helix', helixDiameter: 9 });
    expect(has(got[0]!, 'helixDiameter')).toBe(false);
  });
});

describe('the ramp is given to every kind of pocket a version 3 file holds – none is passed over', () => {
  /**
   * A drawing the way the OLD app wrote it: its pockets are cut with the ramp and name no entry. `build` draws; every pocket
   * is then asked for the ramp (the program it had), `settle` says what to do with the drawing before that program is read
   * (the same call is made after the file is opened), and the file is saved with the key of the ramp taken out and the old
   * number. The program is read from the front – a two-sided drawing's back is read from the plan of the flow.
   */
  function old(build: () => void, settle: () => void = () => {}) {
    fresh();
    build();
    for (const i of items()) if (i.kind === 'pocket') cam().setPath(i.id, { entry: 'ramp' });
    const file = saved();
    for (const i of file.items) if (i.entry === 'ramp') delete i.entry;
    file.version = 3;
    settle();
    const back = () => useFlip.getState().plan?.back.text ?? '';
    return { file, front: program(), back: back() };
  }
  const opened = (file: SavedFile, settle: () => void) => {
    fresh();
    expect(cam().openProject(JSON.stringify(file))).toMatchObject({ toolMissing: false });
    settle();
  };
  const entries = () =>
    items()
      .filter((i) => i.kind === 'pocket')
      .map((i) => i.entry);

  it('a pocket that is hidden gets it too – and is cut with the ramp when it is shown again', () => {
    const settle = () => cam().showAll();
    const { file, front } = old(() => {
      pocket();
      cam().add([rectangle(100, 0, 140, 40)]);
      const second = items().at(-1)!.id;
      cam().setItem(second, { kind: 'pocket', tabs: false });
      cam().setHidden(second, true);
    }, settle);
    expect(file.items.filter((i) => i.hidden === true)).toHaveLength(1);
    opened(file, () => {});
    expect(entries()).toEqual(['ramp', 'ramp']);
    expect(items().filter((i) => i.hidden === true)).toHaveLength(1);
    cam().showAll();
    expect(program()).toBe(front);
  });

  it('a pocket in a raster – one group of copies – gets it, every copy', () => {
    const { file, front } = old(() => {
      pocket();
      expect(cam().array(3, 1, 10)).toBe(true);
    });
    expect(file.items.filter((i) => i.kind === 'pocket')).toHaveLength(3);
    opened(file, () => {});
    expect(entries()).toEqual(['ramp', 'ramp', 'ramp']);
    expect(new Set(items().map((i) => i.group)).size).toBe(1);
    expect(program()).toBe(front);
  });

  it('a pocket on the back of a two-sided drawing gets it, and so does the one on the front – the program of each side is the old one', () => {
    const { file, front, back } = old(() => {
      pocket();
      cam().add([circle(50, 80, 20)]);
      cam().setItem(items().at(-1)!.id, { kind: 'pocket', side: 'back', depth: 3, tabs: false });
      cam().setTwoSided({ thickness: 12 });
    });
    expect(front).not.toBe('');
    expect(back).not.toBe('');
    expect(file.items.some((i) => i.side === 'back' && i.kind === 'pocket')).toBe(true);
    opened(file, () => {});
    expect(entries()).toEqual(['ramp', 'ramp']);
    expect(program()).toBe(front);
    expect(useFlip.getState().plan!.back.text).toBe(back);
  });

  it('a pocket with a cutter of its own gets it – and the program has the cutter and the ramp', () => {
    const { file, front } = old(() => {
      pocket();
      cam().add([rectangle(100, 0, 150, 40)]);
      const own = items().at(-1)!.id;
      cam().setItem(own, { kind: 'pocket', tabs: false, toolId: 't1' });
    });
    expect(file.items.some((i) => i.toolId === 't1')).toBe(true);
    opened(file, () => {});
    expect(entries()).toEqual(['ramp', 'ramp']);
    expect(program()).toBe(front);
    // not the program of the same file read as a version 4: there the pockets are automatic and are bored in along a helix
    opened({ ...file, version: 4 }, () => {});
    expect(program()).not.toBe(front);
  });
});

describe('the version of a file', () => {
  it('is 4 for every file the app writes, and this build reads 1 to 4 – a file above is refused whole', () => {
    expect(PROJECT_VERSION).toBe(4);
    expect(PROJECT_VERSION_MAX).toBe(4);
    pocket();
    expect(saved().version).toBe(4);
    expect(projectVersion(cam().project!)).toBe(4);
    expect(projectToFile(cam().project!, cam().settings).version).toBe(4);
    const file = saved();
    for (const version of [1, 2, 3, 4])
      expect(read({ ...file, version })).not.toHaveProperty('error');
    for (const version of [5, 6, 99, 'four']) {
      expect(read({ ...file, version }), `version ${String(version)}`).toEqual({
        error: 'newer-version',
      });
    }
  });

  it('an older build – one that reads only up to 3 – refuses every file this one writes', () => {
    // the check an older build makes is `version > its newest`: a file with no pocket at all is version 4 too
    fresh();
    cam().add([rectangle(0, 0, 60, 40)]);
    expect(saved().version).toBeGreaterThan(3);
    pocket();
    expect(saved().version).toBeGreaterThan(3);
  });
});

describe('a version 4 file keeps what a pocket was given', () => {
  /** An automatic pocket, a ramp asked for, a spiral entered by helix, a spiral entered by plunge – and an outside cut */
  const drawn = () => {
    fresh();
    const auto = pocket();
    cam().add([rectangle(100, 0, 160, 40)]);
    const ramp = items().at(-1)!.id;
    cam().setItem(ramp, { kind: 'pocket', tabs: false });
    cam().setPath(ramp, { entry: 'ramp' });
    cam().add([rectangle(200, 0, 260, 40)]);
    const spiral = items().at(-1)!.id;
    cam().setItem(spiral, { kind: 'pocket', tabs: false });
    cam().setPath(spiral, { strategy: 'spiral' });
    cam().add([rectangle(300, 0, 360, 40)]);
    const both = items().at(-1)!.id;
    cam().setItem(both, { kind: 'pocket', tabs: false });
    cam().setPath(both, { entry: 'plunge' });
    cam().setPath(both, { strategy: 'spiral' });
    cam().add([rectangle(400, 0, 460, 40)]);
    const outside = items().at(-1)!.id;
    return { auto, ramp, spiral, both, outside };
  };

  it('writes no key for the automatic entry and for rings, the ramp as a key, the spiral as a key – and reads it all back', () => {
    drawn();
    const file = saved();
    expect(file.items.map((i) => i.entry)).toEqual([
      undefined,
      'ramp',
      undefined,
      'plunge',
      undefined,
    ]);
    expect(file.items.map((i) => i.strategy)).toEqual([
      undefined,
      undefined,
      'spiral',
      'spiral',
      undefined,
    ]);
    expect(has(file.items[0]!, 'entry')).toBe(false);
    expect(has(file.items[0]!, 'strategy')).toBe(false);
    expect(file.items.some((i) => i.strategy === 'rings')).toBe(false);
    // round trip: the same drawing, the same program, byte for byte, and the same file once more
    const made = program();
    expect(made).not.toBe('');
    const text = cam().saveProject()!;
    expect(programOf(text)).toBe(made);
    expect(items().map((i) => i.entry)).toEqual([
      undefined,
      'ramp',
      undefined,
      'plunge',
      undefined,
    ]);
    expect(items().map((i) => i.strategy)).toEqual([
      undefined,
      undefined,
      'spiral',
      'spiral',
      undefined,
    ]);
    const again = saved() as SavedFile & { savedAt?: string };
    const first = JSON.parse(text) as SavedFile & { savedAt?: string };
    delete again.savedAt;
    delete first.savedAt;
    expect(again).toEqual(first);
  });

  it('"rings" reads as no key – the program is the one with no strategy; anything else is refused', () => {
    drawn();
    const file = saved();
    const plain = programOf(JSON.stringify(file));
    // a hand-made file may say it: rings are the absence of the key
    const rings = structuredClone(file);
    rings.items[0]!.strategy = 'rings';
    rings.items[2]!.strategy = 'rings';
    const got = ok(rings).project.items;
    expect(has(got[0]!, 'strategy')).toBe(false);
    expect(has(got[2]!, 'strategy')).toBe(false);
    expect(got[3]!.strategy).toBe('spiral');
    expect(programOf(JSON.stringify(rings))).not.toBe(plain); // (item 2 was a spiral, now rings: another program)
    rings.items[2]!.strategy = 'spiral';
    expect(programOf(JSON.stringify(rings))).toBe(plain);
    for (const version of [1, 2, 3, 4]) {
      for (const bad of ['zigzag', 'Spiral', 'ring', 3, null, true, [], {}]) {
        const f = structuredClone(file);
        f.version = version;
        f.items[2]!.strategy = bad;
        expect(read(f), `version ${version}: ${JSON.stringify(bad)}`).toEqual({
          error: 'invalid-project',
        });
      }
    }
  });

  it('a strategy on a cut that is no pocket is read and not kept – as a peck on a pocket is', () => {
    drawn();
    const file = saved();
    for (const kind of ['outside', 'inside', 'on', 'drill', 'none']) {
      const f = structuredClone(file);
      f.items[4]!.kind = kind;
      f.items[4]!.strategy = 'spiral';
      f.items[4]!.entry = 'helix';
      const got = ok(f).project.items[4]!;
      expect(has(got, 'strategy'), kind).toBe(false);
      expect(has(got, 'entry'), kind).toBe(false);
      // …but the pockets of the same file keep theirs
      expect(ok(f).project.items[2]!.strategy).toBe('spiral');
    }
    // and a wrong value is refused whatever the cut
    const f = structuredClone(file);
    f.items[4]!.strategy = 'zigzag';
    expect(read(f)).toEqual({ error: 'invalid-project' });
  });

  it('a strategy is read the same at every version – no older app wrote one, and none is made up for a pocket that has none', () => {
    drawn();
    const file = saved();
    for (const version of [1, 2, 3, 4]) {
      const got = ok({ ...file, version }).project.items;
      expect(
        got.map((i) => i.strategy),
        `version ${version}`,
      ).toEqual([undefined, undefined, 'spiral', 'spiral', undefined]);
    }
  });
});

describe('what a choice does to a pocket in the store', () => {
  it('an explicit ramp is kept as a key; "automatic" – the word or nothing – takes it away; each choice is a step of its own', () => {
    const id = pocket();
    const was = cam().past.length;
    cam().setPath(id, { entry: 'ramp' });
    expect(items()[0]!.entry).toBe('ramp');
    cam().setPath(id, { entry: 'ramp' });
    expect(cam().past.length - was).toBe(1);
    cam().setPath(id, { entry: 'helix' });
    cam().setPath(id, { entry: 'plunge' });
    expect(items()[0]!.entry).toBe('plunge');
    expect(cam().past.length - was).toBe(3);
    cam().setPath(id, { entry: 'auto' });
    expect(has(items()[0]!, 'entry')).toBe(false);
    cam().setPath(id, { entry: 'ramp' });
    cam().setPath(id, { entry: undefined });
    expect(has(items()[0]!, 'entry')).toBe(false);
    // undo and redo follow every choice
    cam().undo();
    expect(items()[0]!.entry).toBe('ramp');
    cam().undo();
    expect(has(items()[0]!, 'entry')).toBe(false);
    cam().undo();
    expect(items()[0]!.entry).toBe('plunge');
    cam().redo();
    expect(has(items()[0]!, 'entry')).toBe(false);
    cam().redo();
    expect(items()[0]!.entry).toBe('ramp');
  });

  it('a spiral is kept as a key; "rings" – the word or nothing – takes it away; each choice is a step of its own', () => {
    const id = pocket();
    const was = cam().past.length;
    cam().setPath(id, { strategy: 'spiral' });
    expect(items()[0]!.strategy).toBe('spiral');
    cam().setPath(id, { strategy: 'spiral' });
    expect(cam().past.length - was).toBe(1);
    cam().setPath(id, { strategy: 'rings' });
    expect(has(items()[0]!, 'strategy')).toBe(false);
    cam().setPath(id, { strategy: 'spiral' });
    cam().setPath(id, { strategy: undefined });
    expect(has(items()[0]!, 'strategy')).toBe(false);
    expect(cam().past.length - was).toBe(4);
    cam().undo();
    expect(items()[0]!.strategy).toBe('spiral');
    cam().undo();
    expect(has(items()[0]!, 'strategy')).toBe(false);
    cam().undo();
    expect(items()[0]!.strategy).toBe('spiral');
    cam().redo();
    expect(has(items()[0]!, 'strategy')).toBe(false);
  });

  it('an entry and a strategy in one patch are one step, and the entry and the strategy do not disturb each other', () => {
    const id = pocket();
    const was = cam().past.length;
    cam().setPath(id, { entry: 'helix', strategy: 'spiral' });
    expect(items()[0]).toMatchObject({ entry: 'helix', strategy: 'spiral' });
    expect(cam().past.length - was).toBe(1);
    cam().setPath(id, { helixDiameter: 9 });
    cam().setPath(id, { strategy: 'rings' });
    expect(items()[0]).toMatchObject({ entry: 'helix', helixDiameter: 9 });
    // the hole's width goes with the helix – whichever way the helix goes
    cam().setPath(id, { entry: 'auto' });
    expect(has(items()[0]!, 'helixDiameter')).toBe(false);
    cam().undo();
    expect(items()[0]).toMatchObject({ entry: 'helix', helixDiameter: 9 });
  });

  it('a change of kind drops both, as it drops the entry: a pocket is automatic and rings again when it comes back', () => {
    const id = pocket();
    cam().setPath(id, { entry: 'helix', helixDiameter: 9, strategy: 'spiral' });
    cam().setItem(id, { kind: 'inside' });
    expect(has(items()[0]!, 'entry')).toBe(false);
    expect(has(items()[0]!, 'helixDiameter')).toBe(false);
    expect(has(items()[0]!, 'strategy')).toBe(false);
    cam().setItem(id, { kind: 'pocket' });
    expect(has(items()[0]!, 'entry')).toBe(false);
    expect(has(items()[0]!, 'strategy')).toBe(false);
    // another kind that takes none of it takes none – no step, no key
    cam().setItem(id, { kind: 'outside' });
    const was = cam().past.length;
    cam().setPath(id, { entry: 'helix', strategy: 'spiral' });
    expect(cam().past.length).toBe(was);
    expect(has(items()[0]!, 'entry')).toBe(false);
    expect(has(items()[0]!, 'strategy')).toBe(false);
  });
});

describe('what the library is asked', () => {
  const settings = () => cam().settings;
  const KINDS: CamItem['kind'][] = ['outside', 'inside', 'on', 'pocket', 'drill', 'none'];

  it('a pocket with no entry is asked for AUTOMATIC – and for nothing else, no strategy', () => {
    const id = pocket();
    const op = itemOperation(items().find((i) => i.id === id)!, settings());
    expect(op.entry).toBe('auto');
    expect(op.strategy).toBeUndefined();
    expect(op.helixDiameter).toBeUndefined();
  });

  it('what a pocket names it is asked for as named – an explicit ramp too, a helix with its width, a spiral', () => {
    const id = pocket();
    const op = () => itemOperation(items().find((i) => i.id === id)!, settings());
    cam().setPath(id, { entry: 'ramp' });
    expect(op().entry).toBe('ramp');
    cam().setPath(id, { entry: 'plunge' });
    expect(op().entry).toBe('plunge');
    cam().setPath(id, { entry: 'helix', helixDiameter: 8 });
    expect(op()).toMatchObject({ entry: 'helix', helixDiameter: 8 });
    cam().setPath(id, { strategy: 'spiral' });
    expect(op()).toMatchObject({ entry: 'helix', strategy: 'spiral' });
    cam().setPath(id, { entry: 'auto' });
    expect(op()).toMatchObject({ entry: 'auto', strategy: 'spiral' });
    expect(op().helixDiameter).toBeUndefined();
  });

  it('"automatic" and a strategy are never asked for any cut that is no pocket – whatever stale keys the part carries', () => {
    const id = pocket();
    for (const kind of KINDS) {
      const stale = {
        ...items().find((i) => i.id === id)!,
        kind,
        entry: 'helix',
        helixDiameter: 9,
        strategy: 'spiral',
      } as CamItem;
      const op = itemOperation(stale, settings());
      if (kind === 'pocket') {
        expect(op, kind).toMatchObject({ entry: 'helix', helixDiameter: 9, strategy: 'spiral' });
      } else {
        expect(op.entry, kind).toBeUndefined();
        expect(op.helixDiameter, kind).toBeUndefined();
        expect(op.strategy, kind).toBeUndefined();
      }
      // with no key at all: automatic for the pocket, nothing for the rest
      const bare = { ...stale } as Partial<CamItem>;
      delete bare.entry;
      delete bare.helixDiameter;
      delete bare.strategy;
      expect(itemOperation(bare as CamItem, settings()).entry, kind).toBe(
        kind === 'pocket' ? 'auto' : undefined,
      );
    }
  });
});

describe('the program of a pocket', () => {
  /** The operator's case: a circle of 35 mm, the 6 mm flat cutter, 12 mm deep in steps of 2, a ramp of 5° */
  function circle35(): number {
    fresh({ depth: 12, stepdown: 2, stepover: 0.4, rampAngle: 5 });
    cam().addSketch({ type: 'circle', d: 35 }, null, { x: 50, y: 50 });
    const id = items()[0]!.id;
    cam().setItem(id, { kind: 'pocket', tabs: false });
    return id;
  }

  it('a new pocket is entered by a helix and says nothing of it; the ramp it always had is a choice – and the other program', () => {
    const id = circle35();
    const auto = program();
    expect(arcs(auto)).toBeGreaterThan(0);
    expect(codes()).toEqual([]);
    cam().setPath(id, { entry: 'ramp' });
    const ramp = program();
    // (the ramp's programs have no arc: the helix is what the default does differently)
    expect(arcs(ramp)).toBe(0);
    expect(ramp).not.toBe(auto);
    expect(codes()).toEqual([]);
    // automatic is the very program of the helix asked for by name – the hole as wide as the explicit helix takes
    cam().setPath(id, { entry: 'helix' });
    expect(program()).toBe(auto);
    cam().setPath(id, { entry: 'auto' });
    expect(program()).toBe(auto);
  });

  it('the spiral clears without the lifts of the rings, and it says nothing where it is cut', () => {
    const id = circle35();
    const rings = program();
    cam().setPath(id, { strategy: 'spiral' });
    const spiral = program();
    expect(spiral).not.toBe(rings);
    expect(codes()).toEqual([]);
    const lifts = (text: string) => (text.match(/^G0 Z5$/gm) ?? []).length;
    expect(lifts(spiral)).toBeLessThan(lifts(rings));
    // rings again: the program the pocket had
    cam().setPath(id, { strategy: 'rings' });
    expect(program()).toBe(rings);
  });

  it('a pocket with an island cannot be spiralled: rings, and one note that says so – "cut differently", never "not cut"', () => {
    fresh();
    cam().addSketch({ type: 'rect', w: 80, h: 60, r: 0 }, null, { x: 0, y: 0 });
    cam().addSketch({ type: 'circle', d: 20 }, null, { x: 0, y: 0 });
    const [frame, island] = items().map((i) => i.id) as [number, number];
    cam().setItem(frame, { kind: 'pocket', tabs: false });
    cam().setItem(island, { kind: 'on', tabs: false });
    const rings = program();
    expect(codes()).toEqual([]);
    cam().setPath(frame, { strategy: 'spiral' });
    expect(codes()).toEqual(['0:spiral-not-possible']);
    expect(PROBLEM_EFFECT['spiral-not-possible']).toBe('cut-differently');
    // the pocket is cut with rings, as it was
    expect(program()).toBe(rings);
    cam().setPath(frame, { strategy: 'rings' });
    expect(codes()).toEqual([]);
  });

  it('a stepover above half the cutter cannot be spiralled either: rings and the same note', () => {
    const id = circle35();
    cam().setSettings({ stepover: 0.6 });
    cam().remake();
    const rings = program();
    cam().setPath(id, { strategy: 'spiral' });
    expect(codes()).toEqual(['0:spiral-not-possible']);
    expect(program()).toBe(rings);
  });
});

describe('copies carry how a pocket is entered and cleared', () => {
  const named = () => {
    const id = pocket();
    cam().setPath(id, { entry: 'helix', helixDiameter: 9, strategy: 'spiral' });
    return id;
  };
  const same = (item: CamItem | undefined) =>
    expect(item).toMatchObject({
      kind: 'pocket',
      entry: 'helix',
      helixDiameter: 9,
      strategy: 'spiral',
    });

  it('duplicate', () => {
    named();
    cam().duplicate();
    expect(items()).toHaveLength(2);
    same(items()[0]);
    same(items()[1]);
  });

  it('copy and paste', () => {
    const id = named();
    cam().select(items().find((i) => i.id === id)!.group);
    cam().copy();
    cam().paste();
    expect(items()).toHaveLength(2);
    same(items()[1]);
  });

  it('the raster', () => {
    named();
    expect(cam().array(3, 1, 10, 'gap')).toBe(true);
    expect(items()).toHaveLength(3);
    for (const item of items()) same(item);
  });

  it('automatic and rings are carried as what they are: no key on the copy', () => {
    pocket();
    cam().duplicate();
    expect(items().every((i) => !has(i, 'entry') && !has(i, 'strategy'))).toBe(true);
    expect(items().map((i) => itemOperation(i, cam().settings).entry)).toEqual(['auto', 'auto']);
  });

  it('a series is asked for the same as the drawing: the way in – automatic included – and the strategy', () => {
    const id = named();
    const [one] = seriesMotif();
    expect(one).toMatchObject({
      kind: 'pocket',
      entry: 'helix',
      helixDiameter: 9,
      strategy: 'spiral',
    });
    cam().setPath(id, { entry: 'auto' });
    expect(seriesMotif()[0]).toMatchObject({ entry: 'auto', strategy: 'spiral' });
    cam().setPath(id, { strategy: 'rings' });
    expect(seriesMotif()[0]).toMatchObject({ entry: 'auto' });
    expect(seriesMotif()[0]!.strategy).toBeUndefined();
  });
});
