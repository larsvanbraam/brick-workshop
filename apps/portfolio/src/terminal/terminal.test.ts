import { describe, expect, it } from 'vite-plus/test';
import { PROJECTS } from '../content.ts';
import { Terminal } from './terminal.ts';

const text = (terminal: Terminal) =>
  terminal.lines.map((line) => line.map((span) => span.text).join('')).join('\n');

describe('the terminal', () => {
  it('opens a project box and asks the page to show it', () => {
    const terminal = new Terminal();
    const [project] = PROJECTS;
    expect(terminal.exec(`open ${project.id}`)).toEqual([{ type: 'open-project', id: project.id }]);
    expect(text(terminal)).toContain(project.title);
  });

  it('says no to recruiters', () => {
    const terminal = new Terminal();
    terminal.exec('sudo hire-me');
    expect(text(terminal)).toContain('happily employed');
  });

  it('completes commands and project names with tab', () => {
    const terminal = new Terminal();
    terminal.type('neo');
    terminal.complete();
    expect(terminal.input).toBe('neofetch ');
    terminal.input = '';
    terminal.cursor = 0;
    terminal.type(`open ${PROJECTS[1].id.slice(0, 8)}`);
    terminal.complete();
    expect(terminal.input).toBe(`open ${PROJECTS[1].id} `);
  });

  it('walks back through history', () => {
    const terminal = new Terminal();
    terminal.exec('whoami');
    terminal.exec('ls');
    terminal.recall(-1);
    expect(terminal.input).toBe('ls');
    terminal.recall(-1);
    expect(terminal.input).toBe('whoami');
  });

  it('hands out a brick for the plate', () => {
    const terminal = new Terminal();
    expect(terminal.exec('build')).toEqual([{ type: 'sandbox' }]);
  });

  it('runs what is clicked on the screen', () => {
    const terminal = new Terminal();
    expect(terminal.act('desk')).toEqual([{ type: 'desk' }]);
    expect(terminal.act('url:https://example.com')).toEqual([
      { type: 'link', url: 'https://example.com' },
    ]);
    terminal.act('run:links');
    // The links it printed open when clicked.
    expect(terminal.lines.flat().some((span) => span.action?.startsWith('url:'))).toBe(true);
  });

  it('puts the mixtape up to choose from with the arrows', () => {
    const terminal = new Terminal();
    expect(terminal.exec('play')).toEqual([{ type: 'music', track: 0 }]);
    expect(terminal.menu?.kind).toBe('tracks');
    terminal.menuKey('ArrowDown');
    expect(terminal.menuKey('Enter')).toEqual([{ type: 'music', track: 1 }]);
    // It stays up to pick another, or to stop.
    expect(terminal.playing).toBe(1);
    expect(terminal.menuKey('s')).toEqual([{ type: 'music', track: null }]);
    terminal.menuKey('Escape');
    expect(terminal.menu).toBeNull();
    // Typed with a number, it just plays.
    expect(terminal.exec('play 3')).toEqual([{ type: 'music', track: 2 }]);
    expect(terminal.menu).toBeNull();
  });

  it('knows when a command does not exist', () => {
    const terminal = new Terminal();
    terminal.exec('make coffee');
    expect(text(terminal)).toContain('command not found: make');
  });
});

describe('the project picker', () => {
  it('opens with projects, moves with the arrows and opens on Enter', () => {
    const terminal = new Terminal();
    terminal.exec('projects');
    expect(terminal.menu?.ids[0]).toBe('brick-workshop');
    expect(terminal.menuKey('ArrowDown')).toEqual([]);
    expect(terminal.menuKey('Enter')).toEqual([{ type: 'open-project', id: 'brick-island' }]);
    expect(terminal.menu).toBeNull();
    expect(terminal.history.at(-1)).toBe('open brick-island');
  });

  it('opens a project by its number, and wraps around with the arrows', () => {
    const terminal = new Terminal();
    terminal.exec('ls projects');
    terminal.menuKey('ArrowUp');
    expect(terminal.menu?.selected).toBe(terminal.menu!.ids.length - 1);
    expect(terminal.menuKey('3')).toEqual([{ type: 'open-project', id: 'brick-shift' }]);
  });

  it('closes on Escape or typing, and leaves other keys alone', () => {
    const terminal = new Terminal();
    terminal.exec('projects');
    expect(terminal.menuKey('Escape')).toEqual([]);
    expect(terminal.menu).toBeNull();
    terminal.exec('projects');
    expect(terminal.menuKey('h')).toBeNull();
    terminal.type('h');
    expect(terminal.menu).toBeNull();
    expect(terminal.input).toBe('h');
  });
});
