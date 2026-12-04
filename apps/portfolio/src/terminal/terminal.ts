import { LINKS, PERSON, PROJECTS } from '../content.ts';
import { TRACKS } from './tape.ts';
import { describe } from '../desk/outside.ts';
import type { Outside } from '../desk/outside.ts';

/** How a line is coloured on the screen. */
export type Tone = 'plain' | 'muted' | 'accent' | 'ok' | 'error' | 'link' | 'prompt';

/**
 * What clicking a bit of the screen does: runs a command as if typed (`run:help`), opens a link
 * (`url:https://…`), or steps back out to the desk (`desk`).
 */
export type ScreenAction = `run:${string}` | `url:${string}` | 'desk' | 'more';

/** A coloured run of text, clickable when it has an action. */
export interface Span {
  text: string;
  tone: Tone;
  action?: ScreenAction;
}

/** A line of output: one or more coloured spans. */
export type Line = readonly Span[];

/** What a command asks of the page around the terminal. */
export type Effect =
  | { type: 'open-project'; id: string }
  | { type: 'lamp'; on?: boolean }
  | { type: 'link'; url: string }
  | { type: 'duck' }
  /** Picks up a brick to build on the plate behind the boxes. */
  | { type: 'sandbox' }
  /** Plays a track of the mixtape, from 0, or stops the tape with null. */
  | { type: 'music'; track: number | null }
  /** Leaves the screen for the whole desk. */
  | { type: 'desk' };

export const PROMPT = `${PERSON.handle}@desk:~$ `;

const span = (text: string, tone: Tone = 'plain', action?: ScreenAction): Span =>
  action ? { text, tone, action } : { text, tone };
/** A link that opens when clicked. */
const linkTo = (url: string) => span(url.replace(/^mailto:/, ''), 'link', `url:${url}`);
/** A command that runs when clicked. */
const clickable = (text: string, run = text.trim(), tone: Tone = 'ok') =>
  span(text, tone, `run:${run}`);

/**
 * The bar along the bottom of the screen: the places to go, for whoever would rather click than
 * type. `desk` steps back out.
 */
export const SCREEN_BAR: readonly { label: string; action: ScreenAction }[] = [
  { label: 'projects', action: 'run:projects' },
  { label: 'about', action: 'run:cat about.md' },
  { label: 'say hi', action: 'run:contact' },
  { label: 'build', action: 'run:build' },
  { label: 'help', action: 'run:help' },
  { label: '← desk', action: 'desk' },
];

const line = (text = '', tone: Tone = 'plain'): Line => [span(text, tone)];

const FILES = ['about.md', 'links.txt', 'projects/', '.duckrc'];

/** The picker's order: side projects, then work. */
export const PICKER_ORDER = [
  ...PROJECTS.filter((project) => project.kind === 'side'),
  ...PROJECTS.filter((project) => project.kind === 'work'),
].map((project) => project.id);

/**
 * The commands `help` lists: the name, its arguments (`<required>`, `[optional]`), what it does,
 * and, where the bare name needs an argument, what clicking it in help runs instead.
 */
const COMMANDS: readonly { name: string; args?: string; what: string; run?: string }[] = [
  { name: 'help', args: '[command]', what: 'this help, or how to use one command' },
  { name: 'whoami', what: 'who sits at this desk' },
  { name: 'ls', args: '[dir]', what: 'list the files' },
  { name: 'cat', args: '<file>', what: 'print a file', run: 'cat about.md' },
  { name: 'projects', what: 'pick a box to open' },
  { name: 'open', args: '<project>', what: 'open a box by name', run: 'projects' },
  { name: 'links', what: 'where else to find me' },
  { name: 'contact', what: 'say hi' },
  { name: 'lamp', args: '[on|off]', what: 'switch the desk lamp' },
  { name: 'build', what: 'build on the green plate' },
  { name: 'todo', what: "what's on the cork board" },
  { name: 'play', args: '[1-3]', what: 'put a tape in, the next one if no number' },
  { name: 'stop', what: 'stop the tape' },
  { name: 'neofetch', what: 'system info' },
  { name: 'clear', what: 'clear the screen' },
];

/** What each kind of argument in help takes. */
const ARGUMENTS: readonly [string, string][] = [
  ['<file>', 'about.md, links.txt'],
  ['<project>', 'a box, as `projects` lists it'],
  ['[1-3]', 'a track on the mixtape'],
];

