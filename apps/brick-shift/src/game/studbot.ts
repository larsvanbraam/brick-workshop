import { NY, PY } from '../core/dirs.ts';
import type { Dir } from '../core/dirs.ts';
import { TUMBLE_SPEED } from './game.ts';
import type { GameEvent } from './game.ts';
import { EVENT_COOLDOWN, REMARKS, SITUATIONS } from './remarks.ts';
import type { Moment } from './remarks.ts';

/**
 * S.T.U.D. (Structural Testing & Upkeep Droid), the chambers' quality-assurance unit: a 1×2
 * robot brick with two stud eyes who rates everything in clutch power, counts your falls for
 * the paperwork and can't leave a pun alone. This is what it says and when (its remarks on the
 * moment are in `remarks.ts`); `view/StudBot.tsx` draws it. Pure logic, tested headless.
 */

export type Mood = 'happy' | 'smug' | 'worried' | 'shocked' | 'thinking';

export interface Line {
  text: string;
  mood: Mood;
}

/** What S.T.U.D. remembers across chambers for one visit: falls, firsts and rooms. */
export interface StudBotMemory {
  shatters: number;
  cleared: number;
  /** Lines that are said once a visit, by key. */
  said: Set<string>;
  /** Recent lines from the random pools, so the same quip doesn't come twice in a row. */
  recent: string[];
  /** Random musings said this visit, so they all come round before any repeats. */
  mused: Set<string>;
}

export const newStudBotMemory = (): StudBotMemory => ({
  shatters: 0,
  cleared: 0,
  said: new Set(),
  recent: [],
  mused: new Set(),
});

/** Seconds a line stays up after it has been typed out, and the least between chatter. */
export const LINE_HOLD = 3.2;
export const CHATTER_GAP = 5;
/** Seconds standing still before S.T.U.D. says something about it. */
export const IDLE_SECONDS = 28;
/** Seconds into a chamber before S.T.U.D. remarks on the time taken. */
export const SLOW_SECONDS = 180;
/** Seconds between S.T.U.D.'s random musings, at least and at most. */
export const MUSE_SECONDS: readonly [number, number] = [50, 90];
/** How long a line takes to read: typed at this many characters a second. */
export const TYPE_RATE = 42;

const l = (text: string, mood: Mood = 'happy'): Line => ({ text, mood });

/** Hellos for the hand-made chambers, by id. */
const GREETINGS: Record<string, Line[]> = {
  sandbox: [
    l('The Gravity Cube! No goals, no exit, no paperwork. I find it deeply unsettling.', 'worried'),
  ],
  '01': [
    l(
      'Hello! I am S.T.U.D., your Structural Testing & Upkeep Droid. Yes, I am a STUD. Please keep it professional.',
      'smug',
    ),
    l('I will be supervising your feet today.'),
    l(
      'Studs are floors. Walls with studs are also floors. Please do not ask me about ceilings yet.',
      'thinking',
    ),
  ],
  '02': [l('Smooth tiles ahead. I polished them myself. You are welcome. Also, sorry.', 'smug')],
  '03': [
    l(
      'You have been issued one bracket. Please sign here. And here. Just kidding, you have no hands free.',
    ),
  ],
  '04': [
    l(
      'Two brackets, two strips and some red beams. The beams are not decorative. I checked.',
      'worried',
    ),
  ],
  '05': [
    l('Cube delivery! Plates open doors, cubes press plates, and I hold the clipboard. Teamwork.'),
  ],
  '06': [
    l('Physics fact: cubes are shorter than you. Lasers know this. Use it against them.', 'smug'),
  ],
  '07': [
    l(
      'The monolith turns when you step on the plate. It does not turn when you glare at it. I tried.',
      'thinking',
    ),
  ],
  '08': [
    l('This one needs momentum. If you have any spare, I would love some for Mondays.', 'thinking'),
  ],
  '09': [
    l(
      'A bridge on a hinge. Engineering calls it elegant. Insurance calls it "please don\'t".',
      'worried',
    ),
  ],
  '10': [
    l(
      'Everything you have learned, all at once. I thought this was the last chamber. Then they built more.',
      'smug',
    ),
  ],
  '11': [
    l(
      'Beams! They stop at the first brick they touch. Bricks are very brave. Be more like a brick.',
      'thinking',
    ),
  ],
  '12': [
    l(
      'An eye that watches for beams, and a gate that only opens when it sees nothing. I relate to that gate.',
      'thinking',
    ),
  ],
  '13': [
    l('Grey studs are switched off. No power, no grip. Like me before my morning oil.', 'worried'),
  ],
  '14': [
    l('Timed buttons. I have set my stopwatch. I have also set my second stopwatch.', 'happy'),
  ],
  '15': [
    l(
      'The magenta cube falls whichever way you stand. It is very loyal. It is also very heavy.',
      'happy',
    ),
  ],
};

