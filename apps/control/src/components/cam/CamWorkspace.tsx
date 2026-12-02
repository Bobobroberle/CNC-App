import { CamCard } from '../CamCard';

/**
 * The drawing workspace without its picture – the top bar, the column of the tools, the strip and the windows of the chrome
 * (`CamCard` without a `picture`): everything of the CAM place that is not the table. A jsdom test that wants to see the whole
 * workspace renders this one (`test/camHarness.tsx`); in the app `CamStage` hands the same shell the table.
 */
export function CamWorkspace() {
  return <CamCard />;
}
