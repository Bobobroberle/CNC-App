import { useId } from 'react';
import { t } from '../i18n';
import {
  BAR_KINDS,
  BAR_WORD_CAPTION,
  barState,
  type BarDepth,
  type BarState,
  type BarWord,
} from '../lib/camBar';
import { DEPTH_NAME, depthText } from '../lib/camDepth';
import { COLOR_LIMITS } from '../lib/camGroups';
import { colorLetter } from './CamColors';
import { useCam } from '../store/cam';
import { useWorkshop } from '../store/workshop';
import { NumberField } from './camParts';
import { Button } from '../ui/button';
import { NativeSelect } from '../ui/native-select';
import type { OperationKind } from '@lowrider/cam';

/**
 * The short word for what the depth is – "Standard", "Farbe A", "eigener Wert", and for the two states where the field
 * cannot be typed into "nicht gefräst" / "nur lesbar" – beside the field where there is no room for the sentence. It is in
 * the slot in every state, so the slot never changes its size.
 */
function tagOf(depth: BarDepth): string {
  if (depth.mode === 'none') return t('cam.bar.tag.none');
  if (depth.mode === 'mixed') return t('cam.bar.tag.mixed');
  const info = depth.info;
  // (no common source: the same number of its own for all of them – only what they would fall back to differs – or none)
  if (info === null) return t(depth.value !== undefined ? 'cam.bar.tag.own' : 'cam.bar.tag.varies');
  if (info.source === 'part') return t('cam.bar.tag.own');
  if (info.source === 'color') return t('cam.bar.tag.color', { letter: colorLetter(info.color!) });
  return t('cam.bar.tag.drawing');
}

/** A bar that is a message: nothing drawn, nothing selected, only registration holes */
function Message({ lead, more }: { lead: string; more?: string }) {
  return (
    <p className="cam-bar-message" aria-live="polite">
      <span className="cam-bar-lead">{lead}</span>
      {more ? <span className="cam-bar-more">{more}</span> : null}
    </p>
  );
}

