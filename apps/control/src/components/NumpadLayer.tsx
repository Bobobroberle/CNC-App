import { useEffect, useRef, useState } from 'react';
import { t } from '../i18n';
import { getLocale } from '../lib/format';
import { pressKey, scrollAbovePad, separatorOf, unitOf, type NumpadKey } from '../lib/numpad';
import { Numpad } from '../ui/numpad';

/** For this long after the finger that opened the pad has lifted, its keys take nothing: that tap may end on one, ms */
const OPENING_MS = 80;
const FIELDS = 'input[inputmode="decimal"], input[inputmode="numeric"], input[data-numpad]';

/** Writes into a field the way typing does: React hears the `input` event. */
function write(input: HTMLInputElement, value: string) {
  const setter = Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, 'value')?.set;
  setter?.call(input, value);
  input.dispatchEvent(new Event('input', { bubbles: true }));
}

function labelOf(input: HTMLInputElement): string {
  return (
    input.getAttribute('aria-label') ??
    input.labels?.[0]?.textContent ??
    input.closest('[data-slot="field"]')?.querySelector('label')?.textContent ??
    input.placeholder ??
    ''
  ).trim();
}

/**
 * The app's own number pad (DESIGN.md §8): a number field touched with a
 * finger or a pen gets our pad instead of the system keyboard. The field
 * keeps the focus, so a hardware keyboard still types into it; with a mouse
 * nothing changes. `parseNumber` reads what was entered, as before. A field that holds
 * text opens with that text selected: the first digit or decimal key replaces it.
 */
