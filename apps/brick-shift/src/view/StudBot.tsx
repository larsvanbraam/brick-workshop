import { useEffect, useRef, useState } from 'react';
import { StudBot } from '../game/studbot.ts';
import { observe } from '../game/remarks.ts';
import type { Mood } from '../game/studbot.ts';
import type { Game } from '../game/game.ts';
import { Voices, babble } from '@brick-workshop/audio/voice';
import type { VoiceTraits } from '@brick-workshop/audio/voice';

/**
 * S.T.U.D.'s voice: the Simlish babble Brick Island's people speak, pitched small and quick
 * for a 1×2 robot, and shifted with its mood.
 */
const VOICE: VoiceTraits = { pitch: 235, rate: 1.25, formants: 1.18, pick: 0.42, register: 'high' };
const MOOD_VOICE: Record<Mood, { pitch: number; rate: number }> = {
  happy: { pitch: 1, rate: 1 },
  smug: { pitch: 0.93, rate: 0.92 },
  worried: { pitch: 1.08, rate: 1.08 },
  shocked: { pitch: 1.2, rate: 1.12 },
  thinking: { pitch: 0.9, rate: 0.88 },
};

const voiceFor = (mood: Mood): VoiceTraits => ({
  ...VOICE,
  pitch: VOICE.pitch * MOOD_VOICE[mood].pitch,
  rate: VOICE.rate * MOOD_VOICE[mood].rate,
});

/**
 * S.T.U.D., drawn: a little orange 1×2 brick with two stud eyes in the corner, its words typed out
 * beside it with a blip for every few letters. The chamber's `StudBot` decides what it says;
 * this only drives it each frame and shows it.
 */
export function StudBotSays({
  game,
  robot,
  paused,
}: {
  game: Game;
  robot: StudBot;
  paused: boolean;
}) {
  const [shown, setShown] = useState<{
    text: string;
    mood: Mood;
    serial: number;
    talking: boolean;
  } | null>(null);
  const [voices] = useState(() => new Voices());
  useEffect(() => () => voices.dispose(), [voices]);
  const pausedRef = useRef(paused);
  useEffect(() => {
    pausedRef.current = paused;
  }, [paused]);

  useEffect(() => {
    let frame = 0;
    let last = performance.now();
    let spoken = robot.serial;
    let hushed = false;
    const tick = (now: number) => {
      frame = requestAnimationFrame(tick);
      const dt = Math.min(0.1, (now - last) / 1000);
      last = now;
      // The pause menu stops S.T.U.D. mid-word, except over a cleared chamber, where it carries on.
      // The rest of a line cut short by the pause is typed out in silence.
      if (pausedRef.current && !game.complete) {
        if (!hushed) voices.stop();
        hushed = true;
        return;
      }
      hushed = false;
      robot.update(dt, observe(game));
      const line = robot.line;
      if (!line) {
        setShown((current) => (current ? null : current));
        return;
      }
      if (robot.serial !== spoken) {
        // A new line: say it, and type it out as fast as it is said.
        spoken = robot.serial;
        const voice = voiceFor(line.mood);
        void voices.speak(line.text, voice, 'simlish');
        robot.paceLine(babble(line.text, voice).length);
      }
      const count = Math.floor(robot.typed);
      const talking = robot.talking;
      setShown((current) =>
        current?.serial === robot.serial &&
        current.text.length === count &&
        current.talking === talking
          ? current
          : { text: line.text.slice(0, count), mood: line.mood, serial: robot.serial, talking },
      );
    };
    frame = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(frame);
  }, [game, robot, voices]);

  if (!shown) return null;
  const { talking } = shown;
  return (
    <div className="studbot" key={shown.serial} aria-live="polite">
      <StudBotFace mood={shown.mood} talking={talking} />
      <div className="studbot-bubble">
        <span className="studbot-name">S.T.U.D.</span>
        <p>
          {shown.text}
          {talking && <span className="studbot-caret" aria-hidden />}
        </p>
      </div>
    </div>
  );
}

/** The robot itself: a brick with studs on top, stud eyes and a slot of a mouth. */
export function StudBotFace({ mood, talking }: { mood: Mood; talking: boolean }) {
  return (
    <div
      className="studbot-face"
      data-mood={mood}
      data-talking={talking ? '' : undefined}
      aria-hidden
    >
      <span className="studbot-antenna" />
      <span className="studbot-studs" />
      <span className="studbot-eye left" />
      <span className="studbot-eye right" />
      <span className="studbot-mouth" />
    </div>
  );
}
