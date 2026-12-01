import { memo } from 'react';
import { RefreshCw } from 'lucide-react';
import { MAX_BUILD_AREA, MAX_PIECES } from '@brick-workshop/engine';
import type { ModelTriangles } from './model-reference';

/**
 * The advanced options: the piece budget, turn limit and color rule of a run, and how a 3D model
 * is converted (width, scale, and converting again).
 */
export const AdvancedOptions = memo(function AdvancedOptions({
  maxPieces,
  setMaxPieces,
  maxTurns,
  setMaxTurns,
  observedOnly,
  setObservedOnly,
  modelWidth,
  setModelWidth,
  modelTriangles,
  convertModel,
  minifigScale,
  setMinifigScale,
}: {
  maxPieces: number;
  setMaxPieces: (maxPieces: number) => void;
  maxTurns: number;
  setMaxTurns: (maxTurns: number) => void;
  observedOnly: boolean;
  setObservedOnly: (observedOnly: boolean) => void;
  modelWidth: number;
  setModelWidth: (modelWidth: number) => void;
  modelTriangles: ModelTriangles | null;
  convertModel: (triangles: ModelTriangles, maxWidth: number) => Promise<void>;
  minifigScale: boolean;
  setMinifigScale: (minifigScale: boolean) => void;
}) {
  return (
    <details className="generation-advanced">
      <summary>Advanced options</summary>
      <div className="generation-numbers">
        <label className="generation-field">
          Piece budget
          <input
            type="number"
            min={1}
            max={MAX_PIECES}
            value={maxPieces}
            onChange={(event) => setMaxPieces(Number(event.target.value))}
          />
        </label>
        <label className="generation-field">
          Turn limit
          <input
            type="number"
            min={1}
            max={32}
            value={maxTurns}
            onChange={(event) => setMaxTurns(Number(event.target.value))}
          />
        </label>
      </div>
      <label className="generation-checkbox">
        <input
          type="checkbox"
          checked={observedOnly}
          onChange={(event) => setObservedOnly(event.target.checked)}
        />
        Observed colors only
      </label>
      <h3 className="generation-subheading">3D model conversion</h3>
      <div className="generation-model">
        <label className="generation-field">
          Max width in studs
          <input
            type="number"
            min={4}
            max={MAX_BUILD_AREA}
            value={modelWidth}
            onChange={(event) => setModelWidth(Number(event.target.value))}
          />
        </label>
        {modelTriangles && (
          <button
            type="button"
            className="secondary"
            disabled={
              !Number.isInteger(modelWidth) || modelWidth < 4 || modelWidth > MAX_BUILD_AREA
            }
            onClick={() => void convertModel(modelTriangles, modelWidth)}
          >
            <RefreshCw size={14} />
            Convert again
          </button>
        )}
      </div>
      <label className="generation-checkbox generation-scale">
        <input
          type="checkbox"
          checked={minifigScale}
          onChange={(event) => setMinifigScale(event.target.checked)}
        />
        <span>
          Minifig scale: about 34 cm per stud, so doors and windows fit. Off, the model grows to the
          piece budget.
        </span>
      </label>
      <p className="generation-hint">
        Converted in your browser without AI, finished like a set (roof slopes, windows and doors,
        railings, masonry, caps, ridge, plate floor), as wide as the piece budget allows. Revise the
        draft for specific additions.
      </p>
    </details>
  );
});
