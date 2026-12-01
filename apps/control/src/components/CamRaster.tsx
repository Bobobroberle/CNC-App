import { useMemo } from 'react';
import { t } from '../i18n';
import {
  arrayPlan,
  arraySource,
  defaultPitch,
  DEFAULT_GAP,
  ghostParts,
  ghostShape,
  ghostVertices,
  MAX_ELEMENTS,
  MAX_FIELD,
  SLOW_FROM,
  type ArrayPlan,
  type Spacing,
} from '../lib/camCopies';
import { isSelected } from '../lib/camItems';
import { formatNumber } from '../lib/format';
import { useCam } from '../store/cam';
import { spacingOf, useCamArray } from '../store/camArray';
import { Alert } from '../ui/alert';
import { Button } from '../ui/button';
import { SegmentedControl, SegmentedControlItem } from '../ui/segmented-control';
import { Fold } from './Fold';
import { mm, NumberField } from './camParts';

const whole = (n: number) => formatNumber(n, 0);

/** A size is said with its digits up to here; a longer one (a number of twenty digits, or none at all) is "über …" this */
const SHOWN_MAX = 1_000_000;

/** Why the button is closed, or null where it is not – the plan says it, as it says what the table draws */
function refusal(plan: ArrayPlan): string | null {
  switch (plan.kind) {
    case 'ready':
      return null;
    case 'single':
      return t('cam.raster.single');
    case 'nothing':
      return t('cam.raster.nothing');
    case 'hidden':
      return t('cam.raster.hidden');
    case 'far':
      return t(plan.axis === 'x' ? 'cam.raster.farWide' : 'cam.raster.farHigh', {
        size:
          plan.size <= SHOWN_MAX ? mm(plan.size) : t('cam.raster.beyond', { n: whole(SHOWN_MAX) }),
        limit: whole(plan.limit),
      });
    case 'pitch':
      return t('cam.raster.badPitch');
    case 'over':
      return t('cam.raster.over', {
        c: whole(plan.columns),
        r: whole(plan.rows),
        n: whole(plan.count),
        max: whole(plan.limit),
      });
    case 'large':
      return t(plan.what === 'items' ? 'cam.raster.largeItems' : 'cam.raster.largePoints', {
        n: whole(plan.count),
        each: whole(plan.each),
        total: whole(plan.total),
        limit: whole(plan.limit),
      });
  }
}

/**
 * "Raster": copies of the selection – any shape, text or group – in columns and rows, the original the first of them.
 * What is typed (`store/camArray.ts`) is drawn as ghosts on the table at once, in the next frame (`render/ghosts.ts`: the
 * same plan, `arrayPlan`, that the button applies); nothing is made until "Anwenden", which is one step of undo and leaves
 * nothing selected. A raster of more than `MAX_ELEMENTS` pieces, one that is longer than `MAX_EXTENT`, one the project file
 * could not carry – or of parts that are all hidden – is not made: the line says the numbers and the button is closed with
 * the same words. **The block above the buttons is one place of a fixed size, whatever the plan is** – the count and then
 * the refusal, else the overlap warning, else the plain notes (boxes, a long apply), the spare room below them – so "Anwenden"
 * and "Abbrechen" stay where they are while a number is typed or the mode is switched (`e2e/raster.spec.ts` measures it in
 * every state). A state with more to say than the place has lines would move them, which that spec catches. The fields'
 * labels are one line each for the same reason (the third column is wider).
 */
export function CamRaster({ hidden }: { hidden?: boolean }) {
  const open = useCamArray((s) => s.open);
  return (
    <Fold
      title={t('cam.raster.title')}
      testId="cam-raster"
      find="cam-raster"
      open={open}
      onOpenChange={(next) => useCamArray.getState().setOpen(next)}
      hidden={hidden}
    >
      {/* (made while it is open only: a closed panel does not follow every move of a finger over the drawing) */}
      {open ? <RasterBody /> : null}
    </Fold>
  );
}

