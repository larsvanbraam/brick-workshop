import { useEffect, useRef, useState } from 'react';
import type { Dispatch, RefObject, SetStateAction } from 'react';
import { getBuildArea, MAX_PIECES } from '@brick-workshop/engine';
import type { Assembly, EditPolicy, EncodedVoxelModel } from '@brick-workshop/engine';
import { captureCanvas, streamGeneration } from './generation';
import type { DraftResult, GenerationEvent, PhotoReference } from './generation';
import type { GenerationSource, PreviewMode } from './generation-support';

/** What a run reads from the form. */
export interface GenerationRunInput {
  original: Assembly;
  source: GenerationSource;
  result: DraftResult | null;
  previewMode: PreviewMode;
  /** The preview's container, searched for the canvas that shows Claude the draft. */
  scene: RefObject<HTMLDivElement | null>;
  prompt: string;
  photos: PhotoReference[];
  modelReference: (EncodedVoxelModel & { origin: { x: number; z: number } }) | null;
  consent: boolean;
  maxPieces: number;
  maxTurns: number;
  policy: EditPolicy;
  observedOnly: boolean;
  stale: boolean;
}

/** What a run writes back to the form. */
export interface GenerationRunOutput {
  setResult: (result: DraftResult) => void;
  setSource: (source: GenerationSource) => void;
  setMaxPieces: Dispatch<SetStateAction<number>>;
  setPreviewMode: (mode: PreviewMode) => void;
  setCameraRevision: Dispatch<SetStateAction<number>>;
  setError: (error: string) => void;
  setEvents: Dispatch<SetStateAction<GenerationEvent[]>>;
  /** Refreshes the server status once the run is over. */
  refreshStatus: () => Promise<void>;
}

/**
 * The generation run: whether it is busy, the turn, the elapsed timer,
 * token usage and the latest draft Claude has placed so far; tool and text events go to
 * `setEvents`. `generate` streams a run and keeps a
 * partial draft when it fails or is cancelled; `cancel` stops it, and so does unmounting.
 */
export function useGenerationRun(
  {
    original,
    source,
    result,
    previewMode,
    scene,
    prompt,
    photos,
    modelReference,
    consent,
    maxPieces,
    maxTurns,
    policy,
    observedOnly,
    stale,
  }: GenerationRunInput,
  {
    setResult,
    setSource,
    setMaxPieces,
    setPreviewMode,
    setCameraRevision,
    setError,
    setEvents,
    refreshStatus,
  }: GenerationRunOutput,
) {
  const abort = useRef<AbortController | null>(null);
  const [busy, setBusy] = useState(false);
  const [turn, setTurn] = useState(0);
  const [elapsed, setElapsed] = useState(0);
  const [usage, setUsage] = useState<DraftResult['usage']>({
    inputTokens: 0,
    outputTokens: 0,
  });
  // The latest draft Claude has placed so far in the running generation.
  const [liveDraft, setLiveDraft] = useState<Assembly | null>(null);

  useEffect(() => {
    if (!busy) return;
    const started = Date.now();
    const timer = setInterval(() => setElapsed(Math.floor((Date.now() - started) / 1000)), 1000);
    return () => clearInterval(timer);
  }, [busy]);

  useEffect(
    () => () => {
      abort.current?.abort();
    },
    [],
  );

  function cancel() {
    abort.current?.abort();
  }

  async function generate() {
    if (busy || !consent || stale) return;
    const initial =
      source === 'current'
        ? original
        : source === 'draft' && result
          ? result.assembly
          : { name: 'AI draft', buildArea: getBuildArea(original), bricks: [] };
    // The draft preview shows Claude what it is revising; large drafts are not listed in full.
    const canvas =
      source === 'draft' && result && previewMode === 'draft'
        ? scene.current?.querySelector('canvas')
        : null;
    const render = canvas ? captureCanvas(canvas) : null;
    const controller = new AbortController();
    abort.current = controller;
    setBusy(true);
    // The clock restarts with each run; the effect above then counts it up.
    setElapsed(0);
    setError('');
    setEvents([]);
    setTurn(0);
    setUsage({ inputTokens: 0, outputTokens: 0 });
    setLiveDraft(null);
    let live: Assembly | null = null;
    let latestUsage: DraftResult['usage'] = { inputTokens: 0, outputTokens: 0 };
    try {
      const next = await streamGeneration(
        {
          prompt,
          initial,
          images: photos.map(({ mediaType, data }) => ({ mediaType, data })),
          ...(render ? { render: { mediaType: 'image/jpeg', data: render } } : {}),
          ...(source === 'draft' && modelReference ? { model: modelReference } : {}),
          consent,
          maxPieces,
          maxTurns,
          policy: {
            evidence: policy.evidence,
            physical: policy.physical,
            rejectInfeasible: policy.rejectInfeasible,
            requireObservedColors: observedOnly,
          },
        },
        controller.signal,
        (event) => {
          if (event.type === 'turn') setTurn(event.turn ?? 0);
          if (event.type === 'usage') {
            latestUsage = {
              inputTokens: event.inputTokens ?? 0,
              cachedInputTokens: event.cachedInputTokens ?? 0,
              outputTokens: event.outputTokens ?? 0,
            };
            setUsage(latestUsage);
          }
          if (event.type === 'tool' || event.type === 'text')
            setEvents((current) => [...current, event].slice(-12));
        },
        fetch,
        (assembly) => {
          // Frame the first live draft only; later ones keep the user's camera.
          if (!live) setCameraRevision((current) => current + 1);
          live = assembly;
          setLiveDraft(assembly);
        },
      );
      setResult(next);
      setSource('draft');
      // Leave room for a revision to add pieces as well as rework them.
      setMaxPieces((current) =>
        Math.min(MAX_PIECES, Math.max(current, next.assembly.bricks.length + 300)),
      );
      setUsage(next.usage);
      setPreviewMode('draft');
      setCameraRevision((current) => current + 1);
    } catch (error) {
      const partial: Assembly | null = live;
      const cancelled = controller.signal.aborted;
      if (partial) {
        // Keep what Claude had placed, so it can still be reviewed, revised, exported or applied.
        setResult({
          assembly: partial,
          complete: false,
          reason: cancelled ? 'cancelled' : 'error',
          text: cancelled
            ? 'Generation was cancelled. This is a partial draft with the pieces placed so far.'
            : 'Generation failed before it finished. This is a partial draft with the pieces placed so far.',
          usage: latestUsage,
        });
        setSource('draft');
        setPreviewMode('draft');
      }
      setError(
        cancelled
          ? partial
            ? 'Generation cancelled. The partial draft is kept.'
            : 'Generation cancelled. Any earlier draft is retained.'
          : `${error instanceof Error ? error.message : 'Generation failed.'}${partial ? ' The partial draft is kept.' : ''}`,
      );
    } finally {
      setLiveDraft(null);
      setBusy(false);
      abort.current = null;
      void refreshStatus();
    }
  }

  return { busy, turn, elapsed, usage, liveDraft, cancel, generate };
}
