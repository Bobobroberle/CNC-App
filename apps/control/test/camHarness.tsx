import { cleanup, render, type RenderResult } from '@testing-library/react';
import { vi } from 'vitest';
import { CamWorkspace } from '../src/components/cam/CamWorkspace';
import { openCam } from '../src/store/camPlace';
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
 * STAGE 3.2, STEP S3.3 (the panel is gone, the windows are there): `CamWorkspace` (`src/components/cam/CamWorkspace.tsx`)
 * is the composition – `CamCard` without a picture: the top bar, the column of the tools, the strip and the windows
 * (parts, properties, problems), which are mounted all the time and `hidden` while closed. A closed window is not seen by
 * a role query, so a test that reads what lies in one OPENS it first: `openDrawers(which)` sets the store flag
 * (`useUi.camDrawer`, one window at a time) before the render. `resetCam` closes them again – the layout's own start state.
 * What is left of the list of edits to this file: the strip's pieces of lane C (the column's tools, the hint line, the
 * aids) are in the composition as they arrive, nothing here to change for them; a test that wants the picture mocks it as
 * `stageCluster` does. The tests that still look at the panel's structure (`.workspace-head`, a sticky head:
 * `test/stickyHead.ts`, `camBarPanel` "in the sticky head of the workspace", the reveal tests) are void with the panel –
 * they are the test lanes', not harness matters.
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
 * A clean start for one test: the stores as `scene()` leaves them (a drawing with the 6 mm cutter, the tool list of the
 * app plus a V-bit and a small cutter, nothing running), the drawing workspace open on the table, the folds as the app
 * starts them, the observers stubbed.
 */
export function resetCam() {
  stubObservers();
  scene();
  openCam();
  useUi.setState({ depth: {}, camDrawer: null, propsTab: 'part' });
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
  if (open !== null) openDrawers(open);
  return render(<CamWorkspace />);
}
