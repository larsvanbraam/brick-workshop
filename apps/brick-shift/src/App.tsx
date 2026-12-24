import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { Canvas } from '@react-three/fiber';
import { useLDrawLibrary } from '@brick-workshop/render/ldraw';
import { MINIFIG_BODY } from '@brick-workshop/render/minifig-parts';
import { Loader } from '@brick-workshop/render/loader';
import { dismissSplash } from '@brick-workshop/render/splash';
import { FrameGovernor } from '@brick-workshop/render/governor-view';
import { usePowerSaving } from '@brick-workshop/render/power-saving';
import { SLAB_PART_IDS, buildChamber } from './chambers/builder.ts';
import type { ChamberSpec } from './chambers/builder.ts';
import { CHAMBERS, SANDBOX } from './chambers/chambers.ts';
import { chamberName, endlessRoom, roomDepth } from './chambers/endless.ts';
import { Game } from './game/game.ts';
import { StudBot, newStudBotMemory } from './game/studbot.ts';
import type { StudBotMemory } from './game/studbot.ts';
import { StudBotSays } from './view/StudBot.tsx';
import type { GameEvent } from './game/game.ts';
import { Stage } from './view/Stage.tsx';
import type { CameraMode } from './view/Stage.tsx';
import { Hud } from './view/Hud.tsx';
import { Input } from './view/input.ts';
import { Backdrop, ClearMenu, PauseMenu, TitleMenu } from './view/Menus.tsx';
import type { MenuShared } from './view/Menus.tsx';

const PROGRESS_KEY = 'brick-shift-progress-v1';
const CAMERA_KEY = 'brick-shift-camera-v1';
const BEST_KEY = 'brick-shift-endless-best-v1';
const ROBOT_KEY = 'brick-shift-robot-v1';

function loadBest(): number {
  try {
    const value = Number(localStorage.getItem(BEST_KEY));
    return Number.isInteger(value) && value > 0 ? value : 0;
  } catch {
    return 0;
  }
}

function saveBest(best: number) {
  try {
    localStorage.setItem(BEST_KEY, String(best));
  } catch {
    // Not kept.
  }
}

const newSeed = () => Math.floor(Math.random() * 2 ** 31);

function loadCleared(): string[] {
  try {
    const value = JSON.parse(localStorage.getItem(PROGRESS_KEY) ?? '[]');
    return Array.isArray(value) ? value.filter((entry) => typeof entry === 'string') : [];
  } catch {
    return [];
  }
}

function saveCleared(cleared: string[]) {
  try {
    localStorage.setItem(PROGRESS_KEY, JSON.stringify(cleared));
  } catch {
    // Progress just isn't kept where storage is blocked.
  }
}

/** Every part any chamber, the minifigure or a pocket brick uses, loaded once up front. */
const PARTS = (() => {
  const ids = new Set<string>(MINIFIG_BODY);
  for (const spec of [SANDBOX, ...CHAMBERS]) {
    const chamber = buildChamber(spec);
    for (const piece of chamber.pieces) ids.add(piece.partId);
    for (const group of chamber.groups) for (const piece of group.pieces) ids.add(piece.partId);
    for (const plate of chamber.plates) for (const piece of plate.pieces) ids.add(piece.partId);
    for (const device of [...chamber.buttons, ...chamber.beams, ...chamber.receivers])
      for (const piece of device.pieces) ids.add(piece.partId);
    for (const piece of [...chamber.phases.a, ...chamber.phases.b]) ids.add(piece.partId);
  }
  // Generated rooms fill their slabs from the same lists, with any of the sizes.
  for (const id of [...SLAB_PART_IDS, '3022', '3020', '87079', '3003']) ids.add(id);
  return [...ids];
})();

const ALL = [...CHAMBERS, SANDBOX];

