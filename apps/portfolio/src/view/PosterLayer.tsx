import { useEffect, useMemo, useRef } from 'react';
import { useFrame, useThree } from '@react-three/fiber';
import type { Group as ThreeGroup } from 'three';
import { LDrawBatch } from '@brick-workshop/render/ldraw-batches';
import type { LookCache } from '@brick-workshop/render/ldraw-batches';
import { BOARD, DESK_BRICKS } from '../desk/scene-units.ts';
import { POSTER_COLUMNS, POSTER_PIECES, equalizer } from '../desk/poster.ts';
import type { Pixels, Poster } from '../desk/poster.ts';
import { sound } from '../audio/sfx.ts';

/** How a flip runs: each pixel turns this long after its column's and row's start. */
const FLIP = { column: 0.05, row: 0.025, turn: 0.18, pop: 0.35 };
/** How often the equaliser is read and redrawn, in seconds. */
const EQ_EVERY = 1 / 20;

/**
 * The poster's bricks, drawn on their own so they can change: flipping in a wave to the next
 * picture, each brick popping out and back as it turns, and following the mixtape as an
 * equaliser while it plays.
 */
export function PosterLayer({
  poster,
  levels,
  models,
  cache,
}: {
  poster: Poster;
  /** The music's loudness in bands, or null when the tape isn't playing. */
  levels: (bands: number) => number[] | null;
  models: Record<string, ThreeGroup>;
  cache: LookCache;
}) {
  const [batch] = useMemo(() => [new LDrawBatch(undefined, { cache, cullEach: false })], [cache]);
  const shadows = useThree((state) => state.gl.shadowMap);
  const reduced = useMemo(() => matchMedia('(prefers-reduced-motion: reduce)').matches, []);

  /** What each brick shows now, and the flip under way: from what, to what, since when. */
  const state = useRef({
    shown: poster.art.pixels as Pixels,
    flip: null as { from: Pixels; to: Pixels; at: number; clicked: number } | null,
    version: poster.version,
    playing: false,
    lastEq: -1,
    drawn: false,
  });

  // Emptied when let go of, so drawn again if it is taken back: React's strict mode lets go of
  // and takes back effects once on mount, which can come after the first frame has drawn it.
  useEffect(
    () => () => {
      batch.dispose();
      state.current.drawn = false;
    },
    [batch],
  );

  useFrame(({ clock }) => {
    const now = clock.elapsedTime;
    const s = state.current;
    let dirty = !s.drawn;
    const music = levels(POSTER_COLUMNS);
    const flipTo = (to: Pixels) => {
      s.flip = reduced ? null : { from: s.shown, to, at: now, clicked: -1 };
      if (reduced) s.shown = to;
      dirty = true;
    };
    if (music) {
      // The equaliser: redrawn a few times a second, straight, no flipping.
      s.playing = true;
      s.flip = null;
      if (now - s.lastEq >= EQ_EVERY) {
        s.lastEq = now;
        s.shown = equalizer(music);
        dirty = true;
      }
    } else if (s.playing) {
      // The tape stopped: back to the picture.
      s.playing = false;
      flipTo(poster.art.pixels);
    }
    if (!music && s.version !== poster.version) {
      s.version = poster.version;
      flipTo(poster.art.pixels);
    }

    let pops: ((column: number, row: number) => { color: number; pop: number }) | null = null;
    const flip = s.flip;
    if (flip) {
      const t = now - flip.at;
      const end = (POSTER_COLUMNS - 1) * FLIP.column + 7 * FLIP.row + FLIP.turn;
      // A click as each column starts to turn.
      const column = Math.floor(t / FLIP.column);
      if (column > flip.clicked && column < POSTER_COLUMNS) {
        flip.clicked = column;
        sound.play('click', { gain: 0.45, detune: column - 5 });
      }
      if (t >= end) {
        s.shown = flip.to;
        s.flip = null;
      } else
        pops = (column, row) => {
          const p = Math.min(
            1,
            Math.max(0, (t - column * FLIP.column - row * FLIP.row) / FLIP.turn),
          );
          return {
            color: (p < 0.5 ? flip.from : flip.to)[row][column],
            pop: Math.sin(Math.PI * p) * FLIP.pop,
          };
        };
      dirty = true;
    }
    // Clicks wait for the flip to finish: a new one would start from the old picture and jump.
    poster.flipping = s.flip !== null;
    if (!dirty) return;
    s.drawn = true;
    batch.update(
      POSTER_PIECES.map(({ index, column, row }) => {
        const brick = DESK_BRICKS[index];
        const look = pops?.(column, row) ?? { color: s.shown[row][column], pop: 0 };
        return {
          brick: { ...brick, color: look.color, z: brick.z - look.pop },
          model: models[brick.partId],
        };
      }),
      BOARD,
    );
    batch.object.traverse((child) => {
      child.castShadow = true;
      child.receiveShadow = true;
    });
    shadows.needsUpdate = true;
  });

  return <primitive object={batch.object} dispose={null} />;
}
