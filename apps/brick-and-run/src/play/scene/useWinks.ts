import { useState } from 'react';
import { chime } from '@brick-workshop/game/chime.ts';
import { WINKS } from '../../world/places/winks.ts';
import type { Wink } from '../../world/places/winks.ts';
import type { Now, Run } from '../core/useRun.ts';

const ALL: readonly Omit<Wink, 'id'>[] = Object.values(WINKS);

/** Says what there is to be said about Brickami's nonsense, the first time one comes across it. */
export function useWinks({ show, live }: Run) {
  const [told] = useState(() => new Set<string>());
  const step = ({ at }: Now) => {
    // Not in the middle of something: it will still be there after.
    if (live.current.active || live.current.heat.points) return;
    for (const { name, icon, x, z, near, line } of ALL) {
      if (told.has(name) || Math.hypot(x - at.x, z - at.z) > near) continue;
      told.add(name);
      chime('pick');
      show({ title: `${icon} ${name}`, text: line, tone: 'good' });
      return;
    }
  };
  return { step };
}
