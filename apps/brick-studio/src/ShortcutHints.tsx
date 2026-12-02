import { memo } from 'react';
import type { SceneMode } from './Scene';

/** The line of keys under the dock, for what the current tool and selection can do. */
export const ShortcutHint = memo(function ShortcutHint({
  tool,
  pasting,
  selected,
  empty,
  trackpad,
}: {
  tool: SceneMode;
  pasting: boolean;
  selected: number;
  empty: boolean;
  trackpad: boolean;
}) {
  if (tool === 'place')
    return (
      <p className="shortcut-hint">
        {pasting ? (
          <>
            <kbd>Click</kbd> place copy · <kbd>R</kbd> turn · <kbd>↑</kbd> <kbd>↓</kbd> lift ·{' '}
            <kbd>Esc</kbd> done · <kbd>?</kbd> all shortcuts
          </>
        ) : (
          <>
            <kbd>Click</kbd> place · <kbd>R</kbd> rotate · <kbd>T</kbd> tip · <kbd>[</kbd>{' '}
            <kbd>]</kbd> slide · <kbd>↑</kbd> <kbd>↓</kbd> lift · <kbd>⇧</kbd> remove · <kbd>⌥</kbd>{' '}
            pick · <kbd>Esc</kbd> done · <kbd>?</kbd> all
          </>
        )}
      </p>
    );
  if (tool !== 'select') return null;
  if (selected)
    return (
      <p className="shortcut-hint">
        <kbd>⇧ Click</kbd> select more · <kbd>⌘C</kbd> copy · <kbd>⌘D</kbd> duplicate ·{' '}
        <kbd>Delete</kbd> remove · <kbd>?</kbd> all shortcuts
      </p>
    );
  if (empty) return null;
  return (
    <p className="shortcut-hint">
      {trackpad ? (
        <>
          <kbd>Scroll</kbd> orbit · <kbd>⇧ Scroll</kbd> pan · <kbd>Pinch</kbd> zoom ·{' '}
          <kbd>Double-tap</kbd> focus · <kbd>F</kbd> fit · <kbd>?</kbd> all shortcuts
        </>
      ) : (
        <>
          <kbd>Drag</kbd> orbit · <kbd>Right-drag</kbd> or <kbd>Space</kbd> pan · <kbd>Scroll</kbd>{' '}
          zoom · <kbd>Double-click</kbd> focus · <kbd>F</kbd> fit · <kbd>?</kbd> all shortcuts
        </>
      )}
    </p>
  );
});

/** How to walk or fly the minifigure, for the keyboard or a controller, and the crosshair. */
export function WalkHint({
  walk,
  flying,
  gamepad,
}: {
  walk: 'first' | 'third';
  flying: boolean;
  gamepad: boolean;
}) {
  return (
    <>
      <div className="walk-hint" aria-live="polite">
        {gamepad
          ? flying
            ? 'Flying · A or RT to rise · B or LT to sink · click the left stick to sprint · sink to the ground or press Y to land · Menu to stop'
            : 'Left stick to walk · right stick to look · A to jump · LB to run · double-tap A to fly · View to switch view · Menu to stop'
          : flying
            ? 'Flying · Space to rise · Shift to sink · double-tap W to sprint · sink to the ground to land · Esc to stop'
            : 'Click or drag to look around · WASD to walk · Space to jump · Shift to run · double-tap Space to fly · V to switch view · M to mute · Esc to stop'}
      </div>
      {walk === 'first' && <div className="walk-crosshair" aria-hidden="true" />}
    </>
  );
}
