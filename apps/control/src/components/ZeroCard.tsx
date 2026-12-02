import { t } from '../i18n';
import { useMachine } from '../store/machine';
import { Card, CardTitle } from '../ui/card';
import { HoldButton } from './HoldButton';

const ZERO = ['X', 'Y', 'Z', 'XY', 'XYZ'] as const;

/**
 * The zero at the current position, like the Ø buttons of the WebUI. Every button writes the
 * controller's offset, so each is a hold (DESIGN.md §6.4: what writes the zero is never a tap);
 * the hint above them says what a hold does.
 */
export function ZeroCard() {
  const idle = useMachine((s) => s.connection === 'connected' && s.status?.state === 'Idle');
  const { zero } = useMachine.getState();

  return (
    <Card className="gap-3 p-4" data-find="zero">
      <CardTitle render={<h2 />}>{t('drive.zero')}</CardTitle>
      <p className="text-muted-foreground text-sm">{t('drive.zeroHint')}</p>
      <div className="grid grid-cols-[repeat(auto-fit,minmax(7.5rem,1fr))] gap-3">
        {ZERO.map((axes) => (
          <HoldButton key={axes} disabled={!idle} onConfirm={() => zero(axes)}>
            {axes} = 0
          </HoldButton>
        ))}
      </div>
    </Card>
  );
}
