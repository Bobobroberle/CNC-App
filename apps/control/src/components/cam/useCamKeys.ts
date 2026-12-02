import { useEffect } from 'react';
import { camKey, typingInto } from '../../lib/camKeys';
import { useCam } from '../../store/cam';
import { useSeries } from '../../store/series';

/**
 * The keys of a drawing program, while the drawing workspace is on the screen and the keys are not being typed into a
 * field. They act on the drawing alone – never on the machine. Mounted once, by the stage of the drawing workspace
 * (`CamStage`): the keys do not depend on the panel that is beside the picture (or, with "Großbild", away), and they
 * rest while the series flow is put together – its card has no drawing to act on.
 */
export function useCamKeys(): void {
  useEffect(() => {
    const down = (e: KeyboardEvent) => {
      if (typingInto(e.target) || document.querySelector('dialog[open], [role="dialog"]')) return;
      const key = camKey(e);
      const cam = useCam.getState();
      if (!key || !cam.project) return;
      // The series flow replaces the drawing's cards: nothing of the drawing is edited by a key meanwhile.
      if (useSeries.getState().open) return;
      // Without a selection the keys that act on it stay the browser's (arrows scroll the page).
      const onSelection = ['delete', 'nudge', 'duplicate', 'copy'].includes(key.do);
      if (onSelection && cam.selected === null) return;
      e.preventDefault();
      switch (key.do) {
        case 'delete':
          return cam.removeSelection();
        case 'deselect':
          return cam.select(null);
        case 'nudge':
          return cam.nudge(key.dx, key.dy);
        case 'undo':
          return cam.undo();
        case 'redo':
          return cam.redo();
        case 'duplicate':
          return cam.duplicate();
        case 'copy':
          return cam.copy();
        case 'paste':
          return cam.paste();
        case 'all':
          return cam.selectAll();
      }
    };
    window.addEventListener('keydown', down);
    return () => window.removeEventListener('keydown', down);
  }, []);
}
