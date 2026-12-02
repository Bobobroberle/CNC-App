import { useEffect } from 'react';
import { useJob } from '../store/job';

/**
 * The simulation's clock: while the job's simulation plays, the time runs on with the screen frames, scaled by the speed,
 * and stops at the end. It belongs to whatever picture is on the stage – the stage itself and the drawing workspace's
 * (`CamStage`) – so that a simulation left playing keeps its time wherever the operator goes.
 */
export function useSimClock(): void {
  const playing = useJob((s) => s.playing);
  useEffect(() => {
    if (!playing) return;
    let last = performance.now();
    let frame = requestAnimationFrame(function tick(now) {
      const { simTime, speed, analysis: a, setSimTime, setPlaying } = useJob.getState();
      const total = a?.timeline?.total ?? 0;
      const next = simTime + ((now - last) / 1000) * speed;
      last = now;
      setSimTime(next);
      if (next >= total) setPlaying(false);
      else frame = requestAnimationFrame(tick);
    });
    return () => cancelAnimationFrame(frame);
  }, [playing]);
}
