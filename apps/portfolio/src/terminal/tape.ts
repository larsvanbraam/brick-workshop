/**
 * The mixtape: three short chiptune loops, synthesised with Web Audio (a square-wave lead, a
 * triangle bass and a noise hi-hat), so there are no sound files to load.
 *
 * Patterns are eighth notes, a bar to a group: a note name, `-` holds the note before, `.` rests.
 */
export interface Track {
  title: string;
  bpm: number;
  lead: string;
  bass: string;
  /** A hi-hat on every off-beat. */
  hats: boolean;
}

export const TRACKS: readonly Track[] = [
  {
    title: 'Null Pointer Dreams',
    bpm: 112,
    lead: 'A4 C5 E5 - D5 C5 B4 C5 | A4 - F4 A4 C5 - A4 . | G4 C5 E5 - G5 - E5 D5 | D5 - B4 G4 B4 D5 G5 -',
    bass: 'A2 . A3 . A2 . A3 . | F2 . F3 . F2 . F3 . | C3 . C4 . C3 . C4 . | G2 . G3 . G2 . G3 .',
    hats: false,
  },
  {
    title: 'Race Condition',
    bpm: 150,
    lead: 'E5 B4 G4 B4 E5 G5 B5 G5 | E5 C5 G4 C5 E5 G5 C6 G5 | F#5 D5 A4 D5 F#5 A5 D6 A5 | D#5 B4 F#4 B4 D#5 F#5 B5 A5',
    bass: 'E2 E2 E3 E2 E2 E3 E2 E3 | C2 C2 C3 C2 C2 C3 C2 C3 | D2 D2 D3 D2 D2 D3 D2 D3 | B1 B1 B2 B1 B1 B2 B1 B2',
    hats: true,
  },
  {
    title: 'Undefined',
    bpm: 128,
    lead: 'C5 . E5 G5 . E5 C5 . | A4 . C5 E5 . C5 A4 . | F4 A4 C5 F5 E5 D5 C5 A4 | B4 . D5 G5 - - . .',
    bass: 'C3 . G2 . C3 . G2 . | A2 . E2 . A2 . E2 . | F2 . C3 . F2 . C3 . | G2 . D3 . G2 . B2 .',
    hats: true,
  },
];

type Step = number | '-' | null;

const NAMES: Record<string, number> = { C: 0, D: 2, E: 4, F: 5, G: 7, A: 9, B: 11 };

