import { useMemo, useState } from 'react';
import {
  DEFAULT_PART_COLOR_EVIDENCE,
  importPartColorEvidence,
  importPhysicalData,
} from '@brick-workshop/engine';
import type {
  EditPolicy,
  PartColorEvidence,
  PhysicalData,
  PhysicalOptions,
} from '@brick-workshop/engine';
import type { PhysicalSettings } from './DetailsPanel';

/**
 * What edits are checked against: the physical data and mass settings the static check uses,
 * whether it may reject an edit, and the part and color evidence, each kept in browser storage
 * where that is available.
 */
export function usePhysicalPolicy(setMessage: (message: string) => void) {
  const [physicalData, setPhysicalData] = useState<PhysicalData>(() => {
    try {
      const saved = localStorage.getItem('brick-workshop-physical-data-v1');
      return importPhysicalData(saved ? JSON.parse(saved) : { version: 1, parts: {} });
    } catch {
      return { version: 1, parts: {} };
    }
  });
  const [estimateMissingMasses, setEstimateMissingMasses] = useState(true);
  const [useCatalogMasses, setUseCatalogMasses] = useState(true);
  const [useDefaultStudConnection, setUseDefaultStudConnection] = useState(true);
  const [rejectInfeasible, setRejectInfeasible] = useState(true);
  const [evidence, setEvidence] = useState<PartColorEvidence>(() => {
    try {
      const saved = localStorage.getItem('brick-workshop-part-color-evidence-v1');
      return saved ? importPartColorEvidence(JSON.parse(saved)) : DEFAULT_PART_COLOR_EVIDENCE;
    } catch {
      return DEFAULT_PART_COLOR_EVIDENCE;
    }
  });
  const physicalOptions = useMemo<PhysicalOptions>(
    () => ({
      data: physicalData,
      estimateMissingMasses,
      useCatalogMasses,
      useDefaultStudConnection,
    }),
    [physicalData, estimateMissingMasses, useCatalogMasses, useDefaultStudConnection],
  );
  const editPolicy = useMemo<EditPolicy>(
    () => ({
      evidence,
      requireObservedColors: false,
      rejectInfeasible,
      physical: physicalOptions,
    }),
    [evidence, rejectInfeasible, physicalOptions],
  );
  const settings = useMemo<PhysicalSettings>(
    () => ({ useCatalogMasses, estimateMissingMasses, useDefaultStudConnection, rejectInfeasible }),
    [useCatalogMasses, estimateMissingMasses, useDefaultStudConnection, rejectInfeasible],
  );
  function applySettings(next: PhysicalSettings) {
    setUseCatalogMasses(next.useCatalogMasses);
    setUseDefaultStudConnection(next.useDefaultStudConnection);
    setEstimateMissingMasses(next.estimateMissingMasses);
    setRejectInfeasible(next.rejectInfeasible);
  }
  async function importPhysics(file?: File) {
    if (!file) return;
    try {
      if (file.size > 2_000_000) throw new Error('Physical data must be smaller than 2 MB.');
      const next = importPhysicalData(JSON.parse(await file.text()));
      setPhysicalData(next);
      try {
        localStorage.setItem('brick-workshop-physical-data-v1', JSON.stringify(next));
        setMessage(
          'Physical data imported. Provenance is supplied by the data owner, not independently verified.',
        );
      } catch {
        setMessage('Physical data imported for this session; browser storage is unavailable.');
      }
    } catch (error) {
      setMessage(error instanceof Error ? error.message : 'Invalid physical data.');
    }
  }

  function clearPhysics() {
    setPhysicalData({ version: 1, parts: {} });
    try {
      localStorage.removeItem('brick-workshop-physical-data-v1');
    } catch {
      setMessage('Physical data cleared for this session; browser storage is unavailable.');
    }
  }

  async function importEvidence(file?: File) {
    if (!file) return;
    try {
      if (file.size > 2_000_000) throw new Error('Evidence JSON must be smaller than 2 MB.');
      const next = importPartColorEvidence(JSON.parse(await file.text()));
      setEvidence(next);
      let saved = true;
      try {
        localStorage.setItem('brick-workshop-part-color-evidence-v1', JSON.stringify(next));
      } catch {
        saved = false;
      }
      setMessage(
        `Imported ${next.observations.length} observed combinations.${saved ? '' : ' Available for this session only.'}`,
      );
    } catch (error) {
      setMessage(
        `Evidence import failed: ${error instanceof Error ? error.message : 'Invalid JSON'}`,
      );
    }
  }
  return {
    physicalData,
    evidence,
    physicalOptions,
    editPolicy,
    settings,
    applySettings,
    importPhysics,
    clearPhysics,
    importEvidence,
  };
}
