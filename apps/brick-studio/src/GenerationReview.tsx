import { memo } from 'react';
import type { Dispatch, RefObject, SetStateAction } from 'react';
import { Maximize, Sparkles } from 'lucide-react';
import { getBuildArea, MAX_HEIGHT } from '@brick-workshop/engine';
import type { Assembly, PolicyAssessment } from '@brick-workshop/engine';
import { useLDrawLibrary } from '@brick-workshop/render/ldraw';
import { Scene } from './Scene';
import type { DraftResult, PhotoReference } from './generation';
import { describeActivity } from './generation-support';
import type { DraftView, PreviewMode } from './generation-support';
import type { GenerationEvent } from './generation';

const ignore = () => {};
const NO_SELECTION: readonly string[] = [];

/**
 * The review section: a preview of the draft (or a reference photo) with the progress overlay
 * while Claude works, and the report on the draft with its policy check.
 */
export const GenerationReview = memo(function GenerationReview({
  scene,
  busy,
  result,
  liveDraft,
  events,
  turn,
  maxTurns,
  photos,
  photoIndex,
  previewMode,
  setPreviewMode,
  view,
  setView,
  cameraRevision,
  setCameraRevision,
  assessment,
}: {
  scene: RefObject<HTMLDivElement | null>;
  busy: boolean;
  result: DraftResult | null;
  liveDraft: Assembly | null;
  events: GenerationEvent[];
  turn: number;
  maxTurns: number;
  photos: PhotoReference[];
  photoIndex: number;
  previewMode: PreviewMode;
  setPreviewMode: (mode: PreviewMode) => void;
  view: DraftView;
  setView: (view: DraftView) => void;
  cameraRevision: number;
  setCameraRevision: Dispatch<SetStateAction<number>>;
  assessment: PolicyAssessment | null;
}) {
  const shown = busy && liveDraft ? liveDraft : (result?.assembly ?? null);
  const library = useLDrawLibrary(shown?.bricks.map((brick) => brick.partId) ?? []);
  const activity = describeActivity(events.at(-1));
  return (
    <section className="generation-review" aria-label="Draft review">
      <div className="generation-preview-toolbar">
        <div role="tablist" aria-label="Preview content">
          <button
            type="button"
            role="tab"
            aria-selected={previewMode === 'draft'}
            onClick={() => setPreviewMode('draft')}
          >
            Draft
          </button>
          {photos.length > 0 && (
            <button
              type="button"
              role="tab"
              aria-selected={previewMode === 'reference'}
              onClick={() => setPreviewMode('reference')}
            >
              Reference
            </button>
          )}
        </div>
        {result && previewMode === 'draft' && (
          <div className="generation-view-controls">
            <select
              aria-label="Draft view"
              value={view}
              onChange={(event) => setView(event.target.value as DraftView)}
            >
              <option value="perspective">Perspective</option>
              <option value="top">Top</option>
              <option value="front">Front</option>
            </select>
            <button
              type="button"
              className="icon-button small"
              title="Reset draft camera"
              aria-label="Reset draft camera"
              onClick={() => setCameraRevision((current) => current + 1)}
            >
              <Maximize size={15} />
            </button>
          </div>
        )}
      </div>
      <div className="generation-scene" ref={scene}>
        {previewMode === 'reference' && photos[photoIndex] ? (
          <img
            className="generation-reference"
            src={`data:image/jpeg;base64,${photos[photoIndex].data}`}
            alt={photos[photoIndex].name}
          />
        ) : shown ? (
          <Scene
            assembly={shown}
            selectedIds={NO_SELECTION}
            onSelect={ignore}
            ghost={null}
            ghostValid={false}
            layer={MAX_HEIGHT}
            explode={false}
            view={view}
            cameraRevision={cameraRevision}
            models={library.models}
            onReady={ignore}
          />
        ) : busy ? null : (
          <div className="generation-empty">
            <Sparkles size={28} />
            <span>No draft</span>
          </div>
        )}
        {busy && previewMode === 'draft' && (
          <div
            className={`generation-working${liveDraft ? ' strip' : result ? ' over-draft' : ''}`}
            aria-hidden="true"
          >
            <div className="generation-bricks">
              <span />
              <span />
              <span />
            </div>
            <strong>
              {liveDraft
                ? `Claude is building: ${liveDraft.bricks.length} pieces so far`
                : result
                  ? 'Claude is revising the draft'
                  : 'Claude is building a draft'}
            </strong>
            <span key={activity} className="generation-activity">
              {activity}…
            </span>
            <div className="generation-meter">
              <div
                style={{
                  width: `${Math.min(100, (turn / maxTurns) * 100)}%`,
                }}
              />
            </div>
          </div>
        )}
      </div>
      {result && (
        <div className="generation-report">
          <div className="generation-report-heading">
            <strong>{result.assembly.name}</strong>
            <span className="document-tag">UNVERIFIED DRAFT</span>
          </div>
          <dl>
            <div>
              <dt>Pieces</dt>
              <dd>{result.assembly.bricks.length}</dd>
            </div>
            <div>
              <dt>Board</dt>
              <dd>
                {getBuildArea(result.assembly)} x {getBuildArea(result.assembly)} studs
              </dd>
            </div>
            <div>
              <dt>Geometry</dt>
              <dd>{assessment?.geometry.length ? 'Rejected' : 'Validated'}</dd>
            </div>
            <div>
              <dt>Gravity</dt>
              <dd>{assessment?.physical?.gravity ?? 'Unknown'}</dd>
            </div>
          </dl>
          <p>{result.text || `Partial result: ${result.reason}.`}</p>
          <p>Construction sequence, strength and physical buildability are not certified.</p>
          {assessment && !assessment.allowed && (
            <p className="generation-error">{assessment.issues[0].message}</p>
          )}
        </div>
      )}
    </section>
  );
});