/** The bar for the parts of the selection: kind and depth, and where the depth comes from */
function PartsBar({ bar }: { bar: Extract<BarState, { state: 'parts' }> }) {
  const sourceId = useId();
  const cam = useCam.getState();
  const one = bar.ids.length === 1;
  const n = bar.numbers[0]!;
  const word: BarWord = bar.depth.mode === 'edit' ? bar.depth.word : bar.depth.mode;
  const caption = t(BAR_WORD_CAPTION[word]);
  const who =
    bar.who === 'part'
      ? t('cam.bar.who.part', { n: bar.n })
      : t(`cam.bar.who.${bar.who}`, { n: bar.count });
  const kindName = one ? t('cam.operation', { n }) : t('cam.bar.kindOfSelection');
  // The name of the depth field: the visible word with the part's number – the number pad shows it as its title
  const depthName = one
    ? word === 'mill' || word === 'drill' || word === 'engrave'
      ? t(DEPTH_NAME[word], { n })
      : t('cam.bar.depthNoneOf', { n })
    : t('cam.bar.depthOfSelection', { word: caption });
  const depth = bar.depth;
  const reset = depth.reset;
  const field = (() => {
    if (depth.mode === 'none') {
      return (
        <NumberField
          bare
          disabled
          reason={depth.reason}
          label={{ text: depthName }}
          value={undefined}
          placeholder="–"
          describedBy={sourceId}
          onChange={() => {}}
        />
      );
    }
    if (depth.mode === 'mixed') {
      return (
        <NumberField
          bare
          disabled
          reason={depth.reason}
          label={{ text: depthName }}
          value={undefined}
          placeholder={t('cam.bar.varies')}
          describedBy={sourceId}
          onChange={() => {}}
        />
      );
    }
    return (
      // (an own depth is the value of the field; with none the number in force is the placeholder – looking at the field or
      // leaving it writes nothing, only typing does. Keyed by the parts: what was typed for one part must not stay for the next.)
      <NumberField
        key={bar.ids.join('-')}
        bare
        label={{ text: depthName }}
        value={depth.value}
        min={COLOR_LIMITS.depth.min}
        max={COLOR_LIMITS.depth.max}
        placeholder={depth.placeholder}
        describedBy={sourceId}
        onChange={(value) => cam.setItems(bar.ids, { depth: value })}
      />
    );
  })();
  const source = depth.mode === 'edit' ? depth.source : depth.reason;
  return (
    <>
      <span className="cam-bar-who" aria-live="polite" title={who}>
        {who}
      </span>
      <span className="cam-bar-kind" data-find="cam-kind" title={who}>
        <NativeSelect
          aria-label={kindName}
          value={bar.kind}
          onChange={(e) => cam.setItems(bar.ids, { kind: e.target.value as OperationKind })}
        >
          {bar.kind === 'mixed' ? (
            <option value="mixed" disabled>
              {t('cam.bar.kindMixed')}
            </option>
          ) : null}
          {BAR_KINDS.map((k) => (
            <option key={k} value={k}>
              {t(`cam.kinds.${k}`)}
            </option>
          ))}
        </NativeSelect>
      </span>
      <span
        className="cam-bar-depth"
        data-testid="cam-bar-depth"
        data-mode={depth.mode}
        data-word={word}
      >
        <span className="cam-bar-dstack">
          {/* the unit stands with the word, so the field itself can be as narrow as its number */}
          {/* (where the word is too long for the place it is the word that is cut short, never the unit) */}
          <span className="cam-bar-dcap" title={`${caption} (${t('cam.deep')})`}>
            <span className="cam-bar-dword">{caption}</span>{' '}
            <span className="cam-bar-dunit">({t('cam.deep')})</span>
          </span>
          <span className="cam-bar-tag" aria-hidden="true">
            {tagOf(depth)}
          </span>
        </span>
        {/* (the anchor of the quick search is on the box of the field: the group around it has no box of its own) */}
        <span className="cam-bar-field" data-find="cam-depth">
          {field}
        </span>
      </span>
      <Button
        variant="outline"
        className="cam-bar-reset"
        aria-label={
          one
            ? t('cam.depthResetOf', { word: caption, n })
            : t('cam.bar.resetOfSelection', { word: caption })
        }
        data-testid="cam-bar-reset"
        disabled={!reset.enabled}
        reason={reset.reason}
        onClick={() => cam.setItems(bar.ids, { depth: undefined })}
      >
        {t('cam.depthReset')}
      </Button>
      <span id={sourceId} className="cam-bar-source" title={source} data-testid="cam-bar-source">
        {source}
      </span>
    </>
  );
}

/**
 * The bar of the selection ("Auswahlleiste"): how the selected part – or all the selected parts at once – is cut and how
 * deep, pinned at the top of the drawing's panel in its sticky head. One bar, one place in the page: the style sheet lays
 * it out as the second line of the head in the side column and inside the head's row in a wide sheet, and it is as tall in
 * every state (`--cam-bar-h`), so nothing under it moves with the selection. What it says is `lib/camBar.ts`.
 */
export function CamBar() {
  const project = useCam((s) => s.project);
  const selected = useCam((s) => s.selected);
  const settings = useCam((s) => s.settings);
  const tools = useWorkshop((s) => s.tools);
  const bar = barState(project?.items, selected, project?.colors, settings);
  const tool = tools.find((x) => x.id === settings.toolId);
  return (
    <div
      className="cam-bar"
      role="group"
      aria-label={t('cam.bar.label')}
      data-testid="cam-bar"
      data-state={bar.state}
      data-count={bar.state === 'parts' ? bar.ids.length : 0}
      data-numbers={bar.state === 'parts' ? bar.numbers.join(',') : ''}
    >
      {bar.state === 'parts' ? (
        <PartsBar bar={bar} />
      ) : bar.state === 'empty' ? (
        <Message lead={t('cam.bar.empty')} />
      ) : bar.state === 'holes' ? (
        <Message lead={t('cam.bar.holes')} />
      ) : (
        <Message
          lead={t('cam.bar.none')}
          more={t('cam.bar.defaults', {
            depth: depthText(bar.defaults.depth),
            engrave: depthText(bar.defaults.engraveDepth),
            tool: tool
              ? `T${tool.number} ${tool.name}`
              : t('cam.tools.gone', { id: bar.defaults.toolId }),
          })}
        />
      )}
    </div>
  );
}
