import { mixer } from '@brick-workshop/audio/mixer';

/**
 * The sound of the weather, made with Web Audio: a hiss of rain, muffled under a roof, and
 * thunder. Nothing runs while it is dry.
 */
export class RainSound {
  private rain: { source: AudioBufferSourceNode; low: BiquadFilterNode; gain: GainNode } | null =
    null;
  private heard = '';

  /** How hard it rains and how far the player is under cover, both 0 to 1. */
  set(amount: number, covered: number) {
    if (amount <= 0.01) return this.stop();
    const audio = mixer().running;
    if (!audio) return;
    if (!this.rain) {
      const source = audio.createBufferSource();
      source.buffer = mixer().noise();
      source.loop = true;
      const high = audio.createBiquadFilter();
      high.type = 'highpass';
      high.frequency.value = 450;
      const low = audio.createBiquadFilter();
      low.type = 'lowpass';
      const gain = audio.createGain();
      gain.gain.value = 0;
      source.connect(high).connect(low).connect(gain).connect(mixer().bus('world')!);
      source.start();
      this.rain = { source, low, gain };
      this.heard = '';
    }
    // Only when it has changed: every ramp set is kept by the browser for a while.
    const heard = `${amount.toFixed(2)} ${covered.toFixed(2)}`;
    if (heard === this.heard) return;
    this.heard = heard;
    const now = audio.currentTime;
    this.rain.gain.gain.setTargetAtTime(0.16 * amount * (1 - 0.6 * covered), now, 0.15);
    this.rain.low.frequency.setTargetAtTime(
      (2500 + 3500 * amount) * (1 - 0.8 * covered),
      now,
      0.15,
    );
  }

  /** A roll of thunder, `after` seconds from now. */
  thunder(after: number, covered: number) {
    const audio = mixer().running;
    const bus = mixer().bus('world');
    const noise = mixer().noise();
    if (!audio || !bus || !noise) return;
    const at = audio.currentTime + after;
    const length = 2.5 + Math.random() * 1.5;
    const source = audio.createBufferSource();
    source.buffer = noise;
    source.loop = true;
    // Slowed down, the noise is all rumble.
    source.playbackRate.value = 0.4 + Math.random() * 0.2;
    const low = audio.createBiquadFilter();
    low.type = 'lowpass';
    low.frequency.setValueAtTime(900, at);
    low.frequency.exponentialRampToValueAtTime(90, at + length);
    const gain = audio.createGain();
    const loud = 0.9 * (1 - 0.5 * covered);
    gain.gain.setValueAtTime(0.0001, at);
    gain.gain.exponentialRampToValueAtTime(loud, at + 0.06);
    gain.gain.exponentialRampToValueAtTime(loud * 0.2, at + 0.4);
    gain.gain.exponentialRampToValueAtTime(loud * 0.6, at + 0.7);
    gain.gain.exponentialRampToValueAtTime(0.0001, at + length);
    source.connect(low).connect(gain).connect(bus);
    source.onended = () => gain.disconnect();
    source.start(at, Math.random());
    source.stop(at + length);
  }

  stop() {
    const rain = this.rain;
    if (!rain) return;
    this.rain = null;
    const now = rain.source.context.currentTime;
    rain.gain.gain.setTargetAtTime(0, now, 0.2);
    rain.source.onended = () => rain.gain.disconnect();
    rain.source.stop(now + 1);
  }
}
