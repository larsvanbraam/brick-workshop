import { useEffect, useRef, useState } from 'react';
import { Matrix4, Vector3 } from 'three';
import { COLORS } from '@brick-workshop/engine';
import { vectorOf } from '../core/dirs.ts';
import { DIR_COLORS } from '../chambers/builder.ts';
import { POCKET_KINDS, POCKET_NAMES } from '../game/game.ts';
import type { Game } from '../game/game.ts';

interface Snapshot {
  slot: number;
  counts: number[];
  carrying: boolean;
  aimValid: boolean | null;
  placed: number;
}

function snapshot(game: Game): Snapshot {
  return {
    slot: game.slot,
    counts: POCKET_KINDS.map((kind) => game.pocket[kind]),
    carrying: !!game.carried(),
    aimValid: game.ghost ? game.ghost.valid : null,
    placed: game.placed.length,
  };
}

const same = (a: Snapshot, b: Snapshot) =>
  a.slot === b.slot &&
  a.carrying === b.carrying &&
  a.aimValid === b.aimValid &&
  a.placed === b.placed &&
  a.counts.every((count, i) => count === b.counts[i]);

const FACES = [
  { name: '+X', label: 'E', transform: 'rotateY(90deg)' },
  { name: '-X', label: 'W', transform: 'rotateY(-90deg)' },
  { name: '+Y', label: 'UP', transform: 'rotateX(90deg)' },
  { name: '-Y', label: 'DN', transform: 'rotateX(-90deg)' },
  { name: '+Z', label: 'S', transform: 'rotateY(0deg)' },
  { name: '-Z', label: 'N', transform: 'rotateY(180deg)' },
];

/**
 * The gravity compass: a little brick turned as the world is turned to the camera, with the
 * face you stand on lit, and an arrow for which way is down on screen.
 */
function Compass({ game }: { game: Game }) {
  const cube = useRef<HTMLDivElement>(null);
  const arrow = useRef<HTMLDivElement>(null);
  const faces = useRef<(HTMLDivElement | null)[]>([]);
  useEffect(() => {
    let frame = 0;
    const tick = () => {
      frame = requestAnimationFrame(tick);
      const look = game.lookQuaternion(game.view);
      const inverse = look.clone().invert();
      // CSS's y points down the screen: flip y to carry the world into the cube's frame.
      const m = new Matrix4().makeRotationFromQuaternion(inverse);
      const e = m.elements;
      const flip = [e[0], -e[1], e[2], 0, -e[4], e[5], -e[6], 0, e[8], -e[9], e[10], 0, 0, 0, 0, 1];
      if (cube.current)
        cube.current.style.transform = `rotateX(-28deg) rotateY(-20deg) matrix3d(${flip.join(',')})`;
      const floor = game.player.up ^ 1;
      faces.current.forEach((face, index) => face?.toggleAttribute('data-floor', index === floor));
      const down = new Vector3(...vectorOf(game.player.up)).negate().applyQuaternion(inverse);
      if (arrow.current) {
        const angle = Math.atan2(down.x, -down.y);
        const flat = Math.hypot(down.x, down.y);
        arrow.current.style.transform = `rotate(${angle}rad) scaleY(${0.35 + flat * 0.65})`;
        arrow.current.style.opacity = String(0.3 + flat * 0.7);
      }
    };
    tick();
    return () => cancelAnimationFrame(frame);
  }, [game]);
  return (
    <div className="compass" aria-hidden>
      <div className="compass-stage">
        <div className="compass-cube" ref={cube}>
          {FACES.map((face, index) => (
            <div
              key={face.name}
              className="compass-face"
              ref={(node) => void (faces.current[index] = node)}
              style={{
                transform: `${face.transform} translateZ(22px)`,
                background: COLORS.find((color) => color.id === DIR_COLORS[index])?.hex,
              }}
            >
              {face.label}
            </div>
          ))}
        </div>
      </div>
      <div className="compass-arrow" ref={arrow} />
      <span className="compass-label">gravity</span>
    </div>
  );
}

export function Hud({ game, title, intro }: { game: Game; title: string; intro: string }) {
  const [state, setState] = useState(() => snapshot(game));
  const [showIntro, setShowIntro] = useState(true);
  useEffect(() => {
    const timer = setInterval(() => {
      setState((current) => {
        const next = snapshot(game);
        return same(current, next) ? current : next;
      });
    }, 80);
    return () => clearInterval(timer);
  }, [game]);
  useEffect(() => {
    const timer = setTimeout(() => setShowIntro(false), 9000);
    const key = (event: KeyboardEvent) => {
      if (event.code === 'KeyH') setShowIntro((shown) => !shown);
    };
    window.addEventListener('keydown', key);
    return () => {
      clearTimeout(timer);
      window.removeEventListener('keydown', key);
    };
  }, [game]);
  const hasPocket = state.counts.some((count) => count > 0) || state.placed > 0;
  return (
    <div className="hud">
      <div
        className="crosshair"
        data-state={
          state.carrying ? 'carry' : state.aimValid === null ? '' : state.aimValid ? 'ok' : 'bad'
        }
      />
      <div className="chamber-hint" data-shown={showIntro ? '' : undefined}>
        <strong>{title}</strong>
        <p>{intro}</p>
        <small>H shows this again</small>
      </div>
      <Compass game={game} />
      {hasPocket && (
        <div className="hotbar">
          {POCKET_KINDS.map((kind, index) => (
            <div
              key={kind}
              className="slot"
              data-active={index === state.slot ? '' : undefined}
              data-empty={state.counts[index] === 0 ? '' : undefined}
            >
              <kbd>{index + 1}</kbd>
              <span className={`slot-icon slot-${kind}`} />
              <span className="slot-name">{POCKET_NAMES[kind]}</span>
              <b>×{state.counts[index]}</b>
            </div>
          ))}
          <div className="slot-hint">
            Click to snap · Right-click to take back · <kbd>R</kbd> recall all
          </div>
        </div>
      )}
      {state.carrying && <div className="carry-hint">Click to set the cube down</div>}
    </div>
  );
}
