import { selectionMoved } from '../lib/camReveal';
import type { Selection } from '../lib/camItems';
import { useCam } from '../store/cam';
import type { StageViewHost } from './usePanZoom';

/**
 * After a gesture on the table: if it left another selection than it began with, and not an empty one, the card of
 * the selection may be brought into view – the panel decides (`revealDecision`). The ONLY caller of
 * `requestReveal`: nothing the finger does inside the panel, no key, no undo asks for it.
 */
function asked(before: Selection): void {
  const cam = useCam.getState();
  if (selectionMoved(before, cam.selected, cam.project?.items ?? [])) cam.requestReveal();
}

/**
 * The host of the table's gesture layer, with the one thing added: when a finger that took hold of something is
 * lifted, or a tap is made, and the selection is another one than it was when the finger came down, the panel is
 * asked to show the card (`asked`).
 *
 * - The selection a gesture began with is taken as it comes down (`grab`) or, for a tap that took nothing, as the tap is
 *   made. A press selects nothing by itself (a part is selected by a tap, a set of parts by a frame): the selection
 *   changes in the frame's `end(true)` – drawn across the table, decided by letting go – or in the tap that follows it.
 * - Only a finger that was LIFTED asks: a second finger that takes the grab away and a lost touch (`end` without
 *   `lifted`) do not – which is also why a frame that is dropped asks for nothing. The gesture layer calls `end(true)` and
 *   then `tap()` – and the frame and the Shift tap decide in those – so the comparison is made once the whole of it has
 *   run (a microtask). A frame that touches nothing leaves an empty selection, which never asks.
 * - A double tap: the first tap has asked already, and the panel has moved by then (said in the report, not hidden). The
 *   second takes the first back and zooms, but a second tap that is a grab's tap queues its own question (`before` is the
 *   selection at that press) – where the take-back leaves another selection than that, the reveal asks again (seen in an
 *   isolated test of this wrapper; whether the panel then scrolls twice was not observed).
 */
export function askingForReveal(host: StageViewHost): StageViewHost {
  const grab = host.grab;
  return {
    ...host,
    tap(p, kind, modifiers) {
      const before = useCam.getState().selected;
      const undo = modifiers ? host.tap?.(p, kind, modifiers) : host.tap?.(p, kind);
      asked(before);
      return undo;
    },
    grab: grab
      ? (p, kind, modifiers) => {
          const before = useCam.getState().selected;
          const held = modifiers ? grab.call(host, p, kind, modifiers) : grab.call(host, p, kind);
          if (!held) return held;
          return {
            ...held,
            end(lifted) {
              if (lifted) held.end(true);
              else held.end();
              if (lifted) queueMicrotask(() => asked(before));
            },
          };
        }
      : undefined,
  };
}
