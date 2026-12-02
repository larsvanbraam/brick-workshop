/**
 * The page's one audio context, and the channels every sound goes through: the music, the
 * people's voices, the player's own effects (footsteps, engines, chimes) and the world's sounds,
 * which come from somewhere in the scene and are heard from where the listener stands.
 *
 * Browsers start audio only after the page is clicked or a key pressed: the mixer listens for the
 * first one and starts then, so callers never need to. It pauses while the tab is hidden.
 */

export type Bus = 'music' | 'voices' | 'effects' | 'world';
export const BUSES: readonly Bus[] = ['music', 'voices', 'effects', 'world'];

export interface Point {
  x: number;
  y: number;
  z: number;
}

/**
 * How world sounds fade with distance, in scene units (studs): full within `near`, and
 * silent from `far`, where the mixer doesn't bother playing them.
 */
export const HEARING = { near: 4, far: 48 } as const;

/**
 * The ease to silence over the last third before `far`, on top of the panner's own inverse
 * fall-off (which never reaches silence), so a sound walked away from fades out instead of
 * cutting off.
 */
export function edgeFade(distance: number) {
  const left = 1 - (distance - HEARING.near) / (HEARING.far - HEARING.near);
  return Math.max(0, Math.min(1, left * 3));
}

/** How loud a world sound is at `distance`, 0 to 1: the panner's fall-off with the edge fade. */
export function loudnessAt(distance: number) {
  return (HEARING.near / Math.max(HEARING.near, distance)) * edgeFade(distance);
}

type Context = AudioContext;

export class Mixer {
  private audio: Context | null = null;
  private buses = new Map<Bus, GainNode>();
  private levels = new Map<Bus, number>(BUSES.map((bus) => [bus, 1]));
  private noiseBuffer: AudioBuffer | null = null;
  private listenerAt: Point = { x: 0, y: 0, z: 0 };
  private listening = false;

  private static instance: Mixer | null = null;
  /** The page's mixer. */
  static shared() {
    return (Mixer.instance ??= new Mixer());
  }

