// @vitest-environment jsdom
import { rectangle } from '@lowrider/cam';
import { act, cleanup, fireEvent, render, screen, within } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { CamCard } from '../src/components/CamCard';
import { t } from '../src/i18n';
import { COMMANDS } from '../src/lib/commands';
import { useCam } from '../src/store/cam';
import { useCamArray } from '../src/store/camArray';
import { openCam } from '../src/store/camPlace';
import { useFlip } from '../src/store/flip';
import { useJob } from '../src/store/job';
import { useUi } from '../src/store/ui';

// jsdom has no observers; the segmented controls want them
class Quiet {
  observe() {}
  unobserve() {}
  disconnect() {}
}
vi.stubGlobal('ResizeObserver', Quiet);

const cam = () => useCam.getState();
const draft = () => useCamArray.getState();
const items = () => cam().project!.items;
const field = (label: string) => screen.getByLabelText(label) as HTMLInputElement;
const type = (label: string, value: string) =>
  fireEvent.change(field(label), { target: { value } });
const raster = () => screen.getByTestId('cam-raster');
const apply = () => screen.getByTestId('cam-raster-apply') as HTMLButtonElement;
const count = () => screen.getByTestId('cam-raster-count').textContent;
const info = () => screen.getByTestId('cam-raster-info');

function open() {
  fireEvent.click(raster().querySelector<HTMLElement>('[data-fold-trigger]')!);
}

