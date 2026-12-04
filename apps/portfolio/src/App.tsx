import { useCallback, useEffect, useMemo, useRef, useState, useSyncExternalStore } from 'react';
import { Canvas } from '@react-three/fiber';
import { useLDrawLibrary } from '@brick-workshop/render/ldraw';
import {
  CINEMATIC_MAX_PIXELS,
  CINEMATIC_WALK_MAX_PIXELS,
  getCinematicDpr,
} from '@brick-workshop/render/cinematic-look';
import { POWER_SAVING_MAX_PIXELS, usePowerSaving } from '@brick-workshop/render/power-saving';

/** The parts baked at build time (vite.config.ts): the desk's, and the occasions' builds'. */
const BAKED_INDEX = '/ldraw/baked.json';
const OCCASION_INDEX = '/ldraw/occasions.json';
const NO_PARTS: readonly string[] = [];
import { dismissSplash, setSplashMessage } from '@brick-workshop/render/splash';
import { PROJECTS, bookletOf } from './content.ts';
import { DESK_ASSEMBLY, DESK_BRICKS, piecesIn } from './desk/scene-units.ts';
import { Sandbox } from './desk/sandbox.ts';
import { sound } from './audio/sfx.ts';
import { navigate, parseRoute } from './route.ts';
import { SandboxControls } from './view/SandboxLayer.tsx';
import { SandboxPanel } from './view/SandboxPanel.tsx';
import { DeskTags } from './view/DeskTags.tsx';
import { useOutside } from './view/useOutside.ts';
import { GREETINGS } from './desk/occasions.ts';
import { Poster } from './desk/poster.ts';
import { DeskRemote, lastPointer } from './view/desk-remote.ts';
import { Terminal } from './terminal/terminal.ts';
import type { Effect } from './terminal/terminal.ts';
import { TapeDeck } from './terminal/tape.ts';
import { Booklet } from './view/Booklet.tsx';
import { OCCASION_PARTS, PARTS } from './desk/parts.ts';
import { DeskScene } from './view/DeskScene.tsx';
import type { BuildProgress, Hotspot, View } from './view/DeskScene.tsx';
import { Plain } from './view/Plain.tsx';
import { Stats } from './view/Stats.tsx';
import type { PerfStats } from './view/Stats.tsx';

const PARAMS = new URLSearchParams(location.search);
/** What the link opened: a set's booklet, the plate to build on, or the desk. */
const START = parseRoute(location.pathname);
/** Where the intro settles: a link to the plate lands there. */
const HOME: View = START.kind === 'build' ? 'sandbox' : 'desk';
/** The mixtape the terminal's `play` puts in. */
const tape = new TapeDeck();

/**
 * Pixel budgets for the desk, sharpest first. Rendering above 1x is what keeps brick edges clean
 * on a retina screen (SMAA alone leaves them soft), so it starts sharp and steps down a budget
 * whenever the frame rate stays under the screen's for a few seconds: under 55 on a 60 Hz
 * screen, under 108 on a 120 Hz one.
 */
const PIXEL_BUDGETS = [CINEMATIC_MAX_PIXELS, 2_200_000, CINEMATIC_WALK_MAX_PIXELS];
const SLOW_FPS = 55;
const SLOW_SECONDS = 3;
/** Share of the screen's refresh rate a frame rate may fall to before it counts as slow. */
const SLOW_SHARE = 0.9;
/** Refresh rates screens come in; the fastest frame rate seen rounds up to one of these. */
const REFRESH_RATES = [60, 75, 90, 120, 144, 165, 240];
/** How many seconds of frame rates the refresh estimate looks back over. */
const PEAK_SECONDS = 10;

/**
 * The screen's refresh rate, guessed from the fastest recent frame rate rounded up to a rate
 * screens come in. A desk that manages 100 on a 120 Hz screen reads as 120, so it counts as slow.
 */
function refreshRateOf(peak: number) {
  return REFRESH_RATES.find((rate) => rate >= peak * 0.97) ?? peak;
}

const screenKey = () => `${screen.width}x${screen.height}@${devicePixelRatio || 1}`;

const windowSize = () => ({ width: innerWidth, height: innerHeight, ratio: devicePixelRatio || 1 });

/**
 * The pixel ratio the desk renders at. It has to be the Canvas's own prop: the Canvas puts its prop
 * back whenever the app re-renders, so a ratio set from inside the scene doesn't last.
 */