/** Hellos for rooms of the endless run, by how deep. */
function roomGreeting(depth: number): Line[] {
  if (depth === 1)
    return [l('The endless run! I built these rooms myself. Some of them on purpose.', 'smug')];
  if (depth === 5)
    return [
      l('Room 5. From here the rooms ask for two moves at once. Stretch your gravity.', 'thinking'),
    ];
  if (depth === 9)
    return [
      l(
        'Room 9. I am out of easy rooms. I am, frankly, out of rooms. These are improvised.',
        'worried',
      ),
    ];
  if (depth === 10) return [l('Room 10! Double digits. I have ordered a very small trophy brick.')];
  if (depth % 25 === 0)
    return [
      l(`Room ${depth}. Nobody has come this far. I have run out of form fields.`, 'shocked'),
    ];
  return [];
}

/** Lines said once a visit, the first time something happens. */
const FIRSTS = {
  turn: l('Gravity just turned! That wall is a floor now. Floors are a state of mind.', 'shocked'),
  ceiling: l(
    'You are on the ceiling. The ceiling is fine with this. I am mostly fine with this.',
    'worried',
  ),
  place: l('Snap! Lovely clutch power. I would give that a 9 out of 10 studs.'),
  recall: l('Everything back in the pocket. Very tidy. My sort of person.', 'happy'),
  deny: l(
    'That will not snap there. Bricks only stick to studs. Trust me, I know a stud when I see one.',
    'thinking',
  ),
  grab: l(
    'Cube in hand. Lift with your knees. Minifigures have knees? Lift with something.',
    'thinking',
  ),
  plate: l('Plate pressed! Somewhere, a door feels something.', 'happy'),
  tumble: l(
    'You fell to bits! Minifigures do that from high up. Snapping back together in three, two...',
    'shocked',
  ),
  button: l(
    'Tick, tock! That button only stays down for a few seconds. Hurry. Politely.',
    'shocked',
  ),
  receiver: l('The eye sees the beam! Somewhere, a mechanism is very pleased.', 'happy'),
  phase: l('The studs swapped over. Lit studs grip, grey ones do not. Mind your feet.', 'shocked'),
  shatter: l('Ah. Lasers. Do not worry, you are 100% recyclable. Reassembling now.', 'worried'),
};

/** Lines after a fall into the beams, chosen from at random. */
const SHATTERS: Line[] = [
  l('Disassembled and reassembled. Good as new. Slightly newer, even.', 'worried'),
  l('I have filed that under "learning experiences".', 'thinking'),
  l('The beams win this round. The beams have a very good record.', 'smug'),
  l('Your pieces are all accounted for. I counted. Twice.', 'worried'),
  l('Have you considered not touching the red light? Just an idea.', 'thinking'),
  l('That looked like it tickled. It did not tickle.', 'shocked'),
  l('Reassembly complete. One stud may be on backwards. Probably fine.', 'worried'),
];

