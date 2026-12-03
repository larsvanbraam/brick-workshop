import { describe, expect, it } from 'vite-plus/test';
import { TRACKS, parsePattern } from './tape.ts';
import { Terminal } from './terminal.ts';

describe('the mixtape', () => {
  it.each(TRACKS.map((track) => [track.title, track] as const))(
    '%s has a lead and bass of the same length',
    (_, track) => {
      const lead = parsePattern(track.lead);
      expect(lead).toHaveLength(32);
      expect(parsePattern(track.bass)).toHaveLength(lead.length);
    },
  );

  it('reads note names as MIDI notes', () => {
    expect(parsePattern('A4 C5 . - F#4')).toEqual([69, 72, null, '-', 66]);
  });

  it('plays, picks, skips and stops tracks', () => {
    const terminal = new Terminal();
    expect(terminal.exec('play')).toEqual([{ type: 'music', track: 0 }]);
    expect(terminal.exec('play 3')).toEqual([{ type: 'music', track: 2 }]);
    expect(terminal.exec('play')).toEqual([{ type: 'music', track: 0 }]);
    expect(terminal.exec('play 9')).toEqual([]);
    expect(terminal.exec('stop')).toEqual([{ type: 'music', track: null }]);
    expect(terminal.exec('stop')).toEqual([]);
  });
});
