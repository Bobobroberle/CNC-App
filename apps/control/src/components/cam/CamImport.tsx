import { t, tDynamic } from '../../i18n';
import { pickFile, useCamImport } from '../../store/camImport';
import { useCam } from '../../store/cam';
import { Alert } from '../../ui/alert';
import { Button } from '../../ui/button';

/**
 * What the drawing's import leaves to say and to open (Layout M). The work behind it – the two hidden file inputs, the
 * reading of a DXF, SVG or project file – is mounted once in the tool column (`CamTools`) and lives in
 * `store/camImport.ts`; what is here are the two pieces that other places of the workspace draw.
 *
 * **`ImportNotes`** – for the Problems window: the alert that the last file held nothing that can be cut, what the DXF
 * reader skipped, and the list of what the SVG reader could not take (`cam-notes`). The same ids as the add card had.
 * The hint line under the picture says the shortest of it for a while; this is the place that keeps it.
 *
 * **`ProjectOpenButton`** – for the window of the drawing: "Projekt öffnen …". A saved drawing replaces this one (one
 * step of undo brings it back), so it is no tool of the column. It asks the input the column mounted
 * (`pickFile('project')`); the tap is the operator's, the system's file dialog does the rest.
 */
export function ImportNotes() {
  const project = useCam((s) => s.project);
  const empty = useCamImport((s) => s.empty);
  if (!project) return null;
  const skipped = Object.entries(project.skipped);
  return (
    <>
      {empty ? <Alert variant="warning">{t('cam.fileEmpty')}</Alert> : null}
      {skipped.length > 0 ? (
        <Alert variant="warning">
          {t('cam.skipped', { list: skipped.map(([k, n]) => `${n}× ${k}`).join(', ') })}
        </Alert>
      ) : null}
      {project.notes.length > 0 ? (
        <ul className="diagnostics" data-testid="cam-notes">
          {project.notes.map((n) => (
            <li key={n.code} className="warning">
              {tDynamic(`cam.notes.${n.code}`, 'cam.notes.svg-element', { count: n.count })}
            </li>
          ))}
        </ul>
      ) : null}
    </>
  );
}

export function ProjectOpenButton() {
  return (
    <Button
      variant="outline"
      data-find="project-open"
      data-testid="cam-project-open"
      onClick={() => pickFile('project')}
    >
      {t('cam.project.open')}
    </Button>
  );
}
