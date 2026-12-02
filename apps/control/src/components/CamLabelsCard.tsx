import { t } from '../i18n';
import { useUi } from '../store/ui';
import { Card, CardTitle } from '../ui/card';
import { Checkbox } from '../ui/checkbox';
import { Label } from '../ui/label';

/**
 * Einstellungen → Maschine → "Beschriftungen zeigen": the words beside the symbol buttons of **the tool column and the
 * properties window's grids** – and nowhere else: the top bar's buttons, the strip's symbol form, the view's four buttons and the
 * windows' close buttons keep their symbol, because a word beside each of them would cost the width the chrome has no
 * room for (the tiers of the top bar and the strip are measured without words). Off by default, because the symbols are the
 * point (DESIGN.md §7: the exception to "icons always with a label" is an assumption the operator has not confirmed; this
 * is the way back). **This device's choice**: it lives in the browser (`useUi.labels`, key `lowrider-control.camLabels`, like
 * `oneFinger`) and is never one of the settings the Pi hands to the other devices. **A long press (500 ms) names the symbol
 * buttons of the drawing workspace** – the column, the grids, the top bar, the strip, the view's buttons, the windows' close
 * buttons (`SymbolButton`, `ui/name-hint.tsx`) – whatever is chosen here; **not the eye and the × of the parts window's rows
 * and the series flow's "Großbild"** (an `aria-label` and a `title`, nothing more). The same switch is in the strip's menu
 * "Anzeigen".
 *
 * The quick search finds the card by `cam-labels` (the entry `camLabels`, Einstellungen → Maschine).
 */
export function CamLabelsCard() {
  const labels = useUi((s) => s.labels);
  return (
    <Card className="gap-3 p-4" data-testid="cam-labels-card" data-find="cam-labels">
      <CardTitle render={<h2 />}>{t('camChrome.tools.labels')}</CardTitle>
      <Label className="min-h-target gap-3 font-normal">
        <Checkbox
          checked={labels}
          data-testid="cam-labels-setting"
          onCheckedChange={(on) => useUi.getState().setLabels(on)}
        />
        <span>{t('camChrome.tools.labels')}</span>
      </Label>
      <p className="text-muted-foreground text-sm">{t('camChrome.tools.labelsHint')}</p>
      <p className="text-muted-foreground text-sm">{t('camChrome.tools.labelsSaved')}</p>
    </Card>
  );
}
