// @vitest-environment jsdom
import { cleanup, render, renderHook, screen, within } from '@testing-library/react';
import { createRef } from 'react';
import { afterEach, describe, expect, it } from 'vitest';
import { StageLegend } from '../src/components/StageLegend';
import { useLegendEntries } from '../src/components/useLegendEntries';
import { t } from '../src/i18n';
import { legendEntries, NO_DRAWING, type LegendEntry, type LegendState } from '../src/lib/legend';

afterEach(cleanup);

const state = (over: Partial<LegendState> = {}): LegendState => ({
  ...NO_DRAWING,
  program: false,
  progress: false,
  ...over,
});

const ALL = state({
  cam: true,
  drawn: true,
  hidden: true,
  back: true,
  groups: ['a', 'c'],
  result: { kind: 'one', diameter: 6 },
  program: true,
  progress: true,
});

describe('the legend of the table view', () => {
  it('is a list named "Legende" with one item per entry and the grid line last', () => {
    const grid = createRef<HTMLLIElement>();
    render(<StageLegend entries={legendEntries(ALL)} gridRef={grid} />);
    const list = screen.getByRole('list', { name: t('stage.legend') });
    const items = within(list).getAllByRole('listitem');
    expect(items.map((li) => li.getAttribute('data-legend'))).toEqual([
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
      'grid',
    ]);
    expect(items.at(-1)).toBe(grid.current);
    expect(items.at(-1)?.textContent).toBe('');
    expect(items[0]?.textContent).toBe(t('stage.legendDrawn'));
    expect(items[5]?.textContent).toBe(t('stage.legendResult', { d: '6' }));
  });

  it('draws a swatch before each word, in the pattern and the colour the entry says, hidden from assistive technology', () => {
    render(<StageLegend entries={legendEntries(ALL)} gridRef={createRef()} />);
    const swatch = (id: string) => document.querySelector(`[data-legend="${id}"] > i`)!;
    for (const [id, line, color] of [
      ['drawn', 'solid', 'text'],
      ['selected', 'solid', 'select'],
      ['hidden', 'dotted', 'muted'],
      ['back', 'dash', 'text'],
      ['result', 'phantom', 'text'],
      ['rapid', 'dash', 'rapid'],
      ['cut', 'solid', 'cut'],
    ] as const) {
      const i = swatch(id);
      expect(i.className, id).toBe('legend-swatch');
      expect(i.getAttribute('data-line'), id).toBe(line);
      expect(i.getAttribute('data-color'), id).toBe(color);
      expect(i.getAttribute('aria-hidden'), id).toBe('true');
      expect(i.textContent, id).toBe('');
    }
    // the lines the picture draws thin have a thin swatch; the selection and the toolpath keep the 3 px
    const thin = [...document.querySelectorAll('.legend-swatch[data-thin]')].map((i) =>
      i.closest('li')?.getAttribute('data-legend'),
    );
    expect(thin).toEqual(['drawn', 'groups', 'groups', 'result']);
  });

  it('draws the swatch of the back in the colour of the group its parts have, dashed all the same', () => {
    render(
      <StageLegend
        entries={legendEntries(state({ cam: true, drawn: true, back: true, backColor: 'b' }))}
        gridRef={createRef()}
      />,
    );
    const swatch = document.querySelector('[data-legend="back"] > i')!;
    expect(swatch.getAttribute('data-line')).toBe('dash');
    expect(swatch.getAttribute('data-color')).toBe('b');
  });

  it('names each colour group by its letter, with a swatch in its colour; assistive technology hears "Farbe A, Orange"', () => {
    render(<StageLegend entries={legendEntries(ALL)} gridRef={createRef()} />);
    const groups = document.querySelector('[data-legend="groups"]')!;
    expect(groups.firstChild?.textContent).toBe(t('stage.legendGroups'));
    const each = [...groups.querySelectorAll('[data-legend-group]')];
    expect(each.map((g) => g.getAttribute('data-legend-group'))).toEqual(['a', 'c']);
    expect(each.map((g) => g.textContent)).toEqual(['A', 'C']);
    expect(each.map((g) => g.getAttribute('aria-label'))).toEqual([
      t('cam.colors.pill', { letter: 'A', name: t('cam.colors.names.a') }),
      t('cam.colors.pill', { letter: 'C', name: t('cam.colors.names.c') }),
    ]);
    expect(each.map((g) => g.querySelector('i')?.getAttribute('data-color'))).toEqual(['a', 'c']);
    expect(within(groups as HTMLElement).getByRole('img', { name: /Farbe A/ })).toBeTruthy();
  });

  it('puts no sentence in a title: a box that takes no pointer cannot show one – what an entry says, its words say', () => {
    render(<StageLegend entries={legendEntries(ALL)} gridRef={createRef()} />);
    expect(document.querySelectorAll('[title]')).toHaveLength(0);
    // the finished contour is named by its words and the cutter's size
    expect(screen.getByText(t('stage.legendResult', { d: '6' }))).toBeTruthy();
    expect(t('stage.legendResult', { d: '6' })).toBe('Fertige Kontur (Fräser Ø 6 mm)');
  });

  it('gives the box to whoever measures it, and keeps the grid line the last item of it', () => {
    const box = createRef<HTMLUListElement>();
    const grid = createRef<HTMLLIElement>();
    render(<StageLegend entries={legendEntries(ALL)} gridRef={grid} boxRef={box} />);
    expect(box.current).toBe(screen.getByRole('list'));
    expect(box.current?.lastElementChild).toBe(grid.current);
  });

  it('is the overlay of the picture by default, with the box class, and a plain list in the other variant', () => {
    const { rerender } = render(<StageLegend entries={[]} gridRef={createRef()} />);
    const list = () => screen.getByTestId('stage-legend');
    expect(list().className).toBe('legend');
    expect(list().getAttribute('data-variant')).toBe('overlay');
    rerender(<StageLegend entries={[]} gridRef={createRef()} variant="list" />);
    // no `.legend`: the rules that hide the box on the phone and at a short half rest do not reach a list somewhere else
    expect(list().className).toBe('legend-list');
    expect(list().getAttribute('data-variant')).toBe('list');
  });

  it('asks to keep clear of the buttons of the view only where it is told they are there', () => {
    const { rerender } = render(<StageLegend entries={[]} gridRef={createRef()} />);
    expect(screen.getByTestId('stage-legend').hasAttribute('data-cluster')).toBe(false);
    rerender(<StageLegend entries={[]} gridRef={createRef()} cluster />);
    expect(screen.getByTestId('stage-legend').hasAttribute('data-cluster')).toBe(true);
  });

  it('has the entries of old and nothing else outside the drawing workspace: the five colours of a program, the grid', () => {
    const entries = legendEntries(state({ program: true }));
    render(<StageLegend entries={entries} gridRef={createRef()} />);
    const items = within(screen.getByRole('list')).getAllByRole('listitem');
    expect(items.map((li) => li.textContent)).toEqual([
      t('job.legendRapid'),
      t('job.legendAir'),
      t('job.legendCut'),
      t('job.legendDone'),
      t('job.legendCurrent'),
      '',
    ]);
  });
});

