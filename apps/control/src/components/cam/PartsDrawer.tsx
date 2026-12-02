import { t } from '../../i18n';
import { groupRows } from '../../lib/camGroupRows';
import { hasCorners } from '../../lib/camOptions';
import { partsOf } from '../../lib/camItems';
import { useCam } from '../../store/cam';
import { useUi } from '../../store/ui';
import { Button } from '../../ui/button';
import { FloatWindow } from '../../ui/float';
import { ItemRow } from './CamRows';
import { GroupRow } from './GroupRow';

/**
 * "Teile": the list of the parts of the drawing in a window over the picture – one lean row each (`ItemRow`: the box that
 * takes it into the selection, its name, colour, place in the order, the eye, how it is cut in words, the way to remove it)
 * **– and one row for a group of several parts** (`GroupRow`, `lib/camGroupRows.ts`: a raster, a file's contours, what was
 * grouped by hand; it unfolds to the rows of its parts, closed by default), the notes that belong to the list (what the eyes
 * have hidden, the relief, the text on the back – they count PARTS) and the way to clear the drawing. A part's row says its
 * number among ALL the parts, in a group or out of it. It is the old card "Wie wird gefräst?" without what is the drawing's as a whole (`DrawingProps`) – and it is
 * where `data-find="cam-how"` is, the place the quick search ends in for everything of the parts.
 *
 * **The list is mounted while the window is open, not before** (the window itself stays in the page, hidden, for the quick
 * search): 200 hidden rows cost, measured – headless Chromium, software raster, 200 parts made with the raster –, 25–40 ms more
 * for the frame after every change of the selection (47–64 ms against 19–26 ms for "Alles auswählen"), about 70–140 ms more
 * for applying the raster, and saved only the 35–45 ms it takes the window to open (80 ms against 115–124 ms). A closed
 * list nobody looks at must not tax the picture. The price: the quick search cannot land on a row's eye in a closed window
 * – it ends in the window (`cam-how`), which it opens.
 */
export function PartsDrawer() {
  const open = useUi((s) => s.camDrawer === 'parts');
  const setDrawer = useUi((s) => s.setCamDrawer);
  const items = useCam((s) => s.project?.items);
  const cam = useCam.getState();
  const name = t('camChrome.windows.parts');
  if (!items) return null;
  const parts = partsOf(items);
  // What is cut: the parts the eye has not hidden
  const shown = parts.filter((i) => !i.hidden);
  const hiddenCount = parts.length - shown.length;
  const relieved = parts.some((i) => i.relief !== null && hasCorners(i));
  const backText = parts.some((i) => i.side === 'back' && i.text !== undefined);
  return (
    <FloatWindow
      open={open}
      onOpen={() => setDrawer('parts')}
      onClose={() => setDrawer(null)}
      title={name}
      closeLabel={t('camChrome.windows.close', { name })}
      testId="cam-parts-drawer"
      find="cam-how"
      className="cam-drawer cam-drawer-parts"
      bodyClassName="cam-win-body"
    >
      {!open ? null : parts.length > 0 ? (
        <>
          <ul className="cam-list" data-testid="cam-contours">
            {groupRows(parts).map((row) =>
              row.items.length === 1 ? (
                <ItemRow key={row.items[0]!.id} item={row.items[0]!} n={row.numbers[0]!} />
              ) : (
                <GroupRow
                  key={`group-${row.group}`}
                  group={row.group}
                  items={row.items}
                  numbers={row.numbers}
                />
              ),
            )}
          </ul>
          {/* Below the list, never above it: what the eye just tapped must not move away from the finger */}
          {hiddenCount > 0 ? (
            <div className="cam-hidden" data-testid="cam-hidden">
              <p className="text-muted-foreground text-sm">
                {shown.length === 0 ? t('cam.hide.allHidden') : t('cam.hide.note')}
              </p>
              <Button
                variant="outline"
                data-find="cam-show-all"
                data-testid="cam-show-all"
                onClick={cam.showAll}
              >
                {t('cam.hide.showAll')}
              </Button>
            </div>
          ) : null}
          {relieved ? <p className="text-muted-foreground text-sm">{t('cam.reliefHint')}</p> : null}
          {backText ? <p className="text-muted-foreground text-sm">{t('flip.backText')}</p> : null}
          <Button variant="outline" className="cam-clear" onClick={cam.clear}>
            {t('cam.clear')}
          </Button>
        </>
      ) : (
        <p className="text-muted-foreground text-sm">{t('cam.empty')}</p>
      )}
    </FloatWindow>
  );
}
