// @vitest-environment jsdom
import { act, cleanup, fireEvent, render } from '@testing-library/react';
import { useState } from 'react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { NumberField } from '../src/components/camParts';
import { NumpadLayer } from '../src/components/NumpadLayer';

/*
 * The pad opens on a field that holds text with that text SELECTED: the first digit or decimal key replaces it (a new
 * depth typed over an own 8 is 5, not 85), the sign and the delete key edit it, C clears it. What a hardware keyboard
 * types, and any key, ends the selection. The layer is driven here as the iPad drives it – a touch pointer down and up on
 * the field, then the keys of the pad.
 */

const OPENING = 120; // a little more than the layer's own 80 ms, in which the tap that opened the pad takes no key

/** A touch that goes down and up on a field: the pad comes up and takes keys after the opening time. */
async function touch(target: Element, wait = true) {
  const down = (type: string) =>
    target.dispatchEvent(
      new PointerEvent(type, {
        bubbles: true,
        pointerType: 'touch',
        pointerId: 7,
        cancelable: true,
      }),
    );
  down('pointerdown');
  down('pointerup');
  if (wait) await act(async () => void (await new Promise((r) => setTimeout(r, OPENING))));
}

/** The pad reads the field again once React has settled it (the end of the press): a microtask */
const settle = () => act(async () => void (await Promise.resolve()));

const pad = (c: HTMLElement) => c.ownerDocument.querySelector('[data-slot="numpad"]');
const display = (c: HTMLElement) =>
  c.ownerDocument.querySelector<HTMLElement>('[data-slot="numpad-value"]')!;
const press = (c: HTMLElement, key: string) =>
  fireEvent.click(c.ownerDocument.querySelector(`[data-key="${key}"]`)!);

/** A plain field with its own text, the way many cards hold one */
function Plain({ start, mode = 'decimal' }: { start: string; mode?: 'decimal' | 'numeric' }) {
  const [text, setText] = useState(start);
  return (
    <input
      aria-label="Wert (mm)"
      inputMode={mode}
      value={text}
      onChange={(e) => setText(e.target.value)}
    />
  );
}

/** Two plain fields side by side, each with its own text: the pad is opened on one and a finger comes down on the other */
function Pair() {
  const [a, setA] = useState('8');
  const [b, setB] = useState('12');
  return (
    <>
      <input
        aria-label="Erster Wert"
        inputMode="decimal"
        value={a}
        onChange={(e) => setA(e.target.value)}
      />
      <input
        aria-label="Zweiter Wert"
        inputMode="decimal"
        value={b}
        onChange={(e) => setB(e.target.value)}
      />
    </>
  );
}

