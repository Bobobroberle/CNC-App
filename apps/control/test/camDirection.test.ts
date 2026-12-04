import { readFileSync } from 'node:fs';
import { beforeEach, describe, expect, it } from 'vitest';
import {
  parseProject,
  PROJECT_VERSION,
  PROJECT_VERSION_MAX,
  projectToFile,
  projectVersion,
} from '../src/lib/camProject';
import { useCam } from '../src/store/cam';
import { useFlip } from '../src/store/flip';
import { useJob } from '../src/store/job';
import { useWorkshop } from '../src/store/workshop';
import '../src/store/underway';

/**
 * The direction of the cut in a project file (decision 36 of the correction of Gleichlauf/Gegenlauf).
 *
 * Until the correction the library's `climb: true` cut CONVENTIONAL with the clockwise spindle and `false` cut climb;
 * now `climb` says what it means. So that no program changes: the default `climb` is `false` – physically what every
 * default program was – and a project file of version 1 or 2 is read with every `climb` it says (the drawing's, a
 * part's, a colour's) INVERTED; a file of version 3 – and 4, the version since a pocket is entered automatically –
 * is read as it stands.
 *
 * The anchors that do not lean on the library's own words for the direction: `turn()` reads the cut loops of the
 * program TEXT and says whether they run clockwise or counter-clockwise seen from above (the shoelace sum of the
 * X/Y of the cutting moves). With `M3` – clockwise, which every program starts with – an outside cut that climbs
 * runs clockwise, an inside cut counter-clockwise; conventional is the other way round for both.
 */

const cam = () => useCam.getState();
const items = () => cam().project!.items;
const program = () => useJob.getState().lines.join('\n');
const fixture = (name: string) =>
  readFileSync(new URL(`./fixtures/${name}`, import.meta.url), 'utf8');

/** The settings the session started with – read before anything of this file has touched them */
const INITIAL = { ...useCam.getState().settings };

type Ccw = 'ccw' | 'cw' | 'mixed' | 'none';

/**
 * Which way the cut loops of a program run, seen from above: each run of G1 moves with an X or Y below the surface
 * (rapids and moves above it end a run) is closed and its signed area taken; all of them the same sign is the answer.
 */
function turn(text: string): Ccw {
  const word = /^(?:G[01]\s+)?((?:[XYZ]-?\d+(?:\.\d+)?\s*)+)(?:F\d+)?$/;
  let mode = 'G0';
  let x = 0;
  let y = 0;
  let z = 5;
  let run: [number, number][] = [];
  const areas: number[] = [];
  const end = () => {
    if (run.length > 2) {
      let sum = 0;
      for (let k = 0; k < run.length; k++) {
        const [x0, y0] = run[k]!;
        const [x1, y1] = run[(k + 1) % run.length]!;
        sum += x0 * y1 - x1 * y0;
      }
      areas.push(sum / 2);
    }
    run = [];
  };
  for (const line of text.split('\n')) {
    const g = /^G([01])\b/.exec(line);
    if (g) mode = `G${g[1]}`;
    const m = word.exec(line);
    if (!m) continue;
    let moved = false;
    for (const w of m[1]!.trim().split(/\s+/)) {
      const v = Number(w.slice(1));
      if (w[0] === 'X') {
        x = v;
        moved = true;
      } else if (w[0] === 'Y') {
        y = v;
        moved = true;
      } else z = v;
    }
    if (mode === 'G1' && z < 0) {
      if (moved) run.push([x, y]);
    } else end();
  }
  end();
  if (areas.length === 0) return 'none';
  if (areas.every((a) => a > 0)) return 'ccw';
  if (areas.every((a) => a < 0)) return 'cw';
  return 'mixed';
}

/** What a session starts with, as the app starts it (the 6 mm cutter T2), with nothing drawn and nothing on the table */
function fresh() {
  cam().close();
  cam().setPlacing(null);
  useJob.getState().unload();
  useFlip.getState().cancel();
  useWorkshop.getState().setSetup({ stock: null, fixtures: [], fixtureFrame: 'machine' });
  cam().setSettings({ ...INITIAL, toolId: 't2' });
  cam().open();
}