  /** The audio context, made on first use; null where the browser has no audio. */
  get context(): Context | null {
    if (this.audio) return this.audio;
    if (typeof window === 'undefined') return null;
    const Constructor =
      window.AudioContext ??
      (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
    if (!Constructor) return null;
    try {
      this.audio = new Constructor();
    } catch {
      return null;
    }
    const audio = this.audio;
    // A gentle limiter on the sum, so many sounds at once never clip.
    const limiter = audio.createDynamicsCompressor();
    limiter.threshold.value = -6;
    limiter.knee.value = 6;
    limiter.ratio.value = 8;
    limiter.attack.value = 0.003;
    limiter.release.value = 0.2;
    limiter.connect(audio.destination);
    for (const bus of BUSES) {
      const gain = audio.createGain();
      gain.gain.value = this.levels.get(bus)!;
      gain.connect(limiter);
      this.buses.set(bus, gain);
    }
    // The world's sounds are heard from the listener, facing down the scene's -z to begin with.
    this.placeListener(audio, this.listenerAt, { x: 0, z: -1 });
    document.addEventListener('visibilitychange', this.visibility);
    this.listen();
    return audio;
  }

  /** The context if it is running: sounds that would be lost while it is paused can skip. */
  get running(): Context | null {
    const audio = this.audio;
    return audio && audio.state === 'running' ? audio : null;
  }

  /** Starts audio now; from a click or key handler this works at once. */
  wake() {
    const audio = this.context;
    if (audio && audio.state === 'suspended' && document.visibilityState !== 'hidden')
      audio.resume().catch(() => {});
    return audio;
  }

  /** The channel's input, to connect a sound's output to. */
  bus(bus: Bus): GainNode | null {
    if (!this.context) return null;
    return this.buses.get(bus)!;
  }

  /** A channel's loudness, 0 to 1, faded to over `fade` seconds. */
  setLevel(bus: Bus, level: number, fade = 0.3) {
    const value = Math.max(0, Math.min(1, level));
    this.levels.set(bus, value);
    const audio = this.audio;
    const gain = this.buses.get(bus);
    if (!audio || !gain) return;
    const now = audio.currentTime;
    gain.gain.cancelScheduledValues(now);
    gain.gain.setValueAtTime(gain.gain.value, now);
    gain.gain.linearRampToValueAtTime(value, now + fade);
  }

  level(bus: Bus) {
    return this.levels.get(bus)!;
  }

  /** A second of white noise, shared by every sound made from noise. */
  noise(): AudioBuffer | null {
    const audio = this.context;
    if (!audio) return null;
    if (this.noiseBuffer) return this.noiseBuffer;
    const buffer = audio.createBuffer(1, audio.sampleRate, audio.sampleRate);
    const data = buffer.getChannelData(0);
    for (let index = 0; index < data.length; index++) data[index] = Math.random() * 2 - 1;
    return (this.noiseBuffer = buffer);
  }

  /** Moves the listener: where the camera is, and the way it looks across the ground. */
  setListener(at: Point, facing: { x: number; z: number }) {
    this.listenerAt = { ...at };
    const audio = this.audio;
    if (audio) this.placeListener(audio, at, facing);
  }

  /** How far a point is from the listener. */
  distanceTo(at: Point) {
    const { x, y, z } = this.listenerAt;
    return Math.hypot(at.x - x, at.y - y, at.z - z);
  }

  /** Whether a sound there would be heard at all. */
  canHear(at: Point) {
    return this.distanceTo(at) < HEARING.far && this.level('world') > 0;
  }

  /**
   * An input for a sound at a point in the scene, heard from the listener: louder near, to the
   * left or right as it lies. `move` follows a sound that moves, or one played while the listener
   * walks; `release` disconnects it once the sound has ended.
   */
  place(at: Point): { input: AudioNode; move(at: Point): void; release(): void } | null {
    const audio = this.context;
    const bus = this.bus('world');
    if (!audio || !bus) return null;
    const panner = audio.createPanner();
    panner.panningModel = 'equalpower';
    panner.distanceModel = 'inverse';
    panner.refDistance = HEARING.near;
    panner.maxDistance = HEARING.far;
    panner.rolloffFactor = 1;
    const fade = audio.createGain();
    const move = (point: Point) => {
      const now = audio.currentTime;
      panner.positionX.setTargetAtTime(point.x, now, 0.05);
      panner.positionY.setTargetAtTime(point.y, now, 0.05);
      panner.positionZ.setTargetAtTime(point.z, now, 0.05);
      fade.gain.setTargetAtTime(edgeFade(this.distanceTo(point)), now, 0.1);
    };
    panner.positionX.value = at.x;
    panner.positionY.value = at.y;
    panner.positionZ.value = at.z;
    fade.gain.value = edgeFade(this.distanceTo(at));
    fade.connect(panner).connect(bus);
    return {
      input: fade,
      move,
      release: () => {
        fade.disconnect();
        panner.disconnect();
      },
    };
  }

  private placeListener(audio: Context, at: Point, facing: { x: number; z: number }) {
    const listener = audio.listener;
    const length = Math.hypot(facing.x, facing.z) || 1;
    const forward = { x: facing.x / length, z: facing.z / length };
    if (listener.positionX) {
      const now = audio.currentTime;
      listener.positionX.setTargetAtTime(at.x, now, 0.03);
      listener.positionY.setTargetAtTime(at.y, now, 0.03);
      listener.positionZ.setTargetAtTime(at.z, now, 0.03);
      listener.forwardX.setTargetAtTime(forward.x, now, 0.03);
      listener.forwardY.setTargetAtTime(0, now, 0.03);
      listener.forwardZ.setTargetAtTime(forward.z, now, 0.03);
      listener.upX.value = 0;
      listener.upY.value = 1;
      listener.upZ.value = 0;
    } else {
      // Firefox before the AudioParam listener.
      listener.setPosition(at.x, at.y, at.z);
      listener.setOrientation(forward.x, 0, forward.z, 0, 1, 0);
    }
  }

  /** Runs only while the tab shows. */
  private readonly visibility = () => {
    const audio = this.audio;
    if (!audio) return;
    if (document.visibilityState === 'hidden') audio.suspend().catch(() => {});
    else if (audio.state === 'suspended') {
      audio.resume().catch(() => {});
      this.listen();
    }
  };

  /** Waits for the click or key press that lets audio start. */
  private listen() {
    if (this.listening || this.audio?.state === 'running') return;
    this.listening = true;
    const unlock = () => {
      const audio = this.audio;
      if (!audio || document.visibilityState === 'hidden') return;
      audio.resume().then(
        () => {
          this.listening = false;
          window.removeEventListener('pointerdown', unlock, true);
          window.removeEventListener('keydown', unlock, true);
          window.removeEventListener('touchend', unlock, true);
        },
        () => {
          // Refused: wait for the next one.
        },
      );
    };
    window.addEventListener('pointerdown', unlock, true);
    window.addEventListener('keydown', unlock, true);
    window.addEventListener('touchend', unlock, true);
  }
}

/** The page's mixer. */
export const mixer = () => Mixer.shared();
