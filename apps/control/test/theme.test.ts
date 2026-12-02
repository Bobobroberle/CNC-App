import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';

// The tokens of both themes, held against DESIGN.md §7: text ≥ 7:1, controls ≥ 4.5:1, and the
// stage pictures get plain colours in each theme. Read from the stylesheet itself.

const css = readFileSync(join(__dirname, '../src/styles/theme.css'), 'utf8');

/** The custom properties of the first rule that starts with `selector {` (plain hex values only). */
function tokens(selector: string): Record<string, string> {
  const start = css.indexOf(`\n${selector} {`);
  expect(start, selector).toBeGreaterThan(-1);
  const body = css.slice(start, css.indexOf('\n}', start));
  return Object.fromEntries(
    [...body.matchAll(/(--[\w-]+):\s*(#[0-9a-f]{6})\b/gi)].map((m) => [m[1]!, m[2]!]),
  );
}

const light = tokens(':root');
// Dark overrides what it changes; what it does not say stays as in :root.
const dark = { ...light, ...tokens('.dark') };

function luminance(hex: string): number {
  const channel = (i: number) => {
    const c = parseInt(hex.slice(i, i + 2), 16) / 255;
    return c <= 0.03928 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4;
  };
  return 0.2126 * channel(1) + 0.7152 * channel(3) + 0.0722 * channel(5);
}

/** `fg` laid over `bg` at `alpha`, as the browser blends it (sRGB, per channel) */
function mix(fg: string, bg: string, alpha: number): string {
  const channel = (hex: string, i: number) => parseInt(hex.slice(i, i + 2), 16);
  const out = [1, 3, 5].map((i) =>
    Math.round(channel(fg, i) * alpha + channel(bg, i) * (1 - alpha))
      .toString(16)
      .padStart(2, '0'),
  );
  return `#${out.join('')}`;
}

function contrast(a: string, b: string): number {
  const [hi, lo] = [luminance(a), luminance(b)].sort((x, y) => y - x) as [number, number];
  return (hi + 0.05) / (lo + 0.05);
}

describe.each([
  ['dark', dark],
  ['light', light],
])('the %s theme', (name, theme) => {
  const on = (fg: string, bg: string) => contrast(theme[fg]!, theme[bg]!);

  it('writes text at 7:1 or more on the page, on cards and on raised surfaces', () => {
    for (const surface of ['--background', '--card', '--popover']) {
      expect(on('--foreground', surface), surface).toBeGreaterThanOrEqual(7);
    }
  });

  it('keeps secondary text and the signs of a state readable (4.5:1)', () => {
    for (const surface of ['--background', '--card', '--popover']) {
      expect(on('--muted-foreground', surface), surface).toBeGreaterThanOrEqual(4.5);
    }
    for (const sign of [
      '--success-foreground',
      '--warning-foreground',
      '--destructive-foreground',
      '--info-foreground',
      '--probe-foreground',
    ]) {
      expect(on(sign, '--card'), sign).toBeGreaterThanOrEqual(4.5);
    }
  });

  it('keeps the number in force in a field that holds none of its own – its placeholder in the bar – at 4.5:1 on the field', () => {
    // (the number input is `--background` in the light theme and `--input` at 32 % over it in the dark one)
    const field =
      name === 'dark'
        ? mix(theme['--input']!, theme['--background']!, 0.32)
        : theme['--background']!;
    expect(contrast(theme['--muted-foreground']!, field)).toBeGreaterThanOrEqual(4.5);
  });

  it('labels its solid controls at 4.5:1: the primary action, a confirmed state, NOT-HALT', () => {
    expect(on('--primary-foreground', '--primary')).toBeGreaterThanOrEqual(4.5);
    expect(on('--on-solid', '--success')).toBeGreaterThanOrEqual(4.5);
    expect(on('--on-solid', '--warning')).toBeGreaterThanOrEqual(4.5);
    expect(contrast('#ffffff', theme['--estop']!)).toBeGreaterThanOrEqual(4.5);
    expect(contrast('#ffffff', theme['--estop-pressed']!)).toBeGreaterThanOrEqual(4.5);
  });

  it('writes the text of a row of the drawing list at 7:1 on the fill of a row and of a selected one', () => {
    // The word of a hidden part ("ausgeblendet") says the state; the muted colour is 3.6:1 on the selected fill
    for (const fill of ['--muted', '--input']) {
      expect(on('--foreground', fill), fill).toBeGreaterThanOrEqual(7);
    }
  });

  it('gives the stage pictures plain colours, the cut never in red', () => {
    for (const name of [
      '--stage-bg',
      '--stage-grid',
      '--stage-text',
      '--stage-rapid',
      '--stage-air',
      '--stage-cut',
      '--stage-done',
      '--stage-current',
      '--stage-select',
    ]) {
      expect(theme[name], name).toMatch(/^#[0-9a-f]{6}$/i);
    }
    // "Im Material" is the accent; red belongs to faults, alarms and NOT-HALT.
    expect(theme['--stage-cut']).toBe(theme['--primary']);
    expect(theme['--stage-cut']).not.toBe(theme['--destructive']);
    // The toolpath stands out from the ground it is drawn on.
    expect(on('--stage-cut', '--stage-bg')).toBeGreaterThanOrEqual(4.5);
    expect(on('--stage-text', '--stage-bg')).toBeGreaterThanOrEqual(7);
  });

  it('sets the numbers on the picture – the gaps, the measurement – at 7:1, and its lines at 4.5:1, on the ground', () => {
    // The words are drawn on a light wash of `--stage-bg` in the text colour; the lines of two equal gaps and the
    // points of a measurement are in the selection colour – a colour for lines and dots, not for words
    expect(on('--stage-text', '--stage-bg')).toBeGreaterThanOrEqual(7);
    expect(on('--stage-select', '--stage-bg')).toBeGreaterThanOrEqual(4.5);
    // …and the selection colour is no colour of a fault
    expect(theme['--stage-select']).not.toBe(theme['--destructive']);
  });
});

describe.each([
  ['dark', dark],
  ['light', light],
])('the colour groups of a drawing, %s theme', (_name, theme) => {
  const GROUPS = ['--stage-group-a', '--stage-group-b', '--stage-group-c', '--stage-group-d'];
  const on = (fg: string, bg: string) => contrast(theme[fg]!, theme[bg]!);

  it('are plain colours the canvas can read, four of them', () => {
    for (const name of GROUPS) expect(theme[name], name).toMatch(/^#[0-9a-f]{6}$/i);
    expect(new Set(GROUPS.map((name) => theme[name])).size).toBe(4);
  });

  it('read as lines at 4.5:1 on the ground of the table and on the cards, where the swatch of a pill sits', () => {
    for (const name of GROUPS) {
      expect(on(name, '--stage-bg'), `${name} on the stage`).toBeGreaterThanOrEqual(4.5);
      expect(on(name, '--card'), `${name} on a card`).toBeGreaterThanOrEqual(4.5);
    }
  });

  it('are not the very same colour (hex equality only – no distance) as any colour that means something: a fault, the selection, the cut, done, the current, the primary action; the letter is the carrier', () => {
    const MEANING = [
      '--destructive',
      '--stage-select',
      '--stage-cut',
      '--stage-done',
      '--stage-current',
      '--primary',
      '--success',
      '--warning',
      '--probe',
      '--stage-text',
      '--stage-muted',
    ];
    // (a check of identity, not of how far apart they look: orange A is close to the amber of "current" – the catalog entry
    // cam-col4 has the distances – and that is why a part's letter, not its colour, names the group)
    for (const name of GROUPS) {
      for (const meaning of MEANING) {
        expect(theme[name], `${name} / ${meaning}`).not.toBe(theme[meaning]);
      }
    }
  });

  it('leave the letter that names them the carrier: the text colour on the card is 7:1 and on a wash of the ground too', () => {
    // the pill's letter is `--foreground` on `--card`; on the table it is `--stage-text` on a wash of `--stage-bg`
    expect(on('--foreground', '--card')).toBeGreaterThanOrEqual(7);
    expect(on('--stage-text', '--stage-bg')).toBeGreaterThanOrEqual(7);
  });
});

describe.each([
  ['dark', dark],
  ['light', light],
])('the letters of the zero mark on the table, %s theme', (_name, theme) => {
  const AXES = ['x', 'y', 'z'] as const;
  const on = (fg: string, bg: string) => contrast(theme[fg]!, theme[bg]!);

  it('are plain colours the canvas can read – and exactly the colours of the axes in the DRO and on the jog keys', () => {
    for (const axis of AXES) {
      expect(theme[`--stage-axis-${axis}`], axis).toMatch(/^#[0-9a-f]{6}$/i);
      expect(theme[`--stage-axis-${axis}`], axis).toBe(theme[`--axis-${axis}`]);
    }
    expect(new Set(AXES.map((axis) => theme[`--stage-axis-${axis}`])).size).toBe(3);
  });

  it('read as letters on their rim at 4.5:1 on the ground of the table and on a card', () => {
    // (the letter X, Y or Z is the carrier, the colour agrees: a state never by colour alone – so 4.5:1 for a line, not 7:1 for words)
    for (const axis of AXES) {
      expect(
        on(`--stage-axis-${axis}`, '--stage-bg'),
        `${axis} on the stage`,
      ).toBeGreaterThanOrEqual(4.5);
      expect(on(`--stage-axis-${axis}`, '--card'), `${axis} on a card`).toBeGreaterThanOrEqual(4.5);
    }
  });

  it('leave the one red of the stage to the X: no other token of the stage equals the colour of a fault', () => {
    const red = Object.keys(theme).filter(
      (name) => name.startsWith('--stage-') && theme[name] === theme['--destructive'],
    );
    expect(red.filter((name) => name !== '--stage-axis-x')).toEqual([]);
  });

  it('give the label’s words the text colour, 7:1 on the ground – the grey of the arrows is for lines', () => {
    // the words of "Nullpunkt G54" are `c.tool` (= --stage-text) on a rim of the ground; the arrows and the machine zero's ring are
    // `c.axis` (= --stage-muted), a line at 4.5:1
    expect(on('--stage-text', '--stage-bg')).toBeGreaterThanOrEqual(7);
    expect(on('--stage-muted', '--stage-bg')).toBeGreaterThanOrEqual(4.5);
  });
});

describe('the pill that carries a colour in the list', () => {
  const rooms = readFileSync(join(__dirname, '../src/styles/rooms.css'), 'utf8');
  const rule = (selector: string) =>
    [...rooms.matchAll(/([^{}]*)\{([^{}]*)\}/g)]
      .map((m) => ({ selector: m[1]!.replace(/\/\*[\s\S]*?\*\//g, '').trim(), body: m[2]! }))
      .find((r) => r.selector === selector)?.body;

  it('has a fixed size, writes its letter in the text colour on the card’s fill, and frames itself in the colour', () => {
    const body = rule('.cam-color-pill')!;
    expect(body).toMatch(/width:\s*1\.75rem/);
    expect(body).toMatch(/height:\s*1\.75rem/);
    expect(body).toMatch(/color:\s*var\(--foreground\)/);
    expect(body).toMatch(/background:\s*var\(--card\)/);
    expect(body).toMatch(/border:[^;]*var\(--swatch/);
    // no opacity anywhere in it (it would fall below the contrast of the guide), and it is no taller than a line
    expect(body).not.toMatch(/opacity/);
  });

  it('takes the swatch of each colour from the token of the same letter', () => {
    for (const id of ['a', 'b', 'c', 'd']) {
      expect(rule(`.cam-color-pill[data-color='${id}']`), id).toMatch(
        new RegExp(`--swatch:\\s*var\\(--stage-group-${id}\\)`),
      );
    }
  });
});

describe.each([
  ['dark', dark],
  ['light', light],
])('the swatches of the table’s legend, %s theme', (_name, theme) => {
  const on = (fg: string, bg: string) => contrast(theme[fg]!, theme[bg]!);
  // the lines the legend adds in the drawing workspace: the drawn line, the selection, hidden parts, the colour groups
  // (the toolpath's five colours are the legend of old and are not held here: `--stage-rapid` is a light grey by design)
  const SWATCHES = [
    '--stage-text',
    '--stage-select',
    '--stage-muted',
    '--stage-group-a',
    '--stage-group-b',
    '--stage-group-c',
    '--stage-group-d',
  ];

  it('read at 4.5:1 on the cards the legend’s glass is made of and on the ground of the table', () => {
    for (const name of SWATCHES) {
      expect(on(name, '--card'), `${name} on a card`).toBeGreaterThanOrEqual(4.5);
      expect(on(name, '--stage-bg'), `${name} on the stage`).toBeGreaterThanOrEqual(4.5);
    }
  });

  it('write the words of an entry in the text colour on the card at 7:1', () => {
    expect(on('--foreground', '--card')).toBeGreaterThanOrEqual(7);
  });
});

describe('the legend of the table view in the style sheet', () => {
  const stage = readFileSync(join(__dirname, '../src/styles/stage.css'), 'utf8');
  const rules = [...stage.matchAll(/([^{}]*)\{([^{}]*)\}/g)].map((m) => ({
    selector: m[1]!.replace(/\/\*[\s\S]*?\*\//g, '').trim(),
    body: m[2]!,
  }));
  const rule = (selector: string) => rules.find((r) => r.selector === selector)?.body;

  it('sets its words in 14 px, the smallest text of DESIGN.md §7, in the box and in the list', () => {
    expect(rule('.legend')).toMatch(/font-size:\s*0\.875rem/);
    expect(rule('.legend-list')).toMatch(/font-size:\s*0\.875rem/);
  });

  it('keeps its right edge clear of both the left it starts from and what lies at the right – today’s 164 px, and the column of the view’s buttons in the drawing workspace', () => {
    const box = rule('.legend')!;
    expect(box).toMatch(/left:\s*var\(--legend-left,\s*0\.5rem\)/);
    expect(box).toMatch(
      /max-width:\s*calc\(100% - var\(--legend-left,\s*0\.5rem\) - var\(--legend-right,\s*164px\)\)/,
    );
    // a button's width, the two margins of the column (0.5rem each side) and a gap of 1rem – read from the token
    expect(rule('.legend[data-cluster]')).toMatch(
      /--legend-right:\s*calc\(var\(--target\)\s*\+\s*1\.5rem\)/,
    );
  });

  it('draws the swatch of every pattern the legend hands out, each in the colour of the token of its name', () => {
    for (const line of ['solid', 'dash', 'dotted', 'phantom']) {
      expect(rule(`.legend-swatch[data-line='${line}']`), line).toBeTruthy();
    }
    const tokens: Record<string, string> = {
      select: '--stage-select',
      muted: '--stage-muted',
      rapid: '--stage-rapid',
      air: '--stage-air',
      cut: '--stage-cut',
      done: '--stage-done',
      current: '--stage-current',
      a: '--stage-group-a',
      b: '--stage-group-b',
      c: '--stage-group-c',
      d: '--stage-group-d',
    };
    for (const [color, token] of Object.entries(tokens)) {
      expect(rule(`.legend-swatch[data-color='${color}']`), color).toMatch(
        new RegExp(`--swatch:\\s*var\\(${token}\\)`),
      );
    }
    // the text colour is what a swatch is without a colour of its own
    expect(rule('.legend-swatch')).toMatch(/--swatch:\s*var\(--stage-text\)/);
  });

  it('lets no swatch fade: no opacity in any rule of it (a faint line would fall below 4.5:1)', () => {
    for (const r of rules.filter((x) => x.selector.startsWith('.legend-swatch'))) {
      expect(r.body, r.selector).not.toMatch(/opacity/);
    }
  });

  it('draws the swatch of a thin line 2 px, the others 3 – one box for every pattern, so no row differs by its swatch', () => {
    expect(rule('.legend-swatch')).toMatch(/height:\s*var\(--swatch-h,\s*3px\)/);
    expect(rule('.legend-swatch[data-thin]')).toMatch(/--swatch-h:\s*2px/);
    // the phantom line's stripe takes the same height, not a number of its own
    expect(rule(`.legend-swatch[data-line='phantom']`)).toMatch(
      /var\(--swatch-h,\s*2px\)\s*no-repeat/,
    );
  });

  it('sets the colour groups as plain inline content like every other entry – a flex box made the row 4 px taller and the letters sit low', () => {
    const group = rule('.legend-group')!;
    expect(group).not.toMatch(/display:\s*(inline-)?flex/);
    expect(group).not.toMatch(/align-items/);
    expect(group).toMatch(/white-space:\s*nowrap/);
  });
});

describe('the two themes', () => {
  it('use the tokens of DESIGN.md for dark', () => {
    expect(dark).toMatchObject({
      '--background': '#0f1115',
      '--card': '#171a21',
      '--popover': '#20242d',
      '--border': '#2c313c',
      '--foreground': '#e8eaed',
      '--muted-foreground': '#9aa0a6',
      '--primary': '#3b82f6',
      '--success': '#22c55e',
      '--warning': '#f59e0b',
      '--destructive': '#ef4444',
      '--probe': '#a855f7',
      '--axis-x': '#ef4444',
      '--axis-y': '#22c55e',
      '--axis-z': '#3b82f6',
      '--axis-a': '#f59e0b',
    });
  });

  it('differ where it matters: the ground, the text, the stage', () => {
    for (const name of ['--background', '--foreground', '--card', '--stage-bg', '--stage-text']) {
      expect(light[name], name).not.toBe(dark[name]);
    }
  });
});

describe('a hidden part in the list of a drawing', () => {
  const rooms = readFileSync(join(__dirname, '../src/styles/rooms.css'), 'utf8');
  // The rules whose selector names a hidden row: `selector { body }`
  const rules = [...rooms.matchAll(/([^{}]*hidden-part[^{}]*)\{([^{}]*)\}/g)].map((m) => ({
    selector: m[1]!.replace(/\/\*[\s\S]*?\*\//g, '').trim(),
    body: m[2]!,
  }));

  it('is never faded: half-transparent text and controls fall below 7:1 and 4.5:1 (measured at 0.7)', () => {
    expect(rules.length).toBeGreaterThan(0);
    for (const rule of rules) expect(rule.body, rule.selector).not.toMatch(/opacity/);
  });

  it('is set apart by an outline of another kind, not by the strength of what is in it', () => {
    const row = rules.find((r) => r.selector === '.cam-row.hidden-part');
    expect(row?.body).toMatch(/border-style:\s*dashed/);
  });
});

describe('the words of the bar of the selection and of a row of the list', () => {
  // The bar's rules are in `cambar.css` (the top bar of the drawing workspace, Layout M); the row's summary is in `rooms.css`
  const sheet = (file: string) => readFileSync(join(__dirname, '../src/styles', file), 'utf8');
  const cambar = sheet('cambar.css');
  const rooms = sheet('rooms.css');
  // Every rule whose selector names the bar or the summary of a row – also inside a container query: `selector { body }`
  const rulesIn = (text: string) =>
    [...text.matchAll(/([^{}]*\.cam-(?:bar|summary)[^{}]*)\{([^{}]*)\}/g)].map((m) => ({
      selector: m[1]!.replace(/\/\*[\s\S]*?\*\//g, '').trim(),
      body: m[2]!,
    }));
  const barRules = rulesIn(cambar);
  const rules = [...barRules, ...rulesIn(rooms)];
  const bodyOf = (selector: string) => rules.find((r) => r.selector === selector)?.body;
  // (the depth's field and the size's share one rule: the number in force is the same word in both)
  const PLACEHOLDER =
    ".cam-bar-field [data-slot='input']::placeholder,\n.cam-bar-sizef [data-slot='input']::placeholder";

  it('keep the rules of the bar in cambar.css, none of them in rooms.css any more', () => {
    expect(barRules.length).toBeGreaterThan(10);
    expect(rulesIn(rooms).every((r) => !/\.cam-bar/.test(r.selector))).toBe(true);
  });

  it('are the plain text colour – the muted one is 3.6:1 on the fill of a selected row – and never faded', () => {
    // the bar sets the colour once for everything in it (its words, its captions, its sentences), a row's summary for itself
    for (const selector of ['.cam-bar', '.cam-summary']) {
      const body = bodyOf(selector);
      expect(body, selector).toBeDefined();
      expect(body, selector).toMatch(/color:\s*var\(--foreground\)/);
    }
    expect(rules.length).toBeGreaterThan(10);
    for (const rule of rules) {
      expect(rule.body, rule.selector).not.toMatch(/opacity/);
      // (the one exception: the number in force in the field, below)
      if (rule.selector === PLACEHOLDER) continue;
      expect(rule.body, rule.selector).not.toMatch(/muted/);
    }
  });

  it('lays the number in force in the field – its placeholder – in the muted colour at its full strength, never faded', () => {
    // the field's usual 72 % of it is 3.65:1 (light) / 3.9:1 (dark); in the one-row bar this is the only place the number stands
    const body = bodyOf(PLACEHOLDER);
    expect(body).toBeDefined();
    expect(body).toMatch(/color:\s*var\(--muted-foreground\)\s*;/);
    expect(body).not.toMatch(/color-mix|opacity|rgba?\(|\/\s*\d/);
  });

  it('is as tall in every state through one token – one row, a target high, set in one rule and nowhere else', () => {
    // the one class sets the height from the token, in every state of the bar (nothing else in the sheet sets it)
    // (anchored: `min-height: var(--cam-bar-h)` must not pass for the one fixed height)
    expect(bodyOf('.cam-bar')).toMatch(/(?:^|[;{\s])height:\s*var\(--cam-bar-h\)/);
    expect(bodyOf('.cam-bar')).toMatch(/--cam-bar-h:\s*var\(--target\)\s*;/);
    // no second value of the token: the bar is one row at every width (the tiers drop items, they never make it taller)
    expect(barRules.filter((r) => /--cam-bar-h:/.test(r.body))).toHaveLength(1);
    // no other rule changes the height of the bar
    for (const rule of rules) {
      if (/(?:^|[^-])height:/.test(rule.body)) {
        expect(rule.selector === '.cam-bar', rule.selector).toBe(true);
      }
    }
  });

  it('puts nothing of the old head into the bar: no grid areas, no panel container, no sticky pin', () => {
    expect(cambar).not.toMatch(
      /grid-area|grid-template|@container cam-workspace|position:\s*sticky|--cam-pinned/,
    );
  });
});

describe('the head of the series flow’s panel – the only head of a workspace left', () => {
  // The drawing workspace has no panel head any more (its way back, bar, undo and redo are the top bar of the chrome, `cambar.css`);
  // the series flow still has a panel beside the picture, with a plain sticky head – a row, a title – that nothing of the
  // drawing's old head may reach.
  const styles = (file: string) => readFileSync(join(__dirname, '../src/styles', file), 'utf8');
  const components = (file: string) =>
    readFileSync(join(__dirname, '../src/components', file), 'utf8');
  const rooms = styles('rooms.css');
  const shell = styles('shell.css');
  const camchrome = styles('camchrome.css');
  const cambar = styles('cambar.css');

  /** The text between the braces of the first block that opens with `head` */
  function block(text: string, head: string): string {
    const start = text.indexOf(head);
    expect(start, head).toBeGreaterThan(-1);
    let depth = 0;
    for (let i = text.indexOf('{', start); i < text.length; i++) {
      if (text[i] === '{') depth++;
      else if (text[i] === '}' && --depth === 0) return text.slice(text.indexOf('{', start) + 1, i);
    }
    throw new Error(`no end of ${head}`);
  }

  it('is the plain `.workspace-head` of the series flow, and no class of the drawing’s old head is left anywhere', () => {
    expect(components('SeriesCard.tsx')).toMatch(/className="workspace-head"/);
    for (const [name, text] of [
      ['CamCard.tsx', components('CamCard.tsx')],
      ['SeriesCard.tsx', components('SeriesCard.tsx')],
      ['rooms.css', rooms],
      ['shell.css', shell],
      ['camchrome.css', camchrome],
      ['cambar.css', cambar],
    ] as const) {
      expect(text, name).not.toMatch(/cam-workspace-head/);
    }
    // the panel's container is not queried by the drawing any more: no rule of the style sheets asks it
    for (const [name, text] of [
      ['rooms.css', rooms],
      ['shell.css', shell],
      ['camchrome.css', camchrome],
      ['cambar.css', cambar],
    ] as const) {
      expect(text, name).not.toMatch(/@container cam-workspace/);
    }
  });

  it('keeps the head a row – one row at every width, no grid, no areas, no clip', () => {
    expect(block(rooms, '\n.workspace-head {')).toMatch(/display:\s*flex/);
    expect(block(rooms, '\n.workspace-head {')).toMatch(/position:\s*sticky/);
    expect(block(rooms, '\n.workspace-head {')).not.toMatch(/grid-/);
    expect(block(rooms, '\n.workspace-head h2 {')).toMatch(/flex:\s*1/);
    expect(block(rooms, '\n.workspace-head h2 {')).not.toMatch(
      /grid-area|clip-path|position:\s*absolute/,
    );
  });

  it('has no rule that unpins the head at the half rest of a sheet any more, and nothing of the old reveal – no mark, no pinned token – is left in the chrome', () => {
    // (the half rest of a sheet no longer unpins a head of two lines: the series flow's head is one row at every width)
    expect(shell).not.toMatch(/\.workspace-head/);
    expect(rooms).not.toMatch(/data-reveal/);
    expect(camchrome).not.toMatch(/data-reveal|--cam-pinned/);
  });

  it('puts nothing in the top bar or the chrome that fades or mutes the bar: no opacity, no muted colour (the placeholder excepted)', () => {
    // Every rule of cambar.css and camchrome.css whose selector names the top bar, the bar of the selection or the buttons
    // of the row – the words of the bar are the plain text colour, and no rule fades anything (the number in force in a field
    // is the one exception, held by the describe above)
    const PLACEHOLDER = '::placeholder';
    for (const [name, text] of [
      ['cambar.css', cambar],
      ['camchrome.css', camchrome],
    ] as const) {
      const rules = [
        ...text.matchAll(/([^{}]*\.cam-(?:bar|topbar|top|head-)[^{}]*)\{([^{}]*)\}/g),
      ].map((m) => ({ selector: m[1]!.replace(/\/\*[\s\S]*?\*\//g, '').trim(), body: m[2]! }));
      expect(rules.length, name).toBeGreaterThan(5);
      for (const rule of rules) {
        expect(rule.body, `${name}: ${rule.selector}`).not.toMatch(/opacity/);
        if (rule.selector.includes(PLACEHOLDER)) continue;
        expect(rule.body, `${name}: ${rule.selector}`).not.toMatch(/muted/);
      }
    }
  });
});
