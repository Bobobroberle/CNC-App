import { useEffect, useState, type ReactNode } from 'react';
import { t } from '../../i18n';
import { depthLockedByGroup } from '../../lib/camBar';
import { hintOf, importSaid, nextChange, type HintState, type Said } from '../../lib/camHint';
import { selectedParts } from '../../lib/camBarFields';
import { partsOf } from '../../lib/camItems';
import { oneGroup } from '../../lib/camOptions';
import { originKey, originOfKey } from '../../lib/camOrigin';
import { splitProblems } from '../../lib/camProblems';
import { measurement } from '../../lib/camMeasure';
import { TOOL_NOTE_EFFECT } from '../../lib/camTools';
import { formatNumber, formatSigned } from '../../lib/format';
import { ownsTable, useCam } from '../../store/cam';
import { useCamHint } from '../../store/camHint';
import { useCamImport } from '../../store/camImport';
import { useJob } from '../../store/job';
import { useJobUnderWay } from '../../store/underway';
import { useUi } from '../../store/ui';
import { SymbolButton } from '../../ui/name-hint';
import { Icon } from '../Icon';

const say = (s: Said) => t(s.key, s.params);

/**
 * The hint line: the left cell of the strip under the picture (Layout M). ONE line of one target's height that never
 * changes its height – a text is cut with an ellipsis and stands whole in the tooltip (`title`), a message that fades
 * only swaps its words. What it says, and which of the things wins, is `hintOf` (`lib/camHint.ts`, pure and tested): the
 * measurement while measuring, the notes of the last file, the sentence about the program on the table with the button
 * that puts the drawing there, the function used last, what a drag means in a mode, what stands in the way (a selection a
 * depth cannot be typed for, a part that is not cut), where the parts lie from the zero while the switch "Bezugspunkt der Zeichnung"
 * of the strip's menu is on (`data-kind="origin"`: its own kind, neither `attention` nor `group`; `lib/camOrigin.ts`), that a group is
 * selected – one group of several contours, which moves as
 * one, and the way to one contour of it (`data-kind="group"`: its own kind, never `attention`) – and otherwise what a tap and a drag
 * on the table do (the way to a frame, in the words of the device setting `useUi.oneFinger`, or – with nothing drawn –
 * what the tools in the column do).
 *
 * It is `aria-live="off"`: a line that changes under the operator's hand is not read out. The root carries
 * `data-find="cam-frame"` – the place the quick search leads to for "several parts / frame" and the last stop before the
 * column (`cam-draw`) in every chain of the card of the selection – and `data-testid="cam-frame-hint"`; `data-kind` is what
 * it says now. Inside: `cam-measure-hint`, `cam-measure-result` with `cam-measure-distance|dx|dy|angle` and the button
 * "Messung löschen" (`cam-measure-clear`), and `cam-show-drawing`.
 *
 * It reads the stores; it sets one timer, for the next message to fade. It never changes the drawing.
 */
