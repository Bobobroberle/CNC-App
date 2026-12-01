import { beforeEach, describe, expect, it, vi } from 'vitest';
import type { WorkspaceViolation } from '@lowrider/gcode-core';
import type { MachineProfile } from '../src/lib/profile';
import { forgetTravelPlans, travelViolations } from '../src/lib/workspace';

// What the check costs is what it parses and interprets: every call into the two is counted, with
// the lines it was given (the library's own calls inside `interpret` are not seen: they bind inside).
const cost = vi.hoisted(() => ({ parsed: 0, interpreted: 0, runs: 0 }));
vi.mock('@lowrider/gcode-core', async (importOriginal) => {
  const real = await importOriginal<typeof import('@lowrider/gcode-core')>();
  return {
    ...real,
    parseProgram: (text: string) => {
      const lines = real.parseProgram(text);
      cost.parsed += lines.length;
      return lines;
    },
    interpret: (input: string | unknown[], options?: unknown) => {
      cost.runs++;
      cost.interpreted += typeof input === 'string' ? real.splitLines(input).length : input.length;
      return real.interpret(input as never, options as never);
    },
  };
});

type Travel = MachineProfile['travel'];
const TRAVEL: Travel = {
  x: { min: 3, max: 1223 },
  y: { min: 3, max: 2443 },
  z: { min: -297, max: 3 },
};
const profile = (travel: Travel = TRAVEL, hasRotary = false) => ({ travel, hasRotary });

/** The check as it was before it was prepared: one pass over the whole program, nothing kept. */
async function reference(
  text: string,
  p: ReturnType<typeof profile>,
  wco: readonly number[],
  mpos: readonly number[],
): Promise<WorkspaceViolation[]> {
  const real = await vi.importActual<typeof import('@lowrider/gcode-core')>('@lowrider/gcode-core');
  const vec = (v: readonly number[]) => ({
    x: v[0] ?? 0,
    y: v[1] ?? 0,
    z: v[2] ?? 0,
    a: v[3] ?? 0,
  });
  const offset = vec(wco);
  const { segments } = real.interpret(text, {
    initialPosition: vec(mpos),
    wcsOffsets: Array.from({ length: 6 }, () => offset),
    rotaryAxis: p.hasRotary,
  });
  return real.checkWorkspace(segments, {
    min: { x: p.travel.x.min, y: p.travel.y.min, z: p.travel.z.min },
    max: { x: p.travel.x.max, y: p.travel.y.max, z: p.travel.z.max },
  });
}

/** A CAM-like program: preamble, an approach from wherever the machine stands, then n cuts. */
function camProgram(cuts: number): string {
  const lines = [
    '(LowRider Control CAM: test)',
    'G21 G90 G17 G94',
    'G0 Z5',
    'M3 S18000',
    'G0 X10 Y10',
  ];
  for (let i = 0; i < cuts; i++) {
    const x = 20 + (i % 10) * 50;
    const y = 20 + Math.floor(i / 10) * 30;
    lines.push(`G0 X${x} Y${y}`, 'G1 Z-1 F300', `G1 X${x + 30} F1000`, `G1 Y${y + 10}`, 'G0 Z5');
  }
  lines.push('M5', 'M30');
  return lines.join('\n');
}

const STARTS = [
  [0, 0, 0],
  [160, 140, -60],
  [3, 3, 3],
  [1223, 2443, -297],
  [-50, 5000, 40],
  [10, 10, 5],
  [99.5, 40.2, -3.3, 12],
];
const OFFSETS = [
  [0, 0, 0],
  [30, 30, -30],
  [-20, 1500, 0, 5],
  [1200, 2400, 100],
];

beforeEach(() => {
  forgetTravelPlans();
  cost.parsed = cost.interpreted = cost.runs = 0;
});

