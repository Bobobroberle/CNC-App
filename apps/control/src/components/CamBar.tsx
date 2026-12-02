import type { OperationKind } from '@lowrider/cam';
import { RotateCcwIcon } from 'lucide-react';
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
import {
  selectedParts,
  sizeChange,
  sizeOf,
  toolOf,
  type BarSize,
  type BarTool,
} from '../lib/camBarFields';
import { DEPTH_NAME, depthText } from '../lib/camDepth';
import { formatNumber } from '../lib/format';
import { COLOR_LIMITS } from '../lib/camGroups';
import type { CamItem } from '../lib/camItems';
import { colorLetter } from './CamColors';
import { useCam } from '../store/cam';
import { useWorkshop } from '../store/workshop';
import { NumberField } from './camParts';
import { Icon, type IconName } from './Icon';
import { SymbolButton } from '../ui/name-hint';
import { NativeSelect } from '../ui/native-select';

/**
 * The short word for what the depth is – "Standard", "Farbe A", "eigener Wert", and for the two states where the field
 * cannot be typed into "nicht gefräst" / "nur lesbar" – beside the field where there is no room for the sentence. It is in
 * the slot in every state, so the slot never changes its size.
 */
function tagOf(depth: BarDepth): string {
  if (depth.mode === 'none') return t('cam.bar.tag.none');
  if (depth.mode === 'mixed')
    return t(depth.grouped ? 'cam.bar.tag.mixedGroup' : 'cam.bar.tag.mixed');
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

/** The glyph in front of the kind select: the five kinds of cut, and a neutral one each for "nicht fräsen" and "verschieden" */
const KIND_GLYPH: Record<OperationKind | 'mixed', IconName> = {
  outside: 'kindOutside',
  inside: 'kindInside',
  pocket: 'kindPocket',
  on: 'kindEngrave',
  drill: 'kindDrill',
  none: 'select',
  mixed: 'layers',
};

/**
 * The size of what is selected: one or two number fields, each with its short word in front (B, H – Ø for a circle – …).
 * A number typed is what the card of the selection's field with the same name does (`lib/camBarFields.ts`): a measure of the
 * part's own shape, or the size of the whole selection, evenly. The fields start anew with the next thing selected (`key`).
 */
function SizeFields({ size, n }: { size: NonNullable<BarSize>; n: number | null }) {
  const cam = useCam.getState();
  const closed = size.mode === 'closed';
  return (
    <span
      className="cam-bar-size"
      data-testid="cam-bar-size"
      data-mode={size.mode}
      title={size.evenly ? t('camChrome.bar.sizeEvenly') : undefined}
    >
      {size.fields.map((f) => {
        const word = t(`camChrome.bar.size.${f.word}`);
        const name =
          n === null
            ? t('camChrome.bar.sizeOfSelection', { word })
            : t('camChrome.bar.sizeOf', { word, n });
        return (
          <span
            key={`${size.key}${f.word}`}
            className="cam-bar-sizef"
            data-testid={`cam-bar-size-${f.word}`}
          >
            <span className="cam-bar-cap" aria-hidden="true" title={name}>
              {t(`camChrome.bar.sizeShort.${f.word}`)}
            </span>
            <NumberField
              bare
              label={{ text: name }}
              value={f.value}
              min={f.min}
              placeholder={f.value === undefined ? t('camChrome.bar.sizeVaries') : undefined}
              disabled={closed}
              reason={closed ? t('camChrome.bar.sizeHoles') : undefined}
              onChange={(v) => {
                const change = sizeChange(f, v);
                if (!change) return;
                if (change.via === 'sketch') cam.setSketch(change.id, change.sketch, change.field);
                else cam.scale(change.k);
              }}
            />
          </span>
        );
      })}
    </span>
  );
}

/**
 * The cutter of the selected parts: the part's own, set for all of them at once. The same choices as the field in a part's
 * options (`PartOptions`): "like the drawing" (or the colour's), every tool of the list that is no probe, a V-bit, ball
 * cutter or drill only where the cut can be made with it, one that is gone stays named. Closed, with the reason, where no
 * part is cut.
 */
function ToolSelect({ tool, n }: { tool: BarTool; n: number | null }) {
  const cam = useCam.getState();
  const name = n === null ? t('camChrome.bar.toolOfSelection') : t('camChrome.bar.toolOf', { n });
  if (tool.mode === 'closed') {
    return (
      <span className="cam-bar-tool" data-testid="cam-bar-tool-box" data-reason={tool.reason}>
        <NativeSelect className="pointer-events-none" aria-label={name} value="" disabled>
          <option value="">–</option>
        </NativeSelect>
      </span>
    );
  }
  const text = (x: { number: number; name: string }) => `T${x.number} ${x.name}`;
  const like = tool.like;
  const likeText = !like.same
    ? t('camChrome.bar.toolLikeEach')
    : (() => {
        const named = like.tool ? text(like.tool) : t('cam.tools.gone', { id: like.toolId });
        return like.from === 'color'
          ? t('camChrome.bar.toolLikeColor', { letter: colorLetter(like.letter!), tool: named })
          : t('camChrome.bar.toolLikeDrawing', { tool: named });
      })();
  return (
    <span className="cam-bar-tool" data-testid="cam-bar-tool-box">
      <NativeSelect
        aria-label={name}
        data-testid="cam-bar-tool"
        title={likeText}
        value={tool.value}
        onChange={(e) =>
          cam.setItems(tool.ids, {
            toolId: e.target.value === '' ? undefined : e.target.value,
          })
        }
      >
        {tool.value === 'mixed' ? (
          <option value="mixed" disabled>
            {t('camChrome.bar.toolMixed')}
          </option>
        ) : null}
        <option value="">{likeText}</option>
        {tool.gone !== null ? (
          <option value={tool.gone}>{t('cam.tools.gone', { id: tool.gone })}</option>
        ) : null}
        {tool.options.map(({ tool: x, fits, enabled }) => (
          <option key={x.id} value={x.id} disabled={!enabled}>
            {text(x)} (Ø {formatNumber(x.diameter, 1)}){fits ? '' : ` – ${t('cam.tools.kindOnly')}`}
          </option>
        ))}
      </NativeSelect>
    </span>
  );
}

/** The bar for the parts of the selection: kind, depth and where it comes from */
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
  const resetName = one
    ? t('cam.depthResetOf', { word: caption, n })
    : t('cam.bar.resetOfSelection', { word: caption });
  return (
    <>
      <span className="cam-bar-who" aria-live="polite" title={who}>
        {who}
      </span>
      <span className="cam-bar-kind" data-find="cam-kind" title={who}>
        <span className="cam-bar-glyph" aria-hidden="true" data-kind={bar.kind}>
          <Icon name={KIND_GLYPH[bar.kind]} size={20} />
        </span>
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
        {/* the short word ("Tiefe") that stands for the long one where the bar is narrow – a word, never one letter (the field's name is whole) */}
        <span className="cam-bar-dshort" aria-hidden="true" title={caption}>
          {t('camChrome.bar.depthShort')}
        </span>
        {/* (the anchor of the quick search is on the box of the field: the group around it has no box of its own) */}
        <span className="cam-bar-field" data-find="cam-depth">
          {field}
        </span>
      </span>
      {/* The reset is the word where the bar has room and its icon where it has not – the name stays */}
      <SymbolButton
        variant="outline"
        className="cam-bar-reset"
        name={resetName}
        side="bottom"
        data-testid="cam-bar-reset"
        disabled={!reset.enabled}
        reason={reset.reason}
        onClick={() => cam.setItems(bar.ids, { depth: undefined })}
      >
        <span className="cam-bar-reset-text">{t('cam.depthReset')}</span>
        <RotateCcwIcon
          className="cam-bar-reset-icon icon"
          size={20}
          strokeWidth={1.8}
          aria-hidden="true"
        />
      </SymbolButton>
      <span id={sourceId} className="cam-bar-source" title={source} data-testid="cam-bar-source">
        {source}
      </span>
    </>
  );
}

