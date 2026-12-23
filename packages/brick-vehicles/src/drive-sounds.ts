import { mixer } from '@brick-workshop/audio/mixer';
import {
  Cadence,
  GEARS,
  PUFF_EVERY,
  RAIL_JOINT,
  TICK_EVERY,
  gearRevs,
  tyreSlip,
} from './drive-sound-model';
import { isBoat } from './vehicle';
import type { VehicleKind } from './vehicle';

/** What the driven vehicle is doing this frame, for its sounds. */
export interface DriveSoundState {
  /** How hard the engine works, 0 to 1: speed for wheels, a rotor's spin, an airplane's power. */
  revs: number;
  /** How far the pedal is down, 0 to 1. */
  throttle: number;
  /** Signed speed along the heading, and the top speed, in studs a second. */
  speed: number;
  maxSpeed: number;
  /** Steering, -1 to 1. */
  steer: number;
  /** The handbrake. */
  brake: boolean;
  grounded: boolean;
  /** How far out of line it goes, in radians. */
  slide?: number;
  /** Seconds since the last frame. */
  delta: number;
}

interface Engine {
  kind: VehicleKind;
  gain: GainNode;
  filter: BiquadFilterNode;
  low: OscillatorNode;
  high: OscillatorNode;
  chop: GainNode | null;
  beat: OscillatorNode | null;
  whine: { tone: OscillatorNode; gain: GainNode } | null;
  /** Rushing air (airplane) or tyre squeal, from looping noise. */
  wind: { band: BiquadFilterNode; gain: GainNode } | null;
  squeal: { band: BiquadFilterNode; gain: GainNode } | null;
  sources: AudioScheduledSourceNode[];
  /** On the audio clock: the starter turns till then and the engine catches. */
  running: number;
}

/**
 * Sounds for the vehicle being driven, synthesised with Web Audio so no sound files ship.
 *
 * - Engines buzz from two oscillators whose pitch follows the revs: a deep hum for the car, a high
 *   rasp for the motorcycle and race car, a drone for the airplane. The car, motorcycle and race
 *   car change gear, dropping revs at each change; each engine cranks over before it catches.
 * - Tyres squeal when cornering hard or sliding on the handbrake; an airplane rushes with wind.
 * - The tractor's engine is slow enough to count: it knocks, faster as it pulls.
 * - The helicopter's rotor chops and its turbine whines, both spinning up and winding down.
 * - The steam train puffs in time with its wheels, its bogies clack over the rail joints, it
 *   hisses as it sets off, and its horn is a whistle.
 * - The bike is pedalled: no engine, a ticking hub as it freewheels, and a bell for a horn.
 */
export class DriveSounds {
  private context: AudioContext | null = null;
  private output: GainNode | null = null;
  private engine: Engine | null = null;
  private kind: VehicleKind | null = null;
  private enabled = true;
  private puffs = new Cadence(PUFF_EVERY);
  private joints = new Cadence(RAIL_JOINT);
  private ticks = new Cadence(TICK_EVERY);

  /** Starts audio; call from a key press or click, as browsers only allow sound after one. */
  wake() {
    if (!this.enabled) return;
    const context = mixer().wake();
    if (!context || this.output) return;
    this.context = context;
    this.output = context.createGain();
    this.output.gain.value = 0.5;
    this.output.connect(mixer().bus('effects')!);
  }

  setEnabled(enabled: boolean) {
    this.enabled = enabled;
    if (!enabled) this.stop();
    else this.wake();
  }

  dispose() {
    this.stop();
    // Let the engine wind down before cutting it off.
    const output = this.output;
    if (output) setTimeout(() => output.disconnect(), 3500);
    this.context = null;
    this.output = null;
  }