describe('the travel check is the same answer as one pass over the whole program', () => {
  const programs: Record<string, string> = {
    'a CAM program': camProgram(40),
    'a Z move first, then X and Y':
      'G90\nG0 Z5\nG0 X10 Y10\nG1 Z-1 F100\nG1 X50\nG1 Y50\nG0 Z5\nG0 X1500 Y10\nG0 X0\nM30',
    'axes one by one before everything is set': [
      'G90',
      'G0 X10',
      'G0 Y20',
      'G0 Z5',
      ...Array.from({ length: 12 }, (_, i) => `G1 X${i * 5} Y${i * 3} Z${-i} F100`),
    ].join('\n'),
    'incremental moves from the start to the end': [
      'G91',
      ...Array.from({ length: 12 }, () => 'G0 X5 Y5'),
    ].join('\n'),
    'an arc that begins where the machine stands': [
      'G90 G17',
      'G0 Z5',
      'G2 X10 Y0 R3 F100',
      ...Array.from({ length: 14 }, (_, i) => `G1 X${i * 2} Y${i}`),
    ].join('\n'),
    'an arc with centre offsets that begins where the machine stands': [
      'G90 G17',
      'G0 Z5',
      'G3 X10 Y0 I-3 J0 F100',
      ...Array.from({ length: 14 }, (_, i) => `G1 X${i * 2 + 100} Y${i}`),
    ].join('\n'),
    'an arc whose centre the start decides through G92 while its end points are set': [
      'G90 G90.1 G17',
      'G92 Y0',
      'G53 G0 X100 Y100 Z0',
      'G2 X120 I110 J0 F100',
      // the way back crosses the small travel's limit: the segment it first does so is numbered
      ...Array.from({ length: 14 }, (_, i) => `G1 X${100 - i * 10} F100`),
    ].join('\n'),
    'a zero set from where the machine stands (G10 L20 and G92)': [
      'G90',
      'G10 L20 P1 X0 Y0',
      'G0 X10 Y10',
      'G92 X0',
      ...Array.from({ length: 12 }, (_, i) => `G1 X${i} Y${i}`),
    ].join('\n'),
    'machine coordinates (G53) and several work systems': [
      'G90',
      'G53 G0 Z0',
      'G53 G0 X100 Y100',
      'G55 G0 X-20',
      'G54 G0 X20 Y20 Z0',
      ...Array.from({ length: 12 }, (_, i) => `G1 X${i * 10} Y${i * 10}`),
      'G53 G0 X5000',
    ].join('\n'),
    'inches, a tool length and a probe move': [
      'G20 G90',
      'G43.1 Z0.5',
      'G0 Z1',
      'G0 X1 Y1',
      'G38.2 Z-1 F5',
      ...Array.from({ length: 12 }, (_, i) => `G1 X${i} Y${i / 2} Z-0.1`),
    ].join('\n'),
    'errors in the first lines and later': [
      'G90',
      'G99 X1',
      'G0 X10 Y10 Z5',
      'G1 X5',
      'G0 B5',
      ...Array.from({ length: 12 }, (_, i) => `G1 X${i} Y${i}`),
      'G2 X1',
      'G0 A5',
    ].join('\n'),
    'a program with no moves': '(nothing)\nG21 G90\nM5',
    'an empty program': '',
  };

  for (const [name, text] of Object.entries(programs)) {
    it(`${name}: every start, offset and travel`, async () => {
      const small: Travel = {
        x: { min: 0, max: 60 },
        y: { min: 0, max: 60 },
        z: { min: -3, max: 4 },
      };
      for (const rotary of [false, true]) {
        for (const wco of OFFSETS) {
          for (const travel of [TRAVEL, small]) {
            for (const mpos of STARTS) {
              const p = profile(travel, rotary);
              const got = travelViolations(text, p, wco, mpos);
              expect(
                got,
                `${JSON.stringify({ rotary, wco, mpos, small: travel === small })}`,
              ).toEqual(await reference(text, p, wco, mpos));
            }
          }
        }
      }
    });
  }

  it('a start that lets one arc of the head fail and another succeed leaves a zero (G10 L20) elsewhere: the head says so', async () => {
    // From an unknown start the first arc succeeds and the second (chord 10, radius 3) cannot; from
    // (18, 0) next to the second arc's end the first cannot and the second can: the same number of
    // moves, two other lines – and the zero that G10 L20 takes from where the machine then stands
    // lies elsewhere for the whole rest of the program, which is made of clean moves.
    const text = [
      'G90 G17',
      'G2 X10 Y0 R3 F100',
      'G2 X20 Y0 R3',
      'G10 L20 P1 X0 Y0',
      'G1 X5 Y5 Z-1 F100',
      ...Array.from({ length: 14 }, (_, i) => `G1 X${30 + i * 4} F100`),
    ].join('\n');
    const small: Travel = {
      x: { min: 0, max: 60 },
      y: { min: -10, max: 60 },
      z: { min: -10, max: 10 },
    };
    for (const mpos of [
      [18, 0, 5],
      [10, 0, 5],
      [0, 0, 5],
      [500, 500, 5],
      [19, 0, 5],
    ]) {
      const p = profile(small);
      expect(travelViolations(text, p, [0, 0, 0], mpos), JSON.stringify(mpos)).toEqual(
        await reference(text, p, [0, 0, 0], mpos),
      );
    }
  });

  it('random programs: starts that make an early arc impossible, zeros from the start, both ends of the travel', async () => {
    // a small deterministic generator (mulberry32)
    let seed = 0x9e3779b9;
    const rnd = () => {
      seed = (seed + 0x6d2b79f5) | 0;
      let t = Math.imul(seed ^ (seed >>> 15), 1 | seed);
      t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
      return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
    };
    const pick = <T>(a: readonly T[]): T => a[Math.floor(rnd() * a.length)]!;
    const num = (lo: number, hi: number) => Math.round((lo + rnd() * (hi - lo)) * 100) / 100;
    const axes = () => {
      const words = ['X', 'Y', 'Z'].filter(() => rnd() < 0.6).map((a) => `${a}${num(-40, 90)}`);
      return words.length ? words.join(' ') : `X${num(0, 50)}`;
    };
    const line = (): string =>
      pick([
        () => `G0 ${axes()}`,
        () => `G1 ${axes()} F${Math.round(num(50, 900))}`,
        () => `G2 X${num(0, 60)} Y${num(0, 60)} I${num(-10, 10)} J${num(-10, 10)} F100`,
        () => `G3 X${num(0, 60)} Y${num(0, 60)} R${num(1, 30)} F100`,
        () => 'G90',
        () => 'G91',
        () => `G92 X${num(-5, 5)}`,
        () => 'G92.1',
        () => `G10 L20 P1 X${num(-5, 5)} Y${num(-5, 5)}`,
        () => `G10 L2 P1 X${num(-5, 5)}`,
        () =>
          pick([
            'G54',
            'G55',
            'G20',
            'G21',
            'G17',
            'G18',
            'G53 G0 Z0',
            'M3 S1000',
            '(c)',
            'G99',
            'G0 B1',
          ]),
        () => `G43.1 Z${num(-2, 2)}`,
        () => 'G49',
        () => `G1 X${num(0, 5)} F100`,
      ])();
    const full = () => `G90 G17 G21 G0 X${num(0, 50)} Y${num(0, 50)} Z${num(-5, 5)}`;
    const small: Travel = {
      x: { min: 0, max: 60 },
      y: { min: 0, max: 60 },
      z: { min: -3, max: 4 },
    };
    let split = 0;
    let whole = 0;
    for (let n = 0; n < 600; n++) {
      forgetTravelPlans();
      const head = Array.from({ length: Math.floor(rnd() * 4) }, line);
      const tail = Array.from({ length: 6 + Math.floor(rnd() * 14) }, line);
      const text = [...head, ...(rnd() < 0.7 ? [full()] : []), ...tail].join('\n');
      const p = profile(rnd() < 0.5 ? TRAVEL : small, rnd() < 0.5);
      const wco = pick(OFFSETS);
      const before = cost.interpreted;
      for (const mpos of [pick(STARTS), pick(STARTS), [num(-20, 80), num(-20, 80), num(-10, 10)]]) {
        const got = travelViolations(text, p, wco, mpos);
        expect(got, `${text}\n${JSON.stringify({ p, wco, mpos })}`).toEqual(
          await reference(text, p, wco, mpos),
        );
      }
      // a program that the start decides in its first half is interpreted once whole, the rest are short runs
      if (cost.interpreted - before < 3 * text.split('\n').length) split++;
      else whole++;
    }
    // the generator reaches both ways of answering
    expect(split).toBeGreaterThan(50);
    expect(whole).toBeGreaterThan(50);
  });
});