/**
 * What the bar adds beside kind and depth for the parts selected: their size, their cutter, a copy, the deletion – a group of
 * its own next to the bar (the same row, the same gap), so that "the bar" stays what it was: how the selection is cut, one
 * select and one field – and what finds them by their kind (`.cam-bar select`, `.cam-bar input`) still finds one.
 */
function PartsExtras({
  bar,
  size,
  tool,
}: {
  bar: Extract<BarState, { state: 'parts' }>;
  size: BarSize;
  tool: BarTool;
}) {
  const cam = useCam.getState();
  const n = bar.ids.length === 1 ? bar.numbers[0]! : null;
  return (
    <div
      className="cam-bar-extras"
      role="group"
      aria-label={t('camChrome.bar.extras')}
      data-testid="cam-bar-extras"
    >
      {size ? <SizeFields size={size} n={n} /> : null}
      <ToolSelect tool={tool} n={n} />
      <SymbolButton
        variant="outline"
        size="icon"
        side="bottom"
        name={t('camChrome.bar.duplicate')}
        title={t('camChrome.bar.duplicateHint')}
        className="cam-bar-dup"
        data-testid="cam-bar-duplicate"
        onClick={() => cam.duplicate()}
      >
        <Icon name="copy" size={22} />
      </SymbolButton>
      <SymbolButton
        variant="outline"
        size="icon"
        side="bottom"
        name={t('camChrome.bar.delete')}
        title={t('camChrome.bar.deleteHint')}
        className="cam-bar-del"
        data-testid="cam-bar-delete"
        onClick={() => cam.removeSelection()}
      >
        <Icon name="trash" size={22} />
      </SymbolButton>
    </div>
  );
}

const NO_ITEMS: readonly CamItem[] = [];

/**
 * The bar of the selection ("Auswahlleiste"): how the selected part – or all the selected parts at once – is cut and how
 * deep – and, in a group beside it (`PartsExtras`), how big it is, with which cutter, a copy and the deletion – in the top
 * row of the drawing workspace, one row of one target's height in EVERY state (`.cam-bar`, `styles/cambar.css`: nothing
 * under it or beside it moves with the selection). What it says is `lib/camBar.ts` (kind, depth) and `lib/camBarFields.ts` (size, cutter); where there is not room
 * for all of it the style sheet drops the least needed first (tiers by the width of the bar's own container).
 */
export function CamBar() {
  const project = useCam((s) => s.project);
  const selected = useCam((s) => s.selected);
  const settings = useCam((s) => s.settings);
  const tools = useWorkshop((s) => s.tools);
  const items = project?.items ?? NO_ITEMS;
  const bar = barState(project?.items, selected, project?.colors, settings);
  const drawingTool = tools.find((x) => x.id === settings.toolId);
  return (
    <>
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
              tool: drawingTool
                ? `T${drawingTool.number} ${drawingTool.name}`
                : t('cam.tools.gone', { id: bar.defaults.toolId }),
            })}
          />
        )}
      </div>
      {bar.state === 'parts' ? (
        <PartsExtras
          bar={bar}
          size={sizeOf(items, selected)}
          tool={toolOf(selectedParts(items, selected), tools, project?.colors, settings)}
        />
      ) : null}
    </>
  );
}
