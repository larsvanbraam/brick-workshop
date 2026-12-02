import { mixer } from '@brick-workshop/audio/mixer';
import type { Surface } from './walk';

/**
 * Plastic clicks for the walking minifigure, synthesised with Web Audio so no sound files ship:
 * a heel-and-toe tick for each footstep, a snap for a jump (a brick pulled off its studs) and a
 * clatter on landing (one dropped on a baseplate). Every sound is built from a few milliseconds
 * of filtered noise, never a tone, and varies a little so steps never repeat exactly. On a
 * world's own ground the steps follow it: grass brushes, sand and snow crunch, stone taps and
 * shallow water splashes.
 */
export class WalkSounds {
  private context: AudioContext | null = null;
  private output: GainNode | null = null;
  private noise: AudioBuffer | null = null;
  private foot = 0;
  private enabled = true;

  /** Starts audio; call from a key press or click, as browsers only allow sound after one. */
  wake() {
    if (!this.enabled) return;
    const context = mixer().wake();
    if (!context || this.output) return;
    this.context = context;
    this.output = context.createGain();
    this.output.gain.value = 1.4;
    this.output.connect(mixer().bus('effects')!);
    this.noise = mixer().noise();
  }

  /** Mutes or unmutes; unmuting also starts audio. */
  setEnabled(enabled: boolean) {
    this.enabled = enabled;
    this.wake();
  }

  dispose() {
    this.output?.disconnect();
    this.context = null;
    this.output = null;
    this.noise = null;
  }

  /**
   * One footstep: a hard tick as the heel lands and a softer one from the toe, with the hollow
   * knock of plastic on studs. Running steps land harder.
   */
  step(run: boolean, surface: Surface = 'plastic') {
    // Feet alternate a touch higher and lower, like left and right.
    this.foot = 1 - this.foot;
    const pitch = (this.foot ? 1.05 : 0.95) * vary(0.08);
    const volume = (run ? 0.7 : 0.5) * vary(0.15);
    if (surface !== 'plastic') return this.ground(surface, volume, pitch, run);
    this.click({ q: 1.2, frequency: 3500, volume, decay: 0.004 });
    this.click({ frequency: 2000 * pitch, q: 5, volume: volume * 0.6, decay: 0.009 });
    const toe = (run ? 0.014 : 0.022) * vary(0.2);
    this.click({
      type: 'highpass',
      frequency: 4500,
      volume: volume * 0.4,
      decay: 0.003,
      delay: toe,
    });
  }

  /** Pushing off: the snap of a brick pulled off its studs. */
  jump() {
    const pitch = vary(0.06);
    this.click({ q: 1.2, frequency: 4000, volume: 0.6, decay: 0.003 });
    this.click({ frequency: 2800 * pitch, q: 6, volume: 0.45, decay: 0.008 });
    this.click({ q: 1.2, frequency: 5000, volume: 0.35, decay: 0.003, delay: 0.016 });
  }

  /**
   * Coming down: a clatter of clicks, like a brick dropped on a baseplate, louder the faster it
   * falls (`speed` in scene units a second).
   */
  land(speed: number, surface: Surface = 'plastic') {
    const strength = Math.min(1, Math.max(0.35, (speed - 4) / 14));
    const pitch = vary(0.06);
    if (surface !== 'plastic') {
      // On the ground: one heavy footfall of it, and the thud of the figure.
      this.ground(surface, 0.6 + 0.6 * strength, pitch, true);
      this.click({ type: 'lowpass', frequency: 350, volume: 0.6 * strength, decay: 0.02 });
      return;
    }
    let delay = 0;
    for (const [index, level] of [1, 0.55, 0.35, 0.2].entries()) {
      const volume = level * strength * vary(0.15);
      this.click({ q: 1.2, frequency: 3000, volume, decay: 0.004, delay });
      this.click({
        frequency: (1700 + index * 350) * pitch,
        q: 4,
        volume: volume * 0.7,
        decay: 0.01,
        delay,
      });
      delay += (0.011 + index * 0.006) * vary(0.25);
    }
    // The dull knock of the whole figure, from muffled noise rather than a tone.
    this.click({ type: 'lowpass', frequency: 500, volume: 0.5 * strength, decay: 0.012 });
  }

  /** Taking off into the air or settling back down: a light double tick. */
  toggleFlight(flying: boolean) {
    const pitch = flying ? 1.2 : 0.85;
    this.click({ frequency: 3000 * pitch, q: 2, volume: 0.8, decay: 0.005 });
    this.click({ frequency: 3800 * pitch, q: 2, volume: 0.6, decay: 0.004, delay: 0.03 });
  }

