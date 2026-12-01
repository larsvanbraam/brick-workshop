import { useLayoutEffect, useRef, useState } from 'react';
import type { Assembly, PolicyAssessment } from '@brick-workshop/engine';

type History = { past: Assembly[]; present: Assembly; future: Assembly[] };

/**
 * The build and its undo history. Edits run one at a time through `exclusively` and land only on
 * the build they started from; undo and redo are checked against the current policy first.
 */
export function useBuildHistory(
  initial: () => Assembly,
  checkAssembly: (next: Assembly) => Promise<PolicyAssessment>,
  setMessage: (message: string) => void,
  /** After undo or redo lands. */
  onRestore: () => void,
) {
  const [history, setHistory] = useState<History>(() => ({
    past: [],
    present: initial(),
    future: [],
  }));
  const assembly = history.present;
  const assemblyRef = useRef(assembly);
  useLayoutEffect(() => {
    assemblyRef.current = assembly;
  }, [assembly]);
  function commit(next: Assembly) {
    setHistory((current) => ({
      past: [...current.past.slice(-49), current.present],
      present: next,
      future: [],
    }));
    setMessage('');
  }
  // One edit is checked at a time, and only lands if the build is still the one it started from.
  const editing = useRef(false);
  async function exclusively(task: (base: Assembly) => Promise<void>) {
    if (editing.current) return;
    editing.current = true;
    try {
      await task(assemblyRef.current);
    } finally {
      editing.current = false;
    }
  }
  function undo() {
    const previous = history.past.at(-1);
    if (!previous) return;
    void exclusively(async (base) => {
      const assessment = await checkAssembly(previous);
      if (assemblyRef.current !== base) return;
      if (!assessment.allowed) {
        setMessage(`Undo rejected by current policy. ${assessment.issues[0].message}`);
        return;
      }
      setHistory((current) =>
        current.present !== base || current.past.at(-1) !== previous
          ? current
          : {
              past: current.past.slice(0, -1),
              present: previous,
              future: [base, ...current.future],
            },
      );
      onRestore();
    });
  }
  function redo() {
    const next = history.future[0];
    if (!next) return;
    void exclusively(async (base) => {
      const assessment = await checkAssembly(next);
      if (assemblyRef.current !== base) return;
      if (!assessment.allowed) {
        setMessage(`Redo rejected by current policy. ${assessment.issues[0].message}`);
        return;
      }
      setHistory((current) =>
        current.present !== base || current.future[0] !== next
          ? current
          : { past: [...current.past, base], present: next, future: current.future.slice(1) },
      );
      onRestore();
    });
  }
  return { history, assembly, assemblyRef, commit, editing, exclusively, undo, redo };
}
