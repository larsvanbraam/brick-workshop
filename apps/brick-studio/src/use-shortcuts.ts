import { useEffect, useLayoutEffect, useRef } from 'react';
import { isTyping } from './app-support';
import { LIFT_STEP } from './placement';
import type { SceneMode } from './Scene';

/** What the workshop's shortcuts need to know to decide what a key does. */
export interface ShortcutState {
  /** A dialog (generation, the part browser) has the keyboard. */
  modal: boolean;
  /** The shortcut sheet is open. */
  sheetOpen: boolean;
  cinematic: boolean;
  /** The build is shown a building step at a time; editing waits until it closes. */
  steps: boolean;
  walk: 'first' | 'third' | null;
  tool: SceneMode;
  /** How many pieces are selected. */
  selected: number;
  /** Copied pieces are in hand, to paste. */
  pasting: boolean;
  /** Something has been copied. */
  canPaste: boolean;
  /** The selection's color picker is open. */
  selectionColorsOpen: boolean;
  savingEnabled: boolean;
}

/** What the shortcuts do: each a plain call, decided by `handleShortcut`. */
export interface ShortcutActions {
  setSheetOpen: (open: boolean) => void;
  // Stepping through the build.
  moveStep: (direction: 1 | -1) => void;
  goToStep: (where: 'first' | 'last') => void;
  closeSteps: () => void;
  // Cinematic mode.
  toggleWalk: () => void;
  exitCinematic: () => void;
  switchWalkView: () => void;
  toggleWalkSound: () => void;
  // History and files.
  undo: () => void;
  redo: () => void;
  save: () => void;
  // Copy and paste.
  /** Copies (or cuts) the selection; false when nothing is selected. */
  copy: (cut: boolean) => boolean;
  paste: () => void;
  duplicate: () => void;
  selectAll: () => void;
  // Tools and the piece in hand.
  chooseTool: (tool: SceneMode) => void;
  turnPaste: (direction: 1 | -1) => void;
  rotateSelection: (direction: 1 | -1) => void;
  rotateBrush: (direction: 1 | -1) => void;
  tipSelection: (direction: 1 | -1) => void;
  tipBrush: (direction: 1 | -1) => void;
  liftSelection: (plates: number) => void;
  liftBrush: (plates: number) => void;
  nudgeBrush: (step: 1 | -1) => void;
  removeSelection: () => void;
  closeSelectionColors: () => void;
  clearSelection: () => void;
  openPartSearch: () => void;
}

/** The parts of a keyboard event the shortcuts read. */
export type ShortcutEvent = Pick<
  KeyboardEvent,
  'key' | 'shiftKey' | 'metaKey' | 'ctrlKey' | 'altKey' | 'repeat' | 'target' | 'preventDefault'
>;