/** Lines when the fall count reaches these totals for the visit. */
function shatterMilestone(total: number): Line | null {
  if (total === 5) return l('That is five falls. I have started a little scrapbook.', 'smug');
  if (total === 10)
    return l('Ten! You are now my most reassembled minifigure. I am so proud.', 'shocked');
  if (total === 25)
    return l('Twenty-five falls. The lasers have asked me for your autograph.', 'smug');
  if (total % 50 === 0)
    return l(`${total} falls. I have run out of glue. Please be careful.`, 'worried');
  return null;
}

const IDLES: Line[] = [
  l('Still there? Gravity does not wait, but I do.', 'thinking'),
  l('Taking a moment? Fair. Let me know if you need me to stand very still too.', 'thinking'),
  l('Tip: walk into a studded wall and keep walking. Trust the studs. Trust this stud.', 'happy'),
  l('Every floor in here is studded. I like to think they take after me.', 'smug'),
  l('I am timing this for the report. No rush. The report says "no rush".', 'smug'),
  l('Press H to see the chamber hint again. I will pretend I did not see you press it.', 'happy'),
];

/** Things S.T.U.D. says now and then, apropos of nothing. */
const MUSINGS: Line[] = [
  l(
    'Fun fact: a 2×4 brick can be joined with five others in over 900 million ways. I have tried eleven.',
    'thinking',
  ),
  l(
    'I once spent a week sorting bricks by colour. Then someone said "by size". I am still recovering.',
    'worried',
  ),
  l(
    'Do you ever look down and wonder which way down is? No? Just me? I do it professionally.',
    'thinking',
  ),
  l(
    'My cousin is a 1×1 round plate. Very small. Very round. We do not talk about the vacuum cleaner.',
    'worried',
  ),
  l(
    'I have been asked to remind you that the lasers are hot. I have been asked by the lasers.',
    'smug',
  ),
  l(
    'Somewhere out there is a bare foot about to find a brick in the dark. I think about that foot a lot.',
    'worried',
  ),
  l('Sideways is just down with extra steps. I am putting that on a poster.', 'smug'),
  l(
    'My favourite colour is "bright light orange". Yes, that is an official colour. Yes, I am it.',
    'happy',
  ),
  l('Studs, anti-studs, tubes. Some call it plastic. I call it a love story.', 'happy'),
  l('If gravity is a law, I would like to report several violations in this chamber.', 'thinking'),
  l('Note to self: order more ceiling. We keep using it as floor.', 'thinking'),
  l('I dreamed I was a 2×2. Woke up a 1×2. Still processing.', 'worried'),
  l(
    'Things that are not studs: tiles, lasers, my feelings. Things that are studs: me. Important to know.',
    'smug',
  ),
  l(
    'The minifigure hand fits a stud perfectly. Coincidence? I have a whiteboard about it.',
    'thinking',
  ),
  l('Brick separator? Never heard of it. Please do not mention it again.', 'shocked'),
  l(
    'I do my own maintenance. Mostly polishing. Some light existential dread. Then more polishing.',
    'happy',
  ),
  l(
    'A bracket walks into a wall. Sticks the landing. That is the whole joke. I love that joke.',
    'happy',
  ),
  l(
    'Today I measured the clutch power of every stud in this room. All within spec. I am so relieved.',
    'happy',
  ),
  l(
    'Your hair piece is holding up nicely, by the way. Very aerodynamic. For a hair piece.',
    'smug',
  ),
  l(
    'If you see a brick on the floor, it is not lost. It is resting. Please do not step on it.',
    'worried',
  ),
  l(
    'I would hum a tune, but my only note is "beep". I have been practising it for years.',
    'happy',
  ),
  l('Smooth tiles are just studs that gave up. Do not be a smooth tile. Be a stud.', 'smug'),
];

const SLOW: Line[] = [
  l('Three minutes in. That is a very thorough inspection. I respect it.', 'thinking'),
];

