import { useEffect, useState } from 'react';

/** Written by the scene every frame, read by the panel a few times a second. */
export interface PerfStats {
  fps: number;
  calls: number;
  triangles: number;
  pieces: number;
}

/** The perf panel in the corner: honest numbers about what this page costs to draw. */
export function Stats({ stats }: { stats: PerfStats }) {
  const [shown, setShown] = useState({ ...stats });
  useEffect(() => {
    const timer = setInterval(() => setShown({ ...stats }), 500);
    return () => clearInterval(timer);
  }, [stats]);
  return (
    // Frame counts read aloud a few times a second would only be noise.
    <dl className="stats" aria-hidden="true">
      <div>
        <dt>fps</dt>
        <dd className={shown.fps < 40 ? 'warn' : ''}>{shown.fps}</dd>
      </div>
      <div>
        <dt>draws</dt>
        <dd>{shown.calls}</dd>
      </div>
      <div>
        <dt>tris</dt>
        <dd>{(shown.triangles / 1000).toFixed(0)}k</dd>
      </div>
      <div>
        <dt>bricks</dt>
        <dd>{shown.pieces}</dd>
      </div>
    </dl>
  );
}