function useStageDpr(stats: PerfStats, watching: boolean) {
  // A device saving power (a low battery, a busy CPU) starts at a smaller budget.
  const saving = usePowerSaving();
  const [size, setSize] = useState(windowSize);
  const [level, setLevel] = useState(0);
  useEffect(() => {
    const update = () => setSize(windowSize());
    window.addEventListener('resize', update);
    return () => window.removeEventListener('resize', update);
  }, []);
  useEffect(() => {
    if (!watching || level >= PIXEL_BUDGETS.length - 1) return;
    let slow = 0;
    let recent: number[] = [];
    let shown = screenKey();
    const timer = setInterval(() => {
      // A window moved to another screen may refresh at another rate: start the guess over.
      if (screenKey() !== shown) {
        shown = screenKey();
        recent = [];
        slow = 0;
        return;
      }
      // A hidden tab draws nothing, so its frame rate says nothing.
      if (document.hidden || stats.fps <= 0) {
        slow = 0;
        return;
      }
      recent = [...recent, stats.fps].slice(-PEAK_SECONDS);
      const target = Math.max(SLOW_FPS, refreshRateOf(Math.max(...recent)) * SLOW_SHARE);
      slow = stats.fps < target ? slow + 1 : 0;
      if (slow >= SLOW_SECONDS) setLevel(level + 1);
    }, 1000);
    return () => clearInterval(timer);
  }, [watching, level, stats]);
  const budget = PIXEL_BUDGETS[level] ?? CINEMATIC_WALK_MAX_PIXELS;
  return getCinematicDpr(
    size.width,
    size.height,
    size.ratio,
    saving ? Math.min(budget, POWER_SAVING_MAX_PIXELS) : budget,
  );
}
/** The opening move, unless motion is reduced or `?nointro` asks to skip it. */
const INTRO = !PARAMS.has('nointro') && !matchMedia('(prefers-reduced-motion: reduce)').matches;

const BUILT_KEY = 'portfolio-desk-built-v1';
function hasSeenBuild() {
  try {
    return localStorage.getItem(BUILT_KEY) === '1';
  } catch {
    return false;
  }
}
/**
 * On a first visit the desk builds itself, brick by brick; later visits get the quick intro.
 * `?build` shows the build again.
 */
const BUILD_INTRO = INTRO && (PARAMS.has('build') || !hasSeenBuild());

/** Dark mode is the desk lamp switched off; the system decides until someone clicks it. */
const prefersDark = () => matchMedia('(prefers-color-scheme: dark)').matches;

/** What the pointer is over, shown like DevTools' element tooltip. */
interface Inspected {
  hotspot: Hotspot;
  x: number;
  y: number;
}

