import { useEffect, useRef } from 'react';
import { Key } from '@brick-workshop/game/input-hint.tsx';
import { safeById } from '../../world/places/safes.ts';
import { PIN_COUNT } from './dial.ts';
import type { Heists } from './useHeists.ts';

const RADIUS = 40;
/** A stretch of the rim round a spot, both in turns. */
function rim(middle: number, wide: number) {
  const at = (turn: number) => {
    const angle = turn * Math.PI * 2;
    return `${(50 + Math.sin(angle) * RADIUS).toFixed(2)} ${(50 - Math.cos(angle) * RADIUS).toFixed(2)}`;
  };
  return `M ${at(middle - wide / 2)} A ${RADIUS} ${RADIUS} 0 0 1 ${at(middle + wide / 2)}`;
}

/** What there is to do about the safe one stands at: and, once at it, the dial itself. */
export function DialCard({ heists }: { heists: Heists }) {
  const { at, dial, loud } = heists;
  const needle = useRef<SVGGElement>(null);
  const zone = useRef<SVGPathElement>(null);
  const card = useRef<HTMLDivElement>(null);
  const cracking = at?.cracking ?? false;
  useEffect(() => {
    if (!cracking) return;
    let [set, slips] = [-1, dial.current.slips];
    let frame = requestAnimationFrame(function tick() {
      frame = requestAnimationFrame(tick);
      const now = dial.current;
      needle.current?.setAttribute('transform', `rotate(${(now.at * 360).toFixed(1)} 50 50)`);
      if (set !== now.set || slips !== now.slips) {
        if (slips !== now.slips)
          card.current?.animate(
            [
              { translate: '0' },
              { translate: '-7px' },
              { translate: '6px' },
              { translate: '-3px' },
              { translate: '0' },
            ],
            { duration: 260 },
          );
        ({ set, slips } = now);
        zone.current?.setAttribute('d', rim(now.gives, now.wide));
        card.current?.style.setProperty('--set', String(set));
        card.current
          ?.querySelectorAll('.pins i')
          .forEach((pin, i) => pin.classList.toggle('on', i < set));
      }
      zone.current?.style.setProperty(
        'opacity',
        String(0.45 + 0.55 * Math.max(0, 1 - now.off / now.wide)),
      );
    });
    return () => cancelAnimationFrame(frame);
  }, [cracking, dial]);
  if (!at) return null;
  const vault = safeById(at.id)?.bank !== undefined;
  return (
    <div className="dial" ref={card} role="status">
      <strong>{vault ? '🏦 The vault' : '🔒 A safe'}</strong>
      {cracking ? (
        <>
          <svg viewBox="0 0 100 100" aria-hidden>
            <circle cx="50" cy="50" r={RADIUS} className="rim" />
            <path ref={zone} className="zone" />
            <g ref={needle}>
              <line x1="50" y1="50" x2="50" y2="13" />
            </g>
            <circle cx="50" cy="50" r="7" className="hub" />
          </svg>
          <span className="pins" aria-hidden>
            {Array.from({ length: PIN_COUNT }, (_, i) => (
              <i key={i} />
            ))}
          </span>
          <span>
            <Key k="G" pad="RT" /> stop it where it clicks
          </span>
        </>
      ) : loud ? (
        <span>Stand back, and throw it</span>
      ) : (
        <span>
          <Key k="G" pad="RT" /> turn the dial · or bring dynamite
        </span>
      )}
    </div>
  );
}
