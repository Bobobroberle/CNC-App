import { readdirSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { STAGE_TOOLS } from '../src/components/StageTools';
import { hasKey } from '../src/i18n';
import { de } from '../src/i18n/de';
import { en } from '../src/i18n/en';
import { findCommands, keywordsOf, placeOf, titleOf } from '../src/lib/commandSearch';
import {
  commandById,
  COMMANDS,
  NEED_FALLBACK,
  needMet,
  placeKeys,
  QUICK_COUNT,
  quickAccess,
  RECENT_COUNT,
  validRecent,
  VIEW_ACTIONS,
  placeLabelKey,
  viewLabelKey,
  withRecent,
  type Situation,
} from '../src/lib/commands';
import { provideViewControl } from '../src/lib/viewControl';
import { useCam } from '../src/store/cam';
import { keyActs, runCommand, useFind } from '../src/store/find';
import { useJob } from '../src/store/job';
import { useSeries } from '../src/store/series';
import { useMachine } from '../src/store/machine';
import { useStageTools } from '../src/store/tools';
import { AREAS, PLACES, STEPS, useUi, VIEWS } from '../src/store/ui';
import { useWorkshop } from '../src/store/workshop';

const SRC = join(__dirname, '../src');
const COMPONENTS = join(SRC, 'components');
const read = (path: string) => readFileSync(path, 'utf8');
const componentFiles = [
  ...readdirSync(COMPONENTS)
    .filter((f) => f.endsWith('.tsx'))
    .map((f) => join(COMPONENTS, f)),
  ...readdirSync(join(COMPONENTS, 'places')).map((f) => join(COMPONENTS, 'places', f)),
  // the chrome of the drawing workspace (bar, tools, strip, windows) lives in its own folder
  ...readdirSync(join(COMPONENTS, 'cam'))
    .filter((f) => f.endsWith('.tsx'))
    .map((f) => join(COMPONENTS, 'cam', f)),
  join(SRC, 'App.tsx'),
];
const sources = componentFiles.map(read).join('\n');

/** Anchors written out in the components, and the ones built from a prefix (`tool-${id}`). */
const literal = new Set(
  [...sources.matchAll(/(?:data-find|\bfind)="([a-z0-9-]+)"/g)].map((m) => m[1]!),
);
const prefixes = [...sources.matchAll(/data-find=\{`([a-z0-9-]+)\$\{/g)].map((m) => m[1]!);
const onPage = (anchor: string) =>
  literal.has(anchor) || prefixes.some((prefix) => anchor.startsWith(prefix));

const first = (query: string) => findCommands(query)[0]?.id;
const top = (query: string, n = 3) =>
  findCommands(query)
    .slice(0, n)
    .map((c) => c.id);

const SITUATION: Situation = {
  connected: true,
  homed: true,
  program: true,
  running: false,
  drawing: false,
  expert: false,
  features: { series: true, jigs: true, macros: true },
  readiness: [],
};

describe('the table of commands', () => {
  it('has unique ids, and a label on screen for each', () => {
    const ids = COMMANDS.map((c) => c.id);
    expect(new Set(ids).size).toBe(ids.length);
    for (const c of COMMANDS) {
      expect(c.id, c.id).toMatch(/^[a-z][A-Za-z0-9]*$/);
      expect(hasKey(c.title), c.id).toBe(true);
      expect(titleOf(c), c.id).not.toMatch(/^\d ·/);
      expect(placeOf(c), c.id).not.toBe('');
      for (const key of placeKeys(c)) expect(hasKey(key), `${c.id}: ${key}`).toBe(true);
    }
    expect(commandById('homing')?.title).toBe('jog.quick.home');
    expect(commandById('nope')).toBeUndefined();
  });

  it('has keywords for every command in both languages – and no keywords without a command', () => {
    const ids = COMMANDS.map((c) => c.id).sort();
    expect(Object.keys(de.find.words).sort()).toEqual(ids);
    expect(Object.keys(en.find.words).sort()).toEqual(ids);
    for (const c of COMMANDS) {
      for (const words of [de.find.words, en.find.words] as Record<string, string>[]) {
        const list = words[c.id]!.split(',').map((w) => w.trim());
        expect(list.length, c.id).toBeGreaterThanOrEqual(4);
        expect(
          list.every((w) => w !== ''),
          c.id,
        ).toBe(true);
        expect(new Set(list).size, c.id).toBe(list.length);
      }
      expect(keywordsOf(c).length, c.id).toBeGreaterThanOrEqual(8);
    }
  });

  it('only goes somewhere or changes the view – nothing else exists', () => {
    for (const c of COMMANDS) {
      expect(['go', 'view'], c.id).toContain(c.kind);
      if (c.kind === 'view') {
        expect(VIEW_ACTIONS, c.id).toContain(c.action);
        expect(c.place ?? c.tool ?? c.jog ?? c.needs, c.id).toBeUndefined();
      } else {
        expect(c.action, c.id).toBeUndefined();
        // It lives in a place, in the jog panel, on the stage or in one of the bars.
        expect(c.place !== undefined || c.jog === true || c.on !== undefined, c.id).toBe(true);
      }
    }
    expect([...VIEW_ACTIONS].sort()).toEqual(
      ['fit', 'shortcuts', 'stage3d', 'stageCamera', 'stageTable', 'wide'].sort(),
    );
  });

  it('lands on something that is on the page', () => {
    for (const c of COMMANDS) {
      if (c.kind !== 'view' || c.on === 'stage') {
        expect(c.anchor.length, c.id).toBeGreaterThan(0);
      }
      for (const anchor of c.anchor) expect(onPage(anchor), `${c.id}: ${anchor}`).toBe(true);
      if (c.place) {
        expect(PLACES, c.id).toContain(c.place);
        expect(hasKey(placeLabelKey(c.place)), c.id).toBe(true);
      }
      if (c.place && c.view) {
        expect(VIEWS[c.place as keyof typeof VIEWS], c.id).toContain(c.view);
        expect(hasKey(viewLabelKey(c.place, c.view)), c.id).toBe(true);
      }
    }
    for (const need of Object.values(NEED_FALLBACK)) expect(onPage(need.anchor)).toBe(true);
  });

  it('knows every marked place: no anchor in a component without a command', () => {
    const used = new Set([
      ...COMMANDS.flatMap((c) => c.anchor),
      ...Object.values(NEED_FALLBACK).map((need) => need.anchor),
    ]);
    for (const anchor of literal) expect(used.has(anchor), anchor).toBe(true);
    for (const prefix of prefixes) {
      expect(
        [...used].some((anchor) => anchor.startsWith(prefix)),
        prefix,
      ).toBe(true);
    }
  });

  it('covers every place, every view of a place and every tap tool of the stage', () => {
    // Start, the five steps and the side areas: each has its entry in the row of the steps
    // or in the menu, and each of its views has at least one function that lives there.
    for (const place of PLACES) {
      expect(
        COMMANDS.some((c) => c.place === place && c.on === 'nav'),
        place,
      ).toBe(true);
    }
    expect(STEPS).toEqual(['job', 'setup', 'run']);
    expect(PLACES).toContain('cam');
    expect(AREAS).toEqual(['toollist', 'service', 'settings', 'console']);
    for (const [place, views] of Object.entries(VIEWS)) {
      for (const view of views) {
        expect(
          COMMANDS.some((c) => c.place === place && c.view === view),
          `${place}/${view}`,
        ).toBe(true);
        expect(hasKey(viewLabelKey(place as never, view)), `${place}/${view}`).toBe(true);
      }
    }
    // The views are the buttons of the places' own switches.
    const places = readdirSync(join(COMPONENTS, 'places'))
      .map((f) => read(join(COMPONENTS, 'places', f)))
      .join('\n');
    const shown = [...places.matchAll(/label: 'nav\.views\.(\w+)\.(\w+)'/g)].map(
      (m) => `${m[1]}/${m[2]}`,
    );
    expect(shown.sort()).toEqual(
      Object.entries(VIEWS)
        .flatMap(([place, views]) => views.map((view) => `${place}/${view}`))
        .sort(),
    );
    expect(COMMANDS.some((c) => c.jog)).toBe(true);
    for (const tool of STAGE_TOOLS) {
      const command = COMMANDS.find((c) => c.tool === tool.id);
      expect(command?.title, tool.id).toBe(tool.label);
    }
  });

  // The convention: a new card of a place gets its place in the search.
  it('finds a marked place in every card the places show', () => {
    /** Parts and flows that are no place of their own */
    const NOT_A_PLACE = new Set([
      'SubNav',
      'Section',
      'HoldButton',
      'Notice',
      'LogView',
      // Shown only while their job is at hand; the readiness list leads there.
      'FlipCard',
      'JigCard',
      'RunBar',
      'Depth',
      // A gate around cards the operator can hide: the cards inside carry the anchors.
      'Feature',
      // The controller's answer to the last command: a line under the jog pad, no card.
      'Ack',
    ]);
    for (const file of ['places/Steps', 'places/Areas', 'JogPanel']) {
      const text = read(join(COMPONENTS, `${file}.tsx`));
      // The cards are the components beside the file (places lie one folder down).
      const beside = file.startsWith('places/') ? /from '\.\.\/(\w+)'/g : /from '\.\/(\w+)'/g;
      const cards = [...text.matchAll(beside)].map((m) => m[1]!);
      expect(cards.length, file).toBeGreaterThanOrEqual(3);
      for (const card of cards.filter((name) => !NOT_A_PLACE.has(name))) {
        expect(read(join(COMPONENTS, `${card}.tsx`)), `${file}: ${card}`).toMatch(
          /data-find=|\bfind="/,
        );
      }
    }
  });
});

describe('what the search may do', () => {
  beforeEach(() => {
    useUi.getState().go('job', 'prepare');
    useWorkshop.getState().setSettings({ expertMode: false });
  });

  it('never reaches the machine and never touches the job, whatever is chosen', () => {
    // Every function of the machine store is replaced by a spy: none may be called.
    const machine = useMachine.getState() as unknown as Record<string, unknown>;
    const spies = Object.fromEntries(
      Object.entries(machine)
        .filter(([, value]) => typeof value === 'function')
        .map(([name]) => [name, vi.fn()]),
    );
    expect(Object.keys(spies)).toEqual(
      expect.arrayContaining(['command', 'jog', 'home', 'emergencyStop', 'feedHold']),
    );
    useMachine.setState(spies as never);
    useJob.getState().load('part.nc', 'G21 G90\nG0 X10 Y10\nG1 Z-1 F300\nG1 X20\n');
    const before = { name: useJob.getState().fileName, lines: useJob.getState().lines };

    for (const expert of [false, true]) {
      useWorkshop.getState().setSettings({ expertMode: expert });
      for (const c of COMMANDS) runCommand(c.id);
    }
    runCommand('nope');

    for (const [name, spy] of Object.entries(spies)) expect(spy, name).not.toHaveBeenCalled();
    expect(useJob.getState().fileName).toBe(before.name);
    expect(useJob.getState().lines).toBe(before.lines);
    // Opening the drawing workspace adds nothing to the drawing.
    expect(useCam.getState().project?.items ?? []).toEqual([]);
    expect(useCam.getState().past).toEqual([]);
    useJob.getState().unload();
    useCam.getState().close();
  });

  it('keeps the machine out of the search by construction', () => {
    // Neither the table nor what runs it knows the machine store, the run or the client.
    for (const file of [
      'lib/commands.ts',
      'lib/commandSearch.ts',
      'lib/reveal.ts',
      'store/find.ts',
    ]) {
      const text = read(join(SRC, file));
      expect(text, file).not.toMatch(
        /store\/machine|\.\/machine|store\/run|\.\/run'|fluidnc-client/,
      );
      expect(text, file).not.toMatch(/\.click\(\)|dispatchEvent/);
    }
    // The palette reads the machine's state for the quick access; it sends nothing.
    const palette = read(join(COMPONENTS, 'Find.tsx'));
    expect(palette).not.toMatch(/useMachine\.getState\(\)/);
  });

  it('goes to the place, the view and the tool of a command', () => {
    runCommand('zero');
    expect(useUi.getState()).toMatchObject({ place: 'setup', jogOpen: false });
    expect(useUi.getState().views.setup).toBe('zero');
    runCommand('toolLibrary');
    expect(useUi.getState().place).toBe('toollist');
    runCommand('toolClamp');
    expect(useStageTools.getState().active).toBe('clamp');
    expect(useJob.getState()).toMatchObject({ view: 'table', projection: 'top' });
    // A tool of the stage needs the picture: from a list area the way leads to ③ Einrichten …
    expect(useUi.getState().place).toBe('setup');
    // … and from a place that has the picture, the place stays.
    useUi.getState().go('run', 'check');
    runCommand('toolGoto');
    expect(useStageTools.getState().active).toBe('goto');
    expect(useUi.getState().place).toBe('run');
    useUi.getState().go('service', 'calibrate');
    runCommand('toolClamp');
    expect(useUi.getState().place).toBe('service');
    runCommand('stageCamera');
    expect(useJob.getState().view).toBe('camera');
    runCommand('stage3d');
    expect(useJob.getState().view).toBe('3d');
    runCommand('stageTable');
    expect(useJob.getState().view).toBe('table');
    useUi.getState().setFollow(true);
    const fits = useJob.getState().fitRequest;
    runCommand('fit');
    expect(useJob.getState().fitRequest).toBe(fits + 1);
    expect(useUi.getState().follow).toBe(false);
    runCommand('wide');
    expect(useUi.getState().panelHidden).toBe(true);
    runCommand('placeJob');
    expect(useUi.getState()).toMatchObject({ place: 'job', panelHidden: false });
    useStageTools.getState().select('goto');
  });

  it('opens the jog panel over the place for what lives there, and closes it on the way on', () => {
    runCommand('placeRun');
    runCommand('homing');
    // The jog panel is no place: the area behind it stays.
    expect(useUi.getState()).toMatchObject({ place: 'run', jogOpen: true });
    runCommand('jog');
    expect(useUi.getState()).toMatchObject({ place: 'run', jogOpen: true });
    runCommand('placeStart');
    expect(useUi.getState()).toMatchObject({ place: 'start', jogOpen: false });
  });

  it('has no "next step": the tabs are the way between the areas', () => {
    expect(commandById('nextStep')).toBeUndefined();
    expect((VIEW_ACTIONS as readonly string[]).includes('nextStep')).toBe(false);
  });

  it('opens the drawing workspace for what lives there, and leaves it for the program', () => {
    runCommand('shapeRect');
    expect(useUi.getState().place).toBe('cam');
    expect(useCam.getState().project).not.toBeNull();
    // The Job is the Job: going there leaves the workspace; the drawing itself stays.
    runCommand('placeJob');
    expect(useUi.getState().place).toBe('job');
    expect(useCam.getState().project).not.toBeNull();
    runCommand('jigs');
    expect(useUi.getState().place).toBe('job');
    expect(useUi.getState().views.job).toBe('extras');
    useCam.getState().close();
  });

  it('goes to the buttons over the table and presses none of them: the hand keeps its state, the view is not zoomed', () => {
    const view = { zoomBy: vi.fn(), fit: vi.fn() };
    const take = provideViewControl(view);
    try {
      for (const from of ['start', 'setup', 'settings'] as const) {
        for (const hand of [false, true]) {
          useUi.setState({ place: from, jogOpen: false });
          useCam.getState().setHand(hand);
          for (const id of ['camHand', 'camZoom']) {
            runCommand(id);
            expect(useUi.getState().place, `${from} ${id}`).toBe('cam');
            // a switch is shown, never switched; a button is shown, never pressed
            expect(useCam.getState().hand, `${from} ${id}`).toBe(hand);
            useUi.setState({ place: from });
          }
        }
      }
      expect(view.zoomBy).not.toHaveBeenCalled();
      expect(view.fit).not.toHaveBeenCalled();
    } finally {
      take();
      useCam.getState().setHand(false);
      useCam.getState().close();
    }
  });

  it('takes tools, the stage views and the jog panel out of the drawing workspace to Einrichten', () => {
    for (const id of ['toolGoto', 'toolClamp', 'jog', 'homing']) {
      runCommand('shapeRect');
      expect(useUi.getState().place, id).toBe('cam');
      runCommand(id);
      expect(useUi.getState().place, id).toBe('setup');
      expect(useUi.getState().jogOpen, id).toBe(id === 'jog' || id === 'homing');
    }
    useCam.getState().close();
  });

  it('leaves nothing silent in the drawing workspace: every entry leaves it or is its own', () => {
    // What the drawing workspace itself shows: its own entries, the row of the tabs and the status
    // bar, and the two things of the picture that stay (Einpassen, the key sheet). "Großbild" does not: the drawing
    // workspace has no panel beside the picture to put away – only the series flow has – so its entry leads to Einrichten.
    const stays = (c: (typeof COMMANDS)[number]) =>
      c.place === 'cam' ||
      c.on === 'nav' ||
      c.on === 'top' ||
      (c.kind === 'view' && ['fit', 'shortcuts'].includes(c.action ?? ''));
    const silent: string[] = [];
    for (const c of COMMANDS) {
      useUi.setState({ place: 'start', jogOpen: false, panelHidden: false });
      useJob.getState().setView('table');
      runCommand('shapeRect');
      useFind.getState().close();
      expect(useUi.getState().place).toBe('cam');
      runCommand(c.id);
      if (useUi.getState().place === 'cam' && !stays(c)) silent.push(c.id);
      useFind.getState().close();
    }
    useUi.setState({ panelHidden: false });
    useCam.getState().close();
    expect(silent).toEqual([]);
  });

  it('takes "Großbild" out of the drawing workspace to where the button is – and keeps it in the series flow, which has a panel', () => {
    // no panel beside the picture: setting the flag would change nothing now and hide the panel of the next place
    runCommand('shapeRect');
    expect(useUi.getState().place).toBe('cam');
    runCommand('wide');
    expect(useUi.getState().place).toBe('setup');
    expect(useUi.getState().panelHidden).toBe(true);
    useUi.setState({ panelHidden: false });
    // the series flow brings a panel and the button with it: there it is the button's own toggle, in place
    useSeries.setState({ open: true });
    try {
      useUi.setState({ place: 'cam' });
      runCommand('wide');
      expect(useUi.getState().place).toBe('cam');
      expect(useUi.getState().panelHidden).toBe(true);
      runCommand('wide');
      expect(useUi.getState().panelHidden).toBe(false);
    } finally {
      useSeries.setState({ open: false });
      useUi.setState({ panelHidden: false });
      useCam.getState().close();
    }
  });

  it('takes the stage views from the drawing workspace to a place that has them', () => {
    for (const [id, view] of [
      ['stageCamera', 'camera'],
      ['stage3d', '3d'],
      ['stageTable', 'table'],
    ] as const) {
      runCommand('shapeRect');
      runCommand(id);
      expect(useUi.getState().place, id).toBe('setup');
      // shown once on arrival – not remembered as the operator's own choice for Einrichten
      expect(useUi.getState().arrival, id).toEqual({ place: 'setup', view });
      expect(useUi.getState().stageViews.setup, id).toBeUndefined();
      expect(useJob.getState().view, id).toBe(view);
      useUi.setState({ arrival: null });
    }
    useCam.getState().close();
  });

  it('looks for what lives on the table only on the table, once, on arrival', () => {
    for (const from of ['start', 'settings'] as const) {
      useUi.setState({ place: from, arrival: null });
      runCommand('follow');
      expect(useUi.getState().place, from).toBe('setup');
      expect(useUi.getState().arrival, from).toEqual({ place: 'setup', view: 'table' });
    }
    // where the stage is and the entry works, nothing is set for later
    useUi.setState({ place: 'setup', arrival: null });
    runCommand('follow');
    expect(useUi.getState().arrival).toBeNull();
    useUi.setState({ arrival: null });
  });

  it('lets the keys of the stage views rest where the stage has no tools', () => {
    for (const id of ['stageTable', 'stageCamera', 'stage3d']) {
      expect(keyActs(id, 'cam'), id).toBe(false);
      for (const place of PLACES.filter((p) => p !== 'cam')) expect(keyActs(id, place)).toBe(true);
    }
    // the others keep working everywhere
    for (const id of ['fit', 'wide']) expect(keyActs(id, 'cam'), id).toBe(true);
  });

  it('lands where a place comes from while it is not there yet', () => {
    // No program: step ④ has nothing to check – the program card of step ① is the way.
    runCommand('placeStart');
    runCommand('simulation');
    expect(useUi.getState().place).toBe('job');
    useJob.getState().load('part.nc', 'G0 X1\n');
    runCommand('simulation');
    expect(useUi.getState()).toMatchObject({ place: 'run' });
    expect(useUi.getState().views.run).toBe('check');
    useJob.getState().unload();
    // Expert tools: the switch for them, until it is on.
    runCommand('firmware');
    expect(useUi.getState()).toMatchObject({ place: 'settings' });
    expect(useUi.getState().views.settings).toBe('machine');
    runCommand('console');
    expect(useUi.getState().place).toBe('settings');
    useWorkshop.getState().setSettings({ expertMode: true });
    runCommand('firmware');
    expect(useUi.getState().views.settings).toBe('expert');
    runCommand('console');
    expect(useUi.getState().place).toBe('console');
    expect(needMet(undefined, SITUATION)).toBe(true);
    const features = SITUATION.features;
    expect(needMet('program', { program: false, expert: true, features })).toBe(false);
    expect(needMet('expert', { program: false, expert: true, features })).toBe(true);
  });

  it('remembers what was used last, newest first, and closes itself', () => {
    useFind.setState({ recent: [], open: 'search' });
    runCommand('homing');
    runCommand('sd');
    runCommand('homing');
    expect(useFind.getState().recent).toEqual(['homing', 'sd']);
    expect(useFind.getState().open).toBeNull();
    runCommand('shortcuts');
    expect(useFind.getState().open).toBe('keys');
    useFind.getState().close();
    expect(withRecent(['a', 'b', 'c', 'd', 'e'], 'f')).toEqual(['f', 'a', 'b', 'c', 'd']);
    expect(withRecent(['a', 'b'], 'b')).toEqual(['b', 'a']);
    expect(validRecent(['homing', 'gone', 7, 'sd'])).toEqual(['homing', 'sd']);
    expect(validRecent('homing')).toBeNull();
    expect(validRecent(COMMANDS.map((c) => c.id))).toHaveLength(RECENT_COUNT);
  });
});

describe('quick access', () => {
  it('starts with the connection while there is none', () => {
    const ids = quickAccess({ ...SITUATION, connected: false, homed: false, program: false });
    expect(ids[0]).toBe('connection');
    expect(ids).toContain('open');
    expect(ids).toContain('draw');
    expect(ids).not.toContain('readiness');
  });

  it('asks for homing first on a machine that is not homed', () => {
    expect(quickAccess({ ...SITUATION, homed: false })[0]).toBe('homing');
    // Not while a job runs.
    expect(quickAccess({ ...SITUATION, homed: false, running: true })[0]).not.toBe('homing');
  });

  it('leads to the next open point of the readiness list', () => {
    const open = (id: string, level: 'block' | 'warn' | 'ok', key = id) =>
      quickAccess({ ...SITUATION, readiness: [{ id: id as never, level, key }] })[0];
    expect(open('zero', 'warn')).toBe('toolZero');
    expect(open('clamp', 'block')).toBe('toolClamp');
    expect(open('travel', 'block')).toBe('workspace');
    expect(open('travel', 'block', 'outsideLong')).toBe('sections');
    expect(open('errors', 'block')).toBe('diagnostics');
    expect(open('profile', 'warn')).toBe('profile');
    expect(open('busy', 'block')).toBe('readiness');
    expect(open('zero', 'ok')).toBe('readiness');
    // What keeps the start locked comes before what is only worth a look.
    expect(
      quickAccess({
        ...SITUATION,
        readiness: [
          { id: 'zero', level: 'warn', key: 'zero' },
          { id: 'errors', level: 'block', key: 'errors' },
        ],
      })[0],
    ).toBe('diagnostics');
  });

  it('shows a handful, without doubles, only what is there', () => {
    for (const s of [
      SITUATION,
      { ...SITUATION, program: false },
      { ...SITUATION, drawing: true },
      { ...SITUATION, connected: false, homed: false },
    ]) {
      const ids = quickAccess(s);
      expect(ids.length).toBeGreaterThanOrEqual(5);
      expect(ids.length).toBeLessThanOrEqual(QUICK_COUNT);
      expect(new Set(ids).size).toBe(ids.length);
      for (const id of ids) expect(needMet(commandById(id)!.needs, s), id).toBe(true);
    }
    expect(quickAccess({ ...SITUATION, drawing: true })).toContain('camHow');
    expect(quickAccess({ ...SITUATION, program: false })).not.toContain('readiness');
  });
});

describe('finding a function with another word', () => {
  it('takes the wrong word for the right thing', () => {
    expect(first('zwinge')).toBe('toolClamp');
    expect(first('homing')).toBe('homing');
    expect(first('skizze')).toBe('draw');
    expect(first('zu lang')).toBe('sections');
    expect(first('notaus')).toBe('estop');
    expect(first('fotokarte')).toBe('photomap');
    expect(first('flip')).toBe('bothSides');
    expect(first('wenden')).toBe('bothSides');
    expect(first('jig')).toBe('jigs');
    expect(first('$H')).toBe('homing');
    expect(first('tiling')).toBe('sections');
    expect(first('haltestege')).toBe('tabs');
    // (a pocket is a kind of cut: the select of the bar that picks it is the first place, the card of the list the second)
    expect(first('tasche')).toBe('camKind');
    expect(top('tasche', 2)).toEqual(['camKind', 'camHow']);
    expect(first('sprache')).toBe('language');
    expect(first('tastatur')).toBe('shortcuts');
    expect(top('dxf')).toEqual(['draw', 'importFile']);
    expect(top('g54')).toContain('wcs');
    expect(top('fräser')).toContain('toolLibrary');
  });

  it('finds several parts and the frame by the words of the two switches that are gone, and the device setting for one finger', () => {
    // "Mehrfach" and "Rahmen" were switches with an entry each: now there is one entry for the sentence that says how, and
    // every word of both finds it – first
    for (const word of [
      'mehrfachauswahl',
      'rahmen aufziehen',
      'rahmen',
      'auswahl rahmen',
      'mehrere markieren',
      'umschalt tipp',
      'marquee',
      'rubber band',
      'multi-select',
      'select several',
      'shift klick',
    ]) {
      expect(first(word), word).toBe('camFrame');
    }
    expect(commandById('camMulti')).toBeUndefined();
    expect(commandById('camMarquee')).toBeUndefined();
    // the setting has its own words (and its own place: Einstellungen → Maschine)
    for (const word of [
      'ein finger',
      'finger',
      'ansicht schieben',
      'one finger',
      'move the view',
    ]) {
      expect(first(word), word).toBe('oneFinger');
    }
    expect(top('rahmen ziehen', 2)).toEqual(['camFrame', 'oneFinger']);
    expect(placeOf(commandById('oneFinger')!)).toBe('Einstellungen · Maschine');
    expect(placeOf(commandById('camFrame')!)).toBe('Zeichnen/CAM');
    expect(titleOf(commandById('camFrame')!)).toBe('Mehrere Teile wählen / Rahmen');
  });

  it('leads the setting to its card in Einstellungen → Maschine and the frame to its sentence, with chains that end in the card that always is', () => {
    const setting = commandById('oneFinger')!;
    expect([setting.kind, setting.place, setting.view, setting.anchor]).toEqual([
      'go',
      'settings',
      'machine',
      ['one-finger'],
    ]);
    expect(commandById('camFrame')!.anchor).toEqual(['cam-frame', 'cam-draw']);
    // no chain leads to a chip that is gone, and every chain of the card of the selection ends in `cam-draw`
    for (const c of COMMANDS) {
      expect(c.anchor, c.id).not.toContain('cam-multi');
      expect(c.anchor, c.id).not.toContain('cam-marquee');
      if (c.anchor.includes('cam-frame')) expect(c.anchor.at(-1), c.id).toBe('cam-draw');
    }
    expect(literal.has('cam-multi')).toBe(false);
    expect(literal.has('cam-marquee')).toBe(false);
    expect(literal.has('cam-frame')).toBe(true);
    expect(literal.has('one-finger')).toBe(true);
  });

  it('finds the buttons over the table – Hand, and Vergrößern/Verkleinern – by their names and the words for them, and leaves the words of the one-finger setting to the setting', () => {
    const hand = commandById('camHand')!;
    const zoom = commandById('camZoom')!;
    // the label each has on screen is the name of its button – the keys of the cluster, no second wording
    expect([hand.title, zoom.title]).toEqual(['stage.view.hand', 'stage.view.zoomIn']);
    expect([titleOf(hand), titleOf(zoom)]).toEqual(['Hand', 'Vergrößern']);
    expect([placeOf(hand), placeOf(zoom)]).toEqual(['Zeichnen/CAM', 'Zeichnen/CAM']);
    for (const word of [
      'hand',
      'Hand',
      'handwerkzeug',
      'hand tool',
      'pan tool',
      'greifen',
      'grab',
      'schwenken',
      'bild verschieben',
      'tisch verschieben',
    ]) {
      expect(first(word), word).toBe('camHand');
    }
    // (both buttons are found by the name of the other as far as it is the same thing: Verkleinern lies next to
    // Vergrößern, and the row says Vergrößern)
    for (const word of [
      'vergrößern',
      'vergroessern',
      'verkleinern',
      'zoomen',
      'zoom in',
      'zoom out',
      'zoom plus',
      'zoom minus',
      'heranzoomen',
      'lupe',
      'minus',
      'plus',
      'magnify',
      'enlarge',
      'shrink',
    ]) {
      expect(first(word), word).toBe('camZoom');
    }
    // "zoom" alone is Einpassen's word too ("zoom zurück", "zoom reset"): it stays first, because from Einrichten it
    // acts where the operator is, and the zoom buttons lead into the drawing workspace
    expect(top('zoom', 2)).toEqual(['fit', 'camZoom']);
    expect(first('zoom reset')).toBe('fit');
    expect(first('zoom zurück')).toBe('fit');
    // "pan" is the word of both the hand and the setting for one finger
    expect(findCommands('pan tool').map((c) => c.id)).not.toContain('oneFinger');
    expect(findCommands('pan').map((c) => c.id)).toEqual(
      expect.arrayContaining(['camHand', 'oneFinger']),
    );
    // the words the one-finger setting is pinned on (above) still find it first: the hand has none of them
    for (const word of [
      'ein finger',
      'finger',
      'ansicht schieben',
      'one finger',
      'move the view',
    ]) {
      expect(first(word), word).toBe('oneFinger');
    }
  });

  it('leads Hand and Vergrößern to their own buttons over the table: one anchor each, on the button, none on Verkleinern or the group', () => {
    for (const [id, anchor] of [
      ['camHand', 'view-hand'],
      ['camZoom', 'view-zoom-in'],
    ] as const) {
      const c = commandById(id)!;
      // in the drawing workspace (the cluster is there whenever it is open, also with nothing drawn): the chain is
      // the button's own anchor, the way in is `openCam()`
      expect([c.kind, c.place, c.view, c.on, c.tool, c.jog, c.needs, c.anchor], id).toEqual([
        'go',
        'cam',
        undefined,
        undefined,
        undefined,
        undefined,
        undefined,
        [anchor],
      ]);
      expect(literal.has(anchor), anchor).toBe(true);
    }
    // Verkleinern has no anchor of its own – the search shows Vergrößern, and a marked place without a command is a failure
    expect(literal.has('view-zoom-out')).toBe(false);
    // the cluster's file marks exactly three buttons: Hand, Vergrößern and Einpassen (the entry `fit`)
    const cluster = read(join(COMPONENTS, 'ViewCluster.tsx'));
    expect([...cluster.matchAll(/data-find="([a-z0-9-]+)"/g)].map((m) => m[1])).toEqual([
      'view-hand',
      'view-zoom-in',
      'fit',
    ]);
    expect(commandById('fit')!.anchor).toEqual(['fit']);
  });

  it('finds the depth of a cut by the operator’s own word "Bearbeitungstiefe", in both languages, on the entries that lead to a depth field', () => {
    // the field of a part and the drawing's own value first, then the cards they sit in
    const leading = ['camDepth', 'camDefaultDepth', 'camHow', 'camColors'];
    for (const id of leading) {
      for (const words of [de.find.words, en.find.words] as Record<string, string>[]) {
        expect(
          words[id]!.split(',').map((w) => w.trim()),
          id,
        ).toContain('bearbeitungstiefe');
      }
    }
    expect(top('bearbeitungstiefe', 4)).toEqual(leading);
    expect(first('Bearbeitungstiefe')).toBe('camDepth');
    expect(first('frästiefe')).toBe('camDepth');
    expect(first('gravurtiefe')).toBe('camDepth');
    expect(first('standard-gravurtiefe')).toBe('camDefaultDepth');
    // …and lands where the field is: the bar of the selection (while a part is selected), else the drawing's own depth in
    // the drawing tab of the properties window, else the window itself
    expect(commandById('camDepth')!.anchor).toEqual([
      'cam-depth',
      'cam-default-depth',
      'cam-props',
    ]);
    // the kind of cut is the select beside it
    expect(commandById('camKind')!.anchor).toEqual(['cam-kind', 'cam-how']);
    expect(titleOf(commandById('camKind')!)).toBe('Bearbeitung (Art des Schnitts)');
    expect(first('art des schnitts')).toBe('camKind');
    expect(commandById('camDefaultDepth')!.anchor).toEqual(['cam-default-depth']);
    expect(titleOf(commandById('camDepth')!)).toBe('Frästiefe');
    expect(titleOf(commandById('camDefaultDepth')!)).toBe('Standard-Frästiefe (mm)');
  });

  it("finds the pocket's way in and its way of clearing by the words an operator uses – and leaves the pinned results where they were", () => {
    // "Eintauchen" – with the new first choice "Automatisch" – and "Ausräumen" (rings or spiral) are two choices of one fold
    expect(commandById('camEntry')!.anchor).toEqual(['cam-path-entry', 'cam-frame', 'cam-draw']);
    expect(commandById('camStrategy')!.anchor).toEqual([
      'cam-path-strategy',
      'cam-path-entry',
      'cam-frame',
      'cam-draw',
    ]);
    expect(titleOf(commandById('camStrategy')!)).toBe('Ausräumen');
    expect(first('ausräumen')).toBe('camStrategy');
    expect(first('taschenstrategie')).toBe('camStrategy');
    expect(first('pocket strategy')).toBe('camStrategy');
    expect(first('ohne abheben')).toBe('camStrategy');
    expect(first('automatisch eintauchen')).toBe('camEntry');
    expect(first('eintauchen')).toBe('camEntry');
    // the angle words go to the drawing's own "Rampe" field first (that is where the angle of the drawing's cutter is typed)
    // and to the way in second – the tool list is third, where the angle of another cutter is typed
    for (const query of [
      'eintauchwinkel',
      'rampenwinkel',
      'helixwinkel',
      'ramp angle',
      'entry angle',
    ]) {
      expect(top(query, 2), query).toEqual(['camAdvanced', 'camEntry']);
    }
    expect(top('plunge angle', 2)).toEqual(['camAdvanced', 'camEntry']);
    // pinned before and still: the shape "Spirale" is the first hit for the word – the strategy comes after the way in
    expect(first('spirale')).toBe('shapeSpiral');
    expect(first('spiral')).toBe('shapeSpiral');
    expect(top('spirale', 4)).toContain('camStrategy');
    expect(first('tasche')).toBe('camKind');
    for (const words of [de.find.words, en.find.words] as Record<string, string>[]) {
      for (const id of ['camStrategy', 'camEntry', 'camAdvanced'])
        expect(words[id], id).toBeTruthy();
    }
  });

  it('finds the windows of the drawing workspace, the hand-over, the flyout of the shapes and the labels switch by their names', () => {
    // each window by its name – the strip's "Teile" and "Probleme", the top bar's "…" for the properties – and by the words
    // an operator would use for it, in both languages; the entries lead to the window itself (opened for the search)
    for (const [id, anchor, title] of [
      ['camHow', 'cam-how', 'Teile'],
      ['camProps', 'cam-props', 'Eigenschaften'],
      ['camProblems', 'cam-done', 'Probleme'],
    ] as const) {
      const c = commandById(id)!;
      expect([c.kind, c.place, c.anchor], id).toEqual(['go', 'cam', [anchor]]);
      expect(titleOf(c), id).toBe(title);
      expect(first(title.toLowerCase()), id).toBe(id);
    }
    expect(first('teileliste')).toBe('camHow');
    expect(first('parts list')).toBe('camHow');
    expect(first('parameter')).toBe('camProps');
    expect(first('properties')).toBe('camProps');
    // (the word is the message centre's as well: it comes first there, the problems window right after it)
    expect(top('warnungen', 3)).toContain('camProblems');
    expect(first('hinweise zur fertigung')).toBe('camProblems');
    // "G-Code erzeugen" is the button at the right end of the strip – not the window of the problems (`cam-done`)
    expect(commandById('camDone')!.anchor).toEqual(['cam-hand-over']);
    expect(titleOf(commandById('camDone')!)).toBe('G-Code erzeugen');
    expect(first('gcode erzeugen')).toBe('camDone');
    // the flyout of the further shapes is reached by its button; the shapes in it keep their entries
    expect(commandById('camMoreShapes')!.anchor).toEqual(['cam-more']);
    expect(titleOf(commandById('camMoreShapes')!)).toBe('Weitere Formen');
    expect(first('weitere formen')).toBe('camMoreShapes');
    for (const id of ['shapeEllipse', 'shapeStar', 'shapeGear', 'shapeSpiral']) {
      expect(commandById(id)!.anchor[0], id).toMatch(/^shape-/);
    }
    expect(first('zahnrad')).toBe('shapeGear');
    // the switch for the words beside the symbols: a setting of this device in Einstellungen → Maschine, on its own card
    const labels = commandById('camLabels')!;
    expect([labels.kind, labels.place, labels.view, labels.anchor]).toEqual([
      'go',
      'settings',
      'machine',
      ['cam-labels'],
    ]);
    expect(titleOf(labels)).toBe('Beschriftungen zeigen');
    expect(first('beschriftungen zeigen')).toBe('camLabels');
    expect(first('show labels')).toBe('camLabels');
    expect(literal.has('cam-labels')).toBe(true);
    // no card borrows the anchor of its neighbour any more
    expect(read(join(COMPONENTS, 'CamLabelsCard.tsx'))).not.toMatch(/data-find="appearance"/);
  });

  it('ends the chains of what lives in the properties window in the window itself, never in the list of the parts', () => {
    for (const id of [
      'camDepth',
      'tabs',
      'tabsPlace',
      'tabsSpread',
      'tabsAvoid',
      'camPartTool',
      'camColors',
      'camRoute',
    ]) {
      expect(commandById(id)!.anchor.at(-1), id).toBe('cam-props');
      expect(commandById(id)!.anchor, id).not.toContain('cam-how');
    }
    // the kind of a part is picked in the bar; with none selected the list of the parts is where one is picked
    expect(commandById('camKind')!.anchor).toEqual(['cam-kind', 'cam-how']);
    // the eye and "Alle einblenden" live in the rows of the parts window, which exist only while it is open: the chain
    // ends in the window, which the search then opens
    expect(commandById('camHide')!.anchor).toEqual(['cam-hide', 'cam-how']);
    expect(commandById('camShowAll')!.anchor).toEqual(['cam-show-all', 'cam-hide', 'cam-how']);
    // the three windows and the tool column carry the anchors the chains end in
    const text = (file: string) => read(join(COMPONENTS, 'cam', file));
    expect(text('PropsWindow.tsx')).toMatch(/find="cam-props"/);
    expect(text('PartsDrawer.tsx')).toMatch(/find="cam-how"/);
    expect(text('ProblemsWindow.tsx')).toMatch(/find="cam-done"/);
    expect(text('CamTools.tsx')).toMatch(/data-find="cam-draw"|find="cam-draw"/);
    expect(text('CamStrip.tsx')).toMatch(/data-find="cam-hand-over"/);
  });

  it('finds "Bezugspunkt der Zeichnung" by its name and its own words – and leaves the zero, "g54" and the old keyword to what they were (Stage 4)', () => {
    const origin = commandById('camOrigin')!;
    // the label on screen is the tool's name – the key of the menu's row, no second wording – and it lives in the drawing workspace
    expect([origin.kind, origin.place, origin.title]).toEqual([
      'go',
      'cam',
      'camChrome.tools.origin',
    ]);
    expect(titleOf(origin)).toBe('Bezugspunkt der Zeichnung');
    expect(placeOf(origin)).toBe('Zeichnen/CAM');
    // the row lies in the closed menu of the strip, which the search opens: its own anchor, then the two cards that always are
    expect(origin.anchor).toEqual(['cam-origin', 'cam-frame', 'cam-draw']);
    expect(literal.has('cam-origin')).toBe(true);
    expect(read(join(COMPONENTS, 'cam', 'CamStripAids.tsx'))).toMatch(/data-find="cam-origin"/);
    // the name and the words that mean the tool find it first
    for (const word of [
      'bezugspunkt',
      'bezugspunkt der zeichnung',
      'bezugspunkt zeichnung',
      'wo liegen die teile',
      'lage der teile',
      'drawing reference point',
      'where are the parts',
    ]) {
      expect(first(word), word).toBe('camOrigin');
    }
    // its words carry neither "g54" nor the zero's own words – those are `toolZero`'s, `setupZero`'s and `wcs`'s – and the
    // title is not the zero's word either: the pinned searches for the zero keep their first hit
    for (const list of [de.find.words.camOrigin, en.find.words.camOrigin]) {
      expect(list).not.toMatch(/g54|nullpunkt|\bzero\b|werkstück|\bnull\b/i);
    }
    expect(titleOf(origin)).not.toMatch(/nullpunkt|zero/i);
    expect(first('nulpunkt')).toBe('toolZero');
    expect(first('zero')).toBe('toolZero');
    expect(top('g54')).toContain('wcs');
    expect(top('g54')).not.toContain('camOrigin');
    // "Bezugspunkt" is the tool's name now, not a word of the zero tool (Stage 5 needs it for a part's reference point)
    expect(de.find.words.toolZero).not.toMatch(/bezugspunkt/i);
    expect(findCommands('nullpunkt').map((c) => c.id)).not.toContain('camOrigin');
    // the English words of the zero that the tool shares ("reference point") list it as well, behind the zero tool
    const reference = findCommands('reference point').map((c) => c.id);
    expect(reference).toContain('camOrigin');
    expect(reference.indexOf('toolZero')).toBeLessThan(reference.indexOf('camOrigin'));
  });

  it('takes a typing mistake', () => {
    expect(first('nulpunkt')).toBe('toolZero');
    expect(first('refrenzfahrt')).toBe('homing');
    expect(first('zwnge')).toBe('toolClamp');
    expect(first('kallibrieren')).toBe('calibrate');
    expect(first('spanmittel')).toBe('toolClamp');
    expect(first('simualtion')).toBe('simulation');
  });

  it('finds a German word in the English app and the other way round', () => {
    expect(first('clamp')).toBe('toolClamp');
    expect(first('emergency stop')).toBe('estop');
    expect(first('zero')).toBe('toolZero');
    expect(first('keyboard shortcuts')).toBe('shortcuts');
  });

  it('puts the name before the other words, and says where each one lives', () => {
    expect(first('kamera')).toBe('stageCamera');
    expect(top('kamera', 2)).toEqual(['stageCamera', 'camera']);
    expect(first('spannmittel')).toBe('toolClamp');
    expect(placeOf(commandById('toolClamp')!)).toBe('Bühne');
    expect(placeOf(commandById('fixtures')!)).toBe('Einrichten · Nullpunkte');
    expect(placeOf(commandById('shapeRect')!)).toBe('Zeichnen/CAM');
    expect(placeOf(commandById('estop')!)).toBe('Statusleiste');
    expect(placeOf(commandById('pause')!)).toBe('Statusleiste');
    expect(placeOf(commandById('placeSetup')!)).toBe('Navigation');
    expect(placeOf(commandById('homing')!)).toBe('Jog / Manuell');
    expect(placeOf(commandById('wcs')!)).toBe('Einrichten · Nullpunkte');
    expect(placeOf(commandById('toolLibrary')!)).toBe('Werkzeugliste');
    expect(placeOf(commandById('jogPanel')!)).toBe('Aktionsleiste');
    expect(titleOf(commandById('camHow')!)).toBe('Teile');
  });

  it('finds nothing for nonsense and not everything for a letter', () => {
    expect(findCommands('xyzq')).toEqual([]);
    expect(findCommands('')).toEqual([]);
    expect(findCommands('q').length).toBeLessThan(COMMANDS.length / 4);
  });
});
