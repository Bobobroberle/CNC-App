import { create } from 'zustand';
import type { MessageKey } from '../i18n';

/**
 * The function the operator used last in the drawing workspace, for the hint line under the picture ("Rechteck
 * hinzugefügt"): a text with the time it was said at. The line shows it for `USED_MS` (`lib/camHint.ts`) and then
 * falls back to its standing sentence – nothing here ever changes the drawing, the program or the machine.
 *
 * It lives only while the workspace is shown: the tool column clears it when it goes (`CamTools`), so a message from a
 * drawing that was closed never greets the next one.
 */
interface CamHintStore {
  used: { key: MessageKey; params?: Record<string, string | number>; at: number } | null;
  /** Says what was just done (the text is a message key with its parameters; the time is now) */
  note(key: MessageKey, params?: Record<string, string | number>): void;
  clear(): void;
}

export const useCamHint = create<CamHintStore>((set) => ({
  used: null,
  note: (key, params) => set({ used: { key, params, at: Date.now() } }),
  clear: () => set({ used: null }),
}));