const DUCK_TIPS = [
  'Have you tried explaining it to me, line by line?',
  'Is it cached? It is always cached.',
  'Did you check the network tab?',
  'console.log is a valid debugger. I do not judge.',
  'Read the error message. The whole thing. Out loud. To me.',
  'It works on your machine, so ship your machine.',
  'Try turning the z-index off and on again.',
];

const BRICK_LOGO = [
  '   ┌─┐ ┌─┐ ┌─┐ ┌─┐  ',
  ' ┌─┴─┴─┴─┴─┴─┴─┴─┴─┐',
  ' │                 │',
  ' │   BRICK  OS     │',
  ' └─────────────────┘',
];

function projectLines(id: string): Line[] {
  const project = PROJECTS.find((entry) => entry.id === id)!;
  return [
    [
      span(`SET ${project.setNumber}`, 'accent'),
      span(`  ${project.title}`),
      span(`  ${project.year}`, 'muted'),
    ],
    ...(project.kind === 'work'
      ? [
          [
            span('kind: ', 'muted'),
            span(`work${project.client ? ` for ${project.client}` : ''}`),
            ...(project.confidential ? [span(' (private)', 'muted')] : []),
          ] as Line,
        ]
      : []),
    ...(project.series
      ? [
          [
            span('part of: ', 'muted'),
            span(PROJECTS.find((entry) => entry.id === project.series)!.title),
          ] as Line,
        ]
      : []),
    line(project.tagline),
    [span('deps: ', 'muted'), span(project.stack.join(', '))],
    ...(project.url && !project.confidential
      ? [[span('url:  ', 'muted'), linkTo(project.url)] as Line]
      : []),
    line(project.series ? 'Opening the box at its chapter…' : 'Opening the box…', 'muted'),
  ];
}

/** neofetch's line about outside: Utrecht's temperature and sky, when it is known. */
function weatherLine(outside: Outside | null): Line[] {
  if (!outside) return [];
  const temperature = outside.temperature === null ? '' : `${Math.round(outside.temperature)}°C, `;
  return [
    [span('Outside: ', 'ok'), span(`${temperature}${outside.sky} · Utrecht ${outside.clock}`)],
  ];
}

/** The terminal on the monitor: what is on screen, what is typed, and the commands it knows. */
export class Terminal {
  lines: Line[] = [];
  input = '';
  /** Where the cursor stands in `input`. */
  cursor = 0;
  readonly history: string[] = [];
  private historyIndex = 0;
  private duckTip = 0;
  /** The mixtape track playing, from 0, or null. */
  private tape: number | null = null;
  /**
   * The project picker, while it is up: the projects in the order it lists them (side projects,
   * then work) and the one highlighted. Arrows, Enter, a number or a click pick one.
   */
  menu: { kind: 'projects' | 'tracks'; ids: readonly string[]; selected: number } | null = null;
  /** The digits typed so far in the picker, for numbers past 9: "1" waits for a second digit. */
  private digits = '';
  /** Bumped on every change, so a view knows to redraw. */
  version = 0;
  private readonly started = Date.now();
  private readonly stats: () => { pieces: number; fps: number };

  /** Flips the poster to its next picture and says which; set by the page. */
  poster: () => { name: string; position: string } | 'flipping' | null = () => null;

  /** Utrecht's sky now, for `weather`; set by the page, null until it is. */
  outside: () => Outside | null = () => null;

  constructor(stats: () => { pieces: number; fps: number } = () => ({ pieces: 0, fps: 0 })) {
    this.stats = stats;
    this.print(
      line(`Brick OS 1.0 (tty1) · last login: ${new Date().toDateString()}`, 'muted'),
      line(),
      [span('Hi, I am '), span(PERSON.name, 'accent'), span(`, ${PERSON.role.toLowerCase()}.`)],
      [span('Type '), clickable('help'), span(', click a glowing word, or click the desk.')],
      line(),
    );
  }

  private print(...lines: Line[]) {
    this.lines.push(...lines);
    // Keep scrollback bounded; the screen shows the latest.
    const over = this.lines.length - 400;
    if (over > 0) {
      this.lines.splice(0, over);
      if (this.pinned !== null) this.pinned = Math.max(0, this.pinned - over);
    }
    this.version++;
  }