/** `?debug` plays without the pointer lock and puts the game on `window.shift`, for tests. */
const PARAMS = new URLSearchParams(location.search);
const DEBUG = (import.meta.env.DEV || import.meta.env.MODE === 'bench') && PARAMS.has('debug');
/** `?endless=<seed>&room=<n>` opens a room of the endless run directly. */
const START_SEED = PARAMS.has('endless') ? Number(PARAMS.get('endless')) || 1 : null;
const START =
  START_SEED !== null
    ? endlessRoom(START_SEED, Math.max(1, Number(PARAMS.get('room')) || 1))
    : (ALL.find((spec) => spec.id === PARAMS.get('chamber')) ?? null);

function Play({
  spec,
  models,
  shared,
  onCleared,
  onExit,
  next,
  input,
  locked,
  memory,
}: {
  spec: ChamberSpec;
  models: Record<string, import('three').Group>;
  shared: MenuShared;
  onCleared: (id: string) => void;
  onExit: () => void;
  next: ChamberSpec | null;
  input: Input;
  locked: boolean;
  memory: StudBotMemory;
}) {
  const { camera, onCamera } = shared;
  // A device saving power (a low battery, a busy CPU) draws at 1x.
  const saving = usePowerSaving();
  const [attempt, setAttempt] = useState(0);
  const game = useMemo(() => new Game(buildChamber(spec)), [spec, attempt]); // eslint-disable-line react-hooks/exhaustive-deps
  const robot = useMemo(
    () => new StudBot(spec.id, roomDepth(spec), memory, Math.random, game.player.up),
    [game, spec, memory],
  ); // Which run of the chamber was cleared: a restart makes a new game, which isn't.
  const [clearedGame, setClearedGame] = useState<Game | null>(null);
  const complete = clearedGame === game;

  const paused = !locked && !complete && !DEBUG;
  input.enabled = (locked || DEBUG) && !complete;
  if (DEBUG) (window as unknown as { shift: unknown }).shift = { game, input };

  const onEvent = useCallback(
    (event: GameEvent) => {
      robot.hear(event);
      if (event.type === 'complete') {
        setClearedGame(game);
        onCleared(spec.id);
        if (document.pointerLockElement) document.exitPointerLock();
      }
    },
    [game, robot, onCleared, spec.id],
  );

  useEffect(() => {
    const key = (event: KeyboardEvent) => {
      if (event.code === 'KeyV') onCamera(camera === 'first' ? 'third' : 'first');
    };
    window.addEventListener('keydown', key);
    return () => window.removeEventListener('keydown', key);
  }, [camera, onCamera]);

  return (
    <>
      <Canvas
        camera={{ fov: 72, near: 0.05, far: 300 }}
        gl={{ antialias: false }}
        dpr={saving ? 1 : [1, 1.5]}
        aria-label={`Brick Shift: ${spec.title}`}
      >
        <FrameGovernor />
        <Stage
          game={game}
          input={input}
          models={models}
          camera={camera}
          onEvent={onEvent}
          paused={paused}
        />
      </Canvas>
      <Hud key={attempt} game={game} title={chamberName(spec)} intro={spec.intro} />
      {shared.robot && <StudBotSays game={game} robot={robot} paused={paused} />}
      {paused && (
        <PauseMenu
          spec={spec}
          started={game.time > 0}
          onResume={() => input.lock()}
          onRestart={() => {
            setAttempt((n) => n + 1);
            input.lock();
          }}
          onExit={onExit}
          shared={shared}
        />
      )}
      {complete && (
        <ClearMenu
          spec={spec}
          next={next}
          onNext={() => next && shared.onPick(next)}
          onAgain={() => {
            setAttempt((n) => n + 1);
            input.lock();
          }}
          onExit={onExit}
          shared={shared}
        />
      )}
    </>
  );
}

