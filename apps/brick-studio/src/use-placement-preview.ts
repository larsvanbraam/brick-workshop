import { useEffect, useLayoutEffect, useMemo, useRef, useState } from 'react';
import { previewPatch, validateAddition } from '@brick-workshop/engine';
import type {
  Assembly,
  AssemblyPatch,
  Brick,
  EditPolicy,
  PatchResult,
} from '@brick-workshop/engine';
import { PREVIEW_REST_MS, refusal } from './app-support';
import { PLACEMENT_KEYS } from './placement';
import type { useEditChecks } from './use-physics';

const NO_IDS: readonly string[] = [];

/** One add operation per piece, as a patch. */
export const addAll = (bricks: readonly Brick[]): AssemblyPatch => ({
  operations: bricks.map((brick) => ({ type: 'add', brick })),
});

export const pieces = (count: number) => `${count} ${count === 1 ? 'piece' : 'pieces'}`;

/** Whether two placements put the same pieces in the same spots. */
export function samePlacement(first: readonly Brick[], second: readonly Brick[]) {
  return (
    first.length === second.length &&
    first.every((brick, index) => PLACEMENT_KEYS.every((key) => brick[key] === second[index][key]))
  );
}

/**
 * The ghost under the pointer and what placing it would do. Shape and support are checked at
 * once; the physical check covers the whole build, so on a spot that fits it runs once the
 * pointer rests. A refusal names its reason and the pieces in the way.
 */
export function usePlacementPreview(
  assembly: Assembly,
  /** What a click would place, or null when nothing would. */
  placements: readonly Brick[] | null,
  editPolicy: EditPolicy,
  checkPatch: ReturnType<typeof useEditChecks>['checkPatch'],
) {
  // The ghost keeps its identity while the pointer stays on one spot, and gets IDs of its own so
  // that its preview can be committed as is.
  const ghostRef = useRef<{ assembly: Assembly; ghost: readonly Brick[] | null }>({
    assembly,
    ghost: null,
  });
  const ghost = useMemo(() => {
    const previous = ghostRef.current.ghost;
    if (
      placements &&
      previous &&
      ghostRef.current.assembly === assembly &&
      samePlacement(placements, previous)
    )
      return previous;
    return placements && placements.map((brick) => ({ ...brick, id: crypto.randomUUID() }));
  }, [assembly, placements]);
  useLayoutEffect(() => {
    ghostRef.current = { assembly, ghost };
  }, [assembly, ghost]);
  const [settled, setSettled] = useState<{
    assembly: Assembly;
    ghost: readonly Brick[];
    policy: EditPolicy;
    result: PatchResult;
  } | null>(null);
  const preview = useMemo(() => {
    if (!ghost) return null;
    if (settled?.assembly === assembly && settled.ghost === ghost && settled.policy === editPolicy)
      return settled.result;
    // A piece at a time where the engine can, else the whole patch.
    let base: Assembly | null = assembly;
    for (const brick of ghost) {
      const added: ReturnType<typeof validateAddition> = validateAddition(base, brick);
      if (!added || added.issues.length) {
        base = null;
        break;
      }
      base = added.assembly;
    }
    if (base) return 'pending';
    const result = previewPatch(assembly, addAll(ghost), {
      policy: { ...editPolicy, assessPhysics: false },
    });
    return result.ok ? 'pending' : result;
  }, [assembly, ghost, editPolicy, settled]);
  useEffect(() => {
    if (preview !== 'pending' || !ghost) return;
    let live = true;
    const timer = setTimeout(
      () =>
        void checkPatch(assembly, addAll(ghost), editPolicy, 'preview')
          .then((result) => live && setSettled({ assembly, ghost, policy: editPolicy, result }))
          .catch(() => {}),
      PREVIEW_REST_MS,
    );
    return () => {
      live = false;
      clearTimeout(timer);
    };
    // checkPatch only reads refs and the arguments given.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [preview, assembly, ghost, editPolicy]);
  const candidate = preview === 'pending' ? null : preview;
  // A placement the physical check refuses shows why on its own.
  const rejectedPhysical =
    candidate && !candidate.ok && candidate.error.code === 'physical_rejected'
      ? (candidate.assessment?.physical ?? null)
      : null;
  // Pieces in the way of a refused placement are outlined, and the reason floats over it.
  const blocking = useMemo(() => {
    if (!ghost || !candidate || candidate.ok) return NO_IDS;
    const own = new Set(ghost.map((brick) => brick.id));
    const ids = (candidate.assessment?.geometry ?? [])
      .filter((issue) => issue.code === 'collision' && !own.has(issue.brickId))
      .map((issue) => issue.brickId);
    return ids.length ? [...new Set(ids)] : NO_IDS;
  }, [ghost, candidate]);
  const ghostLabel =
    ghost && candidate && !candidate.ok
      ? blocking.length
        ? `In the way of ${blocking.length === 1 ? 'the piece' : pieces(blocking.length)} outlined in red.`
        : refusal(candidate)
      : null;
  return {
    ghost,
    /** Whether the ghost may go there: it fits so far, or its full check passed. */
    ghostValid: preview === 'pending' || (candidate?.ok ?? false),
    /** The settled check of the ghost, or null while it is still pending. */
    candidate,
    rejectedPhysical,
    blocking,
    ghostLabel,
  };
}
