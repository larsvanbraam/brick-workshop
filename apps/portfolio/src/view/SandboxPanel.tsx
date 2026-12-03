import { useSyncExternalStore } from 'react';
import type { CSSProperties } from 'react';
import { MAX_VISITOR_BRICKS, SANDBOX_COLORS, SANDBOX_PIECES } from '../desk/sandbox.ts';
import type { SandboxControls } from './SandboxLayer.tsx';

/**
 * The building panel: what is in hand, and the engine's answer as a console line, the call and
 * what it returned. Buttons do what the keys do, for touch screens.
 */
export function SandboxPanel({ controls }: { controls: SandboxControls }) {
  const state = useSyncExternalStore(
    (listener) => controls.subscribe(listener),
    () => controls.state,
  );
  const { target, last } = state;
  const held = SANDBOX_PIECES[state.piece];
  const color = SANDBOX_COLORS[state.color];
  // The answer shown: the last click's for a moment, then what the pointer is over.
  const recent = last;
  const shown =
    recent ??
    (target ? { verdict: target.verdict, action: target.removing ? 'remove' : 'place' } : null);
  const call = target
    ? shown?.action === 'remove'
      ? `removeBrick('${target.brick.id}')`
      : `placeBrick({ part: '${target.brick.partId}', x: ${target.brick.x}, y: ${target.brick.y}, z: ${target.brick.z}, rotation: ${target.brick.rotation} })`
    : 'point at the green plate';
  return (
    <section className="sandbox-panel" aria-label="Building">
      <div className="sandbox-tools">
        <div className="sandbox-pieces" role="radiogroup" aria-label="Piece">
          {SANDBOX_PIECES.map((piece, index) => (
            <button
              key={piece.partId}
              type="button"
              role="radio"
              aria-checked={index === state.piece}
              title={`${index + 1}: ${piece.name}`}
              onClick={() => controls.pick(index)}
            >
              <kbd>{index + 1}</kbd>
              <span>{piece.name.replace(/^(brick|plate|slope|round) /, '$1 ')}</span>
            </button>
          ))}
        </div>
        <div className="sandbox-actions">
          <button
            type="button"
            className="swatch"
            style={{ '--swatch': color.hex } as CSSProperties}
            onClick={() => controls.recolor()}
            title="C: next colour"
          >
            <kbd>C</kbd> {color.name}
          </button>
          <button type="button" onClick={() => controls.turn()} title="R: turn">
            <kbd>R</kbd> turn {state.rotation}°
          </button>
          <button
            type="button"
            onClick={() => controls.undo()}
            disabled={!state.count}
            title="Z: take the last one off"
          >
            <kbd>Z</kbd> undo
          </button>
          <button type="button" onClick={() => controls.clear()} disabled={!state.count}>
            clear
          </button>
        </div>
      </div>
      <output className="sandbox-console" aria-live="polite">
        <code className="call">
          <span aria-hidden>› </span>
          {call}
        </code>
        {shown && (
          <code className={shown.verdict.ok ? 'ok' : 'no'}>
            <span aria-hidden>‹ </span>
            {shown.verdict.ok
              ? `{ ok: true }${recent ? (recent.action === 'remove' ? ' · taken off' : ' · placed') : ''}`
              : `{ ok: false, code: '${shown.verdict.code}' }`}
            {!shown.verdict.ok && shown.verdict.reason && (
              <span className="reason"> {shown.verdict.reason}</span>
            )}
          </code>
        )}
        <span className="count">
          {held.name} · {state.count}/{MAX_VISITOR_BRICKS} bricks · shift-click takes one off · esc
          is done
        </span>
      </output>
    </section>
  );
}