describe('the number pad: the first key replaces the text it opened with', () => {
  beforeEach(() => {
    Element.prototype.scrollIntoView = vi.fn();
  });
  afterEach(() => {
    cleanup();
    delete (Element.prototype as { scrollIntoView?: unknown }).scrollIntoView;
  });

  it('shows the text selected, and the first digit replaces it; the next ones are written after it', async () => {
    const { container, getByLabelText } = render(
      <>
        <NumpadLayer />
        <Plain start="8" />
      </>,
    );
    const field = getByLabelText('Wert (mm)') as HTMLInputElement;
    await touch(field);
    expect(pad(container)).not.toBeNull();
    expect(display(container).textContent).toBe('8');
    expect(display(container).dataset.selected).toBe('true');
    press(container, '5');
    expect(field.value).toBe('5');
    expect(display(container).textContent).toBe('5');
    expect(display(container).dataset.selected).toBeUndefined();
    press(container, '2');
    expect(field.value).toBe('52');
    press(container, 'separator');
    press(container, '5');
    expect(field.value).toBe('52,5');
  });

  it('a decimal sign as the first key starts "0,"; the text it replaced is gone', async () => {
    const { container, getByLabelText } = render(
      <>
        <NumpadLayer />
        <Plain start="12,5" />
      </>,
    );
    const field = getByLabelText('Wert (mm)') as HTMLInputElement;
    await touch(field);
    press(container, 'separator');
    expect(field.value).toBe('0,');
    press(container, '7');
    expect(field.value).toBe('0,7');
  });

  it('the sign and the delete key edit the text; what comes after is written after it', async () => {
    const { container, getByLabelText } = render(
      <>
        <NumpadLayer />
        <Plain start="12,5" />
      </>,
    );
    const field = getByLabelText('Wert (mm)') as HTMLInputElement;
    await touch(field);
    press(container, 'sign');
    expect(field.value).toBe('-12,5');
    expect(display(container).dataset.selected).toBeUndefined();
    press(container, '7');
    expect(field.value).toBe('-12,57');
    // (the same on a second opening, with the delete key)
    press(container, 'back');
    press(container, 'back');
    expect(field.value).toBe('-12,');
    cleanup();
    const again = render(
      <>
        <NumpadLayer />
        <Plain start="12,5" />
      </>,
    );
    const second = again.getByLabelText('Wert (mm)') as HTMLInputElement;
    await touch(second);
    press(again.container, 'back');
    expect(second.value).toBe('12,');
    expect(display(again.container).dataset.selected).toBeUndefined();
    press(again.container, '8');
    expect(second.value).toBe('12,8');
  });

  it('C clears the field, and the next key starts the number', async () => {
    const { container, getByLabelText } = render(
      <>
        <NumpadLayer />
        <Plain start="12,5" />
      </>,
    );
    const field = getByLabelText('Wert (mm)') as HTMLInputElement;
    await touch(field);
    press(container, 'clear');
    expect(field.value).toBe('');
    expect(display(container).dataset.selected).toBeUndefined();
    press(container, '3');
    expect(field.value).toBe('3');
  });

  it('has nothing selected on a field with no text: the keys write as ever', async () => {
    const { container, getByLabelText } = render(
      <>
        <NumpadLayer />
        <Plain start="" />
      </>,
    );
    const field = getByLabelText('Wert (mm)') as HTMLInputElement;
    await touch(field);
    expect(display(container).dataset.selected).toBeUndefined();
    press(container, '4');
    press(container, '2');
    expect(field.value).toBe('42');
  });

  it('what a hardware keyboard types ends the selection: it writes after the text, as it always did', async () => {
    const { container, getByLabelText } = render(
      <>
        <NumpadLayer />
        <Plain start="4" />
      </>,
    );
    const field = getByLabelText('Wert (mm)') as HTMLInputElement;
    await touch(field);
    expect(display(container).dataset.selected).toBe('true');
    fireEvent.input(field, { target: { value: '42' } });
    expect(display(container).dataset.selected).toBeUndefined();
    press(container, '1');
    expect(field.value).toBe('421');
  });

  it('a key that arrives while the pad is opening takes nothing and keeps the selection', async () => {
    const { container, getByLabelText } = render(
      <>
        <NumpadLayer />
        <Plain start="8" />
      </>,
    );
    const field = getByLabelText('Wert (mm)') as HTMLInputElement;
    await touch(field, false);
    // (the tap that opened the pad ends on a key: it must not press it – and must not use up the selection)
    press(container, '5');
    expect(field.value).toBe('8');
    expect(display(container).dataset.selected).toBe('true');
    await act(async () => void (await new Promise((r) => setTimeout(r, OPENING))));
    press(container, '5');
    expect(field.value).toBe('5');
  });

  it('selects again whenever the pad is opened anew on text; a pad opened and closed without a key changes nothing', async () => {
    const { container, getByLabelText, getByText } = render(
      <>
        <NumpadLayer />
        <Plain start="8" />
        <button type="button">elsewhere</button>
      </>,
    );
    const field = getByLabelText('Wert (mm)') as HTMLInputElement;
    await touch(field);
    expect(display(container).dataset.selected).toBe('true');
    // the pad goes with a tap elsewhere; the text is as it was
    const other = getByText('elsewhere');
    act(() => {
      other.dispatchEvent(
        new PointerEvent('pointerdown', { bubbles: true, pointerType: 'touch', pointerId: 8 }),
      );
    });
    expect(pad(container)).toBeNull();
    expect(field.value).toBe('8');
    await touch(field);
    expect(display(container).dataset.selected).toBe('true');
    press(container, '6');
    expect(field.value).toBe('6');
    // opened once more over what was typed: that is selected too
    act(() => {
      other.dispatchEvent(
        new PointerEvent('pointerdown', { bubbles: true, pointerType: 'touch', pointerId: 9 }),
      );
    });
    await touch(field);
    expect(display(container).dataset.selected).toBe('true');
    press(container, '9');
    expect(field.value).toBe('9');
  });

  it('a field of whole numbers: the first digit replaces, the decimal sign is not there', async () => {
    const { container, getByLabelText } = render(
      <>
        <NumpadLayer />
        <Plain start="12" mode="numeric" />
      </>,
    );
    const field = getByLabelText('Wert (mm)') as HTMLInputElement;
    await touch(field);
    expect(
      container.ownerDocument.querySelector<HTMLButtonElement>('[data-key="separator"]')!.disabled,
    ).toBe(true);
    press(container, '7');
    expect(field.value).toBe('7');
  });

  it('the depth of a part: a 5 over an own 8 is an own 5, and C gives it back to the default', async () => {
    const changes: (number | undefined)[] = [];
    function Depth() {
      const [own, setOwn] = useState<number | undefined>(8);
      return (
        <NumberField
          bare
          label={{ text: 'Frästiefe Kontur 1 (mm)' }}
          value={own}
          min={0.01}
          placeholder="6"
          onChange={(v) => {
            changes.push(v);
            setOwn(v);
          }}
        />
      );
    }
    const { container, getByLabelText } = render(
      <>
        <NumpadLayer />
        <Depth />
      </>,
    );
    const field = getByLabelText('Frästiefe Kontur 1 (mm)') as HTMLInputElement;
    expect(field.value).toBe('8');
    await touch(field);
    expect(display(container).textContent).toBe('8');
    press(container, '5');
    expect(field.value).toBe('5');
    expect(changes).toEqual([5]);
    // C: the field is empty again and the part has no depth of its own – the placeholder (the default) shows
    press(container, 'clear');
    expect(field.value).toBe('');
    expect(changes).toEqual([5, undefined]);
    // a field that is empty, the inherited number only its placeholder: the keys start the number, nothing is "selected"
    cleanup();
    const bare = render(
      <>
        <NumpadLayer />
        <NumberField
          bare
          label={{ text: 'Frästiefe Kontur 1 (mm)' }}
          value={undefined}
          placeholder="6"
          onChange={() => {}}
        />
      </>,
    );
    const empty = bare.getByLabelText('Frästiefe Kontur 1 (mm)') as HTMLInputElement;
    await touch(empty);
    expect(display(bare.container).dataset.selected).toBeUndefined();
    press(bare.container, '4');
    expect(empty.value).toBe('4');
  });
});

