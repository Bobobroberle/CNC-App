import { describe, expect, it } from 'vitest';
import {
  groupRows,
  hidingOf,
  numberSpan,
  sharedColor,
  sharedSummary,
  SPAN_RUNS,
} from '../src/lib/camGroupRows';
import type { CamItem } from '../src/lib/camItems';

/** Only what the pure helpers read of a part: its id, group, colour and eye */
const part = (id: number, group: number, rest: Partial<CamItem> = {}): CamItem =>
  ({ id, group, ...rest }) as CamItem;

describe('groupRows', () => {
  it('is nothing for nothing', () => {
    expect(groupRows([])).toEqual([]);
  });

  it('gives a part of its own group a row of its own, numbered by its place among all parts', () => {
    const a = part(1, 10);
    const b = part(2, 11);
    expect(groupRows([a, b])).toEqual([
      { group: 10, items: [a], numbers: [1] },
      { group: 11, items: [b], numbers: [2] },
    ]);
  });

  it('puts the parts of one group in one row, with the number each has in the list', () => {
    const a = part(1, 10);
    const b = part(2, 10);
    const c = part(3, 10);
    const rows = groupRows([a, b, c]);
    expect(rows).toHaveLength(1);
    expect(rows[0]!.group).toBe(10);
    expect(rows[0]!.items).toEqual([a, b, c]);
    expect(rows[0]!.numbers).toEqual([1, 2, 3]);
  });

  it('puts a group at the place of its first part, also where its parts are not next to each other', () => {
    // a raster's copies come after the originals; here a part of another group stands between two of the group's parts
    const a = part(1, 10);
    const x = part(2, 20);
    const b = part(3, 10);
    const y = part(4, 30);
    const c = part(5, 10);
    const rows = groupRows([a, x, b, y, c]);
    expect(rows.map((r) => r.group)).toEqual([10, 20, 30]);
    expect(rows[0]!.items).toEqual([a, b, c]);
    expect(rows[0]!.numbers).toEqual([1, 3, 5]);
    expect(rows[1]!.numbers).toEqual([2]);
    expect(rows[2]!.numbers).toEqual([4]);
  });

  it('keeps the order of the list for the parts inside a row, and a later group after an earlier one', () => {
    const rows = groupRows([part(1, 7), part(2, 5), part(3, 7), part(4, 5)]);
    expect(rows.map((r) => r.group)).toEqual([7, 5]);
    expect(rows.map((r) => r.items.map((i) => i.id))).toEqual([
      [1, 3],
      [2, 4],
    ]);
  });
});

describe('hidingOf', () => {
  it('says none, some or all of the parts hidden', () => {
    const shown = part(1, 1);
    const hidden = part(2, 1, { hidden: true });
    expect(hidingOf([shown, shown])).toBe('none');
    expect(hidingOf([shown, hidden])).toBe('some');
    expect(hidingOf([hidden, hidden])).toBe('all');
    expect(hidingOf([hidden])).toBe('all');
  });
});

describe('sharedColor', () => {
  it('is the colour every part has', () => {
    expect(sharedColor([part(1, 1, { color: 'b' }), part(2, 1, { color: 'b' })])).toBe('b');
  });

  it('is none where the colours differ, or any part has none', () => {
    expect(sharedColor([part(1, 1, { color: 'a' }), part(2, 1, { color: 'b' })])).toBeUndefined();
    expect(sharedColor([part(1, 1, { color: 'a' }), part(2, 1)])).toBeUndefined();
    expect(sharedColor([part(1, 1), part(2, 1, { color: 'a' })])).toBeUndefined();
    expect(sharedColor([part(1, 1), part(2, 1)])).toBeUndefined();
  });
});

describe('sharedSummary', () => {
  const kinds: Record<number, string> = {
    1: 'Außen · 6 mm tief',
    2: 'Außen · 6 mm tief',
    3: 'Innen · 6 mm tief',
  };
  const of = (i: CamItem) => kinds[i.id]!;

  it('is the words every part has', () => {
    expect(sharedSummary([part(1, 1), part(2, 1)], of, 'verschieden')).toBe('Außen · 6 mm tief');
    expect(sharedSummary([part(1, 1)], of, 'verschieden')).toBe('Außen · 6 mm tief');
  });

  it('is the mixed word as soon as one part says something else – wherever it stands', () => {
    expect(sharedSummary([part(1, 1), part(2, 1), part(3, 1)], of, 'verschieden')).toBe(
      'verschieden',
    );
    expect(sharedSummary([part(3, 1), part(1, 1), part(2, 1)], of, 'verschieden')).toBe(
      'verschieden',
    );
  });

  it('stops at the first difference', () => {
    let asked = 0;
    const counting = (i: CamItem) => {
      asked++;
      return i.id === 2 ? 'other' : 'same';
    };
    sharedSummary([part(1, 1), part(2, 1), part(3, 1), part(4, 1)], counting, 'x');
    expect(asked).toBe(2);
  });
});

describe('numberSpan – the numbers of a group as they are read', () => {
  // by hand: a run of consecutive numbers is "a–b" (byte for byte what every name said before), a single number is itself,
  // runs are joined by ", " – never a range that holds a number the group does not
  const table: [number[], string][] = [
    [[], ''],
    [[5], '5'],
    [[1, 2], '1–2'],
    [[1, 2, 3, 4], '1–4'],
    [[7, 8, 9, 10, 11, 12], '7–12'],
    [[1, 3], '1, 3'],
    [[1, 3, 4], '1, 3–4'],
    [[1, 2, 5], '1–2, 5'],
    [[2, 7, 8, 9], '2, 7–9'],
    [[1, 2, 5, 6, 9], '1–2, 5–6, 9'],
    // the raster of the second part of five, its copies appended: 2 and 6 to 9
    [[2, 6, 7, 8, 9], '2, 6–9'],
    // four runs are still said, one by one
    [[1, 3, 5, 7], '1, 3, 5, 7'],
    [[1, 3, 5, 7, 8], '1, 3, 5, 7–8'],
  ];
  it.each(table)('%j reads %j', (numbers, said) => {
    expect(numberSpan(numbers)).toBe(said);
  });

  it('names no more than four runs: beyond that the first three and the last number – the first number stays the group’s own', () => {
    expect(SPAN_RUNS).toBe(4);
    // five runs: 1, 3, 5, 7, 9
    expect(numberSpan([1, 3, 5, 7, 9])).toBe('1, 3, 5, … 9');
    // a group of 300 parts at the odd places of a drawing of 600: the name is short whatever the group
    const odd = Array.from({ length: 300 }, (_, i) => 2 * i + 1);
    expect(numberSpan(odd)).toBe('1, 3, 5, … 599');
    // two groups never read the same: the first number is the part's own place, and no part is in two groups
    expect(numberSpan([2, 4, 6, 8, 10])).not.toBe(numberSpan([1, 3, 5, 7, 9]));
  });
});