  /**
   * The line the last command was typed on: output longer than the screen is shown from there,
   * so it is read from its start, and the wheel or Page Down scrolls on.
   */
  pinned: number | null = null;
  /** How far the reader has scrolled from there, in screen rows; the screen keeps it in range. */
  scroll = 0;

  /** Scrolls the screen by `rows`, down for positive. */
  scrollBy(rows: number) {
    this.scroll += rows;
    this.version++;
  }

  /**
   * The clickable bit of the screen the pointer is over, drawn lit: its action and where it sits,
   * so another word that runs the same command (`projects` and `open <project>` in help) stays dark.
   */
  hovered: { action: ScreenAction; left: number; top: number } | null = null;

  hover(spot: { action: ScreenAction; left: number; top: number } | null) {
    const was = this.hovered;
    if (spot?.action === was?.action && spot?.left === was?.left && spot?.top === was?.top) return;
    this.hovered = spot && { action: spot.action, left: spot.left, top: spot.top };
    this.version++;
  }

  /** Whether the clickable bit with this action, drawn at this spot, is the one pointed at. */
  isHovered(action: ScreenAction | undefined, left: number, top: number) {
    const spot = this.hovered;
    return (
      Boolean(action) &&
      spot !== null &&
      spot.action === action &&
      spot.left === left &&
      spot.top === top
    );
  }

  /** What clicking a word or a bar button on the screen does. */
  act(action: ScreenAction): Effect[] {
    this.hover(null);
    if (action === 'desk') return [{ type: 'desk' }];
    if (action === 'more') {
      this.scrollBy(6);
      return [];
    }
    if (action.startsWith('url:')) return [{ type: 'link', url: action.slice(4) }];
    this.closeMenu();
    return this.exec(action.slice(4));
  }

  /** A line from the page, such as the day's greeting, printed above the prompt. */
  announce(text: string) {
    this.print(line(text, 'accent'), line());
  }

  /** The mixtape track playing, from 0, or null. */
  get playing() {
    return this.tape;
  }

  /** Puts up a picker: the projects, or the mixtape's tracks with the one playing chosen. */
  openMenu(kind: 'projects' | 'tracks' = 'projects') {
    const selected =
      kind === 'tracks'
        ? (this.tape ?? 0)
        : this.menu?.kind === 'projects'
          ? this.menu.selected
          : 0;
    const ids = kind === 'tracks' ? TRACKS.map((track) => track.title) : PICKER_ORDER;
    this.menu = { kind, ids, selected };
    this.digits = '';
    this.version++;
  }

  closeMenu() {
    if (!this.menu) return;
    this.menu = null;
    this.version++;
  }

  /** Highlights a project in the picker, by its place in the list. */
  highlight(index: number) {
    if (!this.menu || index < 0 || index >= this.menu.ids.length || index === this.menu.selected)
      return;
    this.menu = { ...this.menu, selected: index };
    this.version++;
  }

  /**
   * Picks from the picker (the highlighted one by default): opens a project, as if typed, or
   * plays a track, leaving the tracks up to pick another.
   */
  pick(index = this.menu?.selected ?? 0): Effect[] {
    const menu = this.menu;
    const id = menu?.ids[index];
    if (!menu || !id) return [];
    if (menu.kind === 'tracks') {
      this.menu = { ...menu, selected: index };
      return this.startTrack(index);
    }
    this.menu = null;
    return this.exec(`open ${id}`);
  }

  /**
   * A key while the picker is up: arrows move, Enter or a number opens, Escape closes. Returns
   * what it asks of the page, or null for a key it leaves alone (typing closes the picker).
   */
  menuKey(key: string): Effect[] | null {
    if (!this.menu) return null;
    const { ids, selected } = this.menu;
    // A number picks: at once when no longer number could start with it, otherwise it is
    // highlighted while a second digit can still follow ("1" then "0" is 10, Enter is 1).
    if (/^[0-9]$/.test(key)) {
      const digits = this.digits + key;
      const number = Number(digits);
      if (number < 1 || number > ids.length) {
        this.digits = '';
        return Number(key) >= 1 && Number(key) <= ids.length ? this.menuKey(key) : [];
      }
      if (number * 10 > ids.length) {
        this.digits = '';
        return this.pick(number - 1);
      }
      this.digits = digits;
      this.highlight(number - 1);
      return [];
    }
    this.digits = '';
    if (key === 'ArrowDown') this.highlight((selected + 1) % ids.length);
    else if (key === 'ArrowUp') this.highlight((selected - 1 + ids.length) % ids.length);
    else if (key === 'Home') this.highlight(0);
    else if (key === 'End') this.highlight(ids.length - 1);
    else if (key === 'Enter' || key === ' ') return this.pick();
    else if (key === 'Escape') this.closeMenu();
    else if (this.menu.kind === 'tracks' && (key === 's' || key === 'S')) return this.stopTape();
    else return null;
    return [];
  }