const CLEARS: Line[] = [
  l('Chamber cleared! Clutch power: excellent. Paperwork: also excellent.', 'happy'),
  l('Out you go! I will sweep up the studs.', 'happy'),
  l('Passed inspection. I have put a little gold star on your file.', 'smug'),
  l('Signed off by S.T.U.D. Always nice to have a stud on your side.', 'smug'),
];

const CLEAR_FAST = l('That was fast! Did you even read the hint? Good. Neither did I.', 'shocked');
const CLEAR_CLEAN = l('Not a single fall! I had the glue ready for nothing.', 'smug');
const CLEAR_HARD = l(
  'Cleared! It took a few tries, but every brick counts. Several counted twice.',
  'happy',
);

/**
 * The game state S.T.U.D. looks at each frame: the whole moment in play (`observe`), or just
 * where you are, which is enough for its hellos, nudges and musings.
 */
export type StudBotView = Moment | Pick<Moment, 'up' | 'pos' | 'time'>;

interface Pending extends Line {
  key: string;
  priority: number;
}

/**
 * S.T.U.D. in one chamber: told of the game's events and its state each frame, it picks a line
 * now and then. `line` is what it is saying; `typed` how far into it.
 */
export class StudBot {
  line: Line | null = null;
  /** Characters of `line` typed so far. */
  typed = 0;
  /** Bumped for every new line, so the view can tell lines apart. */
  serial = 0;
  private hold = 0;
  /** Characters a second the line is typed at: its voice's pace, once the view says it. */
  private typeRate = TYPE_RATE;
  private priority = 0;
  private queue: Pending[] = [];
  /** Seconds before the next line may start, and before the next bit of chatter may. */
  private quiet = 0;
  private chatterQuiet = 0;
  private time = 0;
  private still = 0;
  private lastPos: number[] | null = null;
  private idleSaid = 0;
  private slowSaid = false;
  private muse: number;
  private shattersHere = 0;
  private wasUp: Dir;
  /** Seconds in play, for cooldowns and runs of events. */
  private clock = 0;
  /** How long each situation has lasted, and which have been remarked on while they last. */
  private held = new Map<string, number>();
  private remarked = new Set<string>();
  private lastRemark = new Map<string, number>();
  /** When recent events of each kind happened, for spotting runs of them. */
  private runs = new Map<string, number[]>();
  readonly depth: number;
  readonly memory: StudBotMemory;
  private readonly random: () => number;

  constructor(
    chamberId: string,
    depth: number,
    memory: StudBotMemory = newStudBotMemory(),
    random: () => number = Math.random,
    up: Dir = PY,
  ) {
    this.depth = depth;
    this.memory = memory;
    this.random = random;
    this.wasUp = up;
    this.muse = this.museDelay();
    const greeting = depth ? roomGreeting(depth) : (GREETINGS[chamberId] ?? []);
    const firstVisit = !memory.said.has(`hello:${chamberId}`);
    if (firstVisit || depth) {
      memory.said.add(`hello:${chamberId}`);
      greeting.forEach((line, index) => this.say(line, `hello${index}`, 2));
    }
    // A little pause before the first word, while the chamber settles.
    this.quiet = 1.2;
  }

  /**
   * Types the rest of the line out over `seconds`, so the words keep pace with the voice
   * saying them.
   */
  paceLine(seconds: number) {
    if (!this.line || seconds <= 0) return;
    const left = this.line.text.length - this.typed;
    this.chatterQuiet += seconds - left / this.typeRate;
    this.typeRate = Math.max(1, left / seconds);
  }

  /** Whether S.T.U.D. is in the middle of a line. */
  get talking() {
    return !!this.line && this.typed < this.line.text.length;
  }