describe('what the check costs', () => {
  const text = camProgram(40);
  const lines = text.split('\n').length;

  it('the whole program is read once; moving the machine runs only the lines its position decides', () => {
    travelViolations(text, profile(), [30, 30, -30], [0, 0, 0]);
    // once from an unknown start and the head again from the real one; the head is the approach
    expect(cost.parsed).toBe(lines);
    const afterFirst = cost.interpreted;
    expect(afterFirst).toBeGreaterThanOrEqual(lines);
    expect(afterFirst).toBeLessThan(lines + 10);
    for (let mm = 1; mm <= 200; mm++) {
      travelViolations(text, profile(), [30, 30, -30], [mm, mm / 2, -mm / 4]);
    }
    expect(cost.parsed).toBe(lines);
    expect(cost.interpreted - afterFirst).toBeLessThan(200 * 10);
  });

  it('every caller of one render asks the same question: the second answer is the first', () => {
    const first = travelViolations(text, profile(), [30, 30, -30], [5, 5, 5]);
    const runs = cost.runs;
    expect(travelViolations(text, profile(), [30, 30, -30], [5, 5, 5])).toBe(first);
    expect(cost.runs).toBe(runs);
  });

  it('a text that is equal but another string finds the prepared program', () => {
    travelViolations(text, profile(), [30, 30, -30], [5, 5, 5]);
    const parsed = cost.parsed;
    travelViolations(`${text.slice(0, 10)}${text.slice(10)}`, profile(), [30, 30, -30], [6, 6, 5]);
    expect(cost.parsed).toBe(parsed);
  });

  it('a changed work offset, program or rotary axis prepares the program again', () => {
    travelViolations(text, profile(), [30, 30, -30], [0, 0, 0]);
    expect(cost.parsed).toBe(lines);
    travelViolations(text, profile(), [31, 30, -30], [0, 0, 0]);
    expect(cost.parsed).toBe(2 * lines);
    travelViolations(text, profile(), [31, 30, -30], [0, 0, 0]);
    expect(cost.parsed).toBe(2 * lines);
    travelViolations(`${text}\nG0 X1`, profile(), [31, 30, -30], [0, 0, 0]);
    expect(cost.parsed).toBe(3 * lines + 1);
    travelViolations(`${text}\nG0 X1`, profile(TRAVEL, true), [31, 30, -30], [0, 0, 0]);
    expect(cost.parsed).toBe(4 * lines + 2);
  });

  it('a changed travel prepares the program again and says what is outside it', () => {
    const wide = travelViolations(text, profile(), [30, 30, -30], [10, 10, 0]);
    expect(wide).toEqual([]);
    const parsed = cost.parsed;
    const narrow = travelViolations(
      text,
      profile({ x: { min: 3, max: 300 }, y: { min: 3, max: 2443 }, z: { min: -297, max: 3 } }),
      [30, 30, -30],
      [10, 10, 0],
    );
    expect(cost.parsed).toBe(parsed + lines);
    expect(narrow.map((v) => `${v.axis}${v.side}`)).toEqual(['xmax']);
    // and back: the first travel is still prepared
    expect(travelViolations(text, profile(), [30, 30, -30], [10, 10, 0])).toEqual([]);
    expect(cost.parsed).toBe(parsed + lines);
  });

  it('a start that decides most of the program runs it whole, once per start and not per caller', () => {
    const incremental = ['G91', ...Array.from({ length: 30 }, () => 'G0 X5 Y5')].join('\n');
    travelViolations(incremental, profile(), [0, 0, 0], [0, 0, 0]);
    const runs = cost.runs;
    travelViolations(incremental, profile(), [0, 0, 0], [0, 0, 0]);
    expect(cost.runs).toBe(runs);
    travelViolations(incremental, profile(), [0, 0, 0], [1, 0, 0]);
    expect(cost.runs).toBe(runs + 1);
  });

  it('the lines kept for every start are the few at the front: a head over half the program is not kept', () => {
    // 12 incremental moves, then the whole position is set: the start decides 14 of 22 lines
    const mostly = [
      'G91',
      ...Array.from({ length: 12 }, () => 'G0 X1 Y1 Z0.1'),
      'G90',
      'G0 X0 Y0 Z0',
      ...Array.from({ length: 7 }, (_, i) => `G1 X${i} F100`),
    ].join('\n');
    const total = mostly.split('\n').length;
    travelViolations(mostly, profile(), [0, 0, 0], [0, 0, 0]);
    const before = cost.interpreted;
    travelViolations(mostly, profile(), [0, 0, 0], [5, 5, 5]);
    expect(cost.interpreted - before).toBe(total);
    // the same moves after a short approach: only the approach is run again
    const brief = [
      'G90',
      'G0 Z5',
      'G0 X1 Y1',
      ...Array.from({ length: 20 }, (_, i) => `G1 X${i} F100`),
    ].join('\n');
    travelViolations(brief, profile(), [0, 0, 0], [0, 0, 0]);
    const next = cost.interpreted;
    travelViolations(brief, profile(), [0, 0, 0], [5, 5, 5]);
    expect(cost.interpreted - next).toBe(3);
  });

  it('the parts of a job and the whole of it are asked in turn, move after move, and none is read twice', () => {
    // a job of twelve parts asks for each of them (the SD list) and for the whole (the readiness list)
    const parts = Array.from(
      { length: 12 },
      (_, i) => `G90\nG0 Z5\nG0 X${i} Y${i} Z5\nG1 X${i + 1} F100\nG1 X${i + 5}`,
    );
    const all = [...parts, parts.join('\n')];
    for (const t of all) travelViolations(t, profile(), [0, 0, 0], [0, 0, 0]);
    const parsed = cost.parsed;
    expect(parsed).toBe(all.reduce((n, t) => n + t.split('\n').length, 0));
    for (let mm = 1; mm <= 5; mm++) {
      for (const t of all) travelViolations(t, profile(), [0, 0, 0], [mm, mm, mm]);
    }
    expect(cost.parsed).toBe(parsed);
  });

  it('the prepared programs are bounded by their count and by the text they hold: the oldest is let go', () => {
    const texts = Array.from(
      { length: 49 },
      (_, i) => `G90\nG0 Z5\nG0 X${i} Y${i} Z5\nG1 X${i + 1}`,
    );
    for (const t of texts) travelViolations(t, profile(), [0, 0, 0], [0, 0, 0]);
    const parsed = cost.parsed;
    // the newest 48 are kept
    for (const t of texts.slice(1)) travelViolations(t, profile(), [0, 0, 0], [1, 1, 1]);
    expect(cost.parsed).toBe(parsed);
    travelViolations(texts[0]!, profile(), [0, 0, 0], [1, 1, 1]);
    expect(cost.parsed).toBeGreaterThan(parsed);
    // big texts: three of 7 000 000 characters do not stay together (the budget is 16 000 000), the newest stays
    forgetTravelPlans();
    const big = (n: number) => `G90\nG0 Z5\nG0 X${n} Y1 Z5\n(${'x'.repeat(7_000_000)})\nG1 X1`;
    const [a, b, c] = [big(1), big(2), big(3)];
    for (const t of [a, b, c]) travelViolations(t, profile(), [0, 0, 0], [0, 0, 0]);
    const before = cost.parsed;
    travelViolations(c, profile(), [0, 0, 0], [1, 1, 1]);
    travelViolations(b, profile(), [0, 0, 0], [1, 1, 1]);
    expect(cost.parsed).toBe(before);
    travelViolations(a, profile(), [0, 0, 0], [1, 1, 1]);
    expect(cost.parsed).toBeGreaterThan(before);
  });
});
