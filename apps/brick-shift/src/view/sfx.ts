import { mixer } from '@brick-workshop/audio/mixer';

/**
 * Brick Shift's own little sounds, made on the fly with Web Audio on the shared mixer's effects
 * bus: a snap for a brick going on, a pop for one coming off, a swish for gravity turning.
 */
export type Sound =
  | 'snap'
  | 'pop'
  | 'recall'
  | 'deny'
  | 'turn'
  | 'plateOn'
  | 'plateOff'
  | 'rotor'
  | 'zap'
  | 'done'
  | 'grab'
  | 'clatter'
  | 'tick'
  | 'tock'
  | 'buzz'
  | 'chime'
  | 'phase';

function context() {
  const audio = mixer().wake();
  const output = mixer().bus('effects');
  return audio && output ? { audio, output } : null;
}

function tone(
  frequency: number,
  { at = 0, length = 0.1, type = 'square' as OscillatorType, volume = 0.07, slide = 1 } = {},
) {
  const c = context();
  if (!c) return;
  const { audio, output } = c;
  const start = audio.currentTime + 0.005 + at;
  const oscillator = audio.createOscillator();
  const gain = audio.createGain();
  oscillator.type = type;
  oscillator.frequency.setValueAtTime(frequency, start);
  if (slide !== 1)
    oscillator.frequency.exponentialRampToValueAtTime(frequency * slide, start + length);
  gain.gain.setValueAtTime(0, start);
  gain.gain.linearRampToValueAtTime(volume, start + 0.008);
  gain.gain.exponentialRampToValueAtTime(0.0008, start + length);
  oscillator.connect(gain).connect(output);
  oscillator.start(start);
  oscillator.stop(start + length + 0.02);
}

function noise({ at = 0, length = 0.08, frequency = 2500, q = 1.5, volume = 0.5, slide = 1 } = {}) {
  const c = context();
  const buffer = mixer().noise();
  if (!c || !buffer) return;
  const { audio, output } = c;
  const start = audio.currentTime + 0.005 + at;
  const source = audio.createBufferSource();
  source.buffer = buffer;
  const filter = audio.createBiquadFilter();
  filter.type = 'bandpass';
  filter.Q.value = q;
  filter.frequency.setValueAtTime(frequency, start);
  if (slide !== 1) filter.frequency.exponentialRampToValueAtTime(frequency * slide, start + length);
  const gain = audio.createGain();
  gain.gain.setValueAtTime(volume, start);
  gain.gain.exponentialRampToValueAtTime(0.001, start + length);
  source.connect(filter).connect(gain).connect(output);
  source.start(start, Math.random() * 0.5);
  source.stop(start + length + 0.02);
}

export function play(sound: Sound) {
  try {
    switch (sound) {
      case 'snap':
        noise({ frequency: 3200, q: 3, length: 0.03, volume: 0.9 });
        noise({ at: 0.025, frequency: 1800, q: 6, length: 0.05, volume: 0.6 });
        break;
      case 'pop':
        noise({ frequency: 1400, q: 4, length: 0.05, volume: 0.7, slide: 2 });
        break;
      case 'grab':
        tone(440, { length: 0.06, volume: 0.04 });
        tone(660, { at: 0.05, length: 0.08, volume: 0.04 });
        break;
      case 'recall':
        noise({ frequency: 900, q: 2, length: 0.35, volume: 0.5, slide: 4 });
        tone(330, { length: 0.3, slide: 2, type: 'triangle', volume: 0.06 });
        break;
      case 'deny':
        tone(140, { length: 0.12, type: 'sawtooth', volume: 0.05 });
        break;
      case 'turn':
        noise({ frequency: 500, q: 0.8, length: 0.22, volume: 0.35, slide: 3 });
        break;
      case 'plateOn':
        tone(392, { length: 0.08, type: 'triangle' });
        tone(587, { at: 0.07, length: 0.12, type: 'triangle' });
        break;
      case 'plateOff':
        tone(587, { length: 0.08, type: 'triangle' });
        tone(392, { at: 0.07, length: 0.12, type: 'triangle' });
        break;
      case 'rotor':
        noise({ frequency: 180, q: 1, length: 1.1, volume: 0.6 });
        tone(70, { length: 1.1, type: 'sawtooth', volume: 0.03, slide: 1.3 });
        break;
      case 'zap':
        tone(1200, { length: 0.25, type: 'sawtooth', slide: 0.2, volume: 0.06 });
        noise({ frequency: 2500, q: 0.7, length: 0.3, volume: 0.6 });
        break;
      case 'clatter':
        // Plastic parts hitting the floor and skittering off.
        for (let i = 0; i < 7; i++)
          noise({
            at: i * 0.045 + Math.random() * 0.03,
            frequency: 2200 + Math.random() * 2600,
            q: 5,
            length: 0.03,
            volume: 0.8 - i * 0.08,
          });
        break;
      case 'tick':
        tone(1400, { length: 0.03, type: 'square', volume: 0.035 });
        break;
      case 'tock':
        tone(1900, { length: 0.04, type: 'square', volume: 0.05 });
        tone(1900, { at: 0.12, length: 0.04, type: 'square', volume: 0.04 });
        break;
      case 'buzz':
        tone(220, { length: 0.25, type: 'sawtooth', volume: 0.045, slide: 0.7 });
        break;
      case 'chime':
        tone(784, { length: 0.18, type: 'triangle', volume: 0.06 });
        tone(1175, { at: 0.08, length: 0.3, type: 'triangle', volume: 0.06 });
        break;
      case 'phase':
        noise({ frequency: 300, q: 1.2, length: 0.4, volume: 0.45, slide: 6 });
        tone(196, { length: 0.35, type: 'triangle', volume: 0.05, slide: 2 });
        break;
      case 'done':
        [0, 4, 7, 12, 7, 12, 16].forEach((note, index) =>
          tone(523.25 * 2 ** (note / 12), { at: index * 0.1, length: 0.2, type: 'triangle' }),
        );
        break;
    }
  } catch {
    // No sound where the browser has none to give.
  }
}

/** A light click for one part snapping back on, higher the further the figure has got. */
export function click(pitch: number) {
  try {
    noise({ frequency: 2400 * pitch, q: 7, length: 0.025, volume: 0.55 });
  } catch {
    // No sound where the browser has none to give.
  }
}