  /**
   * A footfall on the ground itself: grass brushes, sand and snow crunch in grains, stone taps
   * dry and low, and shallow water splashes. Running lands harder and longer.
   */
  private ground(
    surface: Exclude<Surface, 'plastic'>,
    volume: number,
    pitch: number,
    run: boolean,
  ) {
    const long = run ? 0.8 : 1;
    switch (surface) {
      case 'grass':
        // A soft brush of blades and a muffled pad of the foot.
        this.click({
          type: 'highpass',
          frequency: 2800 * pitch,
          q: 0.5,
          volume: volume * 0.35,
          decay: 0.03 * long,
        });
        this.click({ type: 'lowpass', frequency: 300, volume: volume * 0.5, decay: 0.012 });
        break;
      case 'sand':
      case 'snow': {
        // Grains giving way: a quick scatter of tiny crunches, squeakier in snow.
        const grains = surface === 'snow' ? 7 : 5;
        const band = surface === 'snow' ? 1500 : 2600;
        let delay = 0;
        for (let grain = 0; grain < grains; grain++) {
          this.click({
            frequency: band * pitch * vary(0.3),
            q: surface === 'snow' ? 4 : 2,
            volume: volume * 0.55 * vary(0.4),
            decay: 0.004,
            delay,
          });
          delay += (surface === 'snow' ? 0.009 : 0.007) * vary(0.5) * long;
        }
        this.click({ type: 'lowpass', frequency: 250, volume: volume * 0.65, decay: 0.014 });
        break;
      }
      case 'stone':
        this.click({ frequency: 1300 * pitch, q: 3, volume: volume * 0.85, decay: 0.006 });
        this.click({ type: 'highpass', frequency: 3500, volume: volume * 0.4, decay: 0.002 });
        break;
      case 'water': {
        // A splash: a band of noise falling in pitch, and a bubble or two.
        this.sweep(1800 * pitch, 500, volume * 0.55, 0.12 * (run ? 1.3 : 1));
        for (const at of [0.03, 0.07 * vary(0.3)])
          this.bubble(700 * pitch * vary(0.3), volume * 0.12, at);
        break;
      }
    }
  }

  /** Noise through a band that slides down: the body of a splash. */
  private sweep(from: number, to: number, volume: number, length: number) {
    const ready = this.ready();
    if (!ready) return;
    const { context, output, noise } = ready;
    const start = context.currentTime;
    const source = context.createBufferSource();
    source.buffer = noise;
    const filter = context.createBiquadFilter();
    filter.type = 'bandpass';
    filter.Q.value = 1.2;
    filter.frequency.setValueAtTime(from, start);
    filter.frequency.exponentialRampToValueAtTime(to, start + length);
    const gain = context.createGain();
    gain.gain.setValueAtTime(0.0001, start);
    gain.gain.exponentialRampToValueAtTime(Math.max(0.0002, volume), start + 0.01);
    gain.gain.exponentialRampToValueAtTime(0.0001, start + length);
    source.connect(filter).connect(gain).connect(output);
    source.start(start, Math.random() * 0.5, length + 0.02);
  }

  /** A bubble: a short sine chirping upward. */
  private bubble(frequency: number, volume: number, delay: number) {
    const ready = this.ready();
    if (!ready) return;
    const { context, output } = ready;
    const start = context.currentTime + delay;
    const tone = context.createOscillator();
    tone.type = 'sine';
    tone.frequency.setValueAtTime(frequency, start);
    tone.frequency.exponentialRampToValueAtTime(frequency * 1.8, start + 0.04);
    const gain = context.createGain();
    gain.gain.setValueAtTime(0.0001, start);
    gain.gain.exponentialRampToValueAtTime(Math.max(0.0002, volume), start + 0.005);
    gain.gain.exponentialRampToValueAtTime(0.0001, start + 0.05);
    tone.connect(gain).connect(output);
    tone.start(start);
    tone.stop(start + 0.06);
  }

  private ready() {
    if (!this.enabled || !this.context || !this.output || !this.noise) return null;
    if (this.context.state !== 'running') return null;
    return { context: this.context, output: this.output, noise: this.noise };
  }

  /** A few milliseconds of filtered noise: no pitched tone, so it clicks rather than beeps. */
  private click(sound: {
    type?: BiquadFilterType;
    frequency: number;
    q?: number;
    volume: number;
    decay: number;
    delay?: number;
  }) {
    const ready = this.ready();
    if (!ready) return;
    const { context, output, noise } = ready;
    const start = context.currentTime + (sound.delay ?? 0);
    const source = context.createBufferSource();
    source.buffer = noise;
    const filter = context.createBiquadFilter();
    filter.type = sound.type ?? 'bandpass';
    filter.frequency.value = sound.frequency;
    filter.Q.value = sound.q ?? 0.7;
    const gain = context.createGain();
    gain.gain.setValueAtTime(Math.max(0.0002, sound.volume), start);
    gain.gain.exponentialRampToValueAtTime(0.0001, start + sound.decay * 4);
    source.connect(filter).connect(gain).connect(output);
    // Starts at a random point in the noise so clicks differ.
    source.start(start, Math.random() * 0.2, sound.decay * 5);
  }
}

/** A factor around 1, up to `amount` either way. */
function vary(amount: number) {
  return 1 + (Math.random() * 2 - 1) * amount;
}