describe('the panel "Raster" of the selection', () => {
  beforeEach(() => {
    cam().close();
    useJob.getState().unload();
    useFlip.getState().cancel();
    useCamArray.setState({
      open: false,
      columns: 2,
      rows: 1,
      mode: 'gap',
      gap: 10,
      pitch: undefined,
    });
    useUi.getState().setDepth('camAlign', 'more');
    openCam();
    cam().add([rectangle(0, 0, 40, 20)]);
    cam().select(items()[0]!.group);
  });
  afterEach(cleanup);

  it('is folded at first – there are no ghosts – and opens with the numbers of a pair', () => {
    render(<CamCard />);
    const trigger = raster().querySelector<HTMLElement>('[data-fold-trigger]')!;
    expect(trigger.textContent).toBe(t('cam.raster.title'));
    expect(trigger.getAttribute('aria-expanded')).toBe('false');
    expect(draft().open).toBe(false);
    open();
    expect(trigger.getAttribute('aria-expanded')).toBe('true');
    expect(draft().open).toBe(true);
    // 2 columns, 1 row, 10 mm of room: two pieces, 90 × 20 mm
    expect(count()).toBe(
      `${t('cam.raster.count', { n: '2', max: '600', c: '2', r: '1' })} · ${t('cam.raster.size', { w: '90', h: '20' })}`,
    );
    expect(info().getAttribute('data-raster')).toBe('ready');
    expect(info().getAttribute('data-raster-count')).toBe('2');
    expect(apply().disabled).toBe(false);
  });

  it('names the count and the size at once with every number typed – and changes nothing of the drawing', () => {
    render(<CamCard />);
    open();
    const project = cam().project;
    const program = useJob.getState().lines;
    const steps = cam().past.length;
    type(t('cam.raster.columns'), '3');
    type(t('cam.raster.rows'), '2');
    type(t('cam.raster.gap'), '5');
    expect(count()).toContain(t('cam.raster.count', { n: '6', max: '600', c: '3', r: '2' }));
    // 3 × 40 + 2 × 5 wide, 2 × 20 + 5 high
    expect(count()).toContain(t('cam.raster.size', { w: '130', h: '45' }));
    expect(cam().project).toBe(project);
    expect(useJob.getState().lines).toBe(program);
    expect(cam().past.length).toBe(steps);
    // the field that is emptied takes its default again: 10 mm, as it says in the field
    type(t('cam.raster.gap'), '');
    expect(field(t('cam.raster.gap')).placeholder).toBe('10');
    expect(count()).toContain(t('cam.raster.size', { w: '140', h: '50' }));
    // columns and rows are whole numbers: what is shown is what is made
    type(t('cam.raster.columns'), '2,6');
    expect(count()).toContain(t('cam.raster.count', { n: '6', max: '600', c: '3', r: '2' }));
    type(t('cam.raster.columns'), '0');
    expect(count()).toContain(t('cam.raster.count', { n: '2', max: '600', c: '1', r: '2' }));
  });

  it('refuses more than 600 pieces in words with the numbers, and the button says the same on a tap', () => {
    render(<CamCard />);
    open();
    type(t('cam.raster.columns'), '21');
    type(t('cam.raster.rows'), '30');
    const why = t('cam.raster.over', { c: '21', r: '30', n: '630', max: '600' });
    expect(why).toBe('21 × 30 = 630 Teile, höchstens 600');
    expect(screen.getByTestId('cam-raster-refused').textContent).toBe(why);
    expect(info().getAttribute('data-raster')).toBe('over');
    expect(screen.queryByTestId('cam-raster-count')).toBeNull();
    expect(apply().disabled).toBe(true);
    expect(apply().getAttribute('data-reason')).toBe(why);
    const project = cam().project;
    fireEvent.click(apply());
    expect(cam().project).toBe(project);
    // 20 × 30 are 600: there
    type(t('cam.raster.columns'), '20');
    expect(apply().disabled).toBe(false);
    expect(screen.queryByTestId('cam-raster-refused')).toBeNull();
    // a number beyond what a field takes is that number, shown at once
    type(t('cam.raster.rows'), '123456');
    expect(field(t('cam.raster.rows')).value).toBe('9999');
    expect(screen.getByTestId('cam-raster-refused').textContent).toBe(
      t('cam.raster.over', { c: '20', r: '9.999', n: '199.980', max: '600' }),
    );
  });

  it('refuses a raster the project file could not carry again, with the numbers: pieces, contours each, contours in all', () => {
    cam().clear();
    for (let i = 0; i < 5; i++) cam().add([rectangle(i * 50, 0, 40, 20)]);
    cam().select('all');
    cam().group();
    render(<CamCard />);
    open();
    // (21 × 20: laid in a grid – 420 pieces in a single row of a group 240 wide would be 100 m long)
    type(t('cam.raster.columns'), '21');
    type(t('cam.raster.rows'), '20');
    const why = t('cam.raster.largeItems', { n: '420', each: '5', total: '2.100', limit: '2.000' });
    expect(why).toBe(
      '420 Teile aus je 5 Konturen ergäben 2.100 Konturen, höchstens 2.000 in einer Zeichnung',
    );
    expect(screen.getByTestId('cam-raster-refused').textContent).toBe(why);
    expect(info().getAttribute('data-raster')).toBe('large');
    expect(apply().disabled).toBe(true);
    expect(apply().getAttribute('data-reason')).toBe(why);
    // 400 pieces are 5 + 399 × 5 = 2000 contours: the most the file takes
    type(t('cam.raster.columns'), '20');
    expect(apply().disabled).toBe(false);
  });

  it('closes the button for one piece, and for a pitch that is no length – with the reason on it', () => {
    render(<CamCard />);
    open();
    type(t('cam.raster.columns'), '1');
    expect(apply().disabled).toBe(true);
    expect(apply().getAttribute('data-reason')).toBe(t('cam.raster.single'));
    // one piece is a count, not a refusal in red
    expect(screen.queryByTestId('cam-raster-refused')).toBeNull();
    expect(count()).toBe(t('cam.raster.count', { n: '1', max: '600', c: '1', r: '1' }));
    type(t('cam.raster.columns'), '3');
    fireEvent.click(screen.getByTestId('cam-raster-pitch'));
    expect(draft().mode).toBe('pitch');
    type(t('cam.raster.pitch'), '0');
    expect(screen.getByTestId('cam-raster-refused').textContent).toBe(t('cam.raster.badPitch'));
    expect(apply().getAttribute('data-reason')).toBe(t('cam.raster.badPitch'));
  });

  it('has a switch between the room and the pitch – each with its own field, number and hint', () => {
    render(<CamCard />);
    open();
    expect(screen.getByTestId('cam-raster-gap').getAttribute('aria-pressed')).toBe('true');
    expect(screen.getByText(t('cam.raster.gapHint'))).not.toBeNull();
    type(t('cam.raster.gap'), '7');
    fireEvent.click(screen.getByTestId('cam-raster-pitch'));
    expect(screen.getByTestId('cam-raster-pitch').getAttribute('aria-pressed')).toBe('true');
    expect(screen.queryByLabelText(t('cam.raster.gap'))).toBeNull();
    expect(screen.getByText(t('cam.raster.pitchHint'))).not.toBeNull();
    // no number yet: the field shows what is taken – the larger side and 10 mm, 50 – and the raster is that
    expect(field(t('cam.raster.pitch')).placeholder).toBe('50');
    expect(count()).toContain(t('cam.raster.size', { w: '90', h: '20' }));
    // a pitch smaller than the part: the parts overlap, said – the button stays
    type(t('cam.raster.pitch'), '25');
    expect(screen.getByTestId('cam-raster-overlap').textContent).toBe(t('cam.raster.overlap'));
    expect(apply().disabled).toBe(false);
    type(t('cam.raster.pitch'), '60');
    expect(screen.queryByTestId('cam-raster-overlap')).toBeNull();
    // back: the room it was
    fireEvent.click(screen.getByTestId('cam-raster-gap'));
    expect(field(t('cam.raster.gap')).value).toBe('7');
    expect(count()).toContain(t('cam.raster.size', { w: '87', h: '20' }));
  });

  it('says that the preview shows frames where the outlines would be too many lines', () => {
    cam().clear();
    // (a small shape of 200 vertices: the rows of a raster of this many pieces stay far short of 20 m)
    cam().add([
      {
        points: Array.from({ length: 200 }, (_, i) => ({ x: (i * 3) % 17, y: (i * 7) % 11 })),
        closed: true,
      },
    ]);
    cam().select(items()[0]!.group);
    render(<CamCard />);
    open();
    type(t('cam.raster.rows'), '1');
    // 200 vertices: 180 copies are 36 000 – the budget – 181 are not
    type(t('cam.raster.columns'), '181');
    expect(screen.queryByTestId('cam-raster-boxes')).toBeNull();
    type(t('cam.raster.columns'), '182');
    expect(screen.getByTestId('cam-raster-boxes').textContent).toBe(t('cam.raster.boxes'));
    // it is still a raster that can be applied
    expect(apply().disabled).toBe(false);
  });

  it('refuses a raster that would reach beyond 20 m – with the size it would be and the limit – and a number of twenty digits too', () => {
    render(<CamCard />);
    open();
    type(t('cam.raster.columns'), '2');
    // 40 wide, a gap of 30 000: 40 + 30 040
    type(t('cam.raster.gap'), '30000');
    const why = t('cam.raster.farWide', { size: '30.080', limit: '20.000' });
    expect(why).toBe('Das Raster wäre 30.080 mm breit, höchstens 20.000 mm');
    expect(screen.getByTestId('cam-raster-refused').textContent).toBe(why);
    expect(info().getAttribute('data-raster')).toBe('far');
    expect(screen.queryByTestId('cam-raster-count')).toBeNull();
    expect(apply().disabled).toBe(true);
    expect(apply().getAttribute('data-reason')).toBe(why);
    const project = cam().project;
    fireEvent.click(apply());
    expect(cam().project).toBe(project);
    // twenty digits are not printed: the size that is no length for the page is "über 1.000.000"
    type(t('cam.raster.gap'), '99999999999999999999');
    expect(screen.getByTestId('cam-raster-refused').textContent).toBe(
      'Das Raster wäre über 1.000.000 mm breit, höchstens 20.000 mm',
    );
    type(t('cam.raster.gap'), '1e308');
    expect(screen.getByTestId('cam-raster-refused').textContent).toBe(
      'Das Raster wäre über 1.000.000 mm breit, höchstens 20.000 mm',
    );
    // rows are what is long: "hoch"
    type(t('cam.raster.columns'), '1');
    type(t('cam.raster.rows'), '2');
    type(t('cam.raster.gap'), '25000');
    expect(screen.getByTestId('cam-raster-refused').textContent).toBe(
      t('cam.raster.farHigh', { size: '25.040', limit: '20.000' }),
    );
    // a pitch the same, and the way back: a number that fits is a raster again, with its count
    fireEvent.click(screen.getByTestId('cam-raster-pitch'));
    type(t('cam.raster.pitch'), '1e20');
    expect(info().getAttribute('data-raster')).toBe('far');
    type(t('cam.raster.pitch'), '50');
    expect(info().getAttribute('data-raster')).toBe('ready');
    expect(apply().disabled).toBe(false);
  });

  it('says that nothing is copied where every selected part is hidden – and closes the button with the same words', () => {
    cam().setHidden(items()[0]!.id, true);
    render(<CamCard />);
    open();
    const why = t('cam.raster.hidden');
    expect(info().getAttribute('data-raster')).toBe('hidden');
    expect(screen.getByTestId('cam-raster-refused').textContent).toBe(why);
    expect(screen.queryByTestId('cam-raster-count')).toBeNull();
    expect(apply().disabled).toBe(true);
    expect(apply().getAttribute('data-reason')).toBe(why);
    const project = cam().project;
    fireEvent.click(apply());
    expect(cam().project).toBe(project);
    // shown again: a raster
    act(() => cam().setHidden(items()[0]!.id, false));
    expect(info().getAttribute('data-raster')).toBe('ready');
    expect(apply().disabled).toBe(false);
  });

  it('says that applying can take a moment from as many parts as it was measured to – and no sooner', () => {
    render(<CamCard />);
    open();
    type(t('cam.raster.rows'), '1');
    // 50 pieces add 49 parts, 51 add 50
    type(t('cam.raster.columns'), '50');
    expect(screen.queryByTestId('cam-raster-slow')).toBeNull();
    type(t('cam.raster.columns'), '51');
    expect(screen.getByTestId('cam-raster-slow').textContent).toBe(t('cam.raster.slow'));
    // a part is a row: three parts selected, 20 copies of each, are 57 – the same notice
    act(() => {
      cam().add([rectangle(100, 0, 10, 10)]);
      cam().add([rectangle(200, 0, 10, 10)]);
      cam().select('all');
    });
    // (another selection closes the panel: open it again – its numbers stay)
    open();
    type(t('cam.raster.columns'), '10');
    expect(screen.queryByTestId('cam-raster-slow')).toBeNull();
    type(t('cam.raster.columns'), '18');
    expect(screen.getByTestId('cam-raster-slow').textContent).toBe(t('cam.raster.slow'));
    // the places are one size: an overlap warning takes the place of the plain notes, it does not add to them
    fireEvent.click(screen.getByTestId('cam-raster-pitch'));
    type(t('cam.raster.pitch'), '5');
    expect(screen.getByTestId('cam-raster-overlap')).not.toBeNull();
    expect(screen.queryByTestId('cam-raster-slow')).toBeNull();
  });

  it('applies the raster: pieces beside the original, one step of undo, nothing selected, the panel gone', () => {
    render(<CamCard />);
    open();
    type(t('cam.raster.columns'), '3');
    type(t('cam.raster.rows'), '2');
    const steps = cam().past.length;
    fireEvent.click(apply());
    expect(items()).toHaveLength(6);
    expect(cam().past.length).toBe(steps + 1);
    expect(cam().selected).toBeNull();
    expect(draft().open).toBe(false);
    expect(screen.queryByTestId('cam-raster')).toBeNull();
    // the numbers stay for the next time
    expect([draft().columns, draft().rows]).toEqual([3, 2]);
    act(() => cam().undo());
    expect(items()).toHaveLength(1);
  });

  it('cancels with its own button and with the fold: the ghosts go, nothing is made', () => {
    render(<CamCard />);
    open();
    expect(draft().open).toBe(true);
    fireEvent.click(screen.getByTestId('cam-raster-cancel'));
    expect(draft().open).toBe(false);
    expect(items()).toHaveLength(1);
    open();
    expect(draft().open).toBe(true);
    open();
    expect(draft().open).toBe(false);
    expect(items()).toHaveLength(1);
  });

  it('is in the card of every kind of thing selected – a shape, a text, a group of several', () => {
    cam().addText('Hallo', { height: 10 });
    const text = items().at(-1)!.group;
    render(<CamCard />);
    cam().select(text);
    expect(within(screen.getByTestId('cam-arrange')).getByTestId('cam-raster').hidden).toBe(false);
    act(() => cam().select('all'));
    expect(within(screen.getByTestId('cam-arrange')).getByTestId('cam-raster').hidden).toBe(false);
  });

  it('is found by the quick search – "Raster", and the words of the tile it replaces – at its own place', () => {
    const entry = COMMANDS.find((c) => c.id === 'camRaster')!;
    expect(entry.title).toBe('cam.raster.title');
    expect(entry.anchor).toEqual(['cam-raster', 'cam-multi', 'cam-draw']);
    expect(COMMANDS.some((c) => c.id === 'shapeGrid')).toBe(false);
  });
});
