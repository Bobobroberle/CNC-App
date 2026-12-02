import { CamCard } from '../CamCard';
import { CamTopBar } from './CamTopBar';

/**
 * The drawing workspace without its picture: the top bar of the chrome and the panel (`CamCard`) – everything of the
 * CAM place that is not the table. In the app the two lie apart (the bar in the grid over the picture, the panel beside
 * it: `CamStage`, `CamStep`); a jsdom test that wants to see the whole workspace renders this one (`test/camHarness.tsx`).
 * It goes when the panel does and `CamCard` is the composition of the chrome itself.
 */
export function CamWorkspace() {
  return (
    <>
      <CamTopBar />
      <CamCard />
    </>
  );
}
