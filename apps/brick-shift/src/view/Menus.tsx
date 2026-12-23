import { useEffect, useRef, useState } from 'react';
import type { CSSProperties, ReactNode } from 'react';
import { useFrame } from '@react-three/fiber';
import { EffectComposer, ToneMapping, Vignette } from '@react-three/postprocessing';
import { ToneMappingMode } from 'postprocessing';
import type { Group } from 'three';
import { AMBIENT_OCCLUSION } from '@brick-workshop/render/cinematic-look';
import { Finish, ScaledBloom } from '@brick-workshop/render/finish-view';
import { scaledRenderPass } from '@brick-workshop/render/resolution';
import { Logo, logoLetters } from '@brick-workshop/game/Logo.tsx';
import { MenuPage } from '@brick-workshop/game/MenuPage.tsx';
import { Key } from '@brick-workshop/game/input-hint.tsx';
import { useArrowNav } from '@brick-workshop/game/arrow-nav.ts';
import { buildChamber } from '../chambers/builder.ts';
import type { ChamberSpec } from '../chambers/builder.ts';
import { CHAMBERS, SANDBOX } from '../chambers/chambers.ts';
import { chamberName, roomDepth } from '../chambers/endless.ts';
import { Pieces } from './Pieces.tsx';
import { Environment, Lights } from './Stage.tsx';
import type { CameraMode } from './Stage.tsx';

export const TITLE = 'Brick Shift';
export const TAGLINE = 'Gravity follows the studs under your feet.';

type Page = 'chambers' | 'controls' | 'settings';
const PAGE_TITLES: Record<Page, string> = {
  chambers: 'Chambers',
  controls: 'Controls',
  settings: 'Settings',
};

/** Whether the bricks have already dropped in once on this page: later visits get a quick fade. */
let introShown = false;

export const isUnlocked = (index: number, cleared: readonly string[]) =>
  index === 0 || CHAMBERS.slice(0, index).every((spec) => cleared.includes(spec.id));

/** The first chamber not yet cleared, or the last one. */
export const nextChamber = (cleared: readonly string[]) =>
  CHAMBERS.find((spec) => !cleared.includes(spec.id)) ?? CHAMBERS[CHAMBERS.length - 1];

/** Esc closes an open page before anything else hears it. */
function useEscapeCloses(page: Page | null, close: () => void) {
  useEffect(() => {
    if (!page) return;
    const keydown = (event: KeyboardEvent) => {
      if (event.code !== 'Escape') return;
      event.preventDefault();
      event.stopPropagation();
      close();
    };
    window.addEventListener('keydown', keydown, true);
    return () => window.removeEventListener('keydown', keydown, true);
  }, [page, close]);
}

export interface MenuShared {
  cleared: string[];
  camera: CameraMode;
  onCamera: (mode: CameraMode) => void;
  /** Whether S.T.U.D., the robot, talks you through the chambers. */
  robot: boolean;
  onRobot: (on: boolean) => void;
  onPick: (spec: ChamberSpec) => void;
  onResetProgress: () => void;
  /** The deepest room of the endless run reached, 0 before any. */
  best: number;
  /** Starts a new endless run. */
  onEndless: () => void;
}

function Chambers({ cleared, onPick }: Pick<MenuShared, 'cleared' | 'onPick'>) {
  return (
    <div className="chamber-grid">
      {CHAMBERS.map((spec, index) => (
        <button
          key={spec.id}
          type="button"
          className="chamber-card"
          disabled={!isUnlocked(index, cleared)}
          data-cleared={cleared.includes(spec.id) ? '' : undefined}
          onClick={() => onPick(spec)}
        >
          <span className="chamber-number">{spec.id}</span>
          <span className="chamber-title">{spec.title}</span>
          {cleared.includes(spec.id) && <span className="chamber-tick">✓</span>}
        </button>
      ))}
      <button type="button" className="chamber-card sandbox" onClick={() => onPick(SANDBOX)}>
        <span className="chamber-number">∞</span>
        <span className="chamber-title">{SANDBOX.title}</span>
      </button>
    </div>
  );
}

const CONTROLS: [string, string][] = [
  ['W A S D', 'Walk (Shift runs)'],
  ['Mouse', 'Look'],
  ['Space', 'Jump'],
  ['Click', 'Snap a pocket brick on, or set a cube down'],
  ['Right-click', 'Take a brick back, or pick up a cube'],
  ['Q · E · wheel · 1–3', 'Choose a pocket brick'],
  ['R', 'Recall every pocket brick'],
  ['V', 'Switch camera'],
  ['H', 'Show the chamber’s hint'],
  ['Esc', 'Pause'],
];

function Controls() {
  return (
    <dl className="shift-controls">
      {CONTROLS.map(([keys, what]) => (
        <div key={keys}>
          <dt>
            <kbd>{keys}</kbd>
          </dt>
          <dd>{what}</dd>
        </div>
      ))}
    </dl>
  );
}

