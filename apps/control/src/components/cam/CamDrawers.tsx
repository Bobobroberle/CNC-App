import { PartsDrawer } from './PartsDrawer';
import { PropsWindow } from './PropsWindow';
import { ProblemsWindow } from './ProblemsWindow';

/**
 * The windows of the drawing workspace, over the picture (Layout M): the list of the parts, the properties, the problems.
 * They are mounted all the time and hidden while closed (`ui/float.tsx`), at most one open (`useUi.camDrawer`: the strip's
 * buttons open and close them, nothing else needs to). They lie in the picture's box (`.stage-canvas`), clear of the
 * view's buttons, and take no press that is meant for the table.
 */
export function CamDrawers() {
  return (
    <>
      <PartsDrawer />
      <PropsWindow />
      <ProblemsWindow />
    </>
  );
}
