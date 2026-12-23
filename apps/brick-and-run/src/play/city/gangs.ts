import type { MinifigOutfit } from '@brick-workshop/walk/minifig';
import { wears } from '../jobs/jobs.ts';
import type { Spot } from '../jobs/jobs.ts';

/**
 * Two gangs share the street corners between them. The Knock-Offs are made of parts that do not quite
 * fit; the Tile Set are smooth all over and look down on anyone with studs. Take a corner's people
 * apart and it is the player's, and pays them.
 */

export interface Gang {
  id: 'knockoffs' | 'tiles';
  name: string;
  icon: string;
  outfits: readonly MinifigOutfit[];
  warnings: readonly string[];
  voice: 'high' | 'low';
}

export const GANGS: Readonly<Record<Gang['id'], Gang>> = {
  knockoffs: {
    id: 'knockoffs',
    name: 'The Knock-Offs',
    icon: '🧩',
    voice: 'low',
    outfits: [
      wears('3626bp05', 27, 5, '3901', 25),
      wears('3626bp03', 5, 27, '86035', 27),
      wears('3626bp04', 27, 5, '40233', 5),
      wears('3626bp05', 25, 27, '3901', 27),
    ],
    warnings: [
      'This corner is ours. It is ninety-five percent compatible.',
      'We are just as good as the real thing. Say it. Say it!',
    ],
  },
  tiles: {
    id: 'tiles',
    name: 'The Tile Set',
    icon: '⬜',
    voice: 'high',
    outfits: [
      wears('3626bp05', 15, 71, '3624', 71),
      wears('3626bp08', 71, 15, '62696', 0),
      wears('3626bp04', 15, 71, '3878', 15),
      wears('3626bp05', 71, 15, '3901', 0),
    ],
    warnings: [
      'Studs? In this neighbourhood? How very exposed.',
      'Do walk on. You are lowering the finish.',
    ],
  },
};

export interface Turf extends Spot {
  id: string;
  gang: Gang['id'];
  name: string;
}

export const TURFS: readonly Turf[] = [
  { id: 'turf0', gang: 'knockoffs', name: 'Windwall Corner', x: 1316, z: 1536 },
  { id: 'turf1', gang: 'knockoffs', name: 'Container Row', x: 1300, z: 1752 },
  { id: 'turf2', gang: 'knockoffs', name: 'Little Havabrick', x: 1908, z: 1932 },
  { id: 'turf3', gang: 'tiles', name: 'The Bay Walk', x: 824, z: 660 },
  { id: 'turf4', gang: 'tiles', name: 'Hotel Row', x: 300, z: 1180 },
  { id: 'turf5', gang: 'tiles', name: 'Runway View', x: 340, z: 1532 },
];
export const CREW = 4;
/** What a corner is worth: once for taking it, then by the minute, until there is this much. */
export const TURF = { prize: 200, minute: 20, most: 240, all: 1500 } as const;
/** How near the player comes before they are told to walk on, and how long they are given. */
export const PATIENCE = { studs: 17, seconds: 7 } as const;

/** Where a corner's people stand: in a ring, as people do. */
export const standsOf = ({ x, z }: Turf): Spot[] =>
  Array.from({ length: CREW }, (_, i) => {
    const angle = ((i + 0.4) / CREW) * Math.PI * 2;
    return { x: x + Math.cos(angle) * 3.6, z: z + Math.sin(angle) * 3.6 };
  });

export const memberId = (turf: string, index: number) => `gang:${turf}:${index}`;

/** Who holds which corner, and how the one the player is on takes it. */
export class Corners {
  readonly held: Set<string>;
  readonly tills = new Map<string, number>();
  /** The corner whose people have had enough of the player. */
  cross: string | null = null;
  readonly beaten = new Set<string>();
  private waited = 0;
  private warned: string | null = null;

  constructor(held: Iterable<string> = []) {
    this.held = new Set([...held].filter((id) => TURFS.some((turf) => turf.id === id)));
  }

  /**
   * One frame on, with where the player is on foot (`null` in a car: nobody argues with a car). Says
   * when a corner's people warn them, turn on them, or give up.
   */
  step(
    delta: number,
    at: Spot | null,
  ): { kind: 'warn' | 'turn' | 'pay'; turf: Turf; studs?: number } | null {
    for (const id of this.held)
      this.tills.set(
        id,
        Math.min(TURF.most, (this.tills.get(id) ?? 0) + (TURF.minute * delta) / 60),
      );
    if (!at) return null;
    const turf = TURFS.find(({ x, z }) => Math.hypot(x - at.x, z - at.z) < PATIENCE.studs);
    if (!turf) {
      this.waited = 0;
      const far = (id: string) => {
        const { x, z } = TURFS.find((each) => each.id === id)!;
        return Math.hypot(x - at.x, z - at.z) > 70;
      };
      // Left alone, they pull themselves together and forget about it.
      if (this.cross && far(this.cross)) this.calm();
      if (this.warned && far(this.warned)) this.warned = null;
      return null;
    }
    if (this.held.has(turf.id)) {
      const studs = Math.floor(this.tills.get(turf.id) ?? 0);
      if (studs < TURF.minute || Math.hypot(turf.x - at.x, turf.z - at.z) > 6) return null;
      this.tills.set(turf.id, 0);
      return { kind: 'pay', turf, studs };
    }
    if (this.cross === turf.id) return null;
    if (this.warned !== turf.id) {
      this.warned = turf.id;
      this.waited = 0;
      return { kind: 'warn', turf };
    }
    this.waited += delta;
    if (this.waited < PATIENCE.seconds) return null;
    return this.provoke(turf.id);
  }

  /** Somebody of theirs was hit, or the player would not walk on. */
  provoke(id: string): { kind: 'turn'; turf: Turf } | null {
    if (this.held.has(id) || this.cross === id) return null;
    this.calm();
    this.cross = id;
    return { kind: 'turn', turf: TURFS.find((turf) => turf.id === id)! };
  }

  /** One of them comes apart. Says whose corner it is now, once it is the player's. */
  knock(member: string): Turf | null {
    const [, id] = member.split(':');
    this.beaten.add(member);
    if (!id || this.held.has(id)) return null;
    if (Array.from({ length: CREW }, (_, i) => memberId(id, i)).some((m) => !this.beaten.has(m)))
      return null;
    this.calm();
    this.held.add(id);
    return TURFS.find((turf) => turf.id === id)!;
  }

  calm() {
    this.cross = null;
    this.waited = 0;
    this.beaten.clear();
  }
}
