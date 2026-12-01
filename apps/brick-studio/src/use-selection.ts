import { useCallback, useMemo, useState } from 'react';
import type { Dispatch, SetStateAction } from 'react';
import { translateBricks, turnBricks } from '@brick-workshop/engine';
import type { Assembly, AssemblyPatch, Brick, PatchResult, Rotation } from '@brick-workshop/engine';
import { refusal } from './app-support';
import { nextTip } from './placement';
import { pieces } from './use-placement-preview';

const NO_IDS: readonly string[] = [];
const NO_BRICKS: readonly Brick[] = [];

/** What changes when pieces are turned or moved as a group, as patch changes. */
function moveChanges(brick: Brick) {
  return {
    x: brick.x,
    y: brick.y,
    z: brick.z,
    rotation: brick.rotation,
    facing: brick.facing ?? null,
    tilt: brick.tilt ?? null,
    strung: brick.strung ?? null,
  };
}

/** Runs a checked edit against the latest build and hands back its result. */
export type Edit = (patch: AssemblyPatch, done: (result: PatchResult) => void) => unknown;

/**
 * The selected pieces and the edits made to them: recolor, turn, tip, lift and remove, each as
 * one undoable edit, and the copy taken with ⌘C or ⌘X. One piece turns and tips in place; several
 * turn together about their middle.
 */
export function useSelection(
  assembly: Assembly,
  edit: Edit,
  commit: (next: Assembly) => void,
  setMessage: Dispatch<SetStateAction<string>>,
) {
  const [selectedIds, setSelectedIds] = useState<readonly string[]>(NO_IDS);
  /** Pieces copied with ⌘C or ⌘X, as they stood. */
  const [clipboard, setClipboard] = useState<readonly Brick[] | null>(null);
  const selection = useMemo(() => {
    if (!selectedIds.length) return NO_BRICKS;
    const ids = new Set(selectedIds);
    return assembly.bricks.filter((brick) => ids.has(brick.id));
  }, [assembly, selectedIds]);
  const selected = selection.length === 1 ? selection[0] : undefined;
  const clearSelection = useCallback(() => setSelectedIds(NO_IDS), []);

  /** A click in select mode: picks the piece, or with ⇧ or ⌘ adds it to the selection or drops it. */
  function selectPiece(id: string | null, additive: boolean) {
    if (!id) {
      if (!additive) setSelectedIds(NO_IDS);
      return;
    }
    setSelectedIds((current) =>
      !additive
        ? [id]
        : current.includes(id)
          ? current.filter((entry) => entry !== id)
          : [...current, id],
    );
  }
  function selectAll() {
    setSelectedIds(assembly.bricks.length ? assembly.bricks.map((brick) => brick.id) : NO_IDS);
  }
  function removeBricks(ids: readonly string[]) {
    if (!ids.length) return;
    void edit({ operations: ids.map((id) => ({ type: 'remove', id })) }, (result) => {
      if (result.ok) {
        commit(result.assembly);
        setSelectedIds((current) => {
          const next = current.filter((entry) => !ids.includes(entry));
          return next.length ? next : NO_IDS;
        });
      } else
        setMessage(
          result.error.code === 'physical_rejected'
            ? `Removing ${ids.length === 1 ? 'it' : 'them'} would make the build fall: the physical check rejects it.`
            : `Other pieces rest on ${ids.length === 1 ? 'this one' : 'these'}. Remove those first.`,
        );
    });
  }
  function removeBrick(id: string) {
    removeBricks([id]);
  }
  function removeSelected() {
    removeBricks(selection.map((brick) => brick.id));
  }
  /** Applies the same kind of change to every selected piece, as one undoable edit. */
  function updateSelection(moved: readonly Brick[], failure: string) {
    void edit(
      {
        operations: moved.map((brick) => ({
          type: 'update',
          id: brick.id,
          changes: moveChanges(brick),
        })),
      },
      (result) => {
        if (result.ok) commit(result.assembly);
        else setMessage(`${failure} ${refusal(result)}`);
      },
    );
  }
  /** Changes one piece in one edit, explaining a refusal after `failure`. */
  function updateOne(
    id: string,
    changes: Extract<AssemblyPatch['operations'][number], { type: 'update' }>['changes'],
    failure: string,
  ) {
    void edit({ operations: [{ type: 'update', id, changes }] }, (result) => {
      if (result.ok) commit(result.assembly);
      else setMessage(`${failure} ${refusal(result)}`);
    });
  }
  function rotateSelected(direction: 1 | -1 = 1) {
    if (selection.length > 1)
      updateSelection(turnBricks(selection, direction), "Can't turn them here.");
    else if (selected)
      updateOne(
        selected.id,
        { rotation: ((selected.rotation + 360 + direction * 90) % 360) as Rotation },
        "Can't rotate here.",
      );
  }
  function tipSelected(direction: 1 | -1 = 1) {
    if (selection.length > 1) setMessage('Tip one piece at a time.');
    else if (selected)
      updateOne(
        selected.id,
        { facing: nextTip(selected.facing, direction) ?? null },
        "Can't tip it here.",
      );
  }
  /** Raises or lowers the selection, such as a bar slid up or down through a clip. */
  function liftSelected(plates: number) {
    if (!selection.length || selection.some((brick) => brick.y + plates < 0)) return;
    const way = plates > 0 ? 'up' : 'down';
    if (selection.length > 1)
      updateSelection(translateBricks(selection, 0, plates, 0), `Can't move them ${way} here.`);
    else updateOne(selection[0].id, { y: selection[0].y + plates }, `Can't move it ${way} here.`);
  }
  function recolorSelected(id: number) {
    const changing = selection.filter((brick) => brick.color !== id);
    if (!changing.length) return;
    void edit(
      {
        operations: changing.map((brick) => ({
          type: 'update',
          id: brick.id,
          changes: { color: id },
        })),
      },
      (result) => {
        if (result.ok) commit(result.assembly);
        else
          setMessage(
            `Can't recolor ${selection.length === 1 ? 'this piece' : 'these pieces'}. ${refusal(result)}`,
          );
      },
    );
  }
  /** Copies the selection (and removes it, for a cut). False when nothing is selected. */
  function copySelection(cut = false) {
    if (!selection.length) return false;
    setClipboard(selection);
    if (cut) removeSelected();
    else setMessage(`Copied ${pieces(selection.length)}. Press ⌘V to place a copy.`);
    return true;
  }

  return {
    selectedIds,
    selection,
    selected,
    clipboard,
    setClipboard,
    clearSelection,
    selectPiece,
    selectAll,
    removeBrick,
    removeSelected,
    rotateSelected,
    tipSelected,
    liftSelected,
    recolorSelected,
    copySelection,
  };
}
