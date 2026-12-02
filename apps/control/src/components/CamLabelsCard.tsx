import { t } from '../i18n';
import { useUi } from '../store/ui';
import { Card, CardTitle } from '../ui/card';
import { Checkbox } from '../ui/checkbox';
import { Label } from '../ui/label';

/**
 * Einstellungen → Maschine → "Beschriftungen zeigen": the names beside the symbol buttons of the drawing workspace (the
 * tool column and the view's buttons) – off by default, because the symbols are the point (DESIGN.md §7: the exception
 * to "icons always with a label" is an assumption the operator has not confirmed; this is the way back). **This device's
 * choice**: it lives in the browser (`useUi.labels`, key `lowrider-control.camLabels`, like `oneFinger`) and is never one
 * of the settings the Pi hands to the other devices. A long press on a symbol shows its name whatever is chosen here.
 * The same switch is in the strip's menu "Anzeigen".
 *
 * The anchor on the card is that of the card "Darstellung" beside it, which this card belongs to: the quick search has no
 * entry of its own for it yet (a new anchor needs a command in `lib/commands.ts` – `labels` – and then the anchor
 * `cam-labels` in its place here; the integrator does both).
 */
export function CamLabelsCard() {
  const labels = useUi((s) => s.labels);
  return (
    <Card className="gap-3 p-4" data-testid="cam-labels-card" data-find="appearance">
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