  hear(event: GameEvent) {
    switch (event.type) {
      case 'turn':
        if (this.first('turn')) break;
        if (this.count('turn', 10) >= 4) this.remark('dizzy');
        else if (event.kind !== 'corner') this.remark(event.kind);
        break;
      case 'jump':
        if (this.count('jump', 6) >= 5) this.remark('bunny');
        break;
      case 'land':
        if (event.speed > 15 && event.speed <= TUMBLE_SPEED) this.remark('thud');
        break;
      case 'tumble':
        if (!this.first('tumble')) this.remark('tumble');
        break;
      case 'place':
        if (!this.first('place') && this.count('place', 20) >= 4) this.remark('tinker');
        break;
      case 'recall':
        this.first('recall');
        break;
      case 'deny':
        if (!this.first('deny') && this.count('deny', 6) >= 3) this.remark('denied');
        break;
      case 'grab':
        this.first('grab');
        break;
      case 'drop':
        this.remark('drop', 120);
        break;
      case 'rotor':
        this.remark('rotor');
        break;
      case 'plate':
        if (event.on) this.first('plate');
        else this.remark('plateOff', 90);
        break;
      case 'button':
        if (event.on) this.first('button');
        else this.remark('timeUp', 60);
        break;
      case 'receiver':
        if (event.on) this.first('receiver');
        break;
      case 'phase':
        this.first('phase');
        break;
      case 'respawn': {
        // A respawn follows every fall, so it is the one to count.
        this.memory.shatters++;
        this.shattersHere++;
        const again = this.count('respawn', 25) >= 2;
        const milestone = shatterMilestone(this.memory.shatters);
        if (milestone) this.say(milestone, 'milestone', 3);
        else if (this.first('shatter')) break;
        else if (again) this.remark('again');
        else if (this.shattersHere % 2 === 1) this.say(this.pick(SHATTERS), 'shatter', 1);
        break;
      }
      case 'complete': {
        this.memory.cleared++;
        this.queue = [];
        const time = this.time;
        const line =
          this.shattersHere === 0 && time > 20
            ? CLEAR_CLEAN
            : time < 15 && !this.depth
              ? CLEAR_FAST
              : this.shattersHere >= 4
                ? CLEAR_HARD
                : this.pick(CLEARS);
        this.say(line, 'clear', 9);
        break;
      }
    }
  }

  update(dt: number, view: StudBotView) {
    this.time = view.time;
    this.clock += dt;
    if ('grounded' in view) this.watch(dt, view);
    if (view.up !== this.wasUp) {
      if (view.up === NY) this.first('ceiling');
      this.wasUp = view.up;
    }
    const pos = [...view.pos];
    const moved =
      !this.lastPos || pos.some((value, index) => Math.abs(value - this.lastPos![index]) > 0.05);
    this.lastPos = pos;
    this.still = moved ? 0 : this.still + dt;
    if (this.still > IDLE_SECONDS * (1 + this.idleSaid)) {
      this.idleSaid++;
      this.say(this.pick(IDLES), 'idle', 0);
    }
    if (!this.slowSaid && view.time > SLOW_SECONDS && !this.depth) {
      this.slowSaid = true;
      this.say(SLOW[0], 'slow', 0);
    }
    // A musing now and then, while there is nothing else to say. The wait starts over after
    // any line, so a musing never lands right on the heels of something else.
    if (this.line) this.muse = Math.max(this.muse, this.museDelay() / 2);
    else if ((this.muse -= dt) <= 0) {
      this.muse = this.museDelay();
      const musing = this.musing();
      if (this.say(musing, 'muse', 0)) this.memory.mused.add(musing.text);
      // Busy just then: try again in a moment rather than a whole wait later.
      else this.muse = 3;
    }

    if (this.line) {
      if (this.typed < this.line.text.length)
        this.typed = Math.min(this.line.text.length, this.typed + dt * this.typeRate);
      else {
        this.hold -= dt;
        if (this.hold <= 0) this.line = null;
      }
    }
    this.quiet = Math.max(0, this.quiet - dt);
    this.chatterQuiet = Math.max(0, this.chatterQuiet - dt);
    if (!this.line && this.quiet <= 0) {
      const next = this.queue.shift();
      if (next) this.start(next);
    }
  }

