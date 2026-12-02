import { cleanup, render, type RenderResult } from '@testing-library/react';
import { vi } from 'vitest';
import { CamCard } from '../src/components/CamCard';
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
 *   renderCam();                   // the workspace – `render(<CamCard />)` today
 *
 * `resetCam` and `renderCam` are apart on purpose: most tests put the drawing in order BEFORE they render it
 * (`parts(); renderCam()`), so a render that reset the stores would throw that away.
 *
 * jsdom has no layout and no style sheet (`.panel-body`, container queries, `hidden` by CSS do nothing), so what a test
 * sees must not depend on CSS: where the new layout keeps something in a drawer that is closed, the drawer has to be
 * closed by what is MOUNTED (a store flag), not by a class – jsdom role queries skip `hidden`, and a drawer that is only
 * hidden by CSS would show here as open and hide nothing.
 *
 * ON TODAY'S LAYOUT (one panel, `CamCard`) `openDrawers` is a no-op and `CamWorkspace` is `CamCard`. WHAT MUST CHANGE
 * WHEN THE DRAWERS EXIST – the whole list of edits to this file:
 *   1. `CamWorkspace`: the exported composition of the chrome (bar, tool column, strip) and the drawers, WITHOUT the
 *      stage (no TableView, no layout CSS) – the shell the layout builds (`CamCard` stays its export name; if the
 *      composition is another export, import that one here). Tests that need the picture mock it as `stageCluster` does.
 *   2. `openDrawers`: set the store flag that opens the drawers (`useUi.camDrawer`, one of `null | 'parts' | 'props' |
 *      'problems'` in the shell plan – one at a time; the tests that read the list of the parts AND the properties at
 *      once need either a value that opens both – e.g. `'all'`, defined for tests only – or a prop of the composition
 *      that mounts both; the shell implementer decides, this function is where it is used). `resetCam` closes them
 *      again (the drawers are "always closed on entering the CAM", so a test starts from the layout's own start state).
 *   3. `resetCam`: also reset what the shell adds to `useUi` (`propsTab`, `labels`) – the keys are in `store/ui.ts`.
 *   4. The tests that still look at the panel's structure (`.workspace-head`, a sticky head: `test/stickyHead.ts`,
 *      `camBarPanel` "in the sticky head of the workspace") are the layout's to rewrite – they are not harness matters.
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

/**
 * The composition the workspace is rendered as: everything of the CAM place except the picture. Today the panel; the
 * layout rebuild changes this one line (see the header).
 */
export const CamWorkspace = CamCard;

/**
 * Opens the drawers of the workspace for a test that reads what lies in them (the properties, the list of the parts).
 * Today everything is in one panel and always there: a no-op.
 */
export function openDrawers() {}

/**
 * A clean start for one test: the stores as `scene()` leaves them (a drawing with the 6 mm cutter, the tool list of the
 * app plus a V-bit and a small cutter, nothing running), the drawing workspace open on the table, the folds as the app
 * starts them, the observers stubbed.
 */
export function resetCam() {
  stubObservers();
  scene();
  openCam();
  useUi.setState({ depth: {} });
}

/** The end of one test: the render removed, the tool list as the app has it */
export function cleanupCam() {
  cleanup();
  resetTools();
}

/**
 * Renders the drawing workspace – the composition of the chrome and, opened, the drawers – into the test's document and
 * returns what `render` returns. Does not reset the stores (`resetCam` does); the drawers are opened BEFORE the render, so
 * that a store flag is no update to a mounted tree outside `act`.
 */
export function renderCam(): RenderResult {
  stubObservers();
  openDrawers();
  return render(<CamWorkspace />);
}
