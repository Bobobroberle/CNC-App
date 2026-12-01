import { rectangle, slot } from '@lowrider/cam';
import { readFileSync } from 'node:fs';
import { beforeEach, describe, expect, it, vi } from 'vitest';

// The library's own work is counted, so that "answered from the analysis" can be told from "read again"
vi.mock('@lowrider/gcode-core', async (importOriginal) => {
  const original = await importOriginal<typeof import('@lowrider/gcode-core')>();
  return {
    ...original,
    analyzeProgram: vi.fn(original.analyzeProgram),
    splitAtToolChanges: vi.fn(original.splitAtToolChanges),
    removeToolLengthTable: vi.fn(original.removeToolLengthTable),
  };
});

import * as core from '@lowrider/gcode-core';
import { LOWRIDER_V4_KINEMATICS } from '@lowrider/gcode-core';
import { prepareJob, preparedFor, repairedText } from '../src/lib/prepare';
import { LOWRIDER_V4_PROFILE } from '../src/lib/profile';
import { useCam } from '../src/store/cam';
import { useFlip } from '../src/store/flip';
import { useJob } from '../src/store/job';

const real = readFileSync(
  new URL(
    '../../../packages/gcode-core/test/golden/fusion360-1003-adaptiv-kontur-parallel.nc',
    import.meta.url,
  ),
  'utf8',
);

const job = () => useJob.getState();
const kinematics = () => job().profile.kinematics;
const reads = () =>
  (core.analyzeProgram as unknown as ReturnType<typeof vi.fn>).mock.calls.length +
  (core.splitAtToolChanges as unknown as ReturnType<typeof vi.fn>).mock.calls.length +
  (core.removeToolLengthTable as unknown as ReturnType<typeof vi.fn>).mock.calls.length;

/** What the readiness check and the start get, and the prepared job as it was made before the shortcut existed */
function both(name = 'job.nc') {
  const before = reads();
  const fast = preparedFor(name, job().lines, kinematics());
  const read = reads() - before;
  const slow = prepareJob(job().lines.join('\n'), name, kinematics());
  return { fast, slow, read };
}

beforeEach(() => {
  useCam.getState().close();
  useFlip.getState().cancel();
  job().unload();
  useJob.setState({ profile: LOWRIDER_V4_PROFILE });
});