describe('the grid line, which the table writes itself', () => {
  it('is there in every state, the same node: with no entry, with many, in either variant, with the cluster or not', () => {
    const grid = createRef<HTMLLIElement>();
    const { rerender } = render(<StageLegend entries={[]} gridRef={grid} />);
    const node = grid.current!;
    expect(node).not.toBeNull();
    // what the table writes into it (`TableView.paint`) – React never renders text into it
    node.textContent = 'Raster 10 mm';

    const steps: {
      entries: readonly LegendEntry[];
      variant?: 'overlay' | 'list';
      cluster?: boolean;
    }[] = [
      { entries: legendEntries(ALL) },
      { entries: legendEntries(state({ program: true })), cluster: true },
      { entries: [], variant: 'list' },
      { entries: legendEntries(ALL), variant: 'list', cluster: true },
      { entries: [] },
      { entries: legendEntries(state({ cam: true, drawn: true })), cluster: true },
    ];
    for (const step of steps) {
      rerender(<StageLegend gridRef={grid} {...step} />);
      expect(grid.current, JSON.stringify(step.entries.map((e) => e.id))).toBe(node);
      expect(node.isConnected).toBe(true);
      expect(node.textContent).toBe('Raster 10 mm');
      expect(node.parentElement).toBe(screen.getByRole('list'));
      // always the last item of the list
      expect(screen.getByRole('list').lastElementChild).toBe(node);
    }
  });

  it('is an empty item a table that is mounted anew finds empty – and so writes into it again', () => {
    const first = createRef<HTMLLIElement>();
    const { unmount } = render(<StageLegend entries={[]} gridRef={first} />);
    first.current!.textContent = 'Raster 10 mm';
    unmount();
    expect(first.current).toBeNull();
    const second = createRef<HTMLLIElement>();
    render(<StageLegend entries={legendEntries(ALL)} gridRef={second} />);
    expect(second.current?.textContent).toBe('');
  });
});