const RECT = { type: 'rect', w: 60, h: 40, r: 0 } as const;

interface File {
  version: number;
  settings: Record<string, unknown>;
  items: Record<string, unknown>[];
  colors?: Record<string, Record<string, unknown>>;
}
const saved = (): File => JSON.parse(cam().saveProject()!);

/**
 * The file an older app would have written for the same drawing: its `climb`s in the old words – every one inverted –
 * and no `entry: 'ramp'` (a pocket was the ramp by having no key: the reader gives such a pocket its ramp back)
 */
function oldTwin(file: File, version: 1 | 2): string {
  const twin = structuredClone(file);
  twin.version = version;
  for (const item of twin.items) if (item.entry === 'ramp') delete item.entry;
  const flip = (o: Record<string, unknown>) => {
    if (typeof o.climb === 'boolean') o.climb = !o.climb;
  };
  flip(twin.settings);
  twin.items.forEach(flip);
  Object.values(twin.colors ?? {}).forEach(flip);
  return JSON.stringify(twin);
}

/** The program a drawing file gives in a session that starts as the app does */
function programOf(text: string): string {
  fresh();
  const opened = cam().openProject(text);
  expect(opened).toMatchObject({ toolMissing: false });
  expect(opened).not.toHaveProperty('error');
  return program();
}

/** A drawing whose program says all three places a direction can be given: the drawing's, a part's, a colour's */
function threePlaces(): File {
  fresh();
  cam().setSettings({ climb: true });
  cam().addSketch(RECT);
  cam().addSketch(RECT);
  cam().addSketch(RECT);
  const [own, coloured, follows] = items().map((i) => i.id) as [number, number, number];
  // an outside cut with a direction of its own, a pocket that has its colour's, an inside cut that follows the drawing
  cam().setItem(own, { kind: 'outside', climb: false });
  cam().setItem(coloured, { kind: 'pocket' });
  // (the pocket is entered by ramp – the way every older file cut it – so that the old twin below makes the same program:
  // a pocket with no entry is entered automatically now, by a helix where one fits)
  cam().setPath(coloured, { entry: 'ramp' });
  cam().setColor('a', [coloured]);
  cam().setColorValue('a', { climb: false });
  cam().setItem(follows, { kind: 'inside' });
  const file = saved();
  expect(file.settings.climb).toBe(true);
  expect(file.items.map((i) => i.climb)).toEqual([false, undefined, undefined]);
  expect(file.colors).toEqual({ a: { climb: false } });
  return file;
}

beforeEach(fresh);

describe('the default direction is the physical one every default program had', () => {
  it('a session starts with `climb: false` – conventional, which is what `climb: true` cut until the correction', () => {
    expect(INITIAL.climb).toBe(false);
    expect(cam().settings.climb).toBe(false);
  });

  it('a default drawing cuts an outside contour counter-clockwise and an inside one clockwise (M3, seen from above)', () => {
    cam().addSketch(RECT);
    expect(program()).toContain('M3');
    expect(turn(program())).toBe('ccw');
    cam().setItem(items()[0]!.id, { kind: 'inside' });
    expect(turn(program())).toBe('cw');
  });

  it('"Gleichlauf" – `climb: true` – is the other way round: outside clockwise, inside counter-clockwise', () => {
    cam().setSettings({ climb: true });
    cam().addSketch(RECT);
    expect(turn(program())).toBe('cw');
    cam().setItem(items()[0]!.id, { kind: 'inside' });
    expect(turn(program())).toBe('ccw');
  });

  it('a drawing file of version 1 with no direction in it is cut with the session’s default: the program an old app made, byte for byte', () => {
    // the file as an old app wrote it, but for its `climb`: the key is taken out, the default says it
    const file = JSON.parse(fixture('oldSingle.lowrider.json'));
    expect(file.version).toBe(1);
    expect(file.settings.climb).toBe(true);
    delete file.settings.climb;
    fresh();
    expect(cam().settings.climb).toBe(false);
    expect(cam().openProject(JSON.stringify(file))).toEqual({ toolMissing: false });
    expect(cam().settings.climb).toBe(false);
    expect(program()).toBe(fixture('oldSingle.nc'));
  });
});

