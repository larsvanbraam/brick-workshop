import { useEffect, useState } from 'react';
import { COLORS } from '@brick-workshop/engine';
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

/** What you stand on, by which way is up: the studs underfoot face up, in DIR_COLORS's colour. */
const FLOOR_NAMES = [
  'an azure wall',
  'an azure wall',
  'the yellow floor',
  'the lavender ceiling',
  'a coral wall',
  'a coral wall',
];

const FLASH_MS = 1800;

/**
 * When gravity turns, a moment's note of what you now stand on: a brick in the colour of the
 * studs underfoot and its name. It fades out again; the camera already says which way is down.
 */
function GravityFlash({ game }: { game: Game }) {
  const [shown, setShown] = useState<{ up: number; at: number } | null>(null);
  useEffect(() => {
    let last = game.player.up;
    let frame = 0;
    const tick = () => {
      frame = requestAnimationFrame(tick);
      const up = game.player.up;
      if (up !== last) {
        last = up;
        setShown({ up, at: performance.now() });
      }
    };
    tick();
    return () => cancelAnimationFrame(frame);
  }, [game]);
  useEffect(() => {
    if (!shown) return;
    const timer = setTimeout(() => setShown(null), FLASH_MS);
    return () => clearTimeout(timer);
  }, [shown]);
  if (!shown) return null;
  const color = COLORS.find((entry) => entry.id === DIR_COLORS[shown.up])?.hex;
  return (
    <div className="gravity-flash" key={shown.at} aria-live="polite">
      <span className="gravity-brick" style={{ backgroundColor: color }} aria-hidden />
      <span>
        Now standing on <b>{FLOOR_NAMES[shown.up]}</b>
      </span>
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
      <GravityFlash game={game} />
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