describe('the number pad: a second field touched while the pad is open', () => {
  beforeEach(() => {
    Element.prototype.scrollIntoView = vi.fn();
  });
  afterEach(() => {
    cleanup();
    delete (Element.prototype as { scrollIntoView?: unknown }).scrollIntoView;
  });

  it('moves to the new field: its text is selected, a key replaces it there only, and the first field keeps what it had', async () => {
    const { container, getByLabelText } = render(
      <>
        <NumpadLayer />
        <Pair />
      </>,
    );
    const first = getByLabelText('Erster Wert') as HTMLInputElement;
    const second = getByLabelText('Zweiter Wert') as HTMLInputElement;
    await touch(first);
    expect(display(container).textContent).toBe('8');
    press(container, '3');
    expect(first.value).toBe('3');
    // a finger on the other field, with no "Übernehmen" in between
    await touch(second);
    expect(pad(container)).not.toBeNull();
    expect(container.ownerDocument.activeElement).toBe(second);
    expect(container.ownerDocument.querySelector('[data-slot="numpad-label"]')?.textContent).toBe(
      'Zweiter Wert',
    );
    expect(display(container).textContent).toBe('12');
    expect(display(container).dataset.selected).toBe('true');
    // the system keyboard stays down for the field the pad serves, and is back for the one it left
    expect(second.getAttribute('inputmode')).toBe('none');
    expect(first.getAttribute('inputmode')).toBe('decimal');
    press(container, '5');
    expect(second.value).toBe('5');
    expect(first.value).toBe('3');
    expect(display(container).textContent).toBe('5');
    press(container, '7');
    expect(second.value).toBe('57');
    expect(first.value).toBe('3');
    // and back again, the same way
    await touch(first);
    expect(display(container).textContent).toBe('3');
    expect(display(container).dataset.selected).toBe('true');
    press(container, '9');
    expect(first.value).toBe('9');
    expect(second.value).toBe('57');
    expect(second.getAttribute('inputmode')).toBe('decimal');
    expect(first.getAttribute('inputmode')).toBe('none');
  });

  it('a tap elsewhere still takes the pad away and gives the field its own input mode back', async () => {
    const { container, getByLabelText, getByText } = render(
      <>
        <NumpadLayer />
        <Pair />
        <button type="button">elsewhere</button>
      </>,
    );
    const first = getByLabelText('Erster Wert') as HTMLInputElement;
    const second = getByLabelText('Zweiter Wert') as HTMLInputElement;
    await touch(first);
    await touch(second);
    act(() => {
      getByText('elsewhere').dispatchEvent(
        new PointerEvent('pointerdown', { bubbles: true, pointerType: 'touch', pointerId: 8 }),
      );
    });
    expect(pad(container)).toBeNull();
    expect(first.getAttribute('inputmode')).toBe('decimal');
    expect(second.getAttribute('inputmode')).toBe('decimal');
  });
});