describe('a file of version 1 or 2 keeps its program: every direction in it is read the other way round', () => {
  it('the old fixtures say `climb: true` and are cut as they were – byte for byte', () => {
    expect(JSON.parse(fixture('oldSingle.lowrider.json')).settings.climb).toBe(true);
    expect(programOf(fixture('oldSingle.lowrider.json'))).toBe(fixture('oldSingle.nc'));
    expect(cam().settings.climb).toBe(false);
    expect(programOf(fixture('oldTwoSided.lowrider.json'))).toBe(fixture('oldTwoSided.nc'));
    expect(useFlip.getState().plan?.back.text).toBe(fixture('oldTwoSidedBack.nc'));
    // the drawing opened from them says "Gegenlauf" now, the word for what it was made with
    expect(cam().settings.climb).toBe(false);
  });

  it('the drawing’s own direction, at version 1 and at version 2: true was conventional, false was climb', () => {
    fresh();
    cam().addSketch(RECT);
    const base = saved();
    for (const version of [1, 2] as const) {
      for (const [old, expected, wording] of [
        [true, 'ccw', 'conventional'],
        [false, 'cw', 'climb'],
      ] as const) {
        const file = structuredClone(base);
        file.version = version;
        file.settings.climb = old;
        programOf(JSON.stringify(file));
        // (an outside cut: counter-clockwise is conventional with the clockwise spindle)
        expect(turn(program()), `version ${version}, climb ${old} was ${wording}`).toBe(expected);
        expect(cam().settings.climb).toBe(!old);
      }
    }
  });

  it('a part’s own direction is inverted, at version 1 and at version 2', () => {
    fresh();
    cam().addSketch(RECT);
    const base = saved();
    for (const version of [1, 2] as const) {
      for (const [old, expected] of [
        [true, 'ccw'],
        [false, 'cw'],
      ] as const) {
        const file = structuredClone(base);
        file.version = version;
        // (the drawing's own value is the opposite, so only the part's decides)
        file.settings.climb = !old;
        file.items[0]!.climb = old;
        programOf(JSON.stringify(file));
        expect(turn(program()), `version ${version}, part climb ${old}`).toBe(expected);
        expect(items()[0]!.climb).toBe(!old);
      }
    }
  });

  it('a colour’s direction is inverted, at version 1 and at version 2', () => {
    fresh();
    cam().addSketch(RECT);
    cam().setColor('a', [items()[0]!.id]);
    cam().setColorValue('a', { climb: true });
    const base = saved();
    expect(base.colors).toEqual({ a: { climb: true } });
    for (const version of [1, 2] as const) {
      for (const [old, expected] of [
        [true, 'ccw'],
        [false, 'cw'],
      ] as const) {
        const file = structuredClone(base);
        file.version = version;
        file.settings.climb = !old;
        file.colors = { a: { climb: old } };
        programOf(JSON.stringify(file));
        expect(turn(program()), `version ${version}, colour climb ${old}`).toBe(expected);
        expect(cam().project!.colors).toEqual({ a: { climb: !old } });
      }
    }
  });

  it('all three at once: the old twin of a drawing makes the program the drawing makes – and a file relabelled without the inversion does not', () => {
    const file = threePlaces();
    const made = programOf(JSON.stringify(file));
    expect(made).not.toBe('');
    for (const version of [1, 2] as const) {
      expect(programOf(oldTwin(file, version)), `the old twin, version ${version}`).toBe(made);
      // the same file with only its number changed would read every direction the other way round
      expect(
        programOf(JSON.stringify({ ...file, version })),
        `relabelled, version ${version}`,
      ).not.toBe(made);
    }
  });

  it('each place matters on its own: the drawing’s, a part’s and a colour’s direction – read wrongly in one, the program is another', () => {
    const file = threePlaces();
    const made = programOf(JSON.stringify(file));
    const unflipped = (place: 'settings' | 'items' | 'colors'): string => {
      const twin = JSON.parse(oldTwin(file, 1)) as File;
      const original = structuredClone(file);
      // back to the new words in one place only: that one is then read inverted although it is right
      if (place === 'settings') twin.settings.climb = original.settings.climb;
      if (place === 'items') twin.items = original.items;
      if (place === 'colors') twin.colors = original.colors;
      return JSON.stringify(twin);
    };
    for (const place of ['settings', 'items', 'colors'] as const) {
      expect(programOf(unflipped(place)), `${place} left unflipped`).not.toBe(made);
    }
  });

  it('a direction that is not in the file stays not in the file: no key is made up, the session’s value is kept', () => {
    fresh();
    cam().addSketch(RECT);
    cam().setColor('a', [items()[0]!.id]);
    cam().setColorValue('a', { depth: 3 });
    const file = saved();
    delete file.settings.climb;
    for (const version of [1, 2, 3, 4]) {
      const text = JSON.stringify({ ...file, version });
      const read = parseProject(text);
      if ('error' in read) throw new Error(read.error);
      expect(read.settings).not.toHaveProperty('climb');
      expect(read.project.items.every((i) => !('climb' in i))).toBe(true);
      expect(read.project.colors).toEqual({ a: { depth: 3 } });
      expect(read.dropped).toEqual([]);
      // the session keeps what it has – conventional or climb – whichever way the file is numbered
      for (const mine of [false, true]) {
        fresh();
        cam().setSettings({ climb: mine });
        cam().openProject(text);
        expect(cam().settings.climb).toBe(mine);
      }
    }
  });
});