  /** Starts the engine of a vehicle of this kind, replacing any other. */
  start(kind: VehicleKind) {
    this.stop();
    this.kind = kind;
    const context = this.context;
    const output = this.output;
    if (!this.enabled || !context || !output || kind === 'bike') return;
    const now = context.currentTime;
    const noise = mixer().noise()!;
    const fast = kind === 'racecar' || kind === 'supercar';
    /** Looping noise, started at once from a random point (pushed to `sources` to stop). */
    const looped = () => {
      const source = context.createBufferSource();
      source.buffer = noise;
      source.loop = true;
      source.start(now, Math.random());
      return source;
    };
    const gain = context.createGain();
    gain.gain.value = 0;
    const filter = context.createBiquadFilter();
    filter.type = 'lowpass';
    filter.frequency.value = 600;
    filter.Q.value = 2;
    const low = context.createOscillator();
    low.type = 'sawtooth';
    const high = context.createOscillator();
    high.type = 'square';
    low.connect(filter);
    const highGain = context.createGain();
    highGain.gain.value = 0.35;
    high.connect(highGain).connect(filter);
    filter.connect(gain).connect(output);
    const oscillators: OscillatorNode[] = [low, high];
    const sources: AudioScheduledSourceNode[] = [low, high];
    let chop: GainNode | null = null;
    let beat: OscillatorNode | null = null;
    let whine: Engine['whine'] = null;
    let wind: Engine['wind'] = null;
    let squeal: Engine['squeal'] = null;
    if (kind === 'helicopter' || kind === 'tractor') {
      // The rotor's chop, and a tractor's knock: noise through a low band, pulsed by a slow oscillator.
      const band = context.createBiquadFilter();
      band.type = 'bandpass';
      band.frequency.value = kind === 'tractor' ? 110 : 180;
      band.Q.value = 0.9;
      chop = context.createGain();
      chop.gain.value = 0;
      beat = context.createOscillator();
      beat.frequency.value = 0;
      const depth = context.createGain();
      depth.gain.value = 0.5;
      beat.connect(depth).connect(chop.gain);
      const rotor = looped();
      rotor.connect(band).connect(chop).connect(gain);
      sources.push(rotor, beat);
      oscillators.push(beat);
      highGain.gain.value = 0.1;
    }
    if (kind === 'helicopter') {
      // The turbine's whine, rising as the rotor spins up.
      const tone = context.createOscillator();
      tone.type = 'sine';
      tone.frequency.value = 900;
      const level = context.createGain();
      level.gain.value = 0;
      tone.connect(level).connect(output);
      sources.push(tone);
      oscillators.push(tone);
      whine = { tone, gain: level };
    }
    const boat = isBoat(kind);
    if (kind === 'airplane' || kind === 'airliner' || fast || boat) {
      // The air going by, or the water along a hull.
      const band = context.createBiquadFilter();
      band.type = 'bandpass';
      band.frequency.value = 800;
      band.Q.value = 0.5;
      const level = context.createGain();
      level.gain.value = 0;
      const air = looped();
      air.connect(band).connect(level).connect(output);
      sources.push(air);
      wind = { band, gain: level };
    }
    if (kind === 'car' || fast || kind === 'motorcycle') {
      // A tyre's squeal: a narrow band of noise with a wavering tone in it.
      const band = context.createBiquadFilter();
      band.type = 'bandpass';
      band.frequency.value = kind === 'motorcycle' ? 1900 : 1500;
      band.Q.value = 9;
      const level = context.createGain();
      level.gain.value = 0;
      const rubber = looped();
      rubber.connect(band).connect(level).connect(output);
      sources.push(rubber);
      squeal = { band, gain: level };
    }
    for (const oscillator of oscillators) oscillator.start(now);
    // Engines with a starter crank it over before they catch; the train sets off with a hiss.
    let running = now;
    if (kind === 'train' || kind === 'metro') this.hiss(0.9, 0.25);
    else if (kind !== 'helicopter') running = now + this.crank(kind);
    this.engine = {
      kind,
      gain,
      filter,
      low,
      high,
      chop,
      beat,
      whine,
      wind,
      squeal,
      sources,
      running,
    };
    this.update({
      revs: 0,
      throttle: 0,
      speed: 0,
      maxSpeed: 1,
      steer: 0,
      brake: false,
      grounded: true,
      delta: 0,
    });
  }

