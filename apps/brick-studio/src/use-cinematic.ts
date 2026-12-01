import { useEffect, useMemo, useState } from 'react';
import type { CinematicMood } from '@brick-workshop/render/cinematic';
import type { WalkCamera } from '@brick-workshop/walk/walk-view';
import { AmbientMusic } from '@brick-workshop/audio/music';
import { readSetting, writeSetting } from './app-support';

/**
 * The cinematic view: its lighting mood, the turntable, the minifigure walk (first or third
 * person, flying or not), and the ambient music and footsteps under one mute.
 */
export function useCinematic() {
  const [cinematic, setCinematic] = useState(false);
  const [mood, setMood] = useState<CinematicMood>('studio');
  const [turntable, setTurntable] = useState(false);
  const [walk, setWalk] = useState<WalkCamera | null>(null);
  const [flying, setFlying] = useState(false);
  const gamepad = useGamepadConnected(Boolean(walk));
  const [walkSound, setWalkSound] = useState(
    () => readSetting('brick-workshop-walk-sound', ['on', 'off'], 'on') === 'on',
  );
  function toggleWalkSound() {
    writeSetting('brick-workshop-walk-sound', walkSound ? 'off' : 'on');
    setWalkSound(!walkSound);
    if (!walkSound) music.start();
  }
  // Ambient piano while walking, under the same mute as the footsteps; it fades out when the
  // walk ends and turns to its night loop under the night mood.
  const [music] = useState(() => new AmbientMusic());
  useEffect(() => () => music.dispose(), [music]);
  // Leaving the walk lets the music die away over a few seconds rather than cutting it.
  useEffect(
    () => music.setVolume(walk && walkSound ? 0.6 : 0, walk ? 1.5 : 3),
    [music, walk, walkSound],
  );
  useEffect(() => music.setMood(mood === 'night' ? 'night' : 'day'), [music, mood]);
  const cinematicStage = useMemo(
    () =>
      cinematic
        ? {
            mood,
            turntable: turntable && !walk,
            walk,
            flying,
            onFlyingChange: setFlying,
            onWalkViewChange: setWalk,
            onWalkExit: () => {
              setWalk(null);
              setFlying(false);
            },
            sound: walkSound,
          }
        : null,
    [cinematic, mood, turntable, walk, flying, walkSound],
  );
  function toggleWalk() {
    setWalk(walk ? null : 'first');
    // Browsers only start sound from a click or key, which this is.
    if (!walk) music.start();
    setFlying(false);
  }
  return {
    cinematic,
    setCinematic,
    mood,
    setMood,
    turntable,
    setTurntable,
    walk,
    setWalk,
    flying,
    setFlying,
    gamepad,
    walkSound,
    toggleWalkSound,
    toggleWalk,
    cinematicStage,
  };
}

/**
 * Whether a game controller is connected, watched only while `active`. Browsers announce one only
 * once a button on it is pressed with the page open.
 */
function useGamepadConnected(active: boolean) {
  const [connected, setConnected] = useState(false);
  useEffect(() => {
    if (!active || typeof navigator === 'undefined' || !navigator.getGamepads) return;
    const update = () => setConnected(navigator.getGamepads().some((pad) => pad?.connected));
    update();
    window.addEventListener('gamepadconnected', update);
    window.addEventListener('gamepaddisconnected', update);
    return () => {
      window.removeEventListener('gamepadconnected', update);
      window.removeEventListener('gamepaddisconnected', update);
    };
  }, [active]);
  return active && connected;
}