export function App() {
  const [plain, setPlain] = useState(() => PARAMS.has('plain'));
  const library = useLDrawLibrary(plain ? [] : PARTS, { baked: BAKED_INDEX });
  const ready = plain || library.status !== 'loading';
  useEffect(() => {
    if (plain) dismissSplash();
    else setSplashMessage('loading bricks');
  }, [plain]);

  const stats = useMemo<PerfStats>(
    () => ({ fps: 0, calls: 0, triangles: 0, pieces: DESK_BRICKS.length }),
    [],
  );
  const terminal = useMemo(
    () => new Terminal(() => ({ pieces: stats.pieces, fps: stats.fps })),
    [stats],
  );
  // Utrecht's sky, for the window and for `weather`.
  const outside = useOutside();
  // The poster: its pictures, the day's first; `poster` and a click flip it.
  // Dressed for the day from the start, so the desk builds with the day's picture.
  const [poster] = useState(() => {
    const first = new Poster();
    first.setOccasion(outside.occasion);
    return first;
  });
  useEffect(() => poster.setOccasion(outside.occasion), [poster, outside.occasion]);
  const levels = useCallback((bands: number) => tape.levels(bands), []);
  const outsideNow = useRef(outside);
  useEffect(() => {
    outsideNow.current = outside;
    terminal.outside = () => outsideNow.current;
    terminal.poster = () => {
      const art = poster.next();
      return art ? { name: art.name, position: poster.position } : 'flipping';
    };
  }, [outside, terminal, poster]);
  const input = useRef<HTMLInputElement>(null);
  const [focused, setFocused] = useState(false);
  // The first visit's intro builds the desk with the camera swinging round it; the quick one
  // opens on the screen as the CRT warms up and pulls back to the whole desk.
  const [view, setView] = useState<View>(
    BUILD_INTRO ? 'build' : INTRO && HOME === 'desk' ? 'screen' : HOME,
  );
  const [booted, setBooted] = useState(false);
  const [project, setProject] = useState<string | null>(START.kind === 'set' ? START.id : null);
  const dpr = useStageDpr(stats, booted && !project);
  const [built, setBuilt] = useState(!BUILD_INTRO);
  const progress = useMemo<BuildProgress>(() => ({ done: BUILD_INTRO ? 0 : 1, skip: false }), []);
  /** Someone typed or clicked during the intro, so it stays where they put it. */
  const touched = useRef(false);
  const settle = useCallback((after: number) => {
    setTimeout(() => {
      if (!touched.current) setView(HOME);
    }, after);
  }, []);
  const onFirstFrame = useCallback(() => {
    dismissSplash();
    if (BUILD_INTRO) return;
    setBooted(true);
    if (INTRO) settle(1400);
  }, [settle]);
  const onBuilt = useCallback(() => {
    setBuilt(true);
    setBooted(true);
    settle(200);
    try {
      localStorage.setItem(BUILT_KEY, '1');
    } catch {
      // Not kept: the next visit builds again.
    }
  }, [settle]);
  // A click or a key while the desk builds finishes it at once.
  useEffect(() => {
    if (built) return;
    const skip = () => {
      progress.skip = true;
    };
    window.addEventListener('pointerdown', skip);
    window.addEventListener('keydown', skip);
    return () => {
      window.removeEventListener('pointerdown', skip);
      window.removeEventListener('keydown', skip);
    };
  }, [built, progress]);
  const [lamp, setLamp] = useState(() => !prefersDark());
  const [waving, setWaving] = useState(false);
  const [inspected, setInspected] = useState<Inspected | null>(null);
  const sandbox = useMemo(() => new SandboxControls(new Sandbox(DESK_ASSEMBLY)), []);
  // The occasions' own parts load only on their days.
  const occasions = useLDrawLibrary(outside.occasion ? OCCASION_PARTS : NO_PARTS, {
    baked: OCCASION_INDEX,
  });
  const deskModels = useMemo(
    () => ({ ...library.models, ...occasions.models }),
    [library.models, occasions.models],
  );
  // Dressed up for the day: the terminal says so, once.
  const announced = useRef(false);
  useEffect(() => {
    if (!outside.occasion || announced.current) return;
    announced.current = true;
    terminal.announce(GREETINGS[outside.occasion]);
  }, [outside.occasion, terminal]);
  const soundOn = useSyncExternalStore(
    (listener) => sound.subscribe(listener),
    () => sound.enabled,
  );
  // A browser only lets sound start from a click or a key: a remembered "on" waits for one.
  useEffect(() => {
    if (!soundOn) return;
    const unlock = () => sound.setEnabled(true);
    window.addEventListener('pointerdown', unlock, { once: true });
    window.addEventListener('keydown', unlock, { once: true });
    return () => {
      window.removeEventListener('pointerdown', unlock);
      window.removeEventListener('keydown', unlock);
    };
  }, [soundOn]);
  // The lamp's switch clicks, and an opened box thumps; not on the way in.
  const switched = useRef(lamp);
  useEffect(() => {
    if (switched.current !== lamp) sound.play('lamp');
    switched.current = lamp;
  }, [lamp]);
  useEffect(() => {
    if (project) sound.play('open');
  }, [project]);
  // The address bar follows what is open, and Back and Forward move between them.
  useEffect(() => {
    // Not while the desk builds itself: the link's own route waits for it.
    if (view === 'build' && !project) return;
    navigate(
      project
        ? { kind: 'set', id: project }
        : view === 'sandbox'
          ? { kind: 'build' }
          : { kind: 'desk' },
    );
  }, [project, view]);
  useEffect(() => {
    const pop = () => {
      const route = parseRoute(location.pathname);
      touched.current = true;
      setProject(route.kind === 'set' ? route.id : null);
      setView((current) =>
        route.kind === 'build' ? 'sandbox' : current === 'sandbox' ? 'desk' : current,
      );
    };
    window.addEventListener('popstate', pop);
    return () => window.removeEventListener('popstate', pop);
  }, []);
  const startBuilding = useCallback(() => {
    touched.current = true;
    input.current?.blur();
    setInspected(null);
    setView('sandbox');
  }, []);

  const apply = useCallback(
    (effects: Effect[]) => {
      for (const effect of effects) {
        if (effect.type === 'open-project') setTimeout(() => setProject(effect.id), 450);
        else if (effect.type === 'lamp') setLamp((on) => effect.on ?? !on);
        else if (effect.type === 'link') {
          // An email address goes to the mail app; anything else opens in a new tab.
          if (effect.url.startsWith('mailto:')) location.href = effect.url;
          else window.open(effect.url, '_blank', 'noreferrer');
        } else if (effect.type === 'sandbox') setTimeout(startBuilding, 350);
        else if (effect.type === 'desk') {
          touched.current = true;
          input.current?.blur();
          setView('desk');
        } else if (effect.type === 'music') {
          if (effect.track === null) tape.stop();
          else tape.play(effect.track);
        }
      }
    },
    [startBuilding],
  );

  // Over something the canvas answers a click on (a hotspot, a link on the screen) the pointer
  // is the hand. It belongs to the view it was found in: when the camera moves on, it goes.
  const [pointingIn, setPointingIn] = useState<View | null>(null);
  const pointing = pointingIn === view;
  const setPointing = (on: boolean) => setPointingIn(on ? view : null);

  const focusTerminal = useCallback(() => {
    touched.current = true;
    input.current?.focus({ preventScroll: true });
    setInspected(null);
    setView('screen');
  }, []);

  // A project opened from the terminal closes back onto the picker, on that project, so the
  // next one is a keypress away. One opened from the desk closes back onto the desk.
  const closeProject = useCallback(() => {
    if (view === 'screen' && project) {
      terminal.openMenu();
      terminal.highlight(terminal.menu?.ids.indexOf(project) ?? -1);
      focusTerminal();
    }
    setProject(null);
  }, [focusTerminal, project, terminal, view]);

  const onPick = useCallback(
    (hotspot: Hotspot) => {
      touched.current = true;
      if (hotspot.action === 'focus') return focusTerminal();
      apply(terminal.exec(hotspot.action));
      // The floppies put up the project picker: zoom in on it.
      if (terminal.menu) focusTerminal();
    },
    [apply, focusTerminal, terminal],
  );
  /** Picking a thing on the desk, by pointer or by its tag: the figure waves, and it happens. */
  const pickHotspot = useCallback(
    (hotspot: Hotspot) => {
      // The poster ignores clicks while it is still turning to the last one's picture.
      if (hotspot.id === 'poster' && poster.flipping) return;
      setWaving(true);
      setTimeout(() => setWaving(false), 1600);
      if (hotspot.action === 'build') startBuilding();
      else onPick(hotspot);
      // The window turns the camera to look out of it.
      if (hotspot.id === 'window') setView('window');
    },
    [onPick, poster, startBuilding],
  );

  // The tags naming what can be clicked: shown for a moment once the desk first stands, and when
  // a finger taps its empty space; always while Tab is on one.
  const remote = useMemo(() => new DeskRemote(), []);
  const [tagsShown, setTagsShown] = useState(false);
  const tagTimer = useRef<ReturnType<typeof setTimeout>>(undefined);
  const flashTags = useCallback((ms: number) => {
    setTagsShown(true);
    clearTimeout(tagTimer.current);
    tagTimer.current = setTimeout(() => setTagsShown(false), ms);
  }, []);
  const toured = useRef(false);
  useEffect(() => {
    if (toured.current || !booted || view !== 'desk') return;
    toured.current = true;
    flashTags(4500);
  }, [booted, view, flashTags]);

  // Zoomed in on the screen, a mouse wheel or a trackpad scrolls the terminal: the deltas add up,
  // a row for every so many pixels, so a trackpad's many small ones scroll smoothly.
  useEffect(() => {
    if (view !== 'screen') return;
    let owed = 0;
    const ROW = 36;
    const wheel = (event: WheelEvent) => {
      if (project) return;
      owed += event.deltaMode === 1 ? event.deltaY * ROW : event.deltaY;
      const rows = Math.trunc(owed / ROW);
      if (!rows) return;
      owed -= rows * ROW;
      terminal.scrollBy(rows);
    };
    window.addEventListener('wheel', wheel, { passive: true });
    return () => window.removeEventListener('wheel', wheel);
  }, [view, project, terminal]);

  // Typing anywhere goes to the terminal; Escape steps back out to the desk.
  useEffect(() => {
    const key = (event: KeyboardEvent) => {
      if (project || plain) return;
      if (view === 'sandbox') {
        if (event.metaKey || event.ctrlKey || event.altKey) return;
        const keys: Record<string, () => void> = {
          Escape: () => setView('desk'),
          r: () => sandbox.turn(),
          c: () => sandbox.recolor(event.shiftKey ? -1 : 1),
          z: () => sandbox.undo(),
          Backspace: () => sandbox.undo(),
        };
        const action = keys[event.key.length === 1 ? event.key.toLowerCase() : event.key];
        const digit = Number(event.key);
        if (action) action();
        else if (Number.isInteger(digit) && digit > 0) sandbox.pick(digit - 1);
        else return;
        event.preventDefault();
        return;
      }
      // The picker takes its keys first (the terminal's own input handles them when focused).
      if (event.defaultPrevented) return;
      if (terminal.menu && !event.metaKey && !event.ctrlKey && !event.altKey) {
        const picked = terminal.menuKey(event.key);
        if (picked) {
          event.preventDefault();
          focusTerminal();
          apply(picked);
          return;
        }
      }
      if (event.key === 'Escape') {
        touched.current = true;
        input.current?.blur();
        setView('desk');
        return;
      }
      // Space on a focused button presses it; only typing elsewhere goes to the terminal.
      if (
        event.target instanceof HTMLElement &&
        event.target.closest('input, textarea, button, a') &&
        (event.key === ' ' || event.target.closest('input, textarea'))
      )
        return;
      if (event.key.length === 1 && !event.metaKey && !event.ctrlKey && !event.altKey) {
        event.preventDefault();
        focusTerminal();
        terminal.type(event.key);
        sound.play('key');
      }
    };
    window.addEventListener('keydown', key);
    return () => window.removeEventListener('keydown', key);
  }, [apply, focusTerminal, plain, project, terminal, view, sandbox]);

  if (plain) return <Plain visible onDesk={() => setPlain(false)} />;

  const open = PROJECTS.find((entry) => entry.id === project);
  return (
    <div className={`desk ${lamp ? 'lamp-on' : 'lamp-off'} ${booted ? 'booted' : ''}`}>
      {ready && (
        <Canvas
          shadows
          dpr={dpr}
          // Behind an open booklet nothing needs to move: the desk draws only when it must (a
          // resize), which saves the battery and keeps its resolution steady behind the backdrop.
          frameloop={open ? 'demand' : 'always'}
          style={{
            cursor: pointing
              ? 'pointer'
              : view === 'screen'
                ? 'text'
                : view === 'sandbox'
                  ? 'crosshair'
                  : undefined,
          }}
          // On the screen, a click is a click into the terminal: it keeps the typing focus
          // (a mousedown would take it) or gives it back.
          onMouseDown={(event) => {
            if (view === 'screen' && focused) event.preventDefault();
          }}
          onClick={() => {
            if (view === 'screen') focusTerminal();
          }}
          camera={{ fov: 34, near: 0.1, far: 400, position: [10, 20, 50] }}
          gl={{ antialias: false }}
          role="img"
          aria-label="A desk built from bricks: a monitor running a terminal, a keyboard, a lamp, a rubber duck and a pile of boxed sets, one per project."
          onPointerMissed={() => {
            setInspected(null);
            if (view === 'window') setView('desk');
            // A finger tapping the desk's empty space is looking for what to tap.
            if (lastPointer === 'touch') flashTags(3500);
          }}
        >
          <DeskScene
            building={BUILD_INTRO}
            built={built}
            progress={progress}
            onBuilt={onBuilt}
            booted={booted}
            onFirstFrame={onFirstFrame}
            models={deskModels}
            terminal={terminal}
            focused={focused}
            view={view}
            lamp={lamp}
            waving={waving}
            stats={stats}
            sandbox={sandbox}
            onHover={(hotspot, event) => {
              setPointing(Boolean(hotspot));
              setInspected(
                hotspot && event
                  ? { hotspot, x: event.nativeEvent.clientX, y: event.nativeEvent.clientY }
                  : null,
              );
            }}
            onTerminal={apply}
            onPoint={setPointing}
            onPick={pickHotspot}
            remote={remote}
            outside={outside}
            poster={poster}
            levels={levels}
          />
        </Canvas>
      )}

      {/* The terminal's real input: it takes the typing (and brings up a phone's keyboard). */}
      <input
        ref={input}
        className="terminal-input"
        aria-label="Terminal: type a command, such as help"
        autoCapitalize="off"
        autoComplete="off"
        autoCorrect="off"
        spellCheck={false}
        onFocus={() => setFocused(true)}
        onBlur={() => setFocused(false)}
        onInput={(event) => {
          const field = event.currentTarget;
          if (field.value) {
            terminal.type(field.value);
            sound.play('key', { detune: Math.random() * 2 - 1 });
          }
          field.value = '';
        }}
        onKeyDown={(event) => {
          const picked = terminal.menuKey(event.key);
          if (picked) {
            event.preventDefault();
            sound.play('key');
            apply(picked);
            return;
          }
          const actions: Partial<Record<string, () => void>> = {
            Enter: () => apply(terminal.submit()),
            Backspace: () => terminal.backspace(),
            ArrowLeft: () => terminal.move(-1),
            ArrowRight: () => terminal.move(1),
            ArrowUp: () => terminal.recall(-1),
            ArrowDown: () => terminal.recall(1),
            Tab: () => terminal.complete(),
            PageUp: () => terminal.scrollBy(-6),
            PageDown: () => terminal.scrollBy(6),
          };
          // Tab completes what is typed; with nothing typed it moves on, so focus never gets stuck.
          const completing = event.key === 'Tab' && !event.shiftKey && terminal.input.trim() !== '';
          const action = event.key === 'Tab' && !completing ? undefined : actions[event.key];
          if (action) sound.play('key', { detune: event.key === 'Enter' ? -5 : 0 });
          // Ctrl+L, or Cmd+K as in macOS terminals, clears the screen.
          if ((event.key === 'l' && event.ctrlKey) || (event.key === 'k' && event.metaKey)) {
            event.preventDefault();
            apply(terminal.exec('clear'));
          } else if (event.key === 'c' && event.ctrlKey && !event.metaKey && !event.altKey) {
            event.preventDefault();
            sound.play('key');
            terminal.interrupt();
          } else if (action) {
            event.preventDefault();
            action();
          }
        }}
      />

      <header className="topbar">
        <span className="brand">
          <span className="dot" aria-hidden />
          lars<span className="muted">.dev</span>
        </span>
        <nav aria-label="Views">
          {view === 'screen' || view === 'sandbox' || view === 'window' ? (
            <button type="button" onClick={() => setView('desk')}>
              ← desk
            </button>
          ) : (
            <button type="button" onClick={focusTerminal}>
              {'>_ terminal'}
            </button>
          )}
          <button
            type="button"
            onClick={() => {
              terminal.openMenu();
              focusTerminal();
            }}
          >
            projects
          </button>
          <button
            type="button"
            onClick={() => {
              apply(terminal.exec('contact'));
              focusTerminal();
            }}
          >
            say hi
          </button>
          {view !== 'sandbox' && (
            <button type="button" onClick={startBuilding}>
              build
            </button>
          )}
          <button type="button" aria-pressed={!lamp} onClick={() => setLamp((on) => !on)}>
            {lamp ? 'lamp off' : 'lamp on'}
          </button>
          <button
            type="button"
            aria-label="Sound"
            aria-pressed={soundOn}
            onClick={() => sound.setEnabled(!soundOn)}
          >
            {soundOn ? 'sound off' : 'sound on'}
          </button>
          <button type="button" onClick={() => setPlain(true)}>
            reader view
          </button>
        </nav>
      </header>

      {/* Not over the screen while it's being read or typed on. */}
      {inspected && view === 'desk' && (
        <div
          className="inspector"
          style={{ left: inspected.x + 14, top: inspected.y + 14 }}
          role="status"
        >
          <code>{inspected.hotspot.selector}</code>
          <span>
            {piecesIn(inspected.hotspot.box)} pieces ·{' '}
            {inspected.hotspot.box.x[1] - inspected.hotspot.box.x[0]} ×{' '}
            {inspected.hotspot.box.z[1] - inspected.hotspot.box.z[0]} studs
          </span>
        </div>
      )}

      {ready && <Stats stats={stats} />}
      {view === 'sandbox' ? (
        <SandboxPanel controls={sandbox} />
      ) : (
        <p className="hint" aria-hidden>
          {view === 'screen'
            ? 'type, or click what glows · tab completes · esc for the desk'
            : 'click anything on the desk, or just start typing · tab shows what does something'}
        </p>
      )}

      {ready && built && view === 'desk' && !open && (
        <DeskTags remote={remote} shown={tagsShown} onPick={pickHotspot} />
      )}
      <Plain visible={false} />
      {/* A game built on the engine opens the engine's booklet, at its chapter. */}
      {open && (
        <Booklet
          key={open.id}
          project={bookletOf(open)}
          chapter={open.series ? open.id : undefined}
          onClose={closeProject}
        />
      )}
    </div>
  );
}