  /** Stops the engine: it fades out, and a helicopter's rotor winds down. */
  stop() {
    const engine = this.engine;
    const context = this.context;
    this.engine = null;
    this.kind = null;
    if (!engine || !context) return;
    const now = context.currentTime;
    const windDown = engine.kind === 'helicopter' ? 3 : 0.8;
    const fade = (param: AudioParam, time: number) => {
      param.cancelScheduledValues(now);
      param.setTargetAtTime(0, now, time);
    };
    fade(engine.gain.gain, engine.kind === 'helicopter' ? 0.9 : 0.15);
    if (engine.squeal) fade(engine.squeal.gain.gain, 0.05);
    if (engine.wind) fade(engine.wind.gain.gain, 0.3);
    if (engine.whine) {
      fade(engine.whine.gain.gain, 0.8);
      engine.whine.tone.frequency.setTargetAtTime(500, now, 1);
    }
    if (engine.beat) engine.beat.frequency.setTargetAtTime(0, now, 1);
    engine.low.frequency.setTargetAtTime(engine.low.frequency.value * 0.5, now, 1);
    for (const source of engine.sources) source.stop(now + windDown);
  }

  /** Follows the vehicle each frame. */
  update(state: DriveSoundState) {
    const kind = this.kind;
    const context = this.context;
    if (!kind || !context) return;
    const distance = Math.abs(state.speed) * state.delta;
    if (kind === 'bike') {
      // Freewheeling: the hub ticks when the pedals rest.
      const ticks = this.ticks.advance(distance);
      if (ticks && state.throttle < 0.1 && state.grounded && Math.abs(state.speed) > 1)
        this.tick(Math.min(1, Math.abs(state.speed) / state.maxSpeed));
      return;
    }
    const engine = this.engine;
    if (!engine) return;
    const now = context.currentTime;
    const at = (param: AudioParam, value: number, time = 0.08) =>
      param.setTargetAtTime(value, Math.max(now, engine.running), time);
    const speed = state.maxSpeed > 0 ? Math.abs(state.speed) / state.maxSpeed : 0;
    const gears = GEARS[kind];
    const r = Math.max(0, Math.min(1, gears ? gearRevs(speed, gears) : state.revs));
    const tone = TONES[kind];
    const pitch = tone.idle + (tone.top - tone.idle) * r;
    at(engine.low.frequency, pitch);
    at(engine.high.frequency, pitch * 2.01);
    at(engine.filter.frequency, tone.bright * (0.6 + 0.4 * r + 0.5 * state.throttle));
    const volume =
      kind === 'helicopter'
        ? 0.12 * state.revs
        : tone.volume * (0.55 + 0.25 * r + 0.2 * state.throttle);
    at(engine.gain.gain, volume, 0.12);
    if (engine.chop && engine.beat) {
      // A rotor starts from nothing; a tractor knocks while it stands still, too.
      const tractor = kind === 'tractor';
      at(engine.chop.gain, tractor ? 0.6 : 0.5 * state.revs);
      at(engine.beat.frequency, tractor ? 6 + 8 * r : 13 * state.revs);
    }
    if (engine.whine) {
      at(engine.whine.tone.frequency, 900 + 1500 * state.revs, 0.3);
      at(engine.whine.gain.gain, 0.025 * state.revs, 0.3);
    }
    if (engine.wind) {
      const rush = isBoat(kind)
        ? speed * 0.3
        : kind === 'airplane' || kind === 'airliner'
          ? speed * speed * 0.35
          : speed ** 3 * 0.12;
      at(engine.wind.gain.gain, rush, 0.2);
      at(engine.wind.band.frequency, 500 + 1200 * speed, 0.2);
    }
    if (engine.squeal) {
      const slip = tyreSlip(state);
      at(engine.squeal.gain.gain, slip * 0.55, slip ? 0.04 : 0.08);
      // The squeal wavers a little, as rubber skips.
      at(
        engine.squeal.band.frequency,
        (kind === 'motorcycle' ? 1900 : 1500) * (0.95 + Math.random() * 0.1),
        0.02,
      );
    }
    if (kind === 'metro' && this.joints.advance(distance) && Math.abs(state.speed) > 0.5)
      this.clack(speed);
    if (kind === 'train') {
      if (this.puffs.advance(distance) && Math.abs(state.speed) > 0.2)
        this.puff(Math.min(1, speed + 0.3 * state.throttle));
      if (this.joints.advance(distance) && Math.abs(state.speed) > 0.5) this.clack(speed);
    }
  }