export function CamHint() {
  // counts the times a message faded: it re-arms the one timer for the next one (`nextChange`)
  const [faded, setFaded] = useState(0);
  const drawn = useCam((s) => (s.project?.items.length ?? 0) > 0);
  const oneFinger = useUi((s) => s.oneFinger);
  const measure = useCam((s) => s.measure);
  const measured = useCam((s) => s.measured);
  const hand = useCam((s) => s.hand);
  const placing = useCam((s) => s.placing !== null);
  const used = useCamHint((s) => s.used);
  const empty = useCamImport((s) => s.empty);
  const noticeAt = useCamImport((s) => s.noticeAt);
  const skipped = useCam((s) => s.project?.skipped);
  const noteCount = useCam((s) => s.project?.notes.length ?? 0);
  // the facts of the program on the table (what the drawing's card read before the layout moved)
  const fileName = useJob((s) => s.fileName);
  const owns = useCam(() => ownsTable(fileName));
  const ahead = useCam((s) => s.ahead);
  const visibleParts = useCam((s) =>
    s.project ? partsOf(s.project.items).some((i) => !i.hidden) : false,
  );
  const running = useJobUnderWay();
  const noProgram = useCam(
    (s) =>
      s.toolNotes.some((n) => TOOL_NOTE_EFFECT[n.code] === 'refused') ||
      s.flipNotes.some((n) => n.code === 'tools'),
  );
  // what stands in the way: the selection a depth cannot be typed for, what is not cut, what keeps a program from being made
  const groupLocked = useCam((s) => depthLockedByGroup(s.project?.items, s.selected));
  const notCut = useCam((s) => splitProblems(s.problems, s.toolNotes, s.flipNotes).notCut.length);
  const problemCount = useCam((s) => splitProblems(s.problems, s.toolNotes, s.flipNotes).count);
  // the selection is exactly ONE group of two or more parts (a raster, a file's contours): how many – else 0, a number, so the
  // line renders again only when it changes
  const group = useCam((s) => {
    if (!s.project || s.selected === null) return 0;
    const parts = selectedParts(s.project.items, s.selected);
    return parts.length >= 2 && oneGroup(parts) ? parts.length : 0;
  });
  // where the parts lie from the zero (`useUi.aids.origin`, "Bezugspunkt der Zeichnung"): ONE string, so the line renders again only
  // when its words would change; the box is worked out only while the switch is on (`lib/camOrigin.ts` – the drawing's own numbers,
  // no machine store)
  const originOn = useUi((s) => s.aids.origin);
  const origin = useCam((s) => (originOn ? originKey(s.project?.items, s.selected) : ''));
  const said =
    noticeAt > 0 ? importSaid({ empty, skipped: skipped ?? {}, notes: noteCount }) : null;
  const state = (now: number): HintState => ({
    now,
    drawn,
    oneFinger,
    measuring: { on: measure, a: measured.a, b: measured.b },
    hand,
    placing,
    importNote: said ? { ...said, at: noticeAt } : null,
    used,
    table: { fileName, owns, visibleParts, ahead, running, noProgram },
    attention: { groupLocked, notCut, blocked: problemCount - notCut },
    group,
    origin: originOfKey(origin),
  });
  const hint = hintOf(state(Date.now()));
  // a message that fades swaps the words when its time is up – one timer for the next one
  useEffect(() => {
    const wait = nextChange(state(Date.now()));
    if (wait === null) return;
    const timer = setTimeout(() => setFaded((n) => n + 1), wait + 1);
    return () => clearTimeout(timer);
    // the line is made again by every render; what starts a timer is a message coming – or one that has faded, for the next
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [used, noticeAt, said?.key, faded]);

  let body: ReactNode;
  let title: string;
  let action: ReactNode = null;
  switch (hint.kind) {
    case 'measured': {
      const result = hint.b ? measurement(hint.a, hint.b) : null;
      if (!result) {
        title = t('cam.measure.onlyA');
        body = <span className="cam-hint-text">{title}</span>;
      } else {
        const distance = t('cam.measure.mm', { v: formatNumber(result.distance, 2) });
        const dx = t('cam.measure.mm', { v: formatSigned(result.dx, 2, true) });
        const dy = t('cam.measure.mm', { v: formatSigned(result.dy, 2, true) });
        const angle = t('cam.measure.deg', { v: formatSigned(result.angle, 1) });
        title = [
          `${t('cam.measure.distance')} ${distance}`,
          `${t('cam.measure.dx')} ${dx}`,
          `${t('cam.measure.dy')} ${dy}`,
          `${t('cam.measure.angle')} ${angle}`,
        ].join(' · ');
        body = (
          <span className="cam-hint-text tabular-nums">
            {/* a word and its number never part at a line break: the line is two lines high, and a break comes between the pairs */}
            <span className="cam-hint-pair">
              <b className="font-medium cam-hint-label">{t('cam.measure.distance')}</b>{' '}
              <span className="font-mono" data-testid="cam-measure-distance">
                {distance}
              </span>
            </span>
            {' · '}
            <span className="cam-hint-pair">
              <b className="font-medium">{t('cam.measure.dx')}</b>{' '}
              <span className="font-mono" data-testid="cam-measure-dx">
                {dx}
              </span>
            </span>
            {' · '}
            <span className="cam-hint-pair">
              <b className="font-medium">{t('cam.measure.dy')}</b>{' '}
              <span className="font-mono" data-testid="cam-measure-dy">
                {dy}
              </span>
            </span>
            {' · '}
            <span className="cam-hint-pair">
              <b className="font-medium">{t('cam.measure.angle')}</b>{' '}
              <span className="font-mono" data-testid="cam-measure-angle">
                {angle}
              </span>
            </span>
            {/* the way round the angle is counted: said to assistive technology and in the tooltip, not on the line */}
            <span className="sr-only"> {t('cam.measure.angleNote')}</span>
          </span>
        );
      }
      body = (
        <div className="cam-hint-measure" data-testid="cam-measure-result">
          {body}
          {/* a symbol, not a word: the line is narrow, and the numbers come first – the name is on a long press */}
          <SymbolButton
            variant="outline"
            size="icon"
            side="top"
            name={t('cam.measure.clear')}
            className="cam-hint-button"
            data-testid="cam-measure-clear"
            onClick={() => useCam.getState().clearMeasure()}
          >
            <Icon name="close" size={22} />
          </SymbolButton>
        </div>
      );
      break;
    }
    case 'measure':
      title = say(hint.say);
      body = (
        <span className="cam-hint-text" data-testid="cam-measure-hint">
          {title}
        </span>
      );
      break;
    case 'table': {
      title = say(hint.notice.full);
      body = <span className="cam-hint-text">{say(hint.notice.short)}</span>;
      // a symbol where the line is narrow, with its words where there is room (`.cam-hint-word`, a container query of the
      // line's own width): the sentence is what the operator reads first, and a button as wide as the line would hide it
      action = (
        <SymbolButton
          variant="outline"
          name={t('cam.showDrawing')}
          side="top"
          className="cam-hint-button cam-hint-wordy"
          disabled={hint.notice.closed !== null}
          reason={hint.notice.closed === 'running' ? t('cam.jobRuns') : t('cam.tools.noProgram')}
          data-testid="cam-show-drawing"
          onClick={() => useCam.getState().remake({ take: true })}
        >
          <Icon name="place" size={22} />
          <span className="cam-hint-word">{t('cam.showDrawing')}</span>
        </SymbolButton>
      );
      break;
    }
    case 'frame': {
      // the way to several parts, as it always was said (`FrameHint` of the selection's card)
      const view = hint.view;
      const lead = `${t('cam.arrange.frameTitle')}.`;
      const hintText = t(view ? 'cam.arrange.frameHintView' : 'cam.arrange.frameHint');
      const keys = t(view ? 'cam.arrange.frameKeysView' : 'cam.arrange.frameKeys');
      title = `${lead} ${hintText} ${keys}`;
      body = (
        <span className="cam-hint-text">
          <span className="font-medium text-foreground">{lead}</span> {hintText}{' '}
          <span className="kbd-hint">{keys}</span>
        </span>
      );
      break;
    }
    default:
      // import, used, mode, attention, origin, group, empty: one sentence
      title = say(hint.say);
      body = <span className="cam-hint-text">{title}</span>;
  }

  return (
    <div
      className="cam-hint"
      aria-live="off"
      title={title}
      data-testid="cam-frame-hint"
      data-find="cam-frame"
      data-kind={hint.kind}
    >
      {body}
      {action}
    </div>
  );
}