export function App() {
  const library = useLDrawLibrary(PARTS);
  const saving = usePowerSaving();
  const [cleared, setCleared] = useState(loadCleared);
  const [current, setCurrent] = useState<ChamberSpec | null>(START);
  const [best, setBest] = useState(loadBest);
  const [seed, setSeed] = useState(() => START_SEED ?? newSeed());
  const [camera, setCamera] = useState<CameraMode>(() => {
    try {
      return localStorage.getItem(CAMERA_KEY) === 'first' ? 'first' : 'third';
    } catch {
      return 'third';
    }
  });
  const [robotOn, setRobotOn] = useState(() => {
    try {
      return localStorage.getItem(ROBOT_KEY) !== 'off';
    } catch {
      return true;
    }
  });
  // What S.T.U.D. remembers for the visit: falls so far, and the things it has explained.
  const robotMemory = useMemo(() => newStudBotMemory(), []);
  const ready = library.status !== 'loading';
  useEffect(() => {
    if (ready) dismissSplash();
  }, [ready]);

  // One element holds the mouse for the whole visit, title included, so a menu click that
  // starts a chamber can capture the mouse at once (browsers only allow it during a click).
  const input = useMemo(() => new Input(), []);
  const host = useRef<HTMLDivElement>(null);
  const [locked, setLocked] = useState(false);
  useEffect(() => {
    const element = host.current;
    if (!element) return;
    input.attach(element);
    const change = () => setLocked(document.pointerLockElement === element);
    document.addEventListener('pointerlockchange', change);
    return () => {
      input.detach();
      document.removeEventListener('pointerlockchange', change);
      if (document.pointerLockElement === element) document.exitPointerLock();
    };
  }, [input]);

  const changeCamera = useCallback((mode: CameraMode) => {
    setCamera(mode);
    try {
      localStorage.setItem(CAMERA_KEY, mode);
    } catch {
      // Not kept.
    }
  }, []);

  const onCleared = useCallback((id: string) => {
    const depth = Number(id.startsWith('endless-') ? id.slice('endless-'.length) : 0);
    if (depth) {
      setBest((most) => {
        if (depth <= most) return most;
        saveBest(depth);
        return depth;
      });
      return;
    }
    setCleared((list) => {
      if (list.includes(id)) return list;
      const next = [...list, id];
      saveCleared(next);
      return next;
    });
  }, []);

  const shared: MenuShared = {
    cleared,
    camera,
    onCamera: changeCamera,
    robot: robotOn,
    onRobot: (on) => {
      setRobotOn(on);
      try {
        localStorage.setItem(ROBOT_KEY, on ? 'on' : 'off');
      } catch {
        // Not kept.
      }
    },
    onPick: (spec) => {
      if (!DEBUG) input.lock();
      setCurrent(spec);
    },
    onResetProgress: () => {
      setCleared([]);
      saveCleared([]);
      setBest(0);
      saveBest(0);
    },
    best,
    onEndless: () => {
      const run = newSeed();
      setSeed(run);
      if (!DEBUG) input.lock();
      setCurrent(endlessRoom(run, 1));
    },
  };

  const index = current ? ALL.indexOf(current) : -1;
  const depth = current ? roomDepth(current) : 0;
  const next = depth
    ? endlessRoom(seed, depth + 1)
    : index >= 0 && index < CHAMBERS.length - 1
      ? CHAMBERS[index + 1]
      : null;
  return (
    <div className="play" ref={host}>
      {!ready ? (
        <Loader label="Loading bricks…" />
      ) : !current ? (
        <>
          <Canvas
            camera={{ fov: 60, near: 0.05, far: 300 }}
            gl={{ antialias: false }}
            dpr={saving ? 1 : [1, 1.5]}
            aria-hidden
          >
            <FrameGovernor />
            <Backdrop models={library.models} />
          </Canvas>
          <TitleMenu shared={shared} />
        </>
      ) : (
        <Play
          key={current.id}
          spec={current}
          models={library.models}
          shared={shared}
          onCleared={onCleared}
          onExit={() => setCurrent(null)}
          next={next}
          input={input}
          locked={locked}
          memory={robotMemory}
        />
      )}
    </div>
  );
}