  /** The horn: a toot for engines, a whistle for the train, a bell for the bike. */
  honk() {
    const context = this.running();
    if (!context) return;
    if (this.kind === 'train') return this.whistle(context);
    if (this.kind === 'bike') return this.bell(context);
    const now = context.currentTime;
    const gain = context.createGain();
    gain.gain.setValueAtTime(0.0001, now);
    gain.gain.exponentialRampToValueAtTime(0.3, now + 0.02);
    gain.gain.setValueAtTime(0.3, now + 0.28);
    gain.gain.exponentialRampToValueAtTime(0.0001, now + 0.36);
    const filter = context.createBiquadFilter();
    filter.type = 'lowpass';
    filter.frequency.value = 1800;
    filter.connect(gain).connect(this.output!);
    // Two notes a third apart, like a car's horn.
    for (const frequency of [392, 494]) {
      const note = context.createOscillator();
      note.type = 'square';
      note.frequency.value = frequency;
      note.connect(filter);
      note.start(now);
      note.stop(now + 0.4);
    }
  }

  /** A bump against a wall: a dull knock. */
  bump(strength: number) {
    const context = this.running();
    if (!context) return;
    const now = context.currentTime;
    const gain = context.createGain();
    gain.gain.setValueAtTime(Math.min(0.6, 0.15 + strength * 0.03), now);
    gain.gain.exponentialRampToValueAtTime(0.0001, now + 0.25);
    const knock = context.createOscillator();
    knock.type = 'sine';
    knock.frequency.setValueAtTime(140, now);
    knock.frequency.exponentialRampToValueAtTime(50, now + 0.2);
    knock.connect(gain).connect(this.output!);
    knock.start(now);
    knock.stop(now + 0.3);
  }

  private running() {
    const context = this.context;
    if (!this.enabled || !this.output || !context || context.state !== 'running') return null;
    return context;
  }

  /** A burst of filtered noise into the output. */
  private burst({
    at = 0,
    type = 'bandpass',
    frequency,
    to,
    q = 1,
    level,
    attack = 0.005,
    length,
  }: {
    at?: number;
    type?: BiquadFilterType;
    frequency: number;
    /** A frequency the band slides to over the burst. */
    to?: number;
    q?: number;
    level: number;
    attack?: number;
    length: number;
  }) {
    const context = this.running();
    const noise = mixer().noise();
    if (!context || !noise) return;
    const start = context.currentTime + at;
    const source = context.createBufferSource();
    source.buffer = noise;
    const filter = context.createBiquadFilter();
    filter.type = type;
    filter.Q.value = q;
    filter.frequency.setValueAtTime(frequency, start);
    if (to) filter.frequency.exponentialRampToValueAtTime(to, start + length);
    const gain = context.createGain();
    gain.gain.setValueAtTime(0.0001, start);
    gain.gain.exponentialRampToValueAtTime(Math.max(0.0002, level), start + attack);
    gain.gain.exponentialRampToValueAtTime(0.0001, start + length);
    source.connect(filter).connect(gain).connect(this.output!);
    source.start(start, Math.random() * 0.5, length + 0.05);
  }

  /** The starter turning the engine over, a few chugs; returns how long it turns, in seconds. */
  private crank(kind: VehicleKind) {
    const chugs = kind === 'motorcycle' ? 3 : 4;
    const every = kind === 'racecar' || kind === 'supercar' ? 0.09 : 0.12;
    for (let index = 0; index < chugs; index++)
      this.burst({
        at: index * every,
        type: 'lowpass',
        frequency: kind === 'motorcycle' ? 900 : 500,
        q: 2,
        level: 0.5 * (0.7 + 0.3 * (index / chugs)),
        attack: 0.01,
        length: every * 0.8,
      });
    return chugs * every;
  }

  /** Steam let out: a breathy hiss. */
  private hiss(length: number, level: number) {
    this.burst({ type: 'highpass', frequency: 2500, q: 0.7, level, attack: 0.05, length });
  }

