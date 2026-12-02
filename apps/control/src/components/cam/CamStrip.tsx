import { t } from '../../i18n';
import { partsOf } from '../../lib/camItems';
import { problemText, splitProblems } from '../../lib/camProblems';
import { TOOL_NOTE_EFFECT } from '../../lib/camTools';
import { blocksFlip, useCam } from '../../store/cam';
import { useMachine } from '../../store/machine';
import { useUi, type CamDrawer } from '../../store/ui';
import { useJobUnderWay } from '../../store/underway';
import { Badge } from '../../ui/badge';
import { Button } from '../../ui/button';
import { SymbolButton } from '../../ui/name-hint';
import { Icon, type IconName } from '../Icon';
import { CamHint } from './CamHint';
import { ShowMenu, SnapButton } from './CamStripAids';

/**
 * A button of the strip that opens a window over the picture (`CamDrawers`) and closes it again with the next tap. It says
 * so as the state of the button: `aria-expanded`, and a look that is more than a colour – a rim of the selection's blue, a
 * tint and a bolder word (`.cam-strip-window[data-open]`). One window is open at a time (`useUi.camDrawer`): the tap on
 * another button changes windows.
 *
 * It holds a symbol and its word (`.cam-strip-icon`, `.cam-strip-word`): the strip shows the word, and – where the strip
 * is too narrow for the words (a container query on the strip, `camchrome.css`) – the symbol alone. The word stays in the
 * page, clipped, so the name of the button is the same at every width; `title` shows it on hover.
 */
function WindowButton({
  drawer,
  testId,
  icon,
  word,
  children,
  description,
}: {
  drawer: Exclude<CamDrawer, null>;
  testId: string;
  icon: IconName;
  word: string;
  /** What follows the word (the count of the problems) */
  children?: React.ReactNode;
  /** Read out after the name – what the visible count says in words */
  description?: string;
}) {
  const open = useUi((s) => s.camDrawer === drawer);
  const setDrawer = useUi((s) => s.setCamDrawer);
  return (
    <SymbolButton
      variant="outline"
      className="cam-strip-window"
      name={word}
      side="top"
      aria-expanded={open}
      aria-description={description}
      data-open={open ? '' : undefined}
      data-testid={testId}
      onClick={() => setDrawer(open ? null : drawer)}
    >
      <span className="cam-strip-icon">
        <Icon name={icon} size={20} />
      </span>
      <span className="cam-strip-word">{word}</span>
      {children}
    </SymbolButton>
  );
}

/**
 * "Probleme n": opens the window of what is not cut, what no program can be made from and what the two sides stand in the
 * way of. The number is the one the window lists (`splitProblems`), shown only where it is above 0 – as a digit in a
 * tinted mark, so the count is never a colour alone – and read out as the button's description (`aria-description`: the
 * name stays "Probleme").
 */
function ProblemsButton() {
  const count = useCam((s) => splitProblems(s.problems, s.toolNotes, s.flipNotes).count);
  return (
    <WindowButton
      drawer="problems"
      testId="cam-problems-toggle"
      icon="problems"
      word={t('camChrome.strip.problems')}
      description={
        count === 0
          ? t('camChrome.strip.problemsNone')
          : count === 1
            ? t('camChrome.strip.problemsOne')
            : t('camChrome.strip.problemsMany', { n: count })
      }
    >
      {/* The room of the count is kept whether it shows or not: the buttons of the strip must not shift under a finger
          when a problem comes (the slot is as wide as the mark of one digit) */}
      <span className="cam-strip-count-slot">
        {count > 0 ? (
          <Badge variant="error" className="cam-strip-count" aria-hidden="true">
            {count}
          </Badge>
        ) : null}
      </span>
    </WindowButton>
  );
}

/**
 * "G-Code erzeugen": the drawing's program on the table, and on to the Job. One tap, as the button of the old card was – its
 * place at the right end of the strip, far from the bar and the column, and the hint line that names what it replaces are
 * the guard now. Closed while nothing is in sight to cut, while the two sides stand in the way, while the tool list lets no
 * program be made and while a job is under way – with the reason on a tap. A program that is not the drawing's own is
 * replaced only here (`remake({ take: true })`), never by an edit.
 */
function HandOver() {
  const name = useCam((s) => s.project?.name);
  const items = useCam((s) => s.project?.items);
  const flipBlocked = useCam((s) => s.flipNotes.some(blocksFlip));
  const toolRefused = useCam((s) =>
    s.toolNotes.some((n) => TOOL_NOTE_EFFECT[n.code] === 'refused'),
  );
  const addLog = useMachine((s) => s.addLog);
  const running = useJobUnderWay();
  if (name === undefined || !items) return null;
  const parts = partsOf(items);
  // What is cut: the parts the eye has not hidden
  const shown = parts.filter((i) => !i.hidden);
  return (
    <Button
      className="cam-strip-hand-over"
      reason={
        running
          ? t('cam.jobRuns')
          : parts.length > 0 && shown.length === 0
            ? t('cam.hide.allHidden')
            : toolRefused
              ? t('cam.tools.noProgram')
              : flipBlocked
                ? t('camChrome.strip.flipBlocked')
                : t('camChrome.strip.nothingToCut')
      }
      disabled={shown.length === 0 || flipBlocked || toolRefused || running}
      data-find="cam-hand-over"
      data-testid="cam-hand-over"
      onClick={() => {
        const cam = useCam.getState();
        // With the job made, the next step is the job itself.
        if (cam.remake({ take: true })) {
          addLog('info', t('cam.generated', { name }));
          // A part the program does not hold is said once more where the operator lands: the Job view does not show the
          // drawing's problems, and the tap handed the program over all the same (one tap, as ever)
          // (read the store again: `cam` above is the state from before the program was made)
          const made = useCam.getState();
          const split = splitProblems(made.problems, made.toolNotes, made.flipNotes);
          const { notCut } = split;
          const n = notCut.length + split.toolRefused.length;
          if (n > 0) {
            const list = notCut.map(problemText).join(' ');
            addLog(
              'error',
              n === 1
                ? t('cam.generatedNotCutOne', { list })
                : t('cam.generatedNotCut', { n, list }),
              n === 1 ? 'cam.generatedNotCutOne' : 'cam.generatedNotCut',
            );
          }
          cam.select(null);
          useUi.getState().setView('job', 'prepare');
          useUi.getState().leaveCam();
        }
      }}
    >
      {t('cam.generate')}
    </Button>
  );
}

/**
 * The strip under the picture (Layout M, the grid row `strip` of the chrome), left to right: the hint line – it takes
 * what the buttons leave –, "Fangen", "Anzeigen", "Probleme", "Teile" and "G-Code erzeugen" at the right end. The properties
 * window has no button here: its door is the top bar's "…". Words, not symbols: symbols are for the elements of the
 * drawing (DESIGN.md) – **except where the strip is narrow** (an iPad upright, a small window): then the four words
 * of the aids and the windows become their symbols, so the hint line keeps its room (`camchrome.css`, a container query on
 * the strip; the name of every button stays the word). Every control is one target (44 px) and 8 px from the next.
 */
export function CamStrip() {
  return (
    <div
      className="cam-strip"
      role="group"
      aria-label={t('camChrome.strip.label')}
      data-testid="cam-strip"
      data-area="strip"
    >
      <CamHint />
      <SnapButton />
      <ShowMenu />
      <ProblemsButton />
      <WindowButton
        drawer="parts"
        testId="cam-parts-toggle"
        icon="parts"
        word={t('camChrome.strip.parts')}
      />
      <HandOver />
    </div>
  );
}
