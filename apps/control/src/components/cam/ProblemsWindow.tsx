import { MIN_PECK } from '@lowrider/cam';
import { t } from '../../i18n';
import { cutterLabel } from '../../lib/camTools';
import { splitProblems } from '../../lib/camProblems';
import { partsOf } from '../../lib/camItems';
import { formatNumber } from '../../lib/format';
import { blocksFlip, ownsTable, useCam, type CamFlipNote } from '../../store/cam';
import { useCamCutters } from '../../store/camTools';
import { useFlip } from '../../store/flip';
import { useCamImport } from '../../store/camImport';
import { useJob } from '../../store/job';
import { useUi } from '../../store/ui';
import { useJobUnderWay } from '../../store/underway';
import { FloatWindow } from '../../ui/float';
import { Alert } from '../../ui/alert';
import { mm } from '../camParts';
import { ImportNotes } from './CamImport';

/** A note about the two sides in words; rows are named by their number in the list. */
function flipNoteText(note: CamFlipNote): string {
  switch (note.code) {
    case 'meet':
    case 'through':
    case 'thin':
      return t(`flip.notes.${note.code}`, {
        front: note.front + 1,
        back: note.back + 1,
        mm: mm(Math.abs(note.left)),
      });
    case 'loose':
      return t('flip.notes.loose', { front: note.front + 1 });
    case 'hole-on-cut':
    case 'hole-in-part':
    case 'hole-off-stock':
      return t(`flip.notes.${note.code}`, { n: note.hole });
    case 'tools':
      return t('flip.notes.tools', { rows: note.rows.map((r) => r + 1).join(', ') });
    default:
      return t(`flip.notes.${note.code}`);
  }
}

/**
 * Why the program on the table is not the drawing's, in words: another program lies there (this drawing's job, aligned;
 * a file opened since), or the drawing has moved on while a job was under way. Null where the drawing's own program is
 * there and current. The one button that puts the drawing on the table is the hint line's, never here.
 */
function useOtherJob(): string | null {
  const project = useCam((s) => s.project);
  const ahead = useCam((s) => s.ahead);
  const fileName = useJob((s) => s.fileName);
  const running = useJobUnderWay();
  if (!project) return null;
  const other =
    fileName !== null && !ownsTable(fileName) && partsOf(project.items).some((i) => !i.hidden);
  const behind = ahead && !other;
  if (!other && !behind) return null;
  return other
    ? running
      ? t('cam.otherJobRunning', { file: fileName })
      : t('cam.otherJob', { file: fileName })
    : fileName === null
      ? t(running ? 'cam.ahead.nothing' : 'cam.ahead.empty')
      : running
        ? t('cam.ahead.running', { file: fileName })
        : t('cam.ahead.done', { file: fileName });
}

/**
 * "Probleme": what stands in the way of the program the drawing makes, or makes it differently – the old card "Ansehen
 * und übergeben" without its three buttons (the hand-over is the strip's, the project file and the .nc download are the
 * drawing's own): the cutters the program uses, what is not cut at all, what is cut but not as asked, the notes of the
 * two sides, the notes of the last import, and why the program on the table is not the drawing's. The number on the
 * strip's button is `splitProblems(…).count`, the same function.
 */
