// @vitest-environment jsdom
import { act, renderHook } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { LOWRIDER_V4_PROFILE } from '../src/lib/profile';
import { forgetTravelPlans } from '../src/lib/workspace';
import { useJob } from '../src/store/job';
import { useMachine } from '../src/store/machine';
import { useReadiness } from '../src/store/readiness';
import { useStart } from '../src/store/start';
import { useSteps } from '../src/store/steps';

// What reading the loaded program costs, counted as lines handed to the parser and to the interpreter.
const cost = vi.hoisted(() => ({ parsed: 0, interpreted: 0 }));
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
      cost.interpreted += typeof input === 'string' ? real.splitLines(input).length : input.length;
      return real.interpret(input as never, options as never);
    },
  };
});

/** A CAM-like program (approach from wherever the machine stands, then cuts), inside the travel from work zero (30, 30, -30). */
function program(cuts: number): string {
  const lines = ['G21 G90 G17 G94', 'G0 Z5', 'M3 S18000', 'G0 X10 Y10'];
  for (let i = 0; i < cuts; i++) {
    const x = 20 + (i % 10) * 50;
    const y = 20 + Math.floor(i / 10) * 30;
    lines.push(`G0 X${x} Y${y}`, 'G1 Z-1 F300', `G1 X${x + 30} F1000`, 'G0 Z5');
  }
  lines.push('M5', 'M30');
  return lines.join('\n');
}
const TEXT = program(50);
const LINES = TEXT.split('\n').length;

const status = (mpos: number[], wco = [30, 30, -30]) =>
  ({ state: 'Idle', mpos, wco, wpos: mpos.map((v, i) => v - (wco[i] ?? 0)) }) as never;

const travelItem = (items: { id: string; key: string; params?: unknown }[]) =>
  items.find((i) => i.id === 'travel');

describe('the readiness list while the machine moves', () => {
  beforeEach(() => {
    forgetTravelPlans();
    useJob.getState().unload();
    useJob.getState().load('job.nc', TEXT);
    useMachine.setState({
      connection: 'connected',
      viewer: false,
      fileJob: null,
      stream: null,
      homed: true,
      status: status([100, 100, -20]),
    });
    cost.parsed = 0;
    cost.interpreted = 0;
  });
  afterEach(() => {
    useMachine.setState({ connection: 'disconnected', status: null });
    useJob.getState().unload();
  });

  /** Five places that ask for the readiness, as the shell does; the first one is returned to be read. */
  const callers = () => {
    const first = renderHook(() => useReadiness());
    renderHook(() => useReadiness());
    renderHook(() => useStart());
    renderHook(() => useSteps());
    renderHook(() => useStart());
    return first;
  };

  it('reads the program once for all of its callers, however far the machine goes', () => {
    const hook = callers();
    const first = cost.parsed;
    const interpreted = cost.interpreted;
    // the five callers share one reading and one run of the program (and not one each)
    expect(first).toBeGreaterThanOrEqual(LINES);
    expect(first).toBeLessThan(2 * LINES);
    expect(interpreted).toBeGreaterThanOrEqual(LINES);
    expect(interpreted).toBeLessThan(LINES + 20);
    for (let mm = 1; mm <= 120; mm++) {
      act(() => {
        useMachine.setState({ status: status([100 + mm, 100 + mm / 2, -20 - (mm % 7)]) });
      });
    }
    // every whole millimetre of 120 changed the question; none read the program again, and what was
    // run again is the approach (the first moves) – a few lines a time, five callers or not
    expect(cost.parsed).toBe(first);
    expect(cost.interpreted - interpreted).toBeLessThan(120 * 10);
    expect(travelItem(hook.result.current!.items)).toMatchObject({
      level: 'ok',
      key: 'inside',
    });
  });

  it('says what it said before: the start decides the first moves, and the list follows it', () => {
    const hook = callers();
    const item = () => travelItem(hook.result.current!.items);
    expect(item()).toMatchObject({ level: 'ok', key: 'inside' });
    // standing above the travel, the approach to Z 5 starts outside it
    act(() => useMachine.setState({ status: status([100, 100, 50]) }));
    expect(item()).toMatchObject({ level: 'block', key: 'outside', params: { count: 1 } });
    act(() => useMachine.setState({ status: status([100, 100, -20]) }));
    expect(item()).toMatchObject({ level: 'ok', key: 'inside' });
    // no link, nothing known
    act(() => useMachine.setState({ connection: 'disconnected' }));
    expect(item()).toBeUndefined();
  });

  it('a changed work zero reads the program again and moves the answer', () => {
    const hook = callers();
    const item = () => travelItem(hook.result.current!.items);
    const before = cost.parsed;
    // the zero 1 000 mm along X: the cuts leave the travel
    act(() => useMachine.setState({ status: status([100, 100, -20], [1000, 30, -30]) }));
    expect(cost.parsed).toBeGreaterThan(before);
    // too long for the table along X alone: the item says the way out (sections), as it always did
    expect(item()).toMatchObject({ level: 'block', key: 'outsideLong', params: { axis: 'X' } });
    const after = cost.parsed;
    const ran = cost.interpreted;
    act(() => useMachine.setState({ status: status([101, 100, -20], [1000, 30, -30]) }));
    expect(cost.parsed).toBe(after);
    expect(cost.interpreted - ran).toBeLessThan(10);
  });

  it('a changed program reads the new one, once', () => {
    const hook = callers();
    const before = cost.parsed;
    const longer = program(70);
    act(() => useJob.getState().load('other.nc', longer));
    expect(cost.parsed).toBeGreaterThanOrEqual(before + longer.split('\n').length);
    const after = cost.parsed;
    act(() => useMachine.setState({ status: status([150, 100, -20]) }));
    act(() => useMachine.setState({ status: status([250, 100, -20]) }));
    expect(cost.parsed).toBe(after);
    expect(travelItem(hook.result.current!.items)).toMatchObject({ level: 'ok', key: 'inside' });
  });

  it('a changed travel reads the program again for the new limits – once for all callers – and the list follows', () => {
    const hook = callers();
    const before = cost.parsed;
    act(() => {
      useJob.setState({
        profile: {
          ...LOWRIDER_V4_PROFILE,
          travel: { ...LOWRIDER_V4_PROFILE.travel, x: { min: 3, max: 200 } },
        },
      });
    });
    expect(travelItem(hook.result.current!.items)).toMatchObject({ level: 'block' });
    expect(cost.parsed - before).toBe(LINES);
    // and the old limits give the old answer again, prepared as it was
    act(() => useJob.setState({ profile: LOWRIDER_V4_PROFILE }));
    expect(travelItem(hook.result.current!.items)).toMatchObject({ level: 'ok', key: 'inside' });
    expect(cost.parsed - before).toBe(LINES);
  });
});
