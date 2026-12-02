import { t } from '../../i18n';
import { useCamHint } from '../../store/camHint';
import { useUi } from '../../store/ui';
import { useState } from 'react';
import { SymbolButton } from '../../ui/name-hint';
import { Checkbox } from '../../ui/checkbox';
import { Flyout } from '../../ui/float';
import { Label } from '../../ui/label';
import { Icon } from '../Icon';

/**
 * The two items of the strip under the picture that were the card's drag aids (Layout M; lane A places them):
 *
 * **`SnapButton` – "Fangen"**: a switch with its word and a magnet, `aria-pressed`, a rim and a filled magnet while it
 * is on – never the colour alone. Where a part is dragged on the table its box snaps to the lines of the other parts and of
 * the stock (`useUi.aids.snap`, this device's choice, no step of the drawing); Alt (Option) turns it off for one drag – a
 * key of a computer, said in the tooltip. What it does is said in the hint line when it is switched.
 *
 * **`ShowMenu` – "Anzeigen"**: a button that opens a small menu upward: "Abstände zeigen" (the room to the neighbours as
 * dimension lines while a part is dragged, `useUi.aids.gaps`), "Beschriftungen zeigen" (the words beside the symbol
 * buttons, `useUi.labels`) and "Bezugspunkt der Zeichnung" (Stage 4, `useUi.aids.origin`, off at first: the hint line says
 * where the selection – else all parts – lies from the zero; the tool of decision 5, "Lesart 1": it only shows, it reads no
 * machine store and writes nothing – the zero is written in Einrichten). The menu stays in the page, hidden, so the quick
 * search finds its switches and opens it.
 * Its last line is the pointer to the key sheet that the add card carried (`find.shortcuts.hint`, only where a keyboard is).
 */
export function SnapButton() {
  const snap = useUi((s) => s.aids.snap);
  const word = t('cam.arrange.snap');
  return (
    <SymbolButton
      variant="outline"
      pressed={snap}
      name={word}
      side="top"
      className="cam-strip-switch"
      data-find="cam-snap"
      data-testid="cam-snap"
      title={`${word}: ${t('cam.arrange.snapHint')} ${t('cam.arrange.snapAlt')}`}
      onClick={() => {
        useUi.getState().setAids({ snap: !snap });
        useCamHint.getState().note(snap ? 'camChrome.hint.snapOff' : 'camChrome.hint.snapOn');
      }}
    >
      <Icon name="magnet" size={20} filled={snap} />
      <span className="cam-strip-word">{word}</span>
    </SymbolButton>
  );
}

export function ShowMenu() {
  const [open, setOpen] = useState(false);
  const gaps = useUi((s) => s.aids.gaps);
  const origin = useUi((s) => s.aids.origin);
  const labels = useUi((s) => s.labels);
  return (
    <Flyout
      open={open}
      onOpenChange={setOpen}
      side="top"
      testId="cam-display"
      label={t('camChrome.tools.displayGroup')}
      className="cam-display-menu"
      trigger={({ open: shown, toggle, ref }) => (
        <SymbolButton
          ref={ref}
          variant="outline"
          name={t('camChrome.tools.display')}
          side="top"
          className="cam-strip-switch"
          aria-expanded={shown}
          aria-haspopup="true"
          data-testid="cam-display-button"
          onClick={toggle}
        >
          <Icon name="layers" size={20} />
          <span className="cam-strip-word">{t('camChrome.tools.display')}</span>
        </SymbolButton>
      )}
    >
      <Label className="min-h-target gap-3 font-normal" data-find="cam-gaps">
        <Checkbox
          checked={gaps}
          data-testid="cam-gaps"
          onCheckedChange={(on) => {
            useUi.getState().setAids({ gaps: on });
            useCamHint.getState().note(on ? 'camChrome.hint.gapsOn' : 'camChrome.hint.gapsOff');
          }}
        />
        <span>{t('cam.arrange.gaps')}</span>
      </Label>
      <Label className="min-h-target gap-3 font-normal">
        <Checkbox
          checked={labels}
          data-testid="cam-labels"
          onCheckedChange={(on) => {
            useUi.getState().setLabels(on);
            useCamHint.getState().note(on ? 'camChrome.hint.labelsOn' : 'camChrome.hint.labelsOff');
          }}
        />
        <span>{t('camChrome.tools.labels')}</span>
      </Label>
      {/* "Bezugspunkt der Zeichnung" (Stage 4): the hint line says where the selection – else all parts – lies from the zero. A
          display only, off at first; the drawing's own numbers, nothing of the machine. */}
      <Label className="min-h-target gap-3 font-normal" data-find="cam-origin">
        <Checkbox
          checked={origin}
          data-testid="cam-origin"
          onCheckedChange={(on) => {
            useUi.getState().setAids({ origin: on });
            useCamHint.getState().note(on ? 'camChrome.hint.originOn' : 'camChrome.hint.originOff');
          }}
        />
        <span>{t('camChrome.tools.origin')}</span>
      </Label>
      {/* Only where there is a keyboard to press them on; the keys themselves are on their sheet. */}
      <p className="text-muted-foreground text-sm cam-keys">{t('find.shortcuts.hint')}</p>
    </Flyout>
  );
}