/** Acts on one key press: the workshop's keyboard map, kept apart from React so it can be tested. */
export function handleShortcut(
  event: ShortcutEvent,
  state: ShortcutState,
  actions: ShortcutActions,
) {
  if (state.modal || isTyping(event.target)) return;
  if (state.sheetOpen) {
    if (event.key === 'Escape' || event.key === '?') actions.setSheetOpen(false);
    return;
  }
  if (event.key === '?') {
    actions.setSheetOpen(true);
    return;
  }
  const key = event.key.toLowerCase();
  if (state.cinematic) {
    // Escape leaves the walk first, then the stage.
    if (key === 'escape') {
      if (state.walk) actions.toggleWalk();
      else actions.exitCinematic();
    } else if (state.walk && key === 'v' && !event.repeat) actions.switchWalkView();
    else if (state.walk && key === 'm' && !event.repeat) actions.toggleWalkSound();
    return;
  }
  const command = event.metaKey || event.ctrlKey;
  if (state.steps) {
    // Only the steps answer: an edit would end them, so editing keys wait.
    if (command || event.altKey) return;
    if (key === 'arrowright' || key === 'arrowleft') {
      event.preventDefault();
      actions.moveStep(key === 'arrowright' ? 1 : -1);
    } else if (key === 'home' || key === 'end') {
      event.preventDefault();
      actions.goToStep(key === 'home' ? 'first' : 'last');
    } else if (key === 'escape') actions.closeSteps();
    return;
  }
  const direction = event.shiftKey ? -1 : 1;
  const { tool } = state;
  if (command) {
    if (key === 'z') {
      event.preventDefault();
      if (event.shiftKey) actions.redo();
      else actions.undo();
    } else if (key === 'y') {
      event.preventDefault();
      actions.redo();
    } else if (key === 's') {
      event.preventDefault();
      if (state.savingEnabled) actions.save();
    } else if (key === 'c' || key === 'x') {
      if (actions.copy(key === 'x')) event.preventDefault();
    } else if (key === 'v') {
      if (state.canPaste) {
        event.preventDefault();
        actions.paste();
      }
    } else if (key === 'd') {
      event.preventDefault();
      if (state.selected) actions.duplicate();
    } else if (key === 'a') {
      event.preventDefault();
      actions.selectAll();
    }
    return;
  }
  if (event.altKey) return;
  if (key === 'v') actions.chooseTool('select');
  else if (key === 'b') actions.chooseTool('place');
  else if (key === 'e') actions.chooseTool('erase');
  else if (key === 'r') {
    if (tool === 'place' && state.pasting) actions.turnPaste(direction);
    else if (tool === 'select' && state.selected) actions.rotateSelection(direction);
    else actions.rotateBrush(direction);
  } else if (key === 't') {
    if (tool === 'select' && state.selected) actions.tipSelection(direction);
    else if (!state.pasting) actions.tipBrush(direction);
  } else if ((key === 'arrowup' || key === 'arrowdown') && (tool === 'place' || state.selected)) {
    event.preventDefault();
    const plates = (key === 'arrowup' ? 1 : -1) * LIFT_STEP * (event.shiftKey ? 6 : 1);
    if (tool === 'select') actions.liftSelection(plates);
    else if (tool === 'place') actions.liftBrush(plates);
  } else if ((key === '[' || key === ']') && tool === 'place' && !state.pasting)
    actions.nudgeBrush(key === ']' ? 1 : -1);
  else if ((key === 'delete' || key === 'backspace') && state.selected) {
    event.preventDefault();
    actions.removeSelection();
  } else if (key === 'escape') {
    if (state.selectionColorsOpen) actions.closeSelectionColors();
    else if (tool !== 'select') actions.chooseTool('select');
    else actions.clearSelection();
  } else if (key === '/') {
    event.preventDefault();
    actions.openPartSearch();
  }
}

/**
 * The workshop's keyboard shortcuts, listening once on the window and acting on the latest state,
 * and whether ⇧ is held (it turns the place tool into removing).
 */
export function useShortcuts(
  state: ShortcutState,
  actions: ShortcutActions,
  setShiftHeld: (held: boolean) => void,
) {
  const latest = useRef({ state, actions, setShiftHeld });
  useLayoutEffect(() => {
    latest.current = { state, actions, setShiftHeld };
  });
  useEffect(() => {
    const keydown = (event: KeyboardEvent) => {
      latest.current.setShiftHeld(event.shiftKey);
      handleShortcut(event, latest.current.state, latest.current.actions);
    };
    const keyup = (event: KeyboardEvent) => latest.current.setShiftHeld(event.shiftKey);
    const blur = () => latest.current.setShiftHeld(false);
    window.addEventListener('keydown', keydown);
    window.addEventListener('keyup', keyup);
    window.addEventListener('blur', blur);
    return () => {
      window.removeEventListener('keydown', keydown);
      window.removeEventListener('keyup', keyup);
      window.removeEventListener('blur', blur);
    };
  }, []);
}