export function ProblemsWindow() {
  const open = useUi((s) => s.camDrawer === 'problems');
  const project = useCam((s) => s.project);
  const settings = useCam((s) => s.settings);
  const problems = useCam((s) => s.problems);
  const flipNotes = useCam((s) => s.flipNotes);
  const toolNotes = useCam((s) => s.toolNotes);
  // Where the program cuts each part (a part with a place is cut; none: hidden, a cutter too large, a hole too small …)
  const cutOrder = useCam((s) => s.cutOrder);
  const cutters = useCamCutters();
  // The order the program on the table uses its tools in (read from it, as the places of the order are)
  const toolsUsed = useJob((s) => s.analysis?.toolOrder);
  const flipPlan = useFlip((s) => s.plan);
  const fileName = useJob((s) => s.fileName);
  const ahead = useCam((s) => s.ahead);
  const why = useOtherJob();
  const importEmpty = useCamImport((s) => s.empty);
  const setDrawer = useUi((s) => s.setCamDrawer);
  const name = t('camChrome.windows.problems');
  const content = (() => {
    if (!project) return null;
    const { notCut, differently, toolRefused, toolDifferent, count } = splitProblems(
      problems,
      toolNotes,
      flipNotes,
    );
    // A job for both sides is two programs: the front is the one on the table.
    const both = flipPlan !== null && fileName === flipPlan.front.fileName ? flipPlan : null;
    // The drawing's own program lies on the table (not the aligned back, not a file opened since).
    const made = ownsTable(fileName);
    const toolNoteText = (n: (typeof toolNotes)[number]) =>
      t(`cam.tools.notes.${n.code}`, {
        rows: n.rows.map((r) => r + 1).join(', '),
        tool: n.tool ?? '',
        other: n.other ?? '',
        number: n.number ?? 0,
      });
    // The cutters that cut something in the program: the plan names the cutter of every part in sight, but a part the
    // library could not cut has no place in the order – a cutter whose parts are all like that cuts nothing, and the
    // summary must not count it (it describes the program, not the plan; the plan itself stays whole for the tab marks
    // and the helix range)
    const cutting = cutters.cutters.filter((c) =>
      c.rows.some((row) => {
        const part = project.items[row];
        return part !== undefined && cutOrder[part.id] !== undefined;
      }),
    );
    // The cutters in the order the program uses them – where the program on the table is the drawing's own and as
    // current as the drawing; else as the list names them
    const inOrder =
      made &&
      !ahead &&
      toolsUsed &&
      cutting.every((c) => c.tool && toolsUsed.includes(c.tool.number))
        ? [...cutting].sort(
            (a, b) => toolsUsed.indexOf(a.tool!.number) - toolsUsed.indexOf(b.tool!.number),
          )
        : cutting;
    return (
      <>
        <p className="text-muted-foreground text-sm">{t('cam.look')}</p>
        {/* Said only where nothing else is listed below: no "no problems" above a note about what is cut differently */}
        {count === 0 &&
        differently.length === 0 &&
        toolDifferent.length === 0 &&
        flipNotes.length === 0 &&
        why === null &&
        !importEmpty &&
        Object.keys(project.skipped).length === 0 &&
        project.notes.length === 0 ? (
          <p className="text-sm font-medium" data-testid="cam-problems-none">
            {t('camChrome.windows.noProblems')}
          </p>
        ) : null}
        {/* Why the program on the table is not the drawing's (the button that puts it there is the hint line's) */}
        {why !== null ? (
          <Alert variant="warning" className="justify-items-start" data-testid="cam-other-job">
            <p>{why}</p>
          </Alert>
        ) : null}
        {/* Which cutters the program uses – one that is not the drawing's, or several with a change between them */}
        {!cutters.refused &&
        !flipNotes.some((n) => n.code === 'tools') &&
        (cutting.length >= 2 || cutting.some((c) => c.id !== settings.toolId)) ? (
          <div className="flex flex-col gap-1" data-testid="cam-tools-summary">
            <p className="text-sm font-medium">
              {cutting.length >= 2
                ? t('cam.tools.several', {
                    count: cutting.length,
                    list: inOrder.map(cutterLabel).join(' · '),
                  })
                : t('cam.tools.one', { tool: cutterLabel(cutting[0]!) })}
            </p>
            {cutting.length >= 2 ? (
              <p className="text-muted-foreground text-sm">{t('cam.tools.changeHint')}</p>
            ) : null}
            {/* A cutter without values of its own cuts with the drawing's: a V-bit at an end mill's feed – said */}
            {cutting
              .filter((c) => c.id !== settings.toolId && !c.ownValues)
              .map((c) => (
                <p
                  key={c.id}
                  className="text-muted-foreground text-sm"
                  data-testid="cam-tools-values"
                >
                  {t('cam.tools.noValues', { tool: cutterLabel(c) })}
                </p>
              ))}
          </div>
        ) : null}
        {toolRefused.length > 0 ? (
          <ul className="diagnostics" data-testid="cam-tool-notes">
            {toolRefused.map((n, i) => (
              <li key={i} className="error" data-code={n.code}>
                {toolNoteText(n)}
              </li>
            ))}
          </ul>
        ) : null}
        {/* What is not cut at all, and – apart – what is cut but not as asked: the second is a note, not a fault */}
        {notCut.length > 0 ? (
          <ul className="diagnostics" data-testid="cam-problems">
            {notCut.map((p, i) => (
              <li key={i} className="error">
                {t(`cam.problems.${p.code}`, { n: p.row + 1, min: formatNumber(MIN_PECK, 2) })}
              </li>
            ))}
          </ul>
        ) : null}
        {differently.length > 0 || toolDifferent.length > 0 ? (
          <div className="flex flex-col gap-1" data-testid="cam-differences">
            <p className="text-sm font-medium">{t('cam.differs')}</p>
            <ul className="diagnostics">
              {differently.map((p, i) => (
                <li key={i} data-testid="cam-difference" data-code={p.code}>
                  {t(`cam.problems.${p.code}`, { n: p.row + 1, min: formatNumber(MIN_PECK, 2) })}
                </li>
              ))}
              {toolDifferent.map((n, i) => (
                <li key={`tool${i}`} data-testid="cam-difference" data-code={`tool-${n.code}`}>
                  {toolNoteText(n)}
                </li>
              ))}
            </ul>
          </div>
        ) : null}
        {flipNotes.length > 0 ? (
          <ul className="diagnostics" data-testid="cam-flip-notes">
            {flipNotes.map((note, i) => (
              <li
                key={i}
                className={blocksFlip(note) ? 'error' : note.code === 'meet' ? 'fine' : 'warning'}
              >
                {flipNoteText(note)}
              </li>
            ))}
          </ul>
        ) : null}
        {both ? <p className="text-muted-foreground text-sm">{t('flip.twoPrograms')}</p> : null}
        {/* What the last file left to say: the empty file, what was skipped, what the reader assumed */}
        <ImportNotes />
      </>
    );
  })();
  return (
    <FloatWindow
      open={open}
      onOpen={() => setDrawer('problems')}
      onClose={() => setDrawer(null)}
      title={name}
      closeLabel={t('camChrome.windows.close', { name })}
      testId="cam-problems-window"
      find="cam-done"
      className="cam-drawer cam-drawer-problems"
      bodyClassName="cam-win-body"
    >
      {content}
    </FloatWindow>
  );
}
