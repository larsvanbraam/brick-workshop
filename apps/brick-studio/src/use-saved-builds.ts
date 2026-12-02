import { useEffect, useMemo, useState } from 'react';
import type { Dispatch, RefObject, SetStateAction } from 'react';
import { importAssembly } from '@brick-workshop/engine';
import type { Assembly, Part } from '@brick-workshop/engine';
import type { MenuSection } from './Menu';
import {
  createBuildDocument,
  listSavedBuilds,
  loadSavedBuild,
  openBuildDocument,
  saveBuild,
  writeAutosave,
} from './saved-builds';
import type { SavedBuildSummary } from './saved-builds';

/** Whether a whole build may replace the current one, and the first reason when not. */
type CheckAssembly = (
  next: Assembly,
) => Promise<{ allowed: boolean; issues: readonly { message: string }[] }>;

/**
 * The build's files: the browser autosave, the builds folder (save, the saved list, open), JSON
 * import, and applying a whole build from elsewhere (an import, a saved build, an AI draft) once
 * it passes the checks and the canvas hasn't changed under it.
 */
export function useSavedBuilds({
  assembly,
  assemblyRef,
  runtimeParts,
  setRuntimeParts,
  valid,
  initialSavedId,
  checkAssembly,
  onApplied,
  setMessage,
}: {
  assembly: Assembly;
  assemblyRef: RefObject<Assembly>;
  runtimeParts: Part[];
  setRuntimeParts: Dispatch<SetStateAction<Part[]>>;
  /** The build passes validation, so it may be saved. */
  valid: boolean;
  initialSavedId: string | null;
  checkAssembly: CheckAssembly;
  /** Puts an accepted build on the canvas. */
  onApplied: (next: Assembly) => void;
  setMessage: (message: string) => void;
}) {
  /** The file in the builds folder this build saves to; null until it is first saved. */
  const [savedId, setSavedId] = useState<string | null>(initialSavedId);
  const [savedBuilds, setSavedBuilds] = useState<SavedBuildSummary[]>([]);
  const refreshList = () => listSavedBuilds().then(setSavedBuilds, () => {});

  useEffect(() => {
    writeAutosave(createBuildDocument(assembly, runtimeParts), savedId);
  }, [assembly, runtimeParts, savedId]);
  useEffect(() => {
    // Without the dev or preview server there is no builds folder; the list stays empty.
    void refreshList();
  }, []);

  async function applyImportedAssembly(next: Assembly, original: Assembly, label: string) {
    const changed = () => {
      if (assemblyRef.current === original) return false;
      setMessage('Current build changed. Try again with the latest build.');
      return true;
    };
    if (changed()) return false;
    const assessment = await checkAssembly(next);
    if (changed()) return false;
    if (!assessment.allowed) {
      setMessage(`${label} rejected. ${assessment.issues[0].message}`);
      return false;
    }
    onApplied(next);
    setMessage(`${label} applied. Not approved for construction.`);
    return true;
  }

  async function importAssemblyFile(file?: File) {
    if (!file) return;
    try {
      if (file.size > 2_000_000) throw new Error('Assembly JSON must be smaller than 2 MB.');
      const next = importAssembly(JSON.parse(await file.text()));
      if (await applyImportedAssembly(next, assembly, 'Imported assembly')) setSavedId(null);
    } catch (error) {
      setMessage(
        `Import failed. ${error instanceof Error ? error.message : 'Invalid assembly JSON.'}`,
      );
    }
  }

  async function saveCurrent() {
    if (assembly.bricks.length === 0 || !valid) return;
    try {
      const saved = await saveBuild(createBuildDocument(assembly, runtimeParts), savedId);
      setSavedId(saved.id);
      setMessage(`Saved to ${saved.path}`);
      void refreshList();
    } catch (error) {
      setMessage(`Save failed. ${error instanceof Error ? error.message : ''}`.trim());
    }
  }

  async function openSaved(id: string) {
    const original = assembly;
    try {
      const { assembly: next, parts } = openBuildDocument(await loadSavedBuild(id));
      setRuntimeParts((current) => [
        ...current,
        ...parts.filter((part) => !current.some((entry) => entry.id === part.id)),
      ]);
      if (await applyImportedAssembly(next, original, `Saved build “${next.name}”`)) setSavedId(id);
    } catch (error) {
      setMessage(`Open failed. ${error instanceof Error ? error.message : 'Invalid saved build.'}`);
    }
  }

  return {
    savedId,
    /** Forgets the file: the next save writes a new one. */
    detach: () => setSavedId(null),
    savedBuilds,
    applyImportedAssembly,
    importAssemblyFile,
    saveCurrent,
    openSaved,
  };
}

/** The File menu's list of saved builds, opening one on select. */
export function useSavedBuildsSection(
  savedBuilds: readonly SavedBuildSummary[],
  savedId: string | null,
  openSaved: (id: string) => Promise<void>,
) {
  return useMemo<MenuSection[]>(
    () =>
      savedBuilds.length
        ? [
            {
              title: 'Saved builds',
              items: savedBuilds.map((build) => ({
                key: build.id,
                label: build.name,
                hint: build.id === savedId ? 'current' : `${build.pieces} pcs`,
                onSelect: () => void openSaved(build.id),
              })),
            },
          ]
        : [],
    [savedBuilds, savedId, openSaved],
  );
}