  /** One puff of the steam engine: a soft chuff, louder working hard. */
  private puff(effort: number) {
    this.burst({
      type: 'bandpass',
      frequency: 900,
      to: 500,
      q: 0.8,
      level: 0.25 + 0.35 * effort,
      attack: 0.01,
      length: 0.16,
    });
  }

  /** The wheels over a rail joint: two quick clacks, a bogie's two axles. */
  private clack(speed: number) {
    const gap = Math.max(0.05, 0.16 - speed * 0.1);
    for (const at of [0, gap])
      this.burst({ at, frequency: 1800, q: 3, level: 0.3, attack: 0.002, length: 0.035 });
  }

  /** A freewheeling hub's tick. */
  private tick(speed: number) {
    this.burst({ frequency: 5000, q: 4, level: 0.08 + 0.06 * speed, attack: 0.001, length: 0.012 });
  }

  /** The train's whistle: two notes a third apart, breathy, swelling and falling away. */
  private whistle(context: AudioContext) {
    const now = context.currentTime;
    const gain = context.createGain();
    gain.gain.setValueAtTime(0.0001, now);
    gain.gain.exponentialRampToValueAtTime(0.16, now + 0.08);
    gain.gain.setValueAtTime(0.16, now + 0.75);
    gain.gain.exponentialRampToValueAtTime(0.0001, now + 1);
    gain.connect(this.output!);
    for (const frequency of [523, 659]) {
      const note = context.createOscillator();
      note.type = 'triangle';
      note.frequency.setValueAtTime(frequency * 0.97, now);
      note.frequency.linearRampToValueAtTime(frequency, now + 0.12);
      note.connect(gain);
      note.start(now);
      note.stop(now + 1.05);
    }
    this.burst({ frequency: 2400, q: 2, level: 0.12, attack: 0.08, length: 1 });
  }

  /** The bike's bell: a bright ding with an inharmonic ring, twice. */
  private bell(context: AudioContext) {
    for (const delay of [0, 0.16]) {
      const at = context.currentTime + delay;
      for (const [ratio, level] of [
        [1, 0.16],
        [2.76, 0.07],
        [5.4, 0.03],
      ]) {
        const note = context.createOscillator();
        note.type = 'sine';
        note.frequency.value = 2100 * ratio;
        const gain = context.createGain();
        gain.gain.setValueAtTime(0.0001, at);
        gain.gain.exponentialRampToValueAtTime(level, at + 0.003);
        gain.gain.exponentialRampToValueAtTime(0.0001, at + 0.6 / ratio ** 0.5);
        note.connect(gain).connect(this.output!);
        note.start(at);
        note.stop(at + 0.7);
      }
    }
  }
}

/** Each engine's pitch at idle and flat out, how bright it sounds and how loud. */
const TONES: Record<VehicleKind, { idle: number; top: number; bright: number; volume: number }> = {
  bike: { idle: 0, top: 0, bright: 0, volume: 0 },
  car: { idle: 48, top: 120, bright: 700, volume: 0.22 },
  motorcycle: { idle: 70, top: 230, bright: 1400, volume: 0.2 },
  racecar: { idle: 90, top: 320, bright: 1800, volume: 0.2 },
  supercar: { idle: 74, top: 350, bright: 2100, volume: 0.21 },
  ambulance: { idle: 40, top: 105, bright: 600, volume: 0.23 },
  helicopter: { idle: 30, top: 55, bright: 400, volume: 0.15 },
  tractor: { idle: 30, top: 62, bright: 420, volume: 0.24 },
  airplane: { idle: 60, top: 130, bright: 900, volume: 0.2 },
  airliner: { idle: 42, top: 95, bright: 1500, volume: 0.24 },
  // The steam engine's low rumble under its puffs.
  train: { idle: 36, top: 70, bright: 300, volume: 0.1 },
  // An electric hum that climbs with speed.
  metro: { idle: 70, top: 260, bright: 700, volume: 0.09 },
  // An outboard's burble, and a jet ski's angry whine.
  speedboat: { idle: 38, top: 150, bright: 800, volume: 0.22 },
  jetski: { idle: 66, top: 250, bright: 1300, volume: 0.17 },
};