/** A pattern as steps: a MIDI note, `-` to hold or null to rest. */
export function parsePattern(pattern: string): Step[] {
  return pattern
    .split(/\s+/)
    .filter((token) => token && token !== '|')
    .map((token) => {
      if (token === '.') return null;
      if (token === '-') return '-';
      const match = /^([A-G])(#?)(\d)$/.exec(token);
      if (!match) throw new Error(`Not a note: ${token}`);
      return 12 * (Number(match[3]) + 1) + NAMES[match[1]] + (match[2] ? 1 : 0);
    });
}

const frequency = (note: number) => 440 * 2 ** ((note - 69) / 12);

/** How far ahead notes are queued on the audio clock, in seconds. */
const AHEAD = 0.25;

/** Plays one track on a loop until stopped. */
export class TapeDeck {
  private context: AudioContext | null = null;
  private output: GainNode | null = null;
  /** Listens to what plays, for the poster's equaliser. */
  private analyser: AnalyserNode | null = null;
  private spectrum: Uint8Array<ArrayBuffer> | null = null;
  private noise: AudioBuffer | null = null;
  private timer: ReturnType<typeof setInterval> | null = null;
  private track: { lead: Step[]; bass: Step[]; step: number; hats: boolean } | null = null;
  /** The next step to queue, and when on the audio clock it starts. */
  private next = { index: 0, at: 0 };
  /** The track playing, from 0, or null. */
  playing: number | null = null;

  /** Starts a track; call it from a click or key press, or the browser keeps it silent. */
  play(index: number) {
    const context = (this.context ??= new AudioContext());
    void context.resume();
    if (!this.output) {
      this.output = context.createGain();
      this.output.gain.value = 0.5;
      this.output.connect(context.destination);
      this.analyser = context.createAnalyser();
      this.analyser.fftSize = 512;
      this.analyser.smoothingTimeConstant = 0.6;
      this.spectrum = new Uint8Array(this.analyser.frequencyBinCount);
      this.output.connect(this.analyser);
      this.noise = context.createBuffer(1, context.sampleRate * 0.05, context.sampleRate);
      const data = this.noise.getChannelData(0);
      for (let at = 0; at < data.length; at++) data[at] = Math.random() * 2 - 1;
    }
    const track = TRACKS[index];
    this.track = {
      lead: parsePattern(track.lead),
      bass: parsePattern(track.bass),
      step: 30 / track.bpm,
      hats: track.hats,
    };
    this.next = { index: 0, at: context.currentTime + 0.08 };
    this.playing = index;
    if (!this.timer) this.timer = setInterval(() => this.schedule(), 60);
    this.schedule();
  }

  stop() {
    if (this.timer) clearInterval(this.timer);
    this.timer = null;
    this.track = null;
    this.playing = null;
    // Cut what is already queued.
    if (this.context && this.output) {
      this.output.disconnect();
      this.output = null;
      this.analyser = null;
    }
  }

  /**
   * How loud the music is in `bands` bands, from bass to treble, each from 0 to 1; null while
   * nothing plays. The bands are spaced evenly in pitch, from about 60 Hz to 5 kHz.
   */
  levels(bands: number): number[] | null {
    const { analyser, spectrum, context } = this;
    if (!analyser || !spectrum || !context || this.playing === null) return null;
    analyser.getByteFrequencyData(spectrum);
    const binHz = context.sampleRate / analyser.fftSize;
    const low = 60;
    const high = 5000;
    return Array.from({ length: bands }, (_, band) => {
      const from = low * (high / low) ** (band / bands);
      const to = low * (high / low) ** ((band + 1) / bands);
      const first = Math.floor(from / binHz);
      const last = Math.max(first, Math.ceil(to / binHz));
      let peak = 0;
      for (let bin = first; bin <= last && bin < spectrum.length; bin++)
        peak = Math.max(peak, spectrum[bin]);
      // A little lift, so quiet bands still show a brick or two.
      return Math.min(1, (peak / 255) ** 1.4 * 1.25);
    });
  }

  private schedule() {
    const { context, track } = this;
    if (!context || !track) return;
    while (this.next.at < context.currentTime + AHEAD) {
      const { index, at } = this.next;
      this.voice(track.lead, index, at, 'square', 0.09);
      this.voice(track.bass, index, at, 'triangle', 0.22);
      if (track.hats && index % 2 === 1) this.hat(at);
      this.next = { index: (index + 1) % track.lead.length, at: at + track.step };
    }
  }

  /** Plays the step's note, held for as many steps as follow it with `-`. */
  private voice(steps: Step[], index: number, at: number, type: OscillatorType, level: number) {
    const note = steps[index % steps.length];
    if (typeof note !== 'number') return;
    let length = 1;
    while (steps[(index + length) % steps.length] === '-' && length < steps.length) length++;
    const duration = length * this.track!.step * 0.92;
    const context = this.context!;
    const oscillator = context.createOscillator();
    oscillator.type = type;
    oscillator.frequency.value = frequency(note);
    const gain = context.createGain();
    gain.gain.setValueAtTime(0, at);
    gain.gain.linearRampToValueAtTime(level, at + 0.005);
    gain.gain.setValueAtTime(level * 0.8, at + duration * 0.6);
    gain.gain.linearRampToValueAtTime(0, at + duration);
    oscillator.connect(gain).connect(this.output!);
    oscillator.start(at);
    oscillator.stop(at + duration + 0.02);
  }

  private hat(at: number) {
    const context = this.context!;
    const source = context.createBufferSource();
    source.buffer = this.noise;
    const filter = context.createBiquadFilter();
    filter.type = 'highpass';
    filter.frequency.value = 7000;
    const gain = context.createGain();
    gain.gain.setValueAtTime(0.12, at);
    gain.gain.exponentialRampToValueAtTime(0.001, at + 0.04);
    source.connect(filter).connect(gain).connect(this.output!);
    source.start(at);
  }
}