  type(text: string) {
    this.closeMenu();
    this.input = this.input.slice(0, this.cursor) + text + this.input.slice(this.cursor);
    this.cursor += text.length;
    this.version++;
  }

  backspace() {
    this.closeMenu();
    if (!this.cursor) return;
    this.input = this.input.slice(0, this.cursor - 1) + this.input.slice(this.cursor);
    this.cursor--;
    this.version++;
  }

  move(by: number) {
    this.cursor = Math.max(0, Math.min(this.input.length, this.cursor + by));
    this.version++;
  }

  /** Steps through earlier commands, -1 for older and 1 for newer. */
  recall(step: number) {
    if (!this.history.length) return;
    this.historyIndex = Math.max(0, Math.min(this.history.length, this.historyIndex + step));
    this.input = this.history[this.historyIndex] ?? '';
    this.cursor = this.input.length;
    this.version++;
  }

  /** Completes the word being typed from the commands, files and projects it could be. */
  complete() {
    const words = this.input.slice(0, this.cursor).split(' ');
    const last = words.at(-1) ?? '';
    const pool =
      words.length === 1
        ? [
            'help',
            'whoami',
            'cat',
            'ls',
            'projects',
            'open',
            'links',
            'contact',
            'lamp',
            'build',
            'poster',
            'neofetch',
            'clear',
            'history',
            'sudo',
            'duck',
            'todo',
            'play',
            'stop',
            'cube',
            'weather',
          ]
        : words[0] === 'help'
          ? COMMANDS.map((command) => command.name)
          : words[0] === 'open'
            ? PROJECTS.map((project) => project.id)
            : ['pnpm', 'npm', 'vp'].includes(words[0])
              ? ['run', 'contact']
              : [...FILES, ...PROJECTS.map((project) => `projects/${project.id}`)];
    const matches = pool.filter((option) => option.startsWith(last));
    if (matches.length === 1) {
      const rest = matches[0].slice(last.length) + (matches[0].endsWith('/') ? '' : ' ');
      this.type(rest);
    } else if (matches.length > 1) {
      this.print([span(PROMPT, 'prompt'), span(this.input)], line(matches.join('  '), 'muted'));
    }
  }

  /** Runs what is typed and returns what it asks of the page. */
  submit(): Effect[] {
    const command = this.input.trim();
    this.pinned = this.lines.length;
    this.scroll = 0;
    this.print([span(PROMPT, 'prompt'), span(this.input)]);
    this.input = '';
    this.cursor = 0;
    if (command) this.history.push(command);
    this.historyIndex = this.history.length;
    return command ? this.run(command) : [];
  }

  /** Ctrl+C: drops what is typed, leaving it on screen with a ^C, and gives a fresh prompt. */
  interrupt() {
    this.closeMenu();
    this.pinned = null;
    this.scroll = 0;
    this.print([span(PROMPT, 'prompt'), span(this.input), span('^C', 'muted')]);
    this.input = '';
    this.cursor = 0;
    this.historyIndex = this.history.length;
  }

  /** Types a command out and runs it, as clicking a thing on the desk does. */
  exec(command: string): Effect[] {
    this.input = command;
    this.cursor = command.length;
    return this.submit();
  }