/**
 * Two files that the app of commit e59e2ca – before the correction – wrote itself, with the programs it made from
 * them (`.nc`, never made again: not by this build). Nine parts: outside cuts, inside cuts, pockets – one entered by a
 * helix – a bored hole, a slot and a star; a direction of its own on two parts, a colour with one on three others, the
 * drawing's own on the rest; a finishing allowance in the first. The second is the first with every direction the
 * other way round. Where the fixtures above carry the drawing's direction only, these carry all three places.
 */
describe('a file of version 2 with a part’s and a colour’s direction – written by the app before the correction', () => {
  for (const name of ['oldDirections', 'oldDirectionsOpposite']) {
    it(`${name}: the program the old app made from it, byte for byte – and the drawing says the new words`, () => {
      const text = fixture(`${name}.lowrider.json`);
      const file = JSON.parse(text) as File;
      expect(file.version).toBe(2);
      expect(file.items.some((i) => typeof i.climb === 'boolean')).toBe(true);
      expect(typeof file.colors?.a?.climb).toBe('boolean');
      expect(programOf(text)).toBe(fixture(`${name}.nc`));
      // every direction the file says is read the other way round
      expect(cam().settings.climb).toBe(!file.settings.climb);
      expect(items().map((i) => i.climb)).toEqual(
        file.items.map((i) => (typeof i.climb === 'boolean' ? !i.climb : undefined)),
      );
      expect(cam().project!.colors).toEqual({ a: { climb: !file.colors!.a!.climb } });
      // opened and saved again it is a file of the newest version – its pockets name their ramp – and the program is the
      // old one still
      const again = cam().saveProject()!;
      const reread = JSON.parse(again) as File;
      expect(reread.version).toBe(PROJECT_VERSION);
      expect(
        reread.items.filter((i) => i.kind === 'pocket').every((i) => i.entry !== undefined),
      ).toBe(true);
      expect(programOf(again)).toBe(fixture(`${name}.nc`));
    });
  }

  it('the two programs differ – the fixtures are no empty proof, a direction on every place changes the cut', () => {
    expect(fixture('oldDirections.nc')).not.toBe(fixture('oldDirectionsOpposite.nc'));
  });
});