function RasterBody() {
  const project = useCam((s) => s.project);
  const selected = useCam((s) => s.selected);
  const columns = useCamArray((s) => s.columns);
  const rows = useCamArray((s) => s.rows);
  const mode = useCamArray((s) => s.mode);
  const gap = useCamArray((s) => s.gap);
  const pitch = useCamArray((s) => s.pitch);
  const items = project?.items;
  const chosen = useMemo(
    () => items?.filter((i) => isSelected(i, selected)) ?? [],
    [items, selected],
  );
  const source = items ? arraySource(items, chosen) : null;
  const plan: ArrayPlan = source
    ? arrayPlan({ columns, rows, mode, value: spacingOf({ mode, gap, pitch }) }, source)
    : { kind: 'nothing' };
  const why = refusal(plan);
  const set = useCamArray.getState().set;
  // Drawn as outlines up to what a frame of the table can stroke, above it as boxes – said here, as it is the table's rule
  const boxes =
    plan.kind === 'ready' &&
    ghostShape(ghostVertices(ghostParts(chosen)), plan.offsets.length) === 'boxes';
  const choose = (next: Spacing) => set({ mode: next });

  return (
    <div className="contents">
      <p className="text-muted-foreground text-sm">{t('cam.raster.hint')}</p>
      {/* (the third is wider: "Rastermaß (mm)" is one line there as "Abstand (mm)" is – a label that wraps is a row 18 px taller) */}
      <div className="grid items-end gap-2 grid-cols-[1fr_1fr_1.4fr]">
        <NumberField
          label="cam.raster.columns"
          value={columns}
          min={0}
          max={MAX_FIELD}
          onChange={(v) => set({ columns: v })}
        />
        <NumberField
          label="cam.raster.rows"
          value={rows}
          min={0}
          max={MAX_FIELD}
          onChange={(v) => set({ rows: v })}
        />
        {mode === 'gap' ? (
          <NumberField
            key="gap"
            label="cam.raster.gap"
            value={gap}
            placeholder={mm(DEFAULT_GAP)}
            onChange={(v) => set({ gap: v })}
          />
        ) : (
          <NumberField
            key="pitch"
            label="cam.raster.pitch"
            value={pitch}
            min={0}
            placeholder={source ? mm(defaultPitch(source.box)) : undefined}
            onChange={(v) => set({ pitch: v })}
          />
        )}
      </div>
      <SegmentedControl role="group" aria-label={t('cam.raster.spacing')}>
        <SegmentedControlItem
          pressed={mode === 'gap'}
          data-testid="cam-raster-gap"
          onClick={() => choose('gap')}
        >
          {t('cam.raster.modeGap')}
        </SegmentedControlItem>
        <SegmentedControlItem
          pressed={mode === 'pitch'}
          data-testid="cam-raster-pitch"
          onClick={() => choose('pitch')}
        >
          {t('cam.raster.modePitch')}
        </SegmentedControlItem>
      </SegmentedControl>
      <p className="text-muted-foreground text-sm">
        {t(mode === 'gap' ? 'cam.raster.gapHint' : 'cam.raster.pitchHint')}
      </p>
      {/* (one place of a fixed size: the count and the notes, or the one refusal – the longest state is about seven lines) */}
      <div
        className="flex min-h-[8.75rem] flex-col gap-2 text-sm"
        role="status"
        data-testid="cam-raster-info"
        data-raster={plan.kind}
        data-raster-count={plan.kind === 'ready' ? plan.count : undefined}
      >
        {plan.kind === 'ready' || plan.kind === 'single' ? (
          <p className="tabular-nums" data-testid="cam-raster-count">
            {t('cam.raster.count', {
              n: whole(plan.kind === 'ready' ? plan.count : 1),
              max: whole(MAX_ELEMENTS),
              c: whole(plan.columns),
              r: whole(plan.rows),
            })}
            {plan.kind === 'ready' ? (
              <>
                {' · '}
                {t('cam.raster.size', {
                  w: mm(plan.box.maxX - plan.box.minX),
                  h: mm(plan.box.maxY - plan.box.minY),
                })}
              </>
            ) : null}
          </p>
        ) : null}
        {why !== null && plan.kind !== 'single' && plan.kind !== 'nothing' ? (
          <Alert variant="warning" data-testid="cam-raster-refused">
            {why}
          </Alert>
        ) : plan.kind === 'ready' && plan.overlap ? (
          <Alert variant="warning" data-testid="cam-raster-overlap">
            {t('cam.raster.overlap')}
          </Alert>
        ) : (
          <>
            {boxes ? (
              <p className="text-muted-foreground" data-testid="cam-raster-boxes">
                {t('cam.raster.boxes')}
              </p>
            ) : null}
            {plan.kind === 'ready' && plan.made >= SLOW_FROM ? (
              <p className="text-muted-foreground" data-testid="cam-raster-slow">
                {t('cam.raster.slow')}
              </p>
            ) : null}
          </>
        )}
      </div>
      <div className="cam-actions two">
        <Button
          variant="outline"
          data-testid="cam-raster-apply"
          disabled={why !== null}
          reason={why ?? undefined}
          onClick={() =>
            useCam.getState().array(columns, rows, spacingOf({ mode, gap, pitch }), mode)
          }
        >
          {t('cam.raster.apply')}
        </Button>
        <Button
          variant="outline"
          data-testid="cam-raster-cancel"
          onClick={() => useCamArray.getState().setOpen(false)}
        >
          {t('cam.raster.cancel')}
        </Button>
      </div>
    </div>
  );
}
