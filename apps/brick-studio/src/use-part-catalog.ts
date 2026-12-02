import { useMemo, useState } from 'react';
import { PARTS, registerPart } from '@brick-workshop/engine';
import type { Part } from '@brick-workshop/engine';

/**
 * The parts the tray offers: the engine's catalogue plus library parts taken in from the part
 * browser or a saved build, filtered by the tray's search and category.
 */
export function usePartCatalog(initialRuntimeParts: Part[]) {
  const [runtimeParts, setRuntimeParts] = useState<Part[]>(initialRuntimeParts);
  const [search, setSearch] = useState('');
  const [category, setCategory] = useState('all');
  const parts = useMemo(
    () =>
      [...PARTS, ...runtimeParts].filter(
        (part) =>
          (category === 'all' || category === part.kind || category === part.family) &&
          `${part.name} ${part.id}`.toLowerCase().includes(search.toLowerCase()),
      ),
    [category, search, runtimeParts],
  );
  return {
    runtimeParts,
    setRuntimeParts,
    search,
    setSearch,
    category,
    setCategory,
    parts,
    /** Registers a library part with the engine (once) and clears the filter so the tray shows it. */
    adopt(part: Part) {
      if (!PARTS.some((entry) => entry.id === part.id)) {
        registerPart(part);
        setRuntimeParts((current) =>
          current.some((entry) => entry.id === part.id) ? current : [...current, part],
        );
      }
      setCategory('all');
      setSearch('');
    },
  };
}
