import { useEffect, useRef } from 'react';
import { sight } from '../fights/sight.ts';

/** The sight: four ticks as far apart as a shot may stray, and a cross for one that landed. */
export function Sight() {
  const root = useRef<HTMLDivElement>(null);
  const cross = useRef<HTMLDivElement>(null);
  useEffect(() => {
    let { marks } = sight;
    let frame = requestAnimationFrame(function tick() {
      frame = requestAnimationFrame(tick);
      const element = root.current;
      if (!element) return;
      const gap = (Math.tan(sight.stray) / Math.tan(sight.view / 2)) * (window.innerHeight / 2);
      element.style.setProperty('--gap', `${Math.max(3, gap).toFixed(1)}px`);
      const on = sight.on === 'person' || sight.on === 'head' ? sight.on : 'none';
      if (element.dataset.on !== on) element.dataset.on = on;
      if (sight.marks === marks) return;
      ({ marks } = sight);
      const { mark } = sight;
      if (!cross.current) return;
      cross.current.dataset.mark = mark;
      const big = mark === 'down' ? 1.7 : mark === 'high' ? 1.35 : 1;
      cross.current.animate(
        [
          { opacity: 1, transform: `rotate(45deg) scale(${big * 1.35})` },
          { opacity: 1, transform: `rotate(45deg) scale(${big})`, offset: 0.35 },
          { opacity: 0, transform: `rotate(45deg) scale(${big})` },
        ],
        { duration: mark === 'down' ? 420 : 240, easing: 'ease-out' },
      );
    });
    return () => cancelAnimationFrame(frame);
  }, []);
  return (
    <div className="sight" ref={root} aria-hidden>
      <i />
      <i />
      <i />
      <i />
      <div className="sight-mark" ref={cross}>
        <i />
        <i />
        <i />
        <i />
      </div>
    </div>
  );
}
