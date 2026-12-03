import { create } from 'zustand';
import { t } from '../i18n';
import { droppedName } from '../components/CamColors';
import { PROJECT_MAX_BYTES } from '../lib/camProject';
import { formatNumber } from '../lib/format';
import { useCam } from './cam';
import { useCamHint } from './camHint';
import { useMachine } from './machine';

/**
 * What the drawing's imports leave to say – the file of a DXF or SVG drawing ("Datei"), a saved project ("Projekt
 * öffnen …") – and the way to ask for the file (Layout M: the tool column mounts the two hidden `<input type=file>` once,
 * `CamTools`; whoever has a button for them asks `pickFile`). It used to be state of the add card; the card is gone and the
 * notes are read in two places now: the hint line under the picture for a while (`noticeAt`), the Problems window for as
 * long as the drawing keeps them (`empty`, `project.skipped`, `project.notes`: `ImportNotes`).
 *
 * **Its life is the workspace's:** the tool column clears it when it goes (a notice about a file must not greet the next
 * drawing), and every shape put on the table and every project opened lets go of "the last file held nothing".
 */
interface CamImportStore {
  /** The last file held nothing that can be cut */
  empty: boolean;
  /** When the last file said something (`Date.now()`); 0: nothing – the hint line says it for a while, then lets it go */
  noticeAt: number;
  setEmpty(empty: boolean): void;
  reset(): void;
}

export const useCamImport = create<CamImportStore>((set) => ({
  empty: false,
  noticeAt: 0,
  setEmpty: (empty) => set({ empty }),
  reset: () => set({ empty: false, noticeAt: 0 }),
}));

/** Reads a DXF or SVG drawing into the drawing; what cannot be read goes to the log, nothing else changes */
export function importDrawing(name: string, content: string): void {
  const cam = useCam.getState();
  try {
    const before = useCam.getState().project?.items.length ?? 0;
    cam.importFile(name, content);
    const project = useCam.getState().project;
    const empty = (project?.items.length ?? 0) === before;
    const said =
      empty || Object.keys(project?.skipped ?? {}).length > 0 || (project?.notes.length ?? 0) > 0;
    useCamImport.setState({ empty, noticeAt: said ? Date.now() : 0 });
    useCamHint.getState().note('camChrome.hint.imported', { name });
  } catch (error) {
    useMachine
      .getState()
      .addLog('error', t('cam.fileError', { reason: (error as Error).message }), 'cam.fileError');
  }
}

/** Opens a project file in place of the drawing and says in the log what could not be taken over */
export function openProjectText(content: string): void {
  const { addLog } = useMachine.getState();
  const result = useCam.getState().openProject(content);
  if ('error' in result) {
    addLog(
      'error',
      t(`cam.project.errors.${result.error}` as 'cam.project.errors.invalid-json'),
      'cam.project.error',
    );
    return;
  }
  useCamImport.getState().reset();
  addLog('info', t('cam.project.opened', { name: useCam.getState().project?.name ?? '' }));
  if (result.toolMissing) {
    addLog('error', t('cam.project.toolMissing'), 'cam.project.toolMissing');
  }
  // An older file named Gleichlauf and Gegenlauf the wrong way round: its program is as it was, the names are true now
  if (result.directionRenamed) addLog('info', t('cam.project.directionRenamed'));
  if (result.dropped) {
    // The peck of a hole is not a "setting that stays as it is now": it is gone and the hole is drilled in one go
    const pecks = result.dropped.filter((key) => key.startsWith('peck.'));
    const rest = result.dropped.filter((key) => !key.startsWith('peck.'));
    if (rest.length) {
      addLog(
        'error',
        t('cam.project.settingsDropped', { list: rest.map(droppedName).join(', ') }),
        'cam.project.settingsDropped',
      );
    }
    if (pecks.length) {
      addLog(
        'error',
        t('cam.project.pecksDropped', { list: pecks.map(droppedName).join(', ') }),
        'cam.project.pecksDropped',
      );
    }
  }
  // Tools of single parts: one the list lacks stays chosen (the part is cut with the drawing's meanwhile) – said
  if (result.partTools?.missing.length) {
    addLog(
      'error',
      t('cam.project.partToolsMissing', { list: result.partTools.missing.join(', ') }),
      'cam.project.partToolsMissing',
    );
  }
  if (result.partTools?.differ.length) {
    addLog(
      'error',
      t('cam.project.partToolsDiffer', {
        list: result.partTools.differ
          .map((d) => `${d.name} (${formatNumber(d.file, 2)} → ${formatNumber(d.now, 2)} mm)`)
          .join(', '),
      }),
      'cam.project.partToolsDiffer',
    );
  }
  if (result.toolDiffers) {
    addLog(
      'error',
      t('cam.project.toolDiffers', {
        file: formatNumber(result.toolDiffers.file, 2),
        now: formatNumber(result.toolDiffers.now, 2),
      }),
      'cam.project.toolDiffers',
    );
  }
}

/** The file of a drawing the operator chose: read, then taken in */
export function readDrawingFile(file: File): void {
  void file.text().then((content) => importDrawing(file.name, content));
}

/** The file of a project the operator chose: one too large to be a drawing is refused before it is read */
export function readProjectFile(file: File): void {
  if (file.size > PROJECT_MAX_BYTES) {
    useMachine.getState().addLog('error', t('cam.project.errors.too-large'), 'cam.project.error');
    return;
  }
  void file.text().then(openProjectText);
}

/** The two hidden file inputs, by what they take */
export type PickKind = 'drawing' | 'project';
const inputs: Record<PickKind, HTMLInputElement | null> = { drawing: null, project: null };

/** The tool column's hidden input says it is there (`null`: it is gone). Returns nothing to undo: pass `null` on unmount. */
export function registerPicker(kind: PickKind, input: HTMLInputElement | null): void {
  inputs[kind] = input;
}

/**
 * Opens the system's file dialog for a drawing or a project – false where the tool column is not mounted (nothing
 * to ask). The tap that calls this is the operator's: it only shows the dialog.
 */
export function pickFile(kind: PickKind): boolean {
  const input = inputs[kind];
  if (!input) return false;
  input.click();
  return true;
}
