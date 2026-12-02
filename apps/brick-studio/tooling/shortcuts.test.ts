import { describe, expect, it, vi } from 'vite-plus/test';
import { handleShortcut } from '../src/use-shortcuts';
import type { ShortcutActions, ShortcutEvent, ShortcutState } from '../src/use-shortcuts';

const base: ShortcutState = {
  modal: false,
  sheetOpen: false,
  cinematic: false,
  steps: false,
  walk: null,
  tool: 'select',
  selected: 0,
  pasting: false,
  canPaste: false,
  selectionColorsOpen: false,
  savingEnabled: true,
};

function press(
  key: string,
  state: Partial<ShortcutState> = {},
  modifiers: Partial<ShortcutEvent> = {},
) {
  // Only actions that were called appear, with the arguments of each call.
  const calls: Record<string, unknown[][]> = {};
  const actions = new Proxy({} as ShortcutActions, {
    get:
      (_, name: string) =>
      (...args: unknown[]) => {
        (calls[name] ??= []).push(args);
        return name === 'copy';
      },
  });
  const preventDefault = vi.fn();
  handleShortcut(
    {
      key,
      shiftKey: false,
      metaKey: false,
      ctrlKey: false,
      altKey: false,
      repeat: false,
      target: null,
      preventDefault,
      ...modifiers,
    },
    { ...base, ...state },
    actions,
  );
  return { calls, preventDefault };
}

describe('handleShortcut', () => {
  it('opens and closes the shortcut sheet with ?, and ignores other keys while it is open', () => {
    expect(press('?').calls.setSheetOpen).toEqual([[true]]);
    expect(press('?', { sheetOpen: true }).calls.setSheetOpen).toEqual([[false]]);
    expect(press('Escape', { sheetOpen: true }).calls.setSheetOpen).toEqual([[false]]);
    expect(press('b', { sheetOpen: true }).calls.chooseTool).toBeUndefined();
  });

  it('does nothing while a dialog has the keyboard', () => {
    expect(press('b', { modal: true }).calls.chooseTool).toBeUndefined();
  });

  it('turns what is in hand: the copy, the selection or the brush', () => {
    expect(press('r', { tool: 'place', pasting: true }).calls.turnPaste).toEqual([[1]]);
    expect(press('r', { selected: 3 }, { shiftKey: true }).calls.rotateSelection).toEqual([[-1]]);
    expect(press('r', { tool: 'place' }).calls.rotateBrush).toEqual([[1]]);
  });

  it('copies, pastes, duplicates and selects all with the command key', () => {
    const copied = press('c', { selected: 2 }, { metaKey: true });
    expect(copied.calls.copy).toEqual([[false]]);
    expect(copied.preventDefault).toHaveBeenCalled();
    expect(press('x', { selected: 2 }, { ctrlKey: true }).calls.copy).toEqual([[true]]);
    expect(press('v', { canPaste: true }, { metaKey: true }).calls.paste).toBeDefined();
    expect(press('v', {}, { metaKey: true }).calls.paste).toBeUndefined();
    expect(press('d', { selected: 1 }, { metaKey: true }).calls.duplicate).toBeDefined();
    expect(press('a', {}, { metaKey: true }).calls.selectAll).toBeDefined();
    // ⌘V is not the select tool.
    expect(press('v', {}, { metaKey: true }).calls.chooseTool).toBeUndefined();
  });

  it('lifts the selection or the brush, a brick at a time with shift', () => {
    expect(press('ArrowUp', { selected: 1 }).calls.liftSelection).toEqual([[0.5]]);
    expect(press('ArrowDown', { tool: 'place' }, { shiftKey: true }).calls.liftBrush).toEqual([
      [-3],
    ]);
    expect(press('ArrowUp').calls.liftSelection).toBeUndefined();
  });

  it('steps back with Escape: the color picker, then the tool, then the selection', () => {
    expect(press('Escape', { selectionColorsOpen: true }).calls.closeSelectionColors).toBeDefined();
    expect(press('Escape', { tool: 'erase' }).calls.chooseTool).toEqual([['select']]);
    expect(press('Escape', { selected: 2 }).calls.clearSelection).toBeDefined();
  });

  it('steps through the build with the arrows, Home and End, and leaves with Escape', () => {
    const steps = { steps: true };
    expect(press('ArrowRight', steps).calls.moveStep).toEqual([[1]]);
    expect(press('ArrowLeft', steps).calls.moveStep).toEqual([[-1]]);
    expect(press('Home', steps).calls.goToStep).toEqual([['first']]);
    expect(press('End', steps).calls.goToStep).toEqual([['last']]);
    expect(Object.keys(press('Escape', steps).calls)).toEqual(['closeSteps']);
    // Editing keys wait until the steps close.
    expect(press('e', steps).calls).toEqual({});
    expect(press('z', steps, { metaKey: true }).calls).toEqual({});
    expect(press('Delete', { ...steps, selected: 1 }).calls).toEqual({});
  });

  it('leaves the walk, then cinematic mode, with Escape', () => {
    expect(press('Escape', { cinematic: true, walk: 'first' }).calls.toggleWalk).toBeDefined();
    expect(press('Escape', { cinematic: true }).calls.exitCinematic).toBeDefined();
    expect(press('v', { cinematic: true, walk: 'third' }).calls.switchWalkView).toBeDefined();
    expect(press('b', { cinematic: true }).calls.chooseTool).toBeUndefined();
  });

  it('slides the brush only when no copy is in hand', () => {
    expect(press(']', { tool: 'place' }).calls.nudgeBrush).toEqual([[1]]);
    expect(press('[', { tool: 'place', pasting: true }).calls.nudgeBrush).toBeUndefined();
  });
});