  private run(command: string): Effect[] {
    const [name, ...args] = command.split(/\s+/);
    const arg = args.join(' ');
    if ((arg === '--help' || arg === '-h') && COMMANDS.some((command) => command.name === name))
      return this.help(name);
    switch (name) {
      case 'help':
        return this.help(arg);
      case 'whoami':
        this.print(line(`${PERSON.name} · ${PERSON.role} · ${PERSON.location}`));
        return [];
      case 'projects':
        this.openMenu();
        return [];
      case 'ls': {
        const dir = arg.replace(/\/$/, '');
        if (dir === 'projects') {
          this.openMenu();
        } else if (!dir || dir === '.' || dir === '~' || dir === '-a' || dir === '-la')
          this.print(
            line(
              FILES.filter((file) => dir.startsWith('-') || !file.startsWith('.')).join('  '),
              'accent',
            ),
          );
        else this.print(line(`ls: ${arg}: No such file or directory`, 'error'));
        return [];
      }
      case 'cat':
        return this.cat(arg);
      case 'open':
      case 'cd': {
        const id = arg.replace(/^projects\//, '').replace(/\/$/, '');
        if (name === 'cd' && (id === 'projects' || !id)) return this.run('ls projects');
        if (!PROJECTS.some((project) => project.id === id)) {
          this.print(line(`${name}: ${arg || '<project>'}: no such box. Try 'projects'.`, 'error'));
          return [];
        }
        this.print(...projectLines(id));
        return [{ type: 'open-project', id }];
      }
      case 'links':
        this.print(
          ...LINKS.map((link): Line => [
            span(`  ${link.label.padEnd(10)}`, 'muted'),
            linkTo(link.url),
          ]),
        );
        return [];
      case 'contact':
        this.print(
          line('Happy to talk shop, side projects, or how this was built.'),
          ...LINKS.map((link): Line => [
            span(`  ${link.label.padEnd(10)}`, 'muted'),
            linkTo(link.url),
          ]),
        );
        return [];
      // Not in help: `contact` as a package script, for whoever types it that way.
      case 'pnpm':
      case 'npm':
      case 'vp':
        if (arg === 'run contact' || arg === 'run hi') {
          this.print(
            line('> contact@1.0.0 contact', 'muted'),
            line('> vp run say-hi --no-recruiters', 'muted'),
            line(),
          );
          return this.run('contact');
        }
        if (arg === 'install' || arg === 'i' || arg.startsWith('install '))
          this.print(
            line(
              `added ${this.stats().pieces} bricks, and audited 0 vulnerabilities in 0.4s`,
              'ok',
            ),
          );
        else {
          const script = arg.replace(/^run /, '') || '(none)';
          this.print(
            line(
              name === 'npm'
                ? `npm ERR! missing script: ${script}`
                : `ERR_PNPM_NO_SCRIPT  Missing script: ${script}`,
              'error',
            ),
          );
        }
        return [];
      case 'sudo':
        if (/hire/.test(arg))
          this.print(
            line('[sudo] password for recruiter: ********', 'muted'),
            line('Permission denied: user is happily employed.', 'error'),
            line("Try 'projects' instead.", 'muted'),
          );
        else
          this.print(
            line(
              `${PERSON.handle} is not in the sudoers file. This incident will be reported.`,
              'error',
            ),
          );
        return [];
      case 'lamp':
        this.print(
          line(arg === 'off' ? 'Lamp off.' : arg === 'on' ? 'Lamp on.' : 'Click.', 'muted'),
        );
        return [{ type: 'lamp', on: arg === 'on' ? true : arg === 'off' ? false : undefined }];
      case 'duck':
        this.print([
          span('🦆 ', 'plain'),
          span(DUCK_TIPS[this.duckTip++ % DUCK_TIPS.length], 'accent'),
        ]);
        return [{ type: 'duck' }];
      case 'build':
        this.print(
          line('Picked up a brick. The green plate behind the boxes is yours.', 'ok'),
          [
            span('  click ', 'muted'),
            span('place  ', 'accent'),
            span('R ', 'muted'),
            span('turn  ', 'accent'),
            span('C ', 'muted'),
            span('colour  ', 'accent'),
            span('1-8 ', 'muted'),
            span('piece', 'accent'),
          ],
          [
            span('  shift-click ', 'muted'),
            span('take off  ', 'accent'),
            span('esc ', 'muted'),
            span('done', 'accent'),
          ],
          line('Every brick goes through the engine: it says no if nothing holds it up.', 'muted'),
        );
        return [{ type: 'sandbox' }];
      case 'poster': {
        const art = this.poster();
        if (art === 'flipping') {
          this.print(line('The poster is still flipping.', 'muted'));
          return [];
        }
        this.print(
          art
            ? [
                span('The poster flips: ', 'muted'),
                span(art.name, 'accent'),
                span(` (${art.position})`, 'muted'),
              ]
            : line('The poster is stuck to the wall.', 'muted'),
        );
        if (this.tape !== null)
          this.print(line('(It shows the music while the tape plays.)', 'muted'));
        return [];
      }
      case 'coffee':
        this.print(line('Brewing… ☕ done. Focus +10, patience +5.', 'ok'));
        return [];
      case 'cube':
      case 'solve':
        this.print(
          line('Solving… found a 20-move solution.', 'ok'),
          line('Left it scrambled. It is more fun that way.', 'muted'),
        );
        return [];
      case 'play':
        return this.play(arg);
      case 'stop':
      case 'pause':
        return this.stopTape();
      case 'todo':
        this.print(
          line('TODO (from the cork board):', 'muted'),
          [span('  [x] ', 'ok'), span('build a desk out of bricks')],
          [span('  [x] ', 'ok'), span('make the terminal work')],
          [span('  [ ] ', 'accent'), span('fix that one flaky test')],
          [span('  [ ] ', 'accent'), span('water the cactus (it never needs it)')],
        );
        return [];
      case 'weather':
        {
          const outside = this.outside();
          this.print(
            line(
              outside ? describe(outside) : 'Clear night, a few stars. Perfect for side projects.',
            ),
          );
        }
        return [];
      case 'water':
        this.print(line('You water the cactus. It did not need it. It never does.', 'muted'));
        return [];
      case 'neofetch':
        this.neofetch();
        return [];
      case 'history':
        this.print(
          ...this.history.map((entry, index) =>
            line(`${String(index + 1).padStart(4)}  ${entry}`, 'muted'),
          ),
        );
        return [];
      case 'clear':
        this.lines = [];
        this.pinned = null;
        this.version++;
        return [];
      case 'echo':
        this.print(line(arg));
        return [];
      case 'date':
        this.print(line(new Date().toString()));
        return [];
      case 'pwd':
        this.print(line(`/home/${PERSON.handle}/desk`));
        return [];
      case 'exit':
      case 'logout':
        this.print(line('There is no escape. Only more bricks.', 'muted'));
        return [];
      case 'vim':
      case 'vi':
      case 'nano':
      case 'emacs':
        this.print(
          line(
            `${name}: not installed. This desk is a ${name === 'emacs' ? 'vim' : 'emacs'} household. (Kidding.)`,
            'muted',
          ),
        );
        return [];
      case 'rm':
        this.print(
          line('rm: refusing to take the desk apart. Each brick is load-bearing.', 'error'),
        );
        return [];
      case 'git':
        this.print(
          line('* c17c440 (HEAD -> main) fix: S.T.U.D. moves to the right', 'muted'),
          line('* 01c2710 feat: the minifigure falls to pieces in lasers', 'muted'),
          line('* e96bf95 feat: S.T.U.D., the robot, talks you through', 'muted'),
          line('(the real log lives on GitHub: try links)', 'muted'),
        );
        return [];
      default:
        this.print(line(`command not found: ${name}. Try 'help'.`, 'error'));
        return [];
    }
  }

  /**
   * `play` starts the tape (or moves to the next track) and puts its tracks up to choose from with
   * the arrows or a click; `play 2` picks one straight away.
   */
  /** `help`: usage, every command with its arguments, and what those take. `help <command>`: one. */
  private help(arg: string): Effect[] {
    const usage = (command: (typeof COMMANDS)[number]) => [
      clickable(command.name, command.run ?? command.name),
      ...(command.args ? [span(` ${command.args}`, 'accent')] : []),
    ];
    const argumentLines = (only?: string) =>
      ARGUMENTS.filter(([name]) => !only || only.includes(name)).map(([name, takes]): Line => [
        span(`  ${name.padEnd(12)}`, 'accent'),
        span(takes, 'muted'),
      ]);
    if (arg) {
      const command = COMMANDS.find((entry) => entry.name === arg.replace(/^--?/, ''));
      if (!command) {
        this.print(line(`help: no command '${arg}'. Try 'help'.`, 'error'));
        return [];
      }
      this.print([span('Usage: ', 'muted'), ...usage(command)], line(`  ${command.what}`));
      const args = argumentLines(command.args ?? '-');
      if (args.length) this.print(line(), line('Arguments:', 'muted'), ...args);
      return [];
    }
    this.print(
      [span('Usage: ', 'muted'), span('<command> ', 'ok'), span('[arguments]', 'accent')],
      line(),
      line('Commands:', 'muted'),
      ...COMMANDS.map((command): Line => {
        const width = command.name.length + (command.args ? command.args.length + 1 : 0);
        return [
          span('  '),
          ...usage(command),
          span(' '.repeat(Math.max(2, 18 - width))),
          span(command.what, 'muted'),
        ];
      }),
      line(),
      line('Arguments: <…> must be given, […] may be left out', 'muted'),
      ...argumentLines(),
      line(),
      line('Keys:', 'muted'),
      [
        span('  Tab', 'accent'),
        span(' completes  ', 'muted'),
        span('↑ ↓', 'accent'),
        span(' history  ', 'muted'),
        span('Ctrl+C', 'accent'),
        span(' cancels', 'muted'),
      ],
      line('Click a command to run it.', 'muted'),
    );
    return [];
  }

  private play(arg: string): Effect[] {
    const number = arg
      ? Number(arg)
      : this.tape === null
        ? 1
        : ((this.tape + 1) % TRACKS.length) + 1;
    if (!Number.isInteger(number) || number < 1 || number > TRACKS.length) {
      this.print(line(`play: no track ${arg}. Try 1 to ${TRACKS.length}.`, 'error'));
      return [];
    }
    this.print([span('▶ ', 'accent'), span('Mixtape side A, "Songs for Stack Traces"')]);
    const effects = this.startTrack(number - 1);
    if (!arg) this.openMenu('tracks');
    return effects;
  }

  private startTrack(index: number): Effect[] {
    this.tape = index;
    this.print([
      span('  ♪ ', 'accent'),
      span(`${String(index + 1).padStart(2, '0')} ${TRACKS[index].title}`),
    ]);
    return [{ type: 'music', track: index }];
  }

  private stopTape(): Effect[] {
    if (this.tape === null) {
      this.print(line('Nothing is playing.', 'muted'));
      return [];
    }
    this.tape = null;
    this.print(line('■ Stopped. The tape clicks out.', 'muted'));
    return [{ type: 'music', track: null }];
  }

  private cat(file: string): Effect[] {
    if (file === 'about.md') {
      // A blank line between paragraphs, as the markdown would have.
      this.print(
        line(`# ${PERSON.name}`, 'accent'),
        ...PERSON.about.flatMap((text) => [line(), line(text)]),
        line(),
      );
      return [];
    }
    if (file === 'links.txt') return this.run('links');
    if (file === '.duckrc') {
      this.print(
        line('mode = "listening"', 'muted'),
        line('judgement = false', 'muted'),
        line('squeak_on_click = true', 'muted'),
      );
      return [];
    }
    const id = file.replace(/^projects\//, '').replace(/\.md$/, '');
    if (file.startsWith('projects/') && PROJECTS.some((project) => project.id === id))
      return this.run(`open ${id}`);
    this.print(line(`cat: ${file || '<file>'}: No such file or directory`, 'error'));
    return [];
  }

  private neofetch() {
    const { pieces, fps } = this.stats();
    const uptime = Math.round((Date.now() - this.started) / 1000);
    const info: Line[] = [
      [span(`${PERSON.handle}@desk`, 'accent')],
      line('─────────', 'muted'),
      [span('OS: ', 'ok'), span('Brick OS 1.0 (studs up)')],
      [span('Host: ', 'ok'), span('Beige PC + CRT, turbo on')],
      [span('Pieces: ', 'ok'), span(String(pieces))],
      [span('Renderer: ', 'ok'), span(`three.js · ${fps} fps`)],
      [span('Shell: ', 'ok'), span('brsh 0.1')],
      [span('Uptime: ', 'ok'), span(`${uptime}s`)],
      ...weatherLine(this.outside()),
    ];
    const rows = Math.max(BRICK_LOGO.length, info.length);
    this.print(
      ...Array.from({ length: rows }, (_, index): Line => [
        span((BRICK_LOGO[index] ?? '').padEnd(24), 'accent'),
        ...(info[index] ?? []),
      ]),
    );
  }
}