  private start(line: Pending) {
    this.line = { text: line.text, mood: line.mood };
    this.priority = line.priority;
    this.typed = 0;
    this.serial++;
    // Longer lines stay up longer, so they can be read.
    this.hold = LINE_HOLD + line.text.length / 60;
    // Chatter (priority 0 and 1) waits a while after any line; the rest follow on shortly.
    this.quiet = 0.5;
    this.typeRate = TYPE_RATE;
    this.chatterQuiet = this.hold + this.line.text.length / TYPE_RATE + CHATTER_GAP;
  }

  /** Says a line once a visit; false if it has been said already. */
  private first(key: keyof typeof FIRSTS) {
    if (this.memory.said.has(key)) return false;
    this.memory.said.add(key);
    this.say(FIRSTS[key], key, 2);
    return true;
  }

  /**
   * Queues a line. Chatter (priority 0 and 1) is dropped rather than kept waiting when S.T.U.D.
   * is busy, so it never comments on something long past; a line that matters more cuts in.
   */
  private say(line: Line, key: string, priority: number): boolean {
    const said = this.queueLine(line, key, priority);
    // Lines said lately, so a pool doesn't give the same one again straight away.
    if (said) this.memory.recent = [line.text, ...this.memory.recent].slice(0, 16);
    return said;
  }

  private queueLine(line: Line, key: string, priority: number): boolean {
    const busy = !!this.line || this.queue.length > 0 || this.quiet > 0 || this.chatterQuiet > 0;
    if (priority <= 1 && busy) return false;
    const pending = { ...line, key, priority };
    if (this.line && priority > this.priority && priority >= 3) {
      this.queue.unshift(pending);
      this.line = null;
      this.quiet = 0;
      return true;
    }
    if (priority >= 3) {
      this.queue.unshift(pending);
      return true;
    }
    if (this.queue.length >= 3) return false;
    this.queue.push(pending);
    return true;
  }

  /** Remarks on a situation once it has lasted long enough, once while it lasts. */
  private watch(dt: number, moment: Moment) {
    for (const situation of SITUATIONS) {
      const { key } = situation;
      if (!situation.when(moment)) {
        this.held.delete(key);
        this.remarked.delete(key);
        continue;
      }
      const lasted = (this.held.get(key) ?? 0) + dt;
      this.held.set(key, lasted);
      // Busy or too soon: it tries again next frame, for as long as the situation lasts.
      if (lasted >= situation.after && !this.remarked.has(key))
        if (this.remark(key, situation.cooldown)) this.remarked.add(key);
    }
  }

  /** Notes an event of `kind` and says how many there have been in the last `window` seconds. */
  private count(kind: string, window: number) {
    const times = (this.runs.get(kind) ?? []).filter((at) => this.clock - at < window);
    times.push(this.clock);
    this.runs.set(kind, times);
    return times.length;
  }

  /** A remark on the moment, unless the same one was made within `cooldown` seconds. */
  private remark(key: string, cooldown = EVENT_COOLDOWN) {
    const last = this.lastRemark.get(key);
    if (last !== undefined && this.clock - last < cooldown) return false;
    const lines = REMARKS[key];
    if (!lines || !this.say(this.pick(lines), key, 1)) return false;
    this.lastRemark.set(key, this.clock);
    return true;
  }

  private museDelay() {
    const [least, most] = MUSE_SECONDS;
    return least + this.random() * (most - least);
  }

  /** A musing not yet said this visit; once all have been, they come round again. */
  private musing() {
    let fresh = MUSINGS.filter((line) => !this.memory.mused.has(line.text));
    if (!fresh.length) {
      this.memory.mused.clear();
      fresh = MUSINGS;
    }
    return fresh[Math.floor(this.random() * fresh.length) % fresh.length];
  }

  private pick(pool: Line[]) {
    const fresh = pool.filter((line) => !this.memory.recent.includes(line.text));
    const from = fresh.length ? fresh : pool;
    return from[Math.floor(this.random() * from.length) % from.length];
  }
}