describe('the prepared job of a program the store analysed itself', () => {
  it('is, for a program that needs no repair, the one `prepareJob` makes – and reads nothing again', () => {
    const texts: Record<string, string> = {
      'one move, no newline': 'G21 G90\nG0 X1\nG1 X2 F100',
      'trailing newline': 'G21 G90\nG0 X1\nG1 X2 F100\n',
      'blank lines at the end': 'G21 G90\nG0 X1\nG1 X2 F100\n\n\n',
      'windows line ends': 'G21 G90\r\nG0 X1\r\nG1 X2 F100\r\n',
      'one line only': 'G21 G90',
      'a tool change before the first move': 'G21 G90\nT2 M6\nM3 S1000\nG0 X1\nG1 X2 F100\n',
      'the same tool again': 'G21 G90\nT1 M6\nG0 X1\nT1 M6\nG1 X2 F100\n',
      'arcs and a comment': '(a job)\nG21 G90\nG0 X0 Y0\nG2 X10 Y0 I5 J0 F200\n',
      'time of a dwell and a spindle start': 'G21 G90\nM3 S10000\nG4 P1\nG0 X5\nM5\n',
    };
    for (const [what, text] of Object.entries(texts)) {
      expect(job().load('p.nc', text), what).toBe(true);
      const { fast, slow, read } = both('p.nc');
      expect(fast, what).toEqual(slow);
      expect(read, `${what}: nothing was read again`).toBe(0);
      // the text of the part goes to the SD card: byte for byte what `prepareJob` writes
      expect(fast.parts[0]!.text, what).toBe(slow.parts[0]!.text);
    }
  });

  it('is the one `prepareJob` makes for the program a drawing makes, and reads nothing again', () => {
    useCam.getState().add([slot(0, 0, 40, 8)]);
    useCam.getState().array(3, 4, 10);
    expect(job().fileName).not.toBeNull();
    const { fast, slow, read } = both('zeichnung.nc');
    expect(fast).toEqual(slow);
    expect(fast.parts).toHaveLength(1);
    expect(fast.parts[0]!.seconds).toBeGreaterThan(0);
    expect(read).toBe(0);
  });

  it('reads the program again where the analysis cannot tell – and then gives the same answer', () => {
    const cases: Record<string, string> = {
      // a repair: G43 (the interpreter refuses the line)
      'tool length table': 'G21 G90\nT1 M6\nG0 G43 Z4 H1\nG1 X2 F100\n',
      // a program that moves before it sets its modes
      'no modal preamble': 'G0 X1\nG1 X2 F100\n',
      // several tools: two files
      'two tools': 'G21 G90\nT1 M6\nG0 X1\nM5\nT2 M6\nG0 X2\nG1 X3 F100\n',
      // a diagnostic of any kind (a word the controller does not know, a warning)
      'a refused line': 'G21 G90\nG0 X1\nG1 X2 F100 B3\n',
      'a warning': 'G21 G90\nG0 X1\nG28\nG1 X2 F100\n',
      'a parse error': 'G21 G90\nG0 X1\nG1 X2 (open\n',
      // A words on a machine that has no rotary axis are errors
      'an A word': 'G21 G90\nG0 X1 A10\nG1 X2 F100\n',
      // a carriage return of its own before the line feed stays in a line – and is gone from the text the repair writes
      'a stray carriage return': 'G21 G90\r\r\nG0 X1\r\nG1 X2 F100\r\r\n',
      'the real Fusion job': real,
    };
    for (const [what, text] of Object.entries(cases)) {
      job().load('c.nc', text);
      const { fast, slow, read } = both('c.nc');
      expect(fast, what).toEqual(slow);
      expect(read, `${what}: read again`).toBeGreaterThan(0);
    }
    // and the repair was made, the preamble put in front, the parts split
    job().load('c.nc', cases['tool length table']!);
    expect(preparedFor('c.nc', job().lines, kinematics()).repairedLines).toEqual([2]);
    job().load('c.nc', cases['no modal preamble']!);
    expect(preparedFor('c.nc', job().lines, kinematics()).addedPreamble).toBe(true);
    job().load('c.nc', cases['two tools']!);
    expect(preparedFor('c.nc', job().lines, kinematics()).parts).toHaveLength(2);
  });

  it('is not answered from an analysis made for other kinematics or a machine with a rotary axis', () => {
    const text = 'G21 G90\nG0 X1\nG1 X2 F100\nG1 X20 F100\n';
    job().load('k.nc', text);
    // limits written to the machine: the profile changes without the program being read again
    const slower = {
      ...LOWRIDER_V4_KINEMATICS,
      axes: {
        ...LOWRIDER_V4_KINEMATICS.axes,
        x: { maxRate: 600, acceleration: 20 },
      },
    };
    useJob.setState({ profile: { ...job().profile, kinematics: slower } });
    let before = reads();
    const timed = preparedFor('k.nc', job().lines, slower);
    expect(reads() - before).toBeGreaterThan(0);
    expect(timed).toEqual(prepareJob(job().lines.join('\n'), 'k.nc', slower));
    // a rotary axis lets A words through in the analysis of the job, not in the files of the card
    useJob.setState({ profile: { ...LOWRIDER_V4_PROFILE, hasRotary: true } });
    job().load('r.nc', 'G21 G90\nG0 X1\nG1 A90 F100\nG1 X2 F100\n');
    before = reads();
    const rotary = preparedFor('r.nc', job().lines, kinematics());
    expect(reads() - before).toBeGreaterThan(0);
    expect(rotary).toEqual(prepareJob(job().lines.join('\n'), 'r.nc', kinematics()));
    expect(rotary.parts[0]!.errors).toBeGreaterThan(0);
  });

  it('follows new machine values: the time of the part is the estimate of the new kinematics', () => {
    job().load('t.nc', 'G21 G90\nG0 X1\nG1 X500 F1000\nG1 X1 F1000\n');
    const first = preparedFor('t.nc', job().lines, kinematics());
    expect(first.parts[0]!.seconds).toBe(job().analysis!.timeline!.total);
    job().setProfileSettings({
      travel: job().profile.travel,
      softLimits: true,
      jogFeed: job().profile.jogFeed,
      kinematics: {
        ...LOWRIDER_V4_KINEMATICS,
        axes: { ...LOWRIDER_V4_KINEMATICS.axes, x: { maxRate: 300, acceleration: 10 } },
      },
    });
    const before = reads();
    const second = preparedFor('t.nc', job().lines, kinematics());
    // the analysis was made again for the new values and is what the answer comes from
    expect(reads() - before).toBe(0);
    expect(second.parts[0]!.seconds).toBe(job().analysis!.timeline!.total);
    expect(second.parts[0]!.seconds).toBeGreaterThan(first.parts[0]!.seconds);
    expect(second).toEqual(prepareJob(job().lines.join('\n'), 't.nc', kinematics()));
  });

  it('knows nothing of lines that were put there without an analysis', () => {
    const lines = ['G21 G90', 'G0 X1', 'G1 X2 F100'];
    useJob.setState({ fileName: 'x.nc', lines });
    const before = reads();
    const result = preparedFor('x.nc', lines, kinematics());
    expect(reads() - before).toBeGreaterThan(0);
    expect(result).toEqual(prepareJob(lines.join('\n'), 'x.nc', kinematics()));
  });
});

describe('the program as the travel check reads it', () => {
  it('is the program itself where the analysis found nothing to repair, and is not read for that', () => {
    job().load('a.nc', 'G21 G90\nG0 X1\nG1 X2 F100\n');
    const before = reads();
    expect(repairedText(job().lines)).toBe(job().lines.join('\n'));
    expect(reads() - before).toBe(0);
    expect(repairedText(job().lines)).toBe(core.removeToolLengthTable(job().lines.join('\n')).text);
  });

  it('is the repaired program where a G43 stands in it', () => {
    job().load('g.nc', 'G21 G90\nT1 M6\nG0 G43 Z4 H1\nG1 X2 F100\n');
    expect(repairedText(job().lines)).toBe('G21 G90\nT1 M6\nG0 Z4\nG1 X2 F100');
    useJob.setState({ lines: ['G0 G43 Z4 H1'] });
    expect(repairedText(job().lines)).toBe('G0 Z4');
  });

  it('says the same as the repair for every kind of program of this file', () => {
    for (const text of [
      'G21 G90\nG0 X1\n',
      'G0 X1\nG1 X2 F100',
      real,
      'G21 G90\nG0 X1\nG28\n',
      'G21 G90\n\n\n',
      'G21 G90\r\r\nG0 X1\r\nG1 X2 F100\r\r\n',
    ]) {
      job().load('s.nc', text);
      expect(repairedText(job().lines)).toBe(
        core.removeToolLengthTable(job().lines.join('\n')).text,
      );
    }
    useCam.getState().add([rectangle(0, 0, 30, 20)]);
    expect(repairedText(job().lines)).toBe(core.removeToolLengthTable(job().lines.join('\n')).text);
  });
});
