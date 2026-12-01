import { OVERRIDE_MAX, OVERRIDE_MIN } from '@lowrider/fluidnc-client';
import { useEffect, useState } from 'react';
import { t } from '../i18n';
import { Button } from '../ui/button';
import { Deviation } from './Depth';

/**
 * The app takes FluidNC's own range, 10–200 % (DESIGN.md §5) – the one the client library clamps to, so a
 * value the slider or a button asks for is never one the realtime bytes would turn into another.
 */
export const OVERRIDE_RANGE = { min: OVERRIDE_MIN, max: OVERRIDE_MAX } as const;
/**
 * What a − or + button moves by (FluidNC's own coarse realtime step). The slider's own step is 1 %, which the keys
 * give; a finger does not: the slider is 125 px wide in the side column at tablet size (190 values: about 1.5 % per pixel).
 */
export const OVERRIDE_STEP = 10;
export const clampOverride = (percent: number) =>
  Math.round(Math.min(OVERRIDE_RANGE.max, Math.max(OVERRIDE_RANGE.min, percent)));

/**
 * One override: the value the machine reports, a slider with − and + beside
 * it (§8: a slider never stands alone) and the way back to 100 %. The slider
 * sends when it is let go, not on the way: every step is a byte to the machine.
 * The buttons move by 10 and stop at the ends of the range – a value just inside the end
 * goes to the end, not past it – and then say why they are closed; "100 %" is one tap
 * wherever the value stands (closed only at 100 %, where it would change nothing).
 */
export function Override({
  label,
  value,
  onChange,
  testId,
  disabled,
}: {
  label: string;
  /** What the machine reports, % */
  value: number;
  onChange: (percent: number) => void;
  testId: string;
  disabled?: boolean;
}) {
  const [drag, setDrag] = useState<number | null>(null);
  useEffect(() => setDrag(null), [value]);
  const shown = drag ?? value;
  const commit = () => {
    if (drag !== null && drag !== value) onChange(drag);
    else setDrag(null);
  };
  const step = (by: number) => onChange(clampOverride(value + by));
  const atLowest = value <= OVERRIDE_RANGE.min;
  const atHighest = value >= OVERRIDE_RANGE.max;
  return (
    <div className="override" data-testid={testId} role="group" aria-label={label}>
      <div className="override-head">
        <span className="override-label">{label}</span>
        <output className="override-value tabular-nums" data-testid={`${testId}-value`}>
          {shown} %
        </output>
        {value !== 100 ? <Deviation recommended="100 %" /> : null}
      </div>
      <div className="override-row">
        <Button
          reason={disabled ? 'missing' : t('overrides.atLowest', { min: OVERRIDE_RANGE.min })}
          variant="outline"
          aria-label={t('overrides.less', { label })}
          disabled={disabled || atLowest}
          onClick={() => step(-OVERRIDE_STEP)}
        >
          −10
        </Button>
        <input
          type="range"
          className="scrubber"
          min={OVERRIDE_RANGE.min}
          max={OVERRIDE_RANGE.max}
          step={1}
          value={shown}
          disabled={disabled}
          aria-label={label}
          onChange={(e) => setDrag(Number(e.target.value))}
          onPointerUp={commit}
          onKeyUp={commit}
          onBlur={commit}
        />
        <Button
          reason={disabled ? 'missing' : t('overrides.atHighest', { max: OVERRIDE_RANGE.max })}
          variant="outline"
          aria-label={t('overrides.more', { label })}
          disabled={disabled || atHighest}
          onClick={() => step(OVERRIDE_STEP)}
        >
          +10
        </Button>
        <Button
          reason={disabled ? 'missing' : t('overrides.atHundred')}
          variant="outline"
          aria-label={t('overrides.reset', { label })}
          disabled={disabled || value === 100}
          onClick={() => onChange(100)}
        >
          100 %
        </Button>
      </div>
    </div>
  );
}