describe('a file of version 3 or 4 is read as it stands', () => {
  it('nothing is inverted: the drawing’s, a part’s and a colour’s direction come back as they were saved', () => {
    const file = threePlaces();
    expect(file.version).toBe(PROJECT_VERSION);
    // (version 3 is the first that says its directions in the true words, 4 the one that is written now: both are read alike)
    for (const version of [3, 4]) {
      const read = parseProject(JSON.stringify({ ...file, version }));
      if ('error' in read) throw new Error(read.error);
      expect(read.settings.climb, `version ${version}`).toBe(true);
      expect(read.project.items.map((i) => i.climb)).toEqual([false, undefined, undefined]);
      expect(read.project.colors).toEqual({ a: { climb: false } });
    }
  });

  it('is saved and opened again with the same program, and saved once more as the same file', () => {
    const file = threePlaces();
    const made = programOf(JSON.stringify(file));
    const again = saved();
    delete (again as Partial<File> & { savedAt?: string }).savedAt;
    const first = structuredClone(file) as File & { savedAt?: string };
    delete first.savedAt;
    expect(again).toEqual(first);
    expect(programOf(JSON.stringify(saved()))).toBe(made);
  });

  it('an old file opened and saved again is a file of the newest version that says the same in the new words – and its program is still the old one', () => {
    expect(programOf(fixture('oldSingle.lowrider.json'))).toBe(fixture('oldSingle.nc'));
    const text = cam().saveProject()!;
    const file = JSON.parse(text) as File;
    expect(file.version).toBe(PROJECT_VERSION);
    // the stored `true` of the fixture is conventional – `false` in the new words
    expect(file.settings.climb).toBe(false);
    expect(programOf(text)).toBe(fixture('oldSingle.nc'));
    // and a two-sided one
    expect(programOf(fixture('oldTwoSided.lowrider.json'))).toBe(fixture('oldTwoSided.nc'));
    const sided = cam().saveProject()!;
    expect(programOf(sided)).toBe(fixture('oldTwoSided.nc'));
    expect(useFlip.getState().plan?.back.text).toBe(fixture('oldTwoSidedBack.nc'));
  });
});

describe('an older file that names a direction says so, once', () => {
  const open = (text: string) => {
    fresh();
    return cam().openProject(text);
  };
  it('at version 1 and 2, wherever the direction is given: the drawing’s, a part’s or a colour’s', () => {
    const file = threePlaces();
    for (const version of [1, 2] as const) {
      expect(open(oldTwin(file, version))).toEqual({ toolMissing: false, directionRenamed: true });
      // each place alone is enough
      const only = (keep: 'settings' | 'items' | 'colors') => {
        const twin = JSON.parse(oldTwin(file, version)) as File;
        if (keep !== 'settings') delete twin.settings.climb;
        if (keep !== 'items') twin.items.forEach((i) => delete i.climb);
        if (keep !== 'colors') twin.colors = { a: {} };
        return JSON.stringify(twin);
      };
      for (const keep of ['settings', 'items', 'colors'] as const) {
        expect(open(only(keep))).toMatchObject({ directionRenamed: true });
      }
    }
  });
  it('not when the file names no direction at all – there is nothing to rename', () => {
    const file = threePlaces();
    const bare = JSON.parse(oldTwin(file, 2)) as File;
    delete bare.settings.climb;
    bare.items.forEach((i) => delete i.climb);
    bare.colors = { a: {} };
    expect(open(JSON.stringify(bare))).toEqual({ toolMissing: false });
  });
  it('not for a file of version 3 or 4 – it is read as it stands', () => {
    const file = threePlaces();
    for (const version of [3, 4]) {
      expect(open(JSON.stringify({ ...file, version }))).toEqual({ toolMissing: false });
    }
  });
  it('and a refused file says nothing of it', () => {
    const twin = JSON.parse(oldTwin(threePlaces(), 2)) as File;
    twin.items[0]!.climb = 'yes';
    expect(open(JSON.stringify(twin))).toEqual({ error: 'invalid-project' });
  });
});