describe('the number pad: the display shows what the field made of a key', () => {
  beforeEach(() => {
    Element.prototype.scrollIntoView = vi.fn();
  });
  afterEach(() => {
    cleanup();
    delete (Element.prototype as { scrollIntoView?: unknown }).scrollIntoView;
  });

  it('a field that cannot be emptied (an interval): the display follows it back to its own 1 – no blank, no stale number', async () => {
    // the way the camera card holds its interval: digits only, never below 1
    function Interval() {
      const [seconds, setSeconds] = useState(10);
      return (
        <input
          aria-label="Intervall (s)"
          inputMode="numeric"
          value={String(seconds)}
          onChange={(e) => setSeconds(Number(e.target.value.replace(/\D/g, '')) || 1)}
        />
      );
    }
    const { container, getByLabelText } = render(
      <>
        <NumpadLayer />
        <Interval />
      </>,
    );
    const field = getByLabelText('Intervall (s)') as HTMLInputElement;
    await touch(field);
    expect(display(container).textContent).toBe('10');
    press(container, 'clear');
    await settle();
    // the field answered the empty text with its 1: that is what is there, and what the pad shows
    expect(field.value).toBe('1');
    expect(display(container).textContent).toBe('1');
    press(container, '5');
    await settle();
    expect(field.value).toBe('15');
    expect(display(container).textContent).toBe('15');
    press(container, 'back');
    await settle();
    press(container, 'back');
    await settle();
    expect(field.value).toBe('1');
    expect(display(container).textContent).toBe('1');
  });

  it('a field of digits only (a line number): the sign key leaves the text as the field made it, and the display says so', async () => {
    function Line() {
      const [text, setText] = useState('12');
      return (
        <input
          aria-label="Zeile"
          inputMode="numeric"
          value={text}
          onChange={(e) => setText(e.target.value.replace(/\D/g, ''))}
        />
      );
    }
    const { container, getByLabelText } = render(
      <>
        <NumpadLayer />
        <Line />
      </>,
    );
    const field = getByLabelText('Zeile') as HTMLInputElement;
    await touch(field);
    press(container, 'sign');
    await settle();
    expect(field.value).toBe('12');
    expect(display(container).textContent).toBe('12');
    press(container, '3');
    await settle();
    expect(field.value).toBe('123');
    expect(display(container).textContent).toBe('123');
  });

  it('a number field that holds a value to its range: the display shows the number kept, not the one typed', async () => {
    const changes: (number | undefined)[] = [];
    function Teeth() {
      const [n, setN] = useState<number | undefined>(5);
      return (
        <NumberField
          bare
          label={{ text: 'Zähne' }}
          value={n}
          min={3}
          max={32}
          onChange={(v) => {
            changes.push(v);
            setN(v);
          }}
        />
      );
    }
    const { container, getByLabelText } = render(
      <>
        <NumpadLayer />
        <Teeth />
      </>,
    );
    const field = getByLabelText('Zähne') as HTMLInputElement;
    await touch(field);
    press(container, '9');
    await settle();
    expect(field.value).toBe('9');
    expect(display(container).textContent).toBe('9');
    press(container, '9');
    await settle();
    // 99 is more than the field takes: it shows (and keeps) 32, and so does the pad
    expect(field.value).toBe('32');
    expect(changes.at(-1)).toBe(32);
    expect(display(container).textContent).toBe('32');
  });

  it('a hardware keyboard types beyond what the field takes: the field answers with the text it had, and the display shows that, not the typed text', async () => {
    // (no key of the pad: the typed text arrives as an `input` event from outside; the field keeps its 32, so no
    // `value` attribute changes and nothing but a second look at the field tells the display)
    function Teeth() {
      const [n, setN] = useState<number | undefined>(32);
      return (
        <NumberField
          bare
          label={{ text: 'Zähne' }}
          value={n}
          min={3}
          max={32}
          onChange={(v) => setN(v)}
        />
      );
    }
    const { container, getByLabelText } = render(
      <>
        <NumpadLayer />
        <Teeth />
      </>,
    );
    const field = getByLabelText('Zähne') as HTMLInputElement;
    await touch(field);
    expect(display(container).textContent).toBe('32');
    fireEvent.input(field, { target: { value: '329' } });
    await settle();
    expect(field.value).toBe('32');
    expect(display(container).textContent).toBe('32');
  });

  it('the app rewrites the text while the pad is open: the display follows it, still selected, and the next digit replaces it', async () => {
    // (no key of the pad, no keyboard: only the field's own text changes – a card that tidies a number a render later does the same)
    let rewrite: (text: string) => void = () => {};
    function Rewritten() {
      const [text, setText] = useState('8');
      rewrite = setText;
      return (
        <input
          aria-label="Wert (mm)"
          inputMode="decimal"
          value={text}
          onChange={(e) => setText(e.target.value)}
        />
      );
    }
    const { container, getByLabelText } = render(
      <>
        <NumpadLayer />
        <Rewritten />
      </>,
    );
    const field = getByLabelText('Wert (mm)') as HTMLInputElement;
    await touch(field);
    expect(display(container).textContent).toBe('8');
    act(() => rewrite('9'));
    await settle();
    expect(field.value).toBe('9');
    expect(display(container).textContent).toBe('9');
    expect(display(container).dataset.selected).toBe('true');
    press(container, '4');
    await settle();
    expect(field.value).toBe('4');
    expect(display(container).textContent).toBe('4');
  });
});
