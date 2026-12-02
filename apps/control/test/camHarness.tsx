import { act, cleanup, render, screen, within, type RenderResult } from '@testing-library/react';
import { vi } from 'vitest';
import { CamWorkspace } from '../src/components/cam/CamWorkspace';
import { openCam } from '../src/store/camPlace';
import { useCamHint } from '../src/store/camHint';
import { useCamImport } from '../src/store/camImport';
import { useUi } from '../src/store/ui';
import { resetTools, scene } from './camToolsFixtures';

/**
 * The one seam of the jsdom panel tests of the drawing workspace: they ask this file to reset the stores, to stub what
 * jsdom lacks and to render the workspace, and never import the component or know how it is put together – so the layout
 * of the CAM place (Stage 3, "Layout M": a tool column, one fixed bar, a strip, a properties window and a parts drawer
 * instead of one panel) changes here and not in thirteen test files.
 *
 *   beforeEach(resetCam);          // stores clean, the observers stubbed, a drawing open on the table
 *   afterEach(cleanupCam);         // the render removed, the tool list put back
 *   renderCam();                   // the workspace: the top bar of the chrome and the panel (`CamWorkspace`)
 *
 * `resetCam` and `renderCam` are apart on purpose: most tests put the drawing in order BEFORE they render it
 * (`parts(); renderCam()`), so a render that reset the stores would throw that away.
 *
 * jsdom has no layout and no style sheet (`.panel-body`, container queries, `hidden` by CSS do nothing), so what a test
 * sees must not depend on CSS: where the new layout keeps something in a drawer that is closed, the drawer has to be
 * closed by what is MOUNTED (a store flag), not by a class – jsdom role queries skip `hidden`, and a drawer that is only
 * hidden by CSS would show here as open and hide nothing.
 *
 * STAGE 3.2 (the panel is gone, the windows are there): `CamWorkspace` (`src/components/cam/CamWorkspace.tsx`) is the
 * composition – `CamCard` without a picture: the top bar, the column of the tools, the strip and the windows (parts,
 * properties, problems), which are mounted all the time and `hidden` while closed. **Only the id, label and text queries
 * see into a window that is closed; the role queries skip it.** So a test that reads what lies in a window
 *
 *   – opens it: `renderCam('props' | 'drawing' | 'parts' | 'problems')` (before the render: a store flag set under a
 *     mounted tree outside `act` is an update nobody waited for), or `showDrawer(which)` in `act` to switch the window of a
 *     tree that is mounted – one window at a time, as the app has it, and the list of the parts is mounted only while its
 *     window is open, so what was looked up before the switch is looked up again after it;
 *   – and looks into it through `inWindow(which)` / `windowOf(which)`, which throw where the window (or the tab of the
 *     properties) is closed – a lookup that "finds" what the operator cannot see passes for nothing.
 *
 * Where each thing lies: the list of the parts, its rows, the eye, the order's mark, "Alle einblenden" – `'parts'`; the card of
 * the selection (header, measures as rows – the width and height, the place in one row each –, colour, the options block of
 * the ONE part that is selected – side, tabs and their panel, direction, relief, the part's cutter – or, for two parts or more,
 * the card "Auswahl" (`SelectionOptions`, with the fold "Konturen einzeln" for one group of up to 24 contours): `CamArrange` puts
 * them between its rows and its grids –, the symbol grids of what can be done, arranging, entry and order, the raster, a text's block) – `'props'`
 * (the tab "Teil"); the cutter and depths of the drawing, "Erweitert", the colour groups, the sides, the series entry, the
 * project – `'drawing'` (the tab "Zeichnung"); what is not cut or cut differently, the cutters of the program, the notes of the
 * two sides – `'problems'`. The kind and the depth of the selection are the top bar's, the hand-over and the aids the strip's,
 * the shape tools the column's, the sentence of the frame the hint line's: all of them are there whatever window is open.
 *
 * A file that has its own scene (its own settings and numbers) keeps it and adds `closeWindows()` and `resetChrome()` to its
 * `beforeEach`; `resetCam` is for the ones that use the fixtures' scene. A test that wants the picture mocks it as
 * `stageCluster` does.
 */

/** jsdom has no observers; the segmented controls and the folds want them */
class Quiet {
  observe() {}
  unobserve() {}
  disconnect() {}
}

/** Stubs what jsdom lacks. Idempotent. */
export function stubObservers() {
  vi.stubGlobal('ResizeObserver', Quiet);
}