describe('the version of a file', () => {
  it('is 4 for every file the app writes – with or without a cutter of a part, a colour or a direction of its own', () => {
    expect(PROJECT_VERSION).toBe(4);
    expect(PROJECT_VERSION_MAX).toBe(4);
    cam().addSketch(RECT);
    expect(saved().version).toBe(4);
    expect(projectVersion(cam().project!)).toBe(4);
    cam().setItem(items()[0]!.id, { climb: true });
    expect(saved().version).toBe(4);
    cam().setColor('b', [items()[0]!.id]);
    expect(saved().version).toBe(4);
    expect(threePlaces().version).toBe(4);
    // the writer and the helper agree
    expect(projectToFile(cam().project!, cam().settings).version).toBe(
      projectVersion(cam().project!),
    );
  });

  it('a file above the newest version is refused whole, its direction unread – an older build refuses a file of version 4 the same way', () => {
    const file = threePlaces();
    const before = program();
    for (const version of [PROJECT_VERSION_MAX + 1, 5, 99]) {
      expect(parseProject(JSON.stringify({ ...file, version }))).toEqual({
        error: 'newer-version',
      });
    }
    expect(cam().openProject(JSON.stringify({ ...file, version: 5 }))).toEqual({
      error: 'newer-version',
    });
    expect(program()).toBe(before);
    expect(parseProject(JSON.stringify({ ...file, version: 'three' }))).toEqual({
      error: 'newer-version',
    });
  });
});

describe('what the reader refuses or drops stays refused or dropped, at every version', () => {
  const drawn = (): File => {
    fresh();
    cam().addSketch(RECT);
    cam().setColor('a', [items()[0]!.id]);
    cam().setColorValue('a', { depth: 3, climb: true });
    return saved();
  };

  it('a part’s direction that is no truth value refuses the part and so the file', () => {
    for (const version of [1, 2, 3, 4]) {
      for (const bad of ['yes', 1, null, 'true']) {
        const file = drawn();
        file.version = version;
        file.items[0]!.climb = bad;
        expect(parseProject(JSON.stringify(file)), `version ${version}: ${String(bad)}`).toEqual({
          error: 'invalid-project',
        });
      }
    }
  });

  it('a colour’s direction that is no truth value is left out and said – its other values stay', () => {
    for (const version of [1, 2, 3, 4]) {
      const file = drawn();
      file.version = version;
      file.colors!.a!.climb = 'yes';
      const read = parseProject(JSON.stringify(file));
      if ('error' in read) throw new Error(read.error);
      expect(read.dropped).toEqual(['colors.a.climb']);
      expect(read.project.colors).toEqual({ a: { depth: 3 } });
    }
  });

  it('the drawing’s direction that is no truth value is not taken – it is no setting, and nothing is made of it', () => {
    for (const version of [1, 2, 3, 4]) {
      for (const bad of ['yes', 1, null]) {
        const file = drawn();
        file.version = version;
        file.settings.climb = bad;
        const read = parseProject(JSON.stringify(file));
        if ('error' in read) throw new Error(read.error);
        expect(read.settings).not.toHaveProperty('climb');
      }
    }
  });
});

describe('what stays in one session keeps its meaning', () => {
  it('a part copied, pasted and undone keeps the direction it was given – the words are the new ones throughout', () => {
    cam().addSketch(RECT);
    const id = items()[0]!.id;
    cam().setItem(id, { climb: true });
    cam().select(items()[0]!.group);
    cam().copy();
    cam().paste();
    expect(items().map((i) => i.climb)).toEqual([true, true]);
    expect(saved().items.map((i) => i.climb)).toEqual([true, true]);
    cam().undo();
    expect(items().map((i) => i.climb)).toEqual([true]);
  });

  it('opening an old file is one step of undo that brings the drawing before it back with its direction as it was', () => {
    cam().addSketch(RECT);
    cam().setSettings({ climb: true });
    cam().setItem(items()[0]!.id, { climb: false });
    const before = program();
    cam().openProject(fixture('oldSingle.lowrider.json'));
    expect(cam().settings.climb).toBe(false);
    cam().undo();
    expect(cam().settings.climb).toBe(true);
    expect(items()[0]!.climb).toBe(false);
    expect(program()).toBe(before);
  });
});