describe('the entries of the legend for a drawing', () => {
  const part = (over: Record<string, unknown> = {}) => ({ side: 'front' as const, ...over });
  const ids = (entries: readonly LegendEntry[]) => entries.map((e) => e.id);

  it('are the same array for as long as the legend says the same: a part that moves changes no legend', () => {
    const { result, rerender } = renderHook(
      (items: ReturnType<typeof part>[]) => useLegendEntries({ cam: true, program: true, items }),
      { initialProps: [part(), part({ color: 'a' as const })] },
    );
    const first = result.current;
    // another array with the same facts (every step of a finger makes one): the same entries, so `memo` skips the render
    rerender([part(), part({ color: 'a' as const })]);
    expect(result.current).toBe(first);
    rerender([part(), part({ color: 'a' as const }), part()]);
    expect(result.current).toBe(first);
  });

  it('follow a fact that changes what is named: a hidden part, a back, another colour, the program, its progress, the place', () => {
    const { result, rerender } = renderHook(
      (input: Parameters<typeof useLegendEntries>[0]) => useLegendEntries(input),
      {
        initialProps: { cam: true, program: false, items: [part()] } as Parameters<
          typeof useLegendEntries
        >[0],
      },
    );
    expect(ids(result.current)).toEqual(['drawn', 'selected']);
    rerender({ cam: true, program: false, items: [part(), part({ hidden: true })] });
    expect(ids(result.current)).toEqual(['drawn', 'selected', 'hidden']);
    rerender({ cam: true, program: false, items: [part({ side: 'back' as const })] });
    expect(ids(result.current)).toEqual(['drawn', 'selected', 'back']);
    rerender({ cam: true, program: false, items: [part({ color: 'b' as const })] });
    expect(ids(result.current)).toEqual(['drawn', 'selected', 'groups']);
    rerender({ cam: true, program: true, items: [part()] });
    expect(ids(result.current)).toEqual(['drawn', 'selected', 'rapid', 'air', 'cut']);
    // a job that runs: how far it has come is on the picture
    rerender({ cam: true, program: true, progress: true, items: [part()] });
    expect(ids(result.current)).toEqual([
      'drawn',
      'selected',
      'rapid',
      'air',
      'cut',
      'done',
      'current',
    ]);
    rerender({ cam: false, program: true, items: [part()] });
    expect(ids(result.current)).toEqual(['rapid', 'air', 'cut', 'done', 'current']);
    rerender({ cam: true, program: false, items: [part()], result: { kind: 'one', diameter: 3 } });
    expect(ids(result.current)).toEqual(['drawn', 'selected', 'result']);
  });
});