/** What a test can open: a window, or a tab of the properties window */
export type DrawerOf = 'parts' | 'props' | 'drawing' | 'problems';

/**
 * Opens a window of the workspace for a test that reads what lies in it – `'parts'` (the list of the parts), `'props'` (the
 * properties, the tab "Teil": the selection's numbers, arranging, colour, tabs …; the default, so the selection's card is
 * there), `'drawing'` (the properties on the tab "Zeichnung": the cutter, depths, colours, sides, project) or `'problems'`.
 * One at a time, as the app has it. Call it BEFORE the render (`renderCam` does for what it is told), so that a store flag is
 * no update to a mounted tree outside `act`; a window that is open later is opened in `act` by the test itself.
 */
export function openDrawers(which: DrawerOf = 'props') {
  const ui = useUi.getState();
  if (which === 'drawing') {
    ui.setPropsTab('drawing');
    ui.setCamDrawer('props');
  } else {
    if (which === 'props') ui.setPropsTab('part');
    ui.setCamDrawer(which);
  }
}

/**
 * Switches to another window of a workspace that is MOUNTED, in `act` (`openDrawers` is for before the render: a store flag
 * set under a mounted tree outside `act` is an update nobody waited for). One window at a time, as the app has it – so a
 * test that reads a part's options (props, "Teil"), then the list (parts) and then the summary (problems) switches
 * between them, and looks the elements up again after each switch (the list of the parts is mounted only while its window
 * is open). `null` closes them all.
 */
export function showDrawer(which: DrawerOf | null) {
  act(() => {
    if (which === null) useUi.getState().setCamDrawer(null);
    else openDrawers(which);
  });
}

/** The element each kind of window holds its content in (the properties' tabs have a panel of their own each) */
const CONTENT: Record<DrawerOf, string> = {
  parts: 'cam-parts-drawer',
  props: 'cam-props-part',
  drawing: 'cam-props-drawing',
  problems: 'cam-problems-window',
};

/**
 * The element a window's content lies in – and it is SHOWN: it and every ancestor lack the `hidden` attribute, or this
 * throws. `getByTestId`, `getByLabelText` and `getByText` see into a window that is closed (only the role queries skip what is
 * `hidden`), so a lookup that does not go through here can "find" what the operator cannot see and pass for nothing.
 */
export function windowOf(which: DrawerOf): HTMLElement {
  const el = screen.getByTestId(CONTENT[which]);
  if (el.closest('[hidden]') !== null) {
    throw new Error(`the window "${which}" is closed – open it first (renderCam / showDrawer)`);
  }
  return el;
}

/** `within` the shown window – every lookup of a test that reads a window goes through this */
export const inWindow = (which: DrawerOf) => within(windowOf(which));

/**
 * A clean start for one test: the stores as `scene()` leaves them (a drawing with the 6 mm cutter, the tool list of the
 * app plus a V-bit and a small cutter, nothing running), the drawing workspace open on the table, the folds as the app
 * starts them, the observers stubbed.
 */
export function resetCam() {
  stubObservers();
  scene();
  openCam();
  useUi.setState({ depth: {}, camDrawer: null, propsTab: 'part' });
  resetChrome();
}

/**
 * What the chrome keeps beside the drawing: the function used last (the hint line) and what the last file said. The tool
 * column clears both when it goes, but a test that never mounted it would carry them on to the next. For a file that
 * has its own `scene()` and must keep its own settings: call this and `closeWindows()` in its `beforeEach`, not `resetCam`.
 */
export function resetChrome() {
  useCamHint.getState().clear();
  useCamImport.getState().reset();
}

/** The windows all closed, the properties on their first tab: the start state the layout has (what a file with its own scene needs) */
export function closeWindows() {
  useUi.setState({ camDrawer: null, propsTab: 'part' });
}

/** The end of one test: the render removed, the tool list as the app has it */
export function cleanupCam() {
  cleanup();
  resetTools();
}

/**
 * Renders the drawing workspace – the composition of the chrome and, opened, the windows – into the test's document and
 * returns what `render` returns. Does not reset the stores (`resetCam` does). `open` says which window is open (see
 * `openDrawers`; the properties by default – "Teil"); `null` leaves them all closed. The window is opened BEFORE the render,
 * so that a store flag is no update to a mounted tree outside `act`.
 */
export function renderCam(open: DrawerOf | null = 'props'): RenderResult {
  stubObservers();
  // (`null` closes them explicitly: the flag is a store and outlives a test that opened a window)
  if (open !== null) openDrawers(open);
  else closeWindows();
  return render(<CamWorkspace />);
}
