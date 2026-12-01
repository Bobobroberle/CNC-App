import { t } from '../i18n';
import { useUi, type OneFinger } from '../store/ui';
import { Card, CardTitle } from '../ui/card';
import { SegmentedControl, SegmentedControlItem } from '../ui/segmented-control';

/** The two answers, in the order of the control: the frame is the default and comes first */
const CHOICES: readonly OneFinger[] = ['frame', 'view'];

/**
 * Einstellungen → Maschine → "Ein Finger auf leerer Fläche": what one finger – or the mouse – dragged on empty table in
 * the drawing does: draw a frame that takes what it touches (the default, every device) or move the view (the way back
 * for a device where that suits better). **This device's choice**: it lives in the browser (`useUi.oneFinger`, key
 * `lowrider-control.oneFinger`, like the snapping switches) and is never one of the settings the Pi hands to the other
 * devices. Two fingers, the wheel, the middle mouse button and the buttons of the view move the view whatever is chosen;
 * a tap selects either way, and Shift/Ctrl + drag on a computer still draws a frame that adds.
 */
export function OneFingerCard() {
  const how = useUi((s) => s.oneFinger);
  const setHow = useUi((s) => s.setOneFinger);
  return (
    <Card className="gap-3 p-4" data-testid="one-finger" data-find="one-finger">
      <CardTitle render={<h2 />}>{t('oneFinger.title')}</CardTitle>
      <SegmentedControl role="group" aria-label={t('oneFinger.group')} className="w-full *:flex-1">
        {CHOICES.map((id) => (
          <SegmentedControlItem
            key={id}
            pressed={how === id}
            data-testid={`one-finger-${id}`}
            onClick={() => setHow(id)}
          >
            {t(`oneFinger.${id}`)}
          </SegmentedControlItem>
        ))}
      </SegmentedControl>
      <p className="text-muted-foreground text-sm">{t('oneFinger.hintFrame')}</p>
      <p className="text-muted-foreground text-sm">{t('oneFinger.hintView')}</p>
      <p className="text-muted-foreground text-sm">{t('oneFinger.always')}</p>
    </Card>
  );
}
