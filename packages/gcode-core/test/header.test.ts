import { describe, expect, it } from 'vitest';
import { camInfo, ensureModalPreamble, parseProgram, splitLines, type ParsedLine } from '../src';

const estlcam = `(Projekt Spie_kl)
(Erstellt mit Estlcam Version 11 Build 11,244)
(Laufzeit ca. 00:10:11 Stunden)

(Benötigte Werkzeuge:)
(Fräser 6mm lang)
(Planfraes)
(V-Nut 1,5 mm)

M03 S24000
G00 Z5.0000
G00 X-122.0000 Y170.1573
`;

describe('CAM header', () => {
  it('reads the generator and tools of an Estlcam file', () => {
    expect(camInfo(estlcam)).toEqual({
      generator: 'Estlcam 11',
      tools: [
        { number: null, name: 'Fräser 6mm lang', diameter: 6 },
        { number: null, name: 'Planfraes', diameter: null },
        { number: null, name: 'V-Nut 1,5 mm', diameter: 1.5 },
      ],
    });
  });

  it('reads the tool list of a Fusion 360 file', () => {
    const fusion =
      '%\n(1003)\n(T1 D=8 CR=0 - ZMIN=-17.4 - flat end mill)\n(T2  D=6. CR=3)\nG90 G94\n';
    expect(camInfo(fusion)).toEqual({
      generator: null,
      tools: [
        { number: 1, name: 'T1 D=8 CR=0 - ZMIN=-17.4 - flat end mill', diameter: 8 },
        { number: 2, name: 'T2  D=6. CR=3', diameter: 6 },
      ],
    });
    expect(camInfo('(Required tools:)\nG0 X1\n')).toEqual({ generator: null, tools: [] });
  });
});

describe('modal preamble', () => {
  it('puts safe modes in front of a file that moves without setting them', () => {
    const r = ensureModalPreamble(estlcam);
    expect(r.added).toBe(true);
    expect(r.text.split('\n')[0]).toBe('G21 G90 G17 G94 (LowRider Control: safe modes)');
    expect(r.text.endsWith(estlcam)).toBe(true);
    expect(ensureModalPreamble('G90\nG0 X1\nG21\n').added).toBe(true);
  });

  it('leaves files alone that set units and absolute distance before moving', () => {
    for (const text of ['G90 G21\nG0 X1\n', 'G20\nG90\nG1 X1 F10\n', 'G21 G90\n']) {
      expect(ensureModalPreamble(text)).toEqual({ text, added: false });
    }
  });
});

describe('modal preamble, read line by line', () => {
  /** The first version: the whole program parsed, then looked at up to the first move */
  const parsedWhole = (text: string) => {
    let absolute = false;
    let unitsSet = false;
    const move = (l: ParsedLine) =>
      l.words.some(
        (w) =>
          (w.letter === 'G' && [0, 1, 2, 3].includes(w.value)) ||
          w.letter === 'X' ||
          w.letter === 'Y' ||
          w.letter === 'Z',
      );
    for (const line of parseProgram(text)) {
      if (line.words.some((w) => w.letter === 'G' && w.value === 90)) absolute = true;
      if (line.words.some((w) => w.letter === 'G' && (w.value === 21 || w.value === 20))) {
        unitsSet = true;
      }
      if (move(line)) break;
    }
    return absolute && unitsSet
      ? { text, added: false }
      : { text: `G21 G90 G17 G94 (LowRider Control: safe modes)\n${text}`, added: true };
  };

  it('says what reading the whole program says, for every place the first move can stand', () => {
    const modes = ['G21', 'G90', 'G20 G90', 'G91', '(a comment)', '', 'M3 S100', 'G90 G21 (both)'];
    const tail = ['G1 X1 F10', 'G0 Z5', 'Y3', 'G2 X1 Y1 I1 F5', 'G17 G21 G90', 'G43 H1', 'X'];
    for (const a of modes) {
      for (const b of modes) {
        for (const move of tail) {
          for (const end of ['', '\n', '\r\n']) {
            const text = [a, b, move, 'G21 G90', 'G0 X9'].join('\n') + end;
            expect(ensureModalPreamble(text)).toEqual(parsedWhole(text));
          }
        }
      }
    }
    expect(ensureModalPreamble('')).toEqual(parsedWhole(''));
    expect(ensureModalPreamble('G21 G90')).toEqual(parsedWhole('G21 G90'));
  });

  it('is not changed by what lies after the first move', () => {
    // lines after the first move that the parser would refuse change nothing
    const text = ['G21 G90', 'G1 X1 F10', ...Array.from({ length: 2000 }, () => 'G1 X2 (x')].join(
      '\n',
    );
    expect(splitLines(text)).toHaveLength(2002);
    expect(ensureModalPreamble(text)).toEqual({ text, added: false });
  });
});