export function NumpadLayer() {
  const [field, setField] = useState<HTMLInputElement | null>(null);
  const [value, setValue] = useState('');
  /** The text the pad opened with, still as it was: the first digit or decimal key replaces it (`pressKey`) */
  const [selected, setSelected] = useState(false);
  const current = useRef<HTMLInputElement | null>(null);
  current.current = field;
  /** Until when the keys take nothing: the tap that opened the pad must not press one of them */
  const opening = useRef(0);

  useEffect(() => {
    const close = () => {
      const input = current.current;
      if (!input) return;
      const mode = input.dataset.numpad;
      if (mode) input.setAttribute('inputmode', mode);
      setField(null);
    };
    const down = (e: PointerEvent) => {
      const target = e.target instanceof Element ? e.target : null;
      if (target?.closest('[data-slot="numpad"]')) return;
      const input = target?.closest<HTMLInputElement>(FIELDS) ?? null;
      if (!input || input.disabled || input.readOnly || e.pointerType === 'mouse') {
        // Anywhere else: the pad goes (the field loses the focus by itself).
        if (input !== current.current) close();
        return;
      }
      if (input === current.current) return;
      close();
      // The system keyboard stays down for this field while our pad serves it.
      input.dataset.numpad ??= input.getAttribute('inputmode') ?? 'decimal';
      input.setAttribute('inputmode', 'none');
      setValue(input.value);
      setSelected(input.value !== '');
      // (the focus below ends the old field's focus synchronously, before the next render has taken `field` into
      // `current`: `left` must already see the new field here, or it closes the pad that was just moved to it)
      current.current = input;
      setField(input);
      // The pad may come up right under the finger (a field at the bottom right): the tap
      // then ends on the pad and would never give the field the focus – so it gets it here.
      // The system keyboard stays down (`inputmode="none"`).
      const finger = e.pointerId;
      opening.current = Number.POSITIVE_INFINITY;
      const lifted = (up: PointerEvent) => {
        if (up.pointerId !== finger) return;
        opening.current = performance.now() + OPENING_MS;
        window.removeEventListener('pointerup', lifted, true);
        window.removeEventListener('pointercancel', lifted, true);
      };
      window.addEventListener('pointerup', lifted, true);
      window.addEventListener('pointercancel', lifted, true);
      input.focus({ preventScroll: true });
    };
    const typed = (e: Event) => {
      if (e.target !== current.current) return;
      setValue((e.target as HTMLInputElement).value);
      // whatever was typed – by a key of the pad or on a keyboard – is an edit: the text is no longer selected
      setSelected(false);
    };
    // After the field's own handler (this one listens in the bubbling phase, React's listener on the root has run before it
    // and has queued its render): what a field made of the typed text – a keyboard beyond its range, a text it answers with
    // the one it had – is read once more when that render is done. A field that answers with the text it had changes no
    // `value` attribute, so the observer below would never tell the display.
    const settled = (e: Event) => {
      const input = e.target;
      if (input !== current.current || !(input instanceof HTMLInputElement)) return;
      queueMicrotask(() => {
        if (current.current === input) setValue(input.value);
      });
    };
    const left = (e: FocusEvent) => {
      if (e.target === current.current) close();
    };
    document.addEventListener('pointerdown', down, true);
    document.addEventListener('input', typed, true);
    document.addEventListener('input', settled);
    document.addEventListener('focusout', left, true);
    return () => {
      document.removeEventListener('pointerdown', down, true);
      document.removeEventListener('input', typed, true);
      document.removeEventListener('input', settled);
      document.removeEventListener('focusout', left, true);
    };
  }, []);

  // The field stays in sight above the pad: in the box that scrolls it, and – the pad lies over the lower right of the screen –
  // not under the pad (a field of a window over the picture – `ui/float.tsx`).
  useEffect(() => {
    if (!field) return;
    field.scrollIntoView({ block: 'nearest' });
    const pad = document.querySelector('.numpad-layer');
    // (only a window over the picture: the places' own panels are as they were)
    const scroller = field.closest<HTMLElement>('.float-window-body');
    if (!pad || !scroller) return;
    const lift = scrollAbovePad(
      field.getBoundingClientRect(),
      pad.getBoundingClientRect(),
      scroller.getBoundingClientRect(),
    );
    // A field near the foot of the window cannot be lifted above the pad – the window cannot scroll further than its content
    // (measured: the nest gap of the properties window, the last field, lay 887 px from the top with the pad's top at 824; the
    // window ended 175 px below it, so the most it could rise was 169 of the 284 px it had to). So the window gets the room it
    // lacks as padding at its foot, as much as this field needs and only once (it stays for as long as the window does: taking
    // it away when the pad closes would move the window's content under the finger that closed the pad).
    const short = lift - (scroller.scrollHeight - scroller.clientHeight - scroller.scrollTop);
    if (short > 0) {
      const now = Number.parseFloat(getComputedStyle(scroller).paddingBottom) || 0;
      scroller.style.paddingBottom = `${now + Math.ceil(short)}px`;
    }
    // (assigned, not `scrollTo({ behavior: 'instant' })`: an older Safari throws on it)
    scroller.scrollTop += lift;
  }, [field]);

  // The display shows what the field holds. A field may make something else of a text than was written into it – keep its
  // range, drop what is no digit, give a text that is too long back as the number it kept – and React sets that when it has
  // rendered the field (for a number the card tidies, one render later than the key). React keeps the `value` attribute of a
  // text field in step with what it shows, so the display follows that, wherever the change came from (`onKey` reads once
  // more at the end of the press: a field that answers with the text it had changes no attribute).
  useEffect(() => {
    if (!field) return;
    const watch = new MutationObserver(() => setValue(field.value));
    watch.observe(field, { attributes: true, attributeFilter: ['value'] });
    return () => watch.disconnect();
  }, [field]);

  if (!field) return null;
  const whole = field.dataset.numpad === 'numeric';
  const separator = separatorOf(getLocale());
  const label = labelOf(field);
  const onKey = (key: NumpadKey) => {
    if (performance.now() < opening.current) return;
    const next = pressKey(field.value, key, { separator, whole }, selected);
    // (the write is an `input` event on the field: `typed` ends the selection, as it does for a keyboard)
    write(field, next);
    setValue(next);
    // (a field that answers with the text it had – an empty text with its own 1 – changes no attribute, and React puts
    // its answer into the field only when the press is over: the display reads the field again then)
    queueMicrotask(() => {
      if (current.current === field) setValue(field.value);
    });
  };
  return (
    <Numpad
      className="numpad-layer"
      data-no-swipe
      label={label}
      value={value}
      selected={selected}
      unit={unitOf(label)}
      separator={separator}
      whole={whole}
      labels={{
        back: t('numpad.back'),
        sign: t('numpad.sign'),
        separator: t('numpad.separator'),
        clear: t('numpad.clear'),
        done: t('numpad.done'),
      }}
      onKey={onKey}
      onDone={() => field.blur()}
    />
  );
}