function Settings({
  camera,
  onCamera,
  onResetProgress,
  cleared,
  robot,
  onRobot,
}: Pick<MenuShared, 'camera' | 'onCamera' | 'onResetProgress' | 'cleared' | 'robot' | 'onRobot'>) {
  const [confirm, setConfirm] = useState(false);
  return (
    <div className="shift-settings">
      <div className="shift-setting">
        <span>Camera</span>
        <div className="shift-choices">
          {(['third', 'first'] as const).map((mode) => (
            <button
              key={mode}
              type="button"
              className="toggle"
              aria-pressed={camera === mode}
              onClick={() => onCamera(mode)}
            >
              {mode === 'first' ? 'First person' : 'Behind'}
            </button>
          ))}
        </div>
      </div>
      <div className="shift-setting">
        <span>S.T.U.D., the robot</span>
        <div className="shift-choices">
          {([true, false] as const).map((on) => (
            <button
              key={String(on)}
              type="button"
              className="toggle"
              aria-pressed={robot === on}
              onClick={() => onRobot(on)}
            >
              {on ? 'Chatty' : 'Quiet'}
            </button>
          ))}
        </div>
      </div>
      <div className="shift-setting">
        <span>
          Progress · {cleared.length} of {CHAMBERS.length} cleared
        </span>
        <div className="shift-choices">
          {confirm ? (
            <>
              <button
                type="button"
                className="toggle danger"
                onClick={() => {
                  onResetProgress();
                  setConfirm(false);
                }}
              >
                Forget it all
              </button>
              <button type="button" className="toggle" onClick={() => setConfirm(false)}>
                Keep it
              </button>
            </>
          ) : (
            <button
              type="button"
              className="toggle"
              disabled={!cleared.length}
              onClick={() => setConfirm(true)}
            >
              Reset progress
            </button>
          )}
        </div>
      </div>
    </div>
  );
}

function Pages({ page, close, shared }: { page: Page; close: () => void; shared: MenuShared }) {
  return (
    <MenuPage title={PAGE_TITLES[page]} onBack={close} key={page}>
      {page === 'chambers' && <Chambers {...shared} />}
      {page === 'controls' && <Controls />}
      {page === 'settings' && <Settings {...shared} />}
    </MenuPage>
  );
}

/**
 * The title, pause and chamber-clear screens: the same layout as the other games' title and
 * pause menus, the name built from bricks with a yellow brick to press and a list beside it.
 */
function MenuScreen({
  kind,
  tagline,
  subtitle,
  primary,
  primaryKey,
  onPrimary,
  extra,
  pages,
  shared,
}: {
  kind: 'title' | 'pause' | 'clear';
  tagline: ReactNode;
  subtitle?: string;
  primary: string;
  primaryKey: { k: string; pad: string };
  onPrimary: () => void;
  /** Entries between the primary brick and the pages. */
  extra?: { label: string; onClick: () => void }[];
  pages: Page[];
  shared: MenuShared;
}) {
  const [full] = useState(() => kind === 'title' && !introShown);
  useEffect(() => {
    introShown = true;
  }, []);
  const [page, setPage] = useState<Page | null>(null);
  const root = useRef<HTMLDivElement>(null);
  const primaryButton = useRef<HTMLButtonElement>(null);
  useArrowNav(root);
  useEscapeCloses(page, () => setPage(null));
  useEffect(() => {
    const timer = setTimeout(
      () => primaryButton.current?.focus({ preventScroll: true }),
      full ? 2000 : 200,
    );
    return () => clearTimeout(timer);
  }, [full]);
  let item = 0;
  const step = () => ({ '--item': item++ }) as CSSProperties;
  return (
    <div
      ref={root}
      className={[
        'title-screen',
        full ? 'intro' : 'quick',
        kind === 'title' ? '' : 'pause',
        kind === 'clear' ? 'clear' : '',
        page ? 'paged' : '',
      ].join(' ')}
      style={{ '--letters': logoLetters(TITLE) } as CSSProperties}
    >
      <div className="title-shade" aria-hidden />
      <div className="title-main">
        <Logo title={TITLE} />
        <p className="title-tagline">{tagline}</p>
        <nav className="title-actions" aria-label={`${kind} menu`}>
          <button
            ref={primaryButton}
            type="button"
            className="title-play"
            style={step()}
            onClick={onPrimary}
            data-pad-start
          >
            <span>{primary}</span>
            <Key k={primaryKey.k} pad={primaryKey.pad} />
          </button>
          {subtitle && (
            <p className="title-subtitle" style={step()}>
              {subtitle}
            </p>
          )}
          {extra?.map((entry) => (
            <button
              key={entry.label}
              type="button"
              className="title-item"
              style={step()}
              onClick={entry.onClick}
            >
              {entry.label}
            </button>
          ))}
          {pages.map((name) => (
            <button
              key={name}
              type="button"
              className={page === name ? 'title-item selected' : 'title-item'}
              aria-expanded={page === name}
              style={step()}
              onClick={() => setPage((current) => (current === name ? null : name))}
            >
              {PAGE_TITLES[name]}
            </button>
          ))}
        </nav>
      </div>
      {page && <Pages page={page} close={() => setPage(null)} shared={shared} />}
      {kind === 'title' && <p className="title-credit">Built from real LDraw parts</p>}
    </div>
  );
}

