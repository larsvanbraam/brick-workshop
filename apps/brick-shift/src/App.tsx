import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { Canvas } from '@react-three/fiber';
import { useLDrawLibrary } from '@brick-workshop/render/ldraw';
import { MINIFIG_BODY } from '@brick-workshop/render/minifig-parts';
import { Loader } from '@brick-workshop/render/loader';
import { dismissSplash } from '@brick-workshop/render/splash';
import { buildChamber } from './chambers/builder.ts';
import type { ChamberSpec } from './chambers/builder.ts';
import { CHAMBERS, SANDBOX } from './chambers/chambers.ts';
import { Game } from './game/game.ts';
import type { GameEvent } from './game/game.ts';
import { Stage } from './view/Stage.tsx';
import type { CameraMode } from './view/Stage.tsx';
import { Hud } from './view/Hud.tsx';
import { Input } from './view/input.ts';
import { Backdrop, ClearMenu, PauseMenu, TitleMenu } from './view/Menus.tsx';
import type { MenuShared } from './view/Menus.tsx';

const PROGRESS_KEY = 'brick-shift-progress-v1';
const CAMERA_KEY = 'brick-shift-camera-v1';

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
  }
  for (const id of ['3022', '3020', '87079', '3003']) ids.add(id);
  return [...ids];
})();

const ALL = [...CHAMBERS, SANDBOX];

/** `?debug` plays without the pointer lock and puts the game on `window.shift`, for tests. */
const PARAMS = new URLSearchParams(location.search);
const DEBUG = import.meta.env.DEV && PARAMS.has('debug');
const START = ALL.find((spec) => spec.id === PARAMS.get('chamber')) ?? null;

function Play({
  spec,
  models,
  shared,
  onCleared,
  onExit,
  next,
}: {
  spec: ChamberSpec;
  models: Record<string, import('three').Group>;
  shared: MenuShared;
  onCleared: (id: string) => void;
  onExit: () => void;
  next: ChamberSpec | null;
}) {
  const { camera, onCamera } = shared;
  const [attempt, setAttempt] = useState(0);
  const game = useMemo(() => new Game(buildChamber(spec)), [spec, attempt]); // eslint-disable-line react-hooks/exhaustive-deps
  const input = useMemo(() => new Input(), []);
  const host = useRef<HTMLDivElement>(null);
  const [locked, setLocked] = useState(false);
  const [started, setStarted] = useState(false);
  // Which run of the chamber was cleared: a restart makes a new game, which isn't.
  const [clearedGame, setClearedGame] = useState<Game | null>(null);
  const complete = clearedGame === game;

  useEffect(() => {
    const element = host.current;
    if (!element) return;
    input.attach(element);
    const change = () => {
      const now = document.pointerLockElement === element;
      setLocked(now);
      if (now) setStarted(true);
    };
    document.addEventListener('pointerlockchange', change);
    return () => {
      input.detach();
      document.removeEventListener('pointerlockchange', change);
      if (document.pointerLockElement === element) document.exitPointerLock();
    };
  }, [input]);

  const paused = !locked && !complete && !DEBUG;
  input.enabled = (locked || DEBUG) && !complete;
  if (DEBUG) (window as unknown as { shift: unknown }).shift = { game, input };

  const onEvent = useCallback(
    (event: GameEvent) => {
      if (event.type === 'complete') {
        setClearedGame(game);
        onCleared(spec.id);
        if (document.pointerLockElement) document.exitPointerLock();
      }
    },
    [game, onCleared, spec.id],
  );

  useEffect(() => {
    const key = (event: KeyboardEvent) => {
      if (event.code === 'KeyV') onCamera(camera === 'first' ? 'third' : 'first');
    };
    window.addEventListener('keydown', key);
    return () => window.removeEventListener('keydown', key);
  }, [camera, onCamera]);

  return (
    <div className="play" ref={host}>
      <Canvas
        camera={{ fov: 72, near: 0.05, far: 300 }}
        gl={{ antialias: false }}
        dpr={[1, 1.5]}
        aria-label={`Brick Shift: ${spec.title}`}
      >
        <Stage
          game={game}
          input={input}
          models={models}
          camera={camera}
          onEvent={onEvent}
          paused={paused}
        />
      </Canvas>
      <Hud
        key={attempt}
        game={game}
        title={`${spec.id === 'sandbox' ? '' : `${spec.id} · `}${spec.title}`}
        intro={spec.intro}
      />
      {paused && (
        <PauseMenu
          spec={spec}
          started={started}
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
    </div>
  );
}

export function App() {
  const library = useLDrawLibrary(PARTS);
  const [cleared, setCleared] = useState(loadCleared);
  const [current, setCurrent] = useState<ChamberSpec | null>(START);
  const [camera, setCamera] = useState<CameraMode>(() => {
    try {
      return localStorage.getItem(CAMERA_KEY) === 'first' ? 'first' : 'third';
    } catch {
      return 'third';
    }
  });
  const ready = library.status !== 'loading';
  useEffect(() => {
    if (ready) dismissSplash();
  }, [ready]);

  const changeCamera = useCallback((mode: CameraMode) => {
    setCamera(mode);
    try {
      localStorage.setItem(CAMERA_KEY, mode);
    } catch {
      // Not kept.
    }
  }, []);

  const onCleared = useCallback((id: string) => {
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
    onPick: setCurrent,
    onResetProgress: () => {
      setCleared([]);
      saveCleared([]);
    },
  };

  if (!ready) return <Loader label="Loading bricks…" />;
  if (!current)
    return (
      <div className="play">
        <Canvas
          camera={{ fov: 60, near: 0.05, far: 300 }}
          gl={{ antialias: false }}
          dpr={[1, 1.5]}
          aria-hidden
        >
          <Backdrop models={library.models} />
        </Canvas>
        <TitleMenu shared={shared} />
      </div>
    );
  const index = ALL.indexOf(current);
  const next = index >= 0 && index < CHAMBERS.length - 1 ? CHAMBERS[index + 1] : null;
  return (
    <Play
      key={current.id}
      spec={current}
      models={library.models}
      shared={shared}
      onCleared={onCleared}
      onExit={() => setCurrent(null)}
      next={next}
    />
  );
}
