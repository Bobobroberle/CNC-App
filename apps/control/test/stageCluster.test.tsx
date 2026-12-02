// @vitest-environment jsdom
import { act, cleanup, fireEvent, render, screen, within } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { CamStage } from '../src/components/cam/CamStage';
import { Stage } from '../src/components/Stage';
import { t } from '../src/i18n';
import { provideViewControl } from '../src/lib/viewControl';
import { useCam } from '../src/store/cam';
import { useJob } from '../src/store/job';
import { useSeries } from '../src/store/series';
import { shellParts, useUi } from '../src/store/ui';

// The pictures are not what is looked at here: the stage's head and what lies over the table's picture are.
vi.mock('../src/components/TableView', () => ({
  TableView: () => <div data-testid="table-view" className="table-view" />,
}));
vi.mock('../src/components/Stage3D', () => ({ Stage3D: () => <div data-testid="stage-3d" /> }));
vi.mock('../src/components/CameraView', () => ({ CameraView: () => <div /> }));
vi.mock('../src/components/LiveInset', () => ({ LiveInset: () => null }));
vi.mock('../src/components/MiniMap', () => ({ MiniMap: () => null }));
vi.mock('../src/components/ZGauge', () => ({ ZGauge: () => null }));
vi.mock('../src/components/ToolStrip', () => ({
  ToolStrip: () => <div data-testid="tool-strip" />,
  StageDock: () => null,
}));

// jsdom has no observers; the segmented controls want them
class Quiet {
  observe() {}
  unobserve() {}
  disconnect() {}
}
vi.stubGlobal('ResizeObserver', Quiet);

const fits = () => screen.queryAllByRole('button', { name: t('job.fit') });
const head = () => document.querySelector('.stage-head') as HTMLElement;
const canvas = () => document.querySelector('.stage-canvas') as HTMLElement;

/** What App puts in the stage's place: the chrome of the drawing workspace there, the stage everywhere else */
function StagePlace() {
  const chrome = useUi((s) => shellParts(s.place).chrome);
  return chrome ? <CamStage /> : <Stage />;
}

describe('the stage and the buttons of the table view', () => {
  beforeEach(() => {
    useJob.getState().setView('table');
    useCam.getState().open();
    useUi.setState({ place: 'cam', follow: false });
  });
  afterEach(() => {
    cleanup();
    useCam.getState().close();
    useUi.setState({ place: 'start', follow: false });
  });

  it('has the cluster in the drawing workspace and no second "Einpassen" – no head of the stage and no "Großbild" there', () => {
    render(<CamStage />);
    const group = screen.getByRole('group', { name: t('stage.view.group') });
    // one button of that name in the whole page – the cluster's, with the anchor of the search on it
    expect(fits()).toHaveLength(1);
    expect(group.contains(fits()[0]!)).toBe(true);
    expect(fits()[0]!.getAttribute('data-find')).toBe('fit');
    expect(document.querySelectorAll('[data-find="fit"]')).toHaveLength(1);
    // the stage's head is not there, and nothing of it is left in the top row: "Großbild" puts a panel away, and the
    // drawing workspace has none beside its picture (the windows lie over it) – only the series flow does
    expect(head()).toBeNull();
    expect(screen.queryByRole('button', { name: t('stage.wide') })).toBeNull();
    expect(screen.queryByTestId('stage-wide')).toBeNull();
    expect(document.querySelectorAll('[data-find="wide"]')).toHaveLength(0);
  });

  it('has "Großbild" in the top row while the series flow has its panel – the one place of the drawing workspace that has one', () => {
    useSeries.setState({ open: true });
    try {
      render(<CamStage />);
      const top = screen.getByTestId('cam-top');
      const wide = within(top).getByRole('button', { name: t('stage.wide') });
      expect(wide.getAttribute('data-find')).toBe('wide');
      expect(document.querySelectorAll('[data-find="wide"]')).toHaveLength(1);
      // and still exactly one "Einpassen", the cluster's
      expect(fits()).toHaveLength(1);
      expect(head()).toBeNull();
      // it puts that panel away and brings it back
      expect(useUi.getState().panelHidden).toBe(false);
      fireEvent.click(wide);
      expect(useUi.getState().panelHidden).toBe(true);
      expect(wide.getAttribute('aria-pressed')).toBe('true');
      fireEvent.click(wide);
      expect(useUi.getState().panelHidden).toBe(false);
    } finally {
      useSeries.setState({ open: false });
      useUi.setState({ panelHidden: false });
    }
  });

  it('lays the cluster over the picture, after the table view, never in the top row', () => {
    render(<CamStage />);
    const host = screen.getByTestId('view-cluster-host');
    expect(host.parentElement).toBe(canvas());
    expect(screen.getByTestId('cam-top').contains(host)).toBe(false);
    const table = screen.getByTestId('table-view');
    expect(table.compareDocumentPosition(host) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy();
    // and not inside the table's own element: a touch on a button is never a touch on the picture
    expect(table.contains(host)).toBe(false);
  });

  it('keeps the head’s own "Einpassen" in every other place – and no cluster', () => {
    for (const place of ['job', 'setup', 'run'] as const) {
      useUi.setState({ place });
      render(<Stage />);
      expect(screen.queryByRole('group', { name: t('stage.view.group') }), place).toBeNull();
      expect(fits(), place).toHaveLength(1);
      expect(within(head()).getByRole('button', { name: t('job.fit') }), place).toBeTruthy();
      cleanup();
    }
  });

  it('keeps it on the phone’s monitor, which keeps its whole head whatever place the app was left in', () => {
    render(<Stage monitor />);
    expect(screen.queryByRole('group', { name: t('stage.view.group') })).toBeNull();
    expect(fits()).toHaveLength(1);
    expect(within(head()).getByRole('button', { name: t('job.fit') })).toBeTruthy();
  });

  it('has exactly one "Einpassen" while the place changes under it', () => {
    render(<StagePlace />);
    expect(fits()).toHaveLength(1);
    expect(head()).toBeNull();
    act(() => useUi.setState({ place: 'job' }));
    expect(fits()).toHaveLength(1);
    expect(within(head()).queryByRole('button', { name: t('job.fit') })).not.toBeNull();
    act(() => useUi.setState({ place: 'cam' }));
    expect(fits()).toHaveLength(1);
    expect(head()).toBeNull();
  });

  it('fits through the table view from the cluster, and by the old request from the head', () => {
    const fit = vi.fn();
    const take = provideViewControl({ zoomBy: vi.fn(), fit });
    try {
      render(<CamStage />);
      const before = useJob.getState().fitRequest;
      fireEvent.click(fits()[0]!);
      expect(fit).toHaveBeenCalledTimes(1);
      // (the table view's own fit asks for the request itself; the button only asks the table view)
      expect(useJob.getState().fitRequest).toBe(before);
      cleanup();

      useUi.setState({ place: 'job', follow: true });
      render(<Stage />);
      fireEvent.click(fits()[0]!);
      expect(fit).toHaveBeenCalledTimes(1);
      expect(useJob.getState().fitRequest).toBe(before + 1);
      expect(useUi.getState().follow).toBe(false);
    } finally {
      take();
    }
  });
});
