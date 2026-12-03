import { describe, expect, it } from 'vite-plus/test';
import { Terminal } from './terminal.ts';
import { MIN_COLUMNS } from './screen.ts';

const COMMANDS = [
  'help',
  'neofetch',
  'ls projects',
  'links',
  'todo',
  'play',
  'npm run contact',
  'sudo hire-me',
];

describe('the terminal fits its screen', () => {
  it.each(COMMANDS)('%s lays out its columns within the screen', (command) => {
    const terminal = new Terminal(() => ({ pieces: 2054, fps: 120 }));
    terminal.exec(command);
    // Tables and drawings (lines of several spans) must fit; a line of prose may wrap.
    const wide = terminal.lines
      .filter((line) => line.length > 1)
      .map((line) => line.map((span) => span.text).join(''))
      .filter((line) => line.length > MIN_COLUMNS);
    expect(wide).toEqual([]);
  });
});
