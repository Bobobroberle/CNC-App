// @vitest-environment jsdom
import { rectangle } from '@lowrider/cam';
import { act, cleanup, fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import { useRef } from 'react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { CamCard } from '../src/components/CamCard';
import { pinnedHeight, usePinnedHead } from '../src/components/usePinned';
import { de } from '../src/i18n/de';
import { en } from '../src/i18n/en';
import { t } from '../src/i18n';
import { holdStart } from '../src/lib/holds';
import { watchPointers } from '../src/lib/pointers';
import { useCam } from '../src/store/cam';
import { openCam } from '../src/store/camPlace';
import { useFlip } from '../src/store/flip';
import { useJob } from '../src/store/job';
import { headStyle } from './stickyHead';

// jsdom has no observers; the segmented controls want them
class Quiet {
  observe() {}
  unobserve() {}
  disconnect() {}
}
vi.stubGlobal('ResizeObserver', Quiet);

const cam = () => useCam.getState();
const items = () => cam().project!.items;

const rect = (top: number, height: number) =>
  ({ top, bottom: top + height, height, left: 0, right: 0, width: 0, x: 0, y: top }) as DOMRect;

/** A pointer event as jsdom can make it */
function fire(type: string, target: Element, pointerId: number) {
  const e = new Event(type, { bubbles: true, cancelable: true });
  Object.defineProperty(e, 'pointerId', { value: pointerId });
  target.dispatchEvent(e);
}

/**
 * The panel scrolls by itself after a gesture on the table: the case is read from the page – where the card of the
 * selection lies in the scroller, what is pinned above it, who has a finger down – and `revealDecision` says whether
 * the panel moves. jsdom has no layout: the boxes are the test's.
 */
describe('the panel brings the card into view after a tap on the table', () => {
  // The panel shows page y 100 … 500, its head (52 px) pins the top: what is at y ≥ 152 is in view
  let titleTop = -300;
  let stop: () => void;
  // every write to a scrollTop, in order (jsdom keeps the value; this says whether anything wrote to it at all)
  const scrolls: number[] = [];
  let mountWrites = 0;
  const stored = new WeakMap<Element, number>();
  let head: ReturnType<typeof headStyle>;
  beforeEach(() => {
    head = headStyle();
    scrolls.length = 0;
    Object.defineProperty(HTMLElement.prototype, 'scrollTop', {
      configurable: true,
      get(this: Element) {
        return stored.get(this) ?? 0;
      },
      set(this: Element, v: number) {
        scrolls.push(v);
        stored.set(this, v);
      },
    });
    cam().close();
    useJob.getState().unload();
    useFlip.getState().cancel();
    openCam();
    cam().add([rectangle(0, 0, 40, 30)]);
    cam().add([rectangle(60, 0, 40, 30)]);
    cam().select(items()[0]!.group);
    titleTop = -300;
    stop = watchPointers(window);
    vi.spyOn(Element.prototype, 'getBoundingClientRect').mockImplementation(function (
      this: Element,
    ) {
      if (this.classList.contains('panel-body')) return rect(100, 400);
      if (this.classList.contains('workspace-head')) return rect(100, 52);
      if (this.matches('[data-reveal="title"]')) return rect(titleTop, 40);
      if (this.matches('[data-reveal="fields"] [data-slot="field"]'))
        return rect(titleTop + 50, 60);
      return rect(0, 0);
    });
  });
  afterEach(() => {
    stop();
    head.remove();
    vi.restoreAllMocks();
    delete (HTMLElement.prototype as { scrollTop?: unknown }).scrollTop;
    document.body.innerHTML = '';
    cleanup();
  });

  /** The workspace in a scrolling panel, scrolled 1000 px down; `ask` makes the request a tap on the table makes */
  function shown(wrap: (inner: React.ReactNode) => React.ReactNode = (x) => x) {
    render(
      wrap(
        <aside className="panel">
          <div className="panel-body">
            <CamCard />
          </div>
        </aside>,
      ),
    );
    const body = document.querySelector<HTMLElement>('.panel-body')!;
    // (what wrote to a scroller while the card mounted – before the test scrolls it itself)
    mountWrites = scrolls.length;
    body.scrollTop = 1000;
    scrolls.length = 0;
    return body;
  }
  const ask = () => act(() => cam().requestReveal());

  it('scrolls the panel so that the title row lies a little under the pinned head – assigned, once', () => {
    const body = shown();
    ask();
    // the title lies at y −300; it should be at 100 + 52 + 8 = 160: the panel scrolls up by 460
    expect(body.scrollTop).toBe(1000 - 460);
  });

  it('counts nothing as pinned where the head scrolls away with the panel (a narrow sheet at its half rest): the title lies 8 px under the top of the panel', () => {
    head.set('static');
    const body = shown();
    ask();
    // the head's 52 px are no cover when it is not sticky: the title goes to 100 + 8, not to 100 + 52 + 8
    expect(body.scrollTop).toBe(1000 - 408);
    // and a title that lies in the part that shows – where it would be under the head if that were pinned – stays
    titleTop = 120;
    body.scrollTop = 1000;
    ask();
    expect(body.scrollTop).toBe(1000);
  });

  it('does nothing where the card is in view already', () => {
    const body = shown();
    titleTop = 200;
    ask();
    expect(body.scrollTop).toBe(1000);
  });

  it('does nothing while something is held (R3)', () => {
    const body = shown();
    const end = holdStart(() => undefined);
    ask();
    expect(body.scrollTop).toBe(1000);
    end();
    ask();
    expect(body.scrollTop).toBe(540);
  });

  it('does nothing while a finger is down on the panel – and does again once that finger is gone, however it ended (R3)', () => {
    const body = shown();
    const row = body.querySelector<HTMLElement>('.cam-name')!;
    // a finger resting on a row, another one tapping the table
    fire('pointerdown', row, 1);
    ask();
    expect(body.scrollTop).toBe(1000);
    // that finger scrolled the panel: it ends in a pointercancel, never a pointerup (touch-action: pan-y) – the flag
    // must not stick
    fire('pointercancel', row, 1);
    ask();
    expect(body.scrollTop).toBe(540);
  });

  it('does nothing while a second finger is down on the table (R3), nor while a gesture there is down (R6)', () => {
    const body = shown();
    document.body.insertAdjacentHTML(
      'beforeend',
      '<div class="table-view"><canvas id="c"></canvas></div>',
    );
    document.body.insertAdjacentHTML('beforeend', '<button id="outside">x</button>');
    // a finger on the table: its gesture is not over
    fire('pointerdown', document.getElementById('c')!, 5);
    ask();
    expect(body.scrollTop).toBe(1000);
    fire('pointerup', document.getElementById('c')!, 5);
    // a finger somewhere else (the tab row, a status bar button): a second finger
    fire('pointerdown', document.getElementById('outside')!, 6);
    ask();
    expect(body.scrollTop).toBe(1000);
    fire('pointerup', document.getElementById('outside')!, 6);
    ask();
    expect(body.scrollTop).toBe(540);
  });

  it('does nothing with the sheet at its peek, scrolls at half and at full, and never changes the sheet (R4)', () => {
    const level = (at: string) => (inner: React.ReactNode) => (
      <section data-slot="sheet" data-level={at}>
        {inner}
      </section>
    );
    let body = shown(level('peek'));
    ask();
    expect(body.scrollTop).toBe(1000);
    expect(document.querySelector('[data-slot="sheet"]')!.getAttribute('data-level')).toBe('peek');
    cleanup();
    body = shown(level('half'));
    ask();
    expect(body.scrollTop).toBe(540);
    expect(document.querySelector('[data-slot="sheet"]')!.getAttribute('data-level')).toBe('half');
  });

  it('a card that comes later answers for no request made before it was there', () => {
    // a request is made, and only then the panel is shown (the workspace was away: "Großbild", the series flow)
    ask();
    const body = shown();
    expect(mountWrites).toBe(0);
    expect(body.scrollTop).toBe(1000);
    ask();
    expect(body.scrollTop).toBe(540);
  });

  it("nothing but the request scrolls it: selecting, undo, keys' actions leave the panel where it is", () => {
    const body = shown();
    const [a, b] = items().map((i) => i.group) as [number, number];
    act(() => {
      cam().select(b);
      cam().select('all');
      cam().invertSelection();
      cam().toggleSelect(a);
      cam().selectAll();
      cam().duplicate();
      cam().undo();
      cam().select(null);
    });
    expect(body.scrollTop).toBe(1000);
  });
});

describe('the sticky head tells the panel how much of its top is pinned (--cam-pinned)', () => {
  const callbacks: (() => void)[] = [];
  let height = 52;
  let head: ReturnType<typeof headStyle>;
  /** The panel at the level the sheet has: what its style sheet would turn into `position: static` at `half` here is the test's `head.set` */
  function Head({ level }: { level?: string }) {
    const ref = usePinnedHead();
    const panel = (
      <div className="panel-body" data-testid="body">
        <div className="workspace-head" ref={ref} />
      </div>
    );
    return level ? (
      <section data-slot="sheet" data-level={level} data-testid="sheet">
        {panel}
      </section>
    ) : (
      panel
    );
  }
  const pinned = () => screen.getByTestId('body').style.getPropertyValue('--cam-pinned');
  beforeEach(() => {
    head = headStyle();
    callbacks.length = 0;
    height = 52;
    vi.stubGlobal(
      'ResizeObserver',
      class {
        constructor(cb: () => void) {
          callbacks.push(cb);
        }
        observe() {}
        disconnect() {}
      },
    );
    vi.spyOn(Element.prototype, 'getBoundingClientRect').mockImplementation(function (
      this: Element,
    ) {
      return this.classList.contains('workspace-head') ? rect(0, height) : rect(0, 0);
    });
  });
  afterEach(() => {
    head.remove();
    vi.restoreAllMocks();
    vi.stubGlobal('ResizeObserver', Quiet);
    cleanup();
  });

  it('writes the height on the panel, follows it when it grows, and takes it away with the head', () => {
    const { unmount } = render(<Head />);
    const body = screen.getByTestId('body');
    expect(body.style.getPropertyValue('--cam-pinned')).toBe('52px');
    // a bar added to the head, or a line that wraps
    height = 140;
    act(() => callbacks.forEach((cb) => cb()));
    expect(body.style.getPropertyValue('--cam-pinned')).toBe('140px');
    unmount();
    // (the panel outlives the workspace: nothing of it stays)
    expect(body.style.getPropertyValue('--cam-pinned')).toBe('');
  });

  it('reads the height once where there is no ResizeObserver', () => {
    vi.stubGlobal('ResizeObserver', undefined);
    render(<Head />);
    expect(screen.getByTestId('body').style.getPropertyValue('--cam-pinned')).toBe('52px');
  });

  it('writes 0px – not the height, and not nothing – where the head is not sticky and scrolls away with the panel', () => {
    head.set('static');
    height = 150;
    render(<Head />);
    // (an absent property would fall back to the 9.25 rem the style sheet assumes for the moment before it is measured)
    expect(pinned()).toBe('0px');
    expect(pinnedHeight(screen.getByTestId('body'))).toBe(0);
    head.set('sticky');
    expect(pinnedHeight(screen.getByTestId('body'))).toBe(150);
  });

  it('follows a head that turns from sticky to static (or back) at the same height – the observers of the head and of the panel, and the sheet’s level', async () => {
    height = 150;
    const { unmount } = render(<Head level="full" />);
    const body = screen.getByTestId('body');
    const sheet = screen.getByTestId('sheet');
    expect(pinned()).toBe('150px');
    // the container narrows below 700 px at the half rest: the style sheet makes the head static, its height is the same
    head.set('static');
    act(() => callbacks.forEach((cb) => cb()));
    expect(pinned()).toBe('0px');
    head.set('sticky');
    act(() => callbacks.forEach((cb) => cb()));
    expect(pinned()).toBe('150px');
    // the sheet's own rest changes: nothing resizes the head, the attribute is what tells
    head.set('static');
    act(() => sheet.setAttribute('data-level', 'half'));
    await waitFor(() => expect(pinned()).toBe('0px'));
    head.set('sticky');
    act(() => sheet.setAttribute('data-level', 'full'));
    await waitFor(() => expect(pinned()).toBe('150px'));
    // …and once the head is gone nothing watches the level any more (the panel outlives the workspace)
    unmount();
    expect(body.style.getPropertyValue('--cam-pinned')).toBe('');
    head.set('static');
    sheet.setAttribute('data-level', 'half');
    await Promise.resolve();
    await Promise.resolve();
    expect(body.style.getPropertyValue('--cam-pinned')).toBe('');
  });

  it('observes the panel as well as the head (a narrower container changes the one and not always the other)', () => {
    const watched: Element[] = [];
    vi.stubGlobal(
      'ResizeObserver',
      class {
        observe(el: Element) {
          watched.push(el);
        }
        disconnect() {}
      },
    );
    render(<Head />);
    expect(watched).toEqual([
      document.querySelector('.workspace-head'),
      document.querySelector('.panel-body'),
    ]);
  });

  it('writes nothing where the head has no panel to scroll it', () => {
    function Alone() {
      const ref = useRef<void>(null);
      void ref;
      const head = usePinnedHead();
      return <div className="workspace-head" ref={head} />;
    }
    expect(() => render(<Alone />)).not.toThrow();
  });
});

describe('the card of the selection: its order and its chips', () => {
  beforeEach(() => {
    cam().close();
    useJob.getState().unload();
    useFlip.getState().cancel();
    openCam();
  });
  afterEach(cleanup);

  /** Whether `a` comes before `b` in the page */
  const before = (a: Element, b: Element) =>
    Boolean(a.compareDocumentPosition(b) & Node.DOCUMENT_POSITION_FOLLOWING);
  const arrange = () => screen.getByTestId('cam-arrange');
  const button = (name: string) => within(arrange()).getByRole('button', { name });

  it('is name → the measures → Duplizieren, Löschen → Alles auswählen, Auswahl umkehren → the chips → "Fangen und Abstände" → the rest', () => {
    cam().addSketch({ type: 'rect', w: 60, h: 40, r: 0 });
    render(<CamCard />);
    const card = arrange();
    const order = [
      card.querySelector('[data-reveal="title"]')!,
      card.querySelector('[data-reveal="fields"]')!,
      button(t('cam.arrange.duplicate')),
      button(t('cam.arrange.remove')),
      button(t('cam.arrange.all')),
      button(t('cam.arrange.invert')),
      screen.getByTestId('cam-modes'),
      screen.getByTestId('cam-aids'),
      screen.getByTestId('cam-color'),
      button(t('cam.arrange.turnLeftLabel')),
      screen.getByTestId('cam-arrange-more'),
    ];
    for (let i = 1; i < order.length; i++) {
      expect(before(order[i - 1]!, order[i]!), `${i - 1} before ${i}`).toBe(true);
    }
    // the name row is the first thing in the card
    expect(card.firstElementChild).toBe(order[0]);
  });

  it('puts "Gruppieren" with the other buttons of the selection, above the chips; a text\'s block before its measures', () => {
    cam().add([rectangle(0, 0, 10, 10)]);
    cam().add([rectangle(30, 0, 10, 10)]);
    act(() => cam().select('all'));
    render(<CamCard />);
    expect(before(button(t('cam.arrange.invert')), button(t('cam.group.group')))).toBe(true);
    expect(before(button(t('cam.group.ungroup')), screen.getByTestId('cam-modes'))).toBe(true);
    cleanup();
    cam().close();
    openCam();
    cam().addText('Hallo', { height: 10 });
    render(<CamCard />);
    expect(
      before(
        screen.getByTestId('cam-text-block'),
        arrange().querySelector('[data-reveal="fields"]')!,
      ),
    ).toBe(true);
  });

  it('marks what the reveal measures: a title row, and a row of fields – for a text, the block of its words', () => {
    cam().addText('Hallo', { height: 10 });
    render(<CamCard />);
    const fields = [...arrange().querySelectorAll('[data-reveal="fields"]')];
    expect(fields).toHaveLength(2);
    // the first of them – the one the reveal reads – is the words, face and height
    expect(fields[0]!.getAttribute('data-testid')).toBe('cam-text-fields');
    expect(arrange().querySelectorAll('[data-reveal="title"]')).toHaveLength(1);
  });

  it('shows the three modes as chips in one row, each with its full name and its short word', () => {
    cam().addSketch({ type: 'rect', w: 60, h: 40, r: 0 });
    render(<CamCard />);
    const row = screen.getByTestId('cam-modes').firstElementChild!;
    expect(row.children).toHaveLength(3);
    const modes: [string, string][] = [
      ['cam.arrange.multi', 'cam.arrange.multiShort'],
      ['cam.arrange.marquee', 'cam.arrange.marqueeShort'],
      ['cam.arrange.measure', 'cam.arrange.measureShort'],
    ];
    for (const [i, [name, word]] of modes.entries()) {
      const box = within(arrange()).getByRole('checkbox', { name: t(name as 'cam.arrange.multi') });
      const chip = row.children[i]!;
      // the box lies in the chip, which is a label (the whole chip is the target), and names itself in full
      expect(chip.tagName).toBe('LABEL');
      expect(chip.contains(box)).toBe(true);
      expect(chip.textContent).toBe(t(word as 'cam.arrange.multiShort'));
      expect(chip.getAttribute('title')).toBe(t(name as 'cam.arrange.multi'));
    }
  });

  it('the visible word of a chip is in its accessible name, in German and in English (WCAG 2.5.3)', () => {
    for (const lang of [de, en]) {
      const a = lang.cam.arrange;
      for (const [word, name] of [
        [a.multiShort, a.multi],
        [a.marqueeShort, a.marquee],
        [a.measureShort, a.measure],
      ] as const) {
        expect(name.toLowerCase(), `${word} in ${name}`).toContain(word.toLowerCase());
      }
    }
  });

  it('puts what a mode that is on says below the chips, never in their row – the same three chips', () => {
    cam().addSketch({ type: 'rect', w: 60, h: 40, r: 0 });
    render(<CamCard />);
    const modes = screen.getByTestId('cam-modes');
    const row = modes.firstElementChild!;
    const box = (name: string) => within(arrange()).getByRole('checkbox', { name });
    fireEvent.click(box(t('cam.arrange.multi')));
    fireEvent.click(box(t('cam.arrange.marquee')));
    for (const id of ['cam-multi-hint', 'cam-marquee-hint']) {
      const hint = screen.getByTestId(id);
      expect(row.contains(hint)).toBe(false);
      expect(before(row, hint)).toBe(true);
    }
    fireEvent.click(box(t('cam.arrange.measure')));
    // (Messen ends the two others, and says what to do – below the row as well)
    expect(screen.queryByTestId('cam-multi-hint')).toBeNull();
    const hint = screen.getByTestId('cam-measure-hint');
    expect(row.contains(hint)).toBe(false);
    expect(modes.firstElementChild).toBe(row);
    expect(row.children).toHaveLength(3);
  });

  it('has the chips with nothing selected as well, under the way to "Alles auswählen"', () => {
    cam().addSketch({ type: 'rect', w: 60, h: 40, r: 0 });
    cam().select(null);
    render(<CamCard />);
    const card = arrange();
    expect(card.querySelector('[data-reveal="card"]')).toBeNull();
    expect(card.getAttribute('data-reveal')).toBeNull();
    expect(within(card).getAllByRole('checkbox')).toHaveLength(3);
    expect(before(button(t('cam.arrange.all')), screen.getByTestId('cam-modes'))).toBe(true);
    expect(before(screen.getByTestId('cam-modes'), screen.getByTestId('cam-aids'))).toBe(true);
  });
});

describe('a button of the card stays where the finger put it', () => {
  // The tapped button's top in the page: what the tap does to the card above it is the test's – the button is moved
  // 80 px down by the first change the store makes after the tap
  let buttonTop = 300;
  let named = '';
  const arrange = () => screen.getByTestId('cam-arrange');
  beforeEach(() => {
    cam().close();
    useJob.getState().unload();
    useFlip.getState().cancel();
    openCam();
    buttonTop = 300;
    vi.spyOn(Element.prototype, 'getBoundingClientRect').mockImplementation(function (
      this: Element,
    ) {
      return this.tagName === 'BUTTON' && this.textContent?.trim() === named
        ? rect(buttonTop, 48)
        : rect(0, 0);
    });
  });
  afterEach(() => {
    vi.restoreAllMocks();
    cleanup();
  });

  /** Taps the button `name` in a card whose selection `prepare` makes; returns where the panel stands after */
  function tap(name: string, prepare: () => void) {
    prepare();
    named = name;
    render(
      <div className="panel-body">
        <CamCard />
      </div>,
    );
    const body = document.querySelector<HTMLElement>('.panel-body')!;
    body.scrollTop = 100;
    const stop = useCam.subscribe((s, prev) => {
      if (s.project !== prev.project || s.selected !== prev.selected) buttonTop = 380;
    });
    fireEvent.click(within(arrange()).getByRole('button', { name: new RegExp(`^${name}$`) }));
    stop();
    return body.scrollTop;
  }
  const two = () => {
    cam().add([rectangle(0, 0, 40, 30)]);
    cam().add([rectangle(60, 0, 40, 30)]);
  };

  // Each button that can change what stands above it: the card follows the button by the difference – or the
  // button would have left the finger
  const cases: [string, () => void][] = [
    [
      'Alles auswählen',
      () => {
        two();
        cam().select(items()[0]!.group);
      },
    ],
    [
      'Auswahl umkehren',
      () => {
        two();
        cam().select(items()[0]!.group);
      },
    ],
    [
      'Duplizieren',
      () => {
        two();
        cam().select(items()[0]!.group);
      },
    ],
    [
      'Gruppieren',
      () => {
        two();
        cam().select('all');
      },
    ],
    [
      'Gruppierung aufheben',
      () => {
        cam().add([rectangle(0, 0, 40, 30), rectangle(60, 0, 40, 30)]);
        cam().select(items()[0]!.group);
      },
    ],
  ];
  it.each(cases)(
    '"%s": the panel follows the button by what the tap changed above it',
    (name, prepare) => {
      expect(tap(name, prepare)).toBe(180);
    },
  );

  it('a tap that changes nothing above the button moves nothing', () => {
    two();
    cam().select(items()[0]!.group);
    render(
      <div className="panel-body">
        <CamCard />
      </div>,
    );
    const body = document.querySelector<HTMLElement>('.panel-body')!;
    body.scrollTop = 100;
    // (the geometry stays: no `named` button moves)
    named = '';
    fireEvent.click(within(arrange()).getByRole('button', { name: 'Auswahl umkehren' }));
    expect(body.scrollTop).toBe(100);
  });
});