export function TitleMenu({ shared }: { shared: MenuShared }) {
  const next = nextChamber(shared.cleared);
  const started = shared.cleared.length > 0;
  return (
    <MenuScreen
      kind="title"
      tagline={TAGLINE}
      subtitle={`Chamber ${next.id} · ${next.title}`}
      primary={started ? 'Continue' : 'Play'}
      primaryKey={{ k: 'Enter', pad: 'A' }}
      onPrimary={() => shared.onPick(next)}
      extra={[
        {
          label: shared.best ? `Endless run · best room ${shared.best}` : 'Endless run',
          onClick: shared.onEndless,
        },
      ]}
      pages={['chambers', 'controls', 'settings']}
      shared={shared}
    />
  );
}

export function PauseMenu({
  spec,
  started,
  onResume,
  onRestart,
  onExit,
  shared,
}: {
  spec: ChamberSpec;
  /** Whether this chamber has been played yet: before that, the menu introduces it. */
  started: boolean;
  onResume: () => void;
  onRestart: () => void;
  onExit: () => void;
  shared: MenuShared;
}) {
  return (
    <MenuScreen
      kind="pause"
      tagline={started ? 'Paused' : spec.intro}
      subtitle={chamberName(spec)}
      primary={started ? 'Resume' : 'Play'}
      primaryKey={{ k: 'Enter', pad: 'A' }}
      onPrimary={onResume}
      extra={[
        { label: 'Restart chamber', onClick: onRestart },
        { label: 'Title screen', onClick: onExit },
      ]}
      pages={['chambers', 'controls', 'settings']}
      shared={shared}
    />
  );
}

export function ClearMenu({
  spec,
  next,
  onNext,
  onAgain,
  onExit,
  shared,
}: {
  spec: ChamberSpec;
  next: ChamberSpec | null;
  onNext: () => void;
  onAgain: () => void;
  onExit: () => void;
  shared: MenuShared;
}) {
  const depth = roomDepth(spec);
  return (
    <MenuScreen
      kind="clear"
      tagline={
        <>
          <span className="clear-badge">
            <span aria-hidden>✓</span> {depth ? spec.title : `Chamber ${spec.id}`} cleared
          </span>
          <span className="clear-title">{depth ? 'Endless run' : spec.title}</span>
        </>
      }
      subtitle={
        next
          ? `Next: ${depth ? `${next.title}, a little harder` : `${next.id} · ${next.title}`}`
          : 'Every chamber cleared. Well built!'
      }
      primary={next ? (depth ? 'Next room' : 'Next chamber') : 'Title screen'}
      primaryKey={{ k: 'Enter', pad: 'A' }}
      onPrimary={next ? onNext : onExit}
      extra={[
        { label: 'Play again', onClick: onAgain },
        ...(next ? [{ label: 'Title screen', onClick: onExit }] : []),
      ]}
      pages={['chambers']}
      shared={shared}
    />
  );
}

const BACKDROP = buildChamber(SANDBOX);

/** Behind the title: the sandbox room, turning slowly round a camera at its middle. */
export function Backdrop({ models }: { models: Record<string, Group> }) {
  useFrame(({ camera, clock }) => {
    const t = clock.elapsedTime * 0.06;
    camera.position.set(Math.sin(t) * 6, 8 + Math.sin(t * 0.7) * 1.5, Math.cos(t) * 6);
    camera.lookAt(0, 6, 0);
  });
  return (
    <>
      <Environment />
      <hemisphereLight args={['#f4f6ff', '#8a8178', 0.85]} />
      <directionalLight position={[8, 20, 12]} intensity={0.95} />
      <Pieces pieces={BACKDROP.pieces} models={models} />
      <Lights boxes={BACKDROP.lights} />
      <EffectComposer multisampling={0} renderPass={scaledRenderPass}>
        <Finish occlusion={AMBIENT_OCCLUSION} />
        <ScaledBloom intensity={0.4} luminanceThreshold={1} luminanceSmoothing={0.2} />
        <ToneMapping mode={ToneMappingMode.ACES_FILMIC} />
        <Vignette offset={0.3} darkness={0.5} />
      </EffectComposer>
    </>
  );
}
