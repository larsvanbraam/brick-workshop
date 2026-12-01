import { memo } from 'react';
import {
  Camera,
  Feather,
  Footprints,
  Orbit,
  PersonStanding,
  Volume2,
  VolumeX,
  X,
} from 'lucide-react';
import type { Dispatch, SetStateAction } from 'react';
import { MOODS } from '@brick-workshop/render/cinematic';
import type { CinematicMood } from '@brick-workshop/render/cinematic';
import type { WalkCamera } from '@brick-workshop/walk/walk-view';

/** The cinematic view's toolbar: lighting, turntable, the walk and its options, a still, and the way out. */
export const CinematicBar = memo(function CinematicBar({
  mood,
  setMood,
  turntable,
  setTurntable,
  walk,
  setWalk,
  toggleWalk,
  flying,
  setFlying,
  walkSound,
  toggleWalkSound,
  captureScreenshot,
  exitCinematic,
}: {
  mood: CinematicMood;
  setMood: Dispatch<SetStateAction<CinematicMood>>;
  turntable: boolean;
  setTurntable: Dispatch<SetStateAction<boolean>>;
  walk: WalkCamera | null;
  setWalk: Dispatch<SetStateAction<WalkCamera | null>>;
  toggleWalk: () => void;
  flying: boolean;
  setFlying: Dispatch<SetStateAction<boolean>>;
  walkSound: boolean;
  toggleWalkSound: () => void;
  captureScreenshot: () => void;
  exitCinematic: () => void;
}) {
  return (
    <div className="cinematic-bar" role="toolbar" aria-label="Cinematic view">
      <div className="segmented" role="group" aria-label="Lighting">
        {(Object.keys(MOODS) as CinematicMood[]).map((entry) => (
          <button key={entry} aria-pressed={mood === entry} onClick={() => setMood(entry)}>
            {MOODS[entry].label}
          </button>
        ))}
      </div>
      <span className="divider" />
      <button
        className="icon-button"
        title="Turntable"
        aria-label="Turntable"
        aria-pressed={turntable}
        disabled={walk !== null}
        onClick={() => setTurntable(!turntable)}
      >
        <Orbit size={16} />
      </button>
      <button
        className="icon-button"
        title="Walk around as a minifigure"
        aria-label="Walk around"
        aria-pressed={walk !== null}
        onClick={toggleWalk}
      >
        <Footprints size={16} />
      </button>
      {walk && (
        <button
          className="icon-button"
          title="Over the shoulder (V)"
          aria-label="Over the shoulder"
          aria-pressed={walk === 'third'}
          onClick={() => setWalk(walk === 'first' ? 'third' : 'first')}
        >
          <PersonStanding size={16} />
        </button>
      )}
      {walk && (
        <button
          className="icon-button"
          title="Fly (double-tap Space)"
          aria-label="Fly"
          aria-pressed={flying}
          onClick={() => setFlying(!flying)}
        >
          <Feather size={16} />
        </button>
      )}
      {walk && (
        <button
          className="icon-button"
          title={walkSound ? 'Mute sound (M)' : 'Unmute sound (M)'}
          aria-label="Footsteps and music"
          aria-pressed={walkSound}
          onClick={toggleWalkSound}
        >
          {walkSound ? <Volume2 size={16} /> : <VolumeX size={16} />}
        </button>
      )}
      <button
        className="icon-button"
        title="Save screenshot"
        aria-label="Save screenshot"
        onClick={captureScreenshot}
      >
        <Camera size={16} />
      </button>
      <button
        className="icon-button"
        title="Exit cinematic view (Esc)"
        aria-label="Exit cinematic view"
        onClick={exitCinematic}
      >
        <X size={16} />
      </button>
    </div>
  );
});
