import { useEffect, useRef, useState } from 'react';
import { Download, Sparkles } from 'lucide-react';
import type { Assembly, EditPolicy, PolicyAssessment } from '@brick-workshop/engine';
import { preparePhoto } from './generation';
import type { DraftResult, GenerationEvent, PhotoReference } from './generation';
import type { DraftView, GenerationSource, PreviewMode } from './generation-support';
import { GenerationForm } from './GenerationForm';
import { GenerationHeader } from './GenerationHeader';
import { GenerationReview } from './GenerationReview';
import { useDraftAssessment } from './use-draft-assessment';
import { useGenerationRun } from './use-generation-run';
import { useModelConversion } from './use-model-conversion';
import { useServerStatus } from './use-server-status';
import './generation.css';

/**
 * The AI generation dialog: the form that briefs Claude, the run's progress and live drafts, and
 * the review of the finished draft with the buttons to export or apply it.
 */
export function GenerationPanel({
  assembly,
  policy,
  checkAssembly,
  initialPrompt = '',
  onClose,
  onApply,
  onExport,
}: {
  assembly: Assembly;
  policy: EditPolicy;
  /** The policy check of a draft, with its physical part run off the main thread. */
  checkAssembly: (draft: Assembly) => Promise<PolicyAssessment>;
  initialPrompt?: string;
  onClose: () => void;
  onApply: (draft: Assembly, original: Assembly) => Promise<boolean>;
  onExport: (draft: Assembly) => void;
}) {
  const dialog = useRef<HTMLDialogElement>(null);
  const scene = useRef<HTMLDivElement>(null);
  const [original] = useState(() => assembly);
  const { status, refreshStatus } = useServerStatus();
  const [prompt, setPrompt] = useState(initialPrompt);
  const [source, setSource] = useState<GenerationSource>('new');
  const [maxPieces, setMaxPieces] = useState(600);
  const [maxTurns, setMaxTurns] = useState(24);
  const [observedOnly, setObservedOnly] = useState(true);
  const [photos, setPhotos] = useState<PhotoReference[]>([]);
  const [events, setEvents] = useState<GenerationEvent[]>([]);
  const [processing, setProcessing] = useState(false);
  const [consent, setConsent] = useState(false);
  const [result, setResult] = useState<DraftResult | null>(null);
  const [error, setError] = useState('');
  const [view, setView] = useState<DraftView>('perspective');
  const [cameraRevision, setCameraRevision] = useState(0);
  const [previewMode, setPreviewMode] = useState<PreviewMode>('draft');
  const [photoIndex, setPhotoIndex] = useState(0);
  const assessment = useDraftAssessment(result, policy, checkAssembly);
  const stale = assembly !== original;

  const model = useModelConversion(
    { original, policy, observedOnly, photos },
    {
      setError,
      setProcessing,
      setPhotos,
      setConsent,
      setObservedOnly,
      setResult,
      setSource,
      setMaxPieces,
      setPrompt,
      setEvents,
      setPreviewMode,
      setCameraRevision,
    },
  );
  const run = useGenerationRun(
    {
      original,
      source,
      result,
      previewMode,
      scene,
      prompt,
      photos,
      modelReference: model.modelReference,
      consent,
      maxPieces,
      maxTurns,
      policy,
      observedOnly,
      stale,
    },
    {
      setResult,
      setSource,
      setMaxPieces,
      setPreviewMode,
      setCameraRevision,
      setError,
      setEvents,
      refreshStatus,
    },
  );
  const { busy } = run;

  useEffect(() => {
    const previous = document.activeElement;
    const modal = dialog.current;
    modal?.showModal();
    return () => {
      modal?.close();
      if (previous instanceof HTMLElement) previous.focus();
    };
  }, []);

  async function addPhotos(files: FileList | null) {
    if (!files?.length) return;
    setError('');
    if (photos.length + files.length > 4) {
      setError('Use at most four reference photos.');
      return;
    }
    setProcessing(true);
    try {
      const next: PhotoReference[] = [];
      for (const file of Array.from(files)) next.push(await preparePhoto(file));
      setPhotos((current) => [...current, ...next]);
      setConsent(false);
    } catch (error) {
      setError(error instanceof Error ? error.message : 'Photo could not be decoded.');
    } finally {
      setProcessing(false);
    }
  }

  return (
    <dialog
      ref={dialog}
      className="generation-dialog"
      aria-labelledby="generation-title"
      onCancel={(event) => {
        event.preventDefault();
        onClose();
      }}
      onKeyDown={(event) => {
        if (event.key === 'Escape') {
          event.preventDefault();
          onClose();
        }
      }}
    >
      <GenerationHeader
        status={status}
        busy={busy}
        refreshStatus={refreshStatus}
        onClose={onClose}
      />
      <div className="generation-body">
        <GenerationForm
          status={status}
          busy={busy}
          processing={processing}
          result={result}
          source={source}
          prompt={prompt}
          consent={consent}
          setConsent={setConsent}
          error={error}
          stale={stale}
          maxPieces={maxPieces}
          maxTurns={maxTurns}
          turn={run.turn}
          elapsed={run.elapsed}
          usage={run.usage}
          events={events}
          generate={run.generate}
          cancel={run.cancel}
          startingPoint={{
            setSource,
            originalPieces: original.bricks.length,
            setMaxPieces,
            setPrompt,
            photos,
            setPhotos,
            addPhotos,
            addModel: model.addModel,
            modelTriangles: model.modelTriangles,
            setPhotoIndex,
            setPreviewMode,
          }}
          advanced={{
            maxPieces,
            setMaxPieces,
            maxTurns,
            setMaxTurns,
            observedOnly,
            setObservedOnly,
            modelWidth: model.modelWidth,
            setModelWidth: model.setModelWidth,
            modelTriangles: model.modelTriangles,
            convertModel: model.convertModel,
            minifigScale: model.minifigScale,
            setMinifigScale: model.setMinifigScale,
          }}
        />
        <GenerationReview
          scene={scene}
          busy={busy}
          result={result}
          liveDraft={run.liveDraft}
          events={events}
          turn={run.turn}
          maxTurns={maxTurns}
          photos={photos}
          photoIndex={photoIndex}
          previewMode={previewMode}
          setPreviewMode={setPreviewMode}
          view={view}
          setView={setView}
          cameraRevision={cameraRevision}
          setCameraRevision={setCameraRevision}
          assessment={assessment}
        />
      </div>
      <footer className="generation-actions">
        <button
          type="button"
          className="secondary"
          disabled={!result || busy}
          onClick={() => result && onExport(result.assembly)}
        >
          <Download size={15} />
          Export draft
        </button>
        <button
          type="button"
          className="primary"
          disabled={!result?.assembly.bricks.length || busy || stale || !assessment?.allowed}
          onClick={() => {
            if (!result) return;
            void onApply(result.assembly, original).then((applied) => {
              if (applied) onClose();
              else setError('Draft could not be applied under the current policy.');
            });
          }}
        >
          <Sparkles size={15} />
          Apply draft
        </button>
      </footer>
    </dialog>
  );
}
