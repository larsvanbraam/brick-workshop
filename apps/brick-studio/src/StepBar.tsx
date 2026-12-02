import { memo, useState } from 'react';
import { ChevronLeft, ChevronRight, Pause, Play, X } from 'lucide-react';
import { COLORS, getPart } from '@brick-workshop/engine';
import type { InstructionPart, InstructionStep } from '@brick-workshop/engine';
import { displayHex } from '@brick-workshop/render/ldraw-materials';
import { usePartThumbnail } from '@brick-workshop/render/part-thumbnails';
import { STEP_SIZES } from './instructions/layout';
import type { StepSize } from './instructions/layout';

function CalloutPart({ part }: { part: InstructionPart }) {
  const [element, setElement] = useState<HTMLElement | null>(null);
  const thumbnail = usePartThumbnail(part.partId, element);
  const color = COLORS.find((entry) => entry.id === part.color);
  const name = getPart(part.partId).name;
  return (
    <li ref={setElement} title={`${part.quantity} × ${name}${color ? `, ${color.name}` : ''}`}>
      <span className="step-part-visual">
        {thumbnail && <img src={thumbnail} alt="" draggable={false} />}
        <i style={{ backgroundColor: color ? displayHex(color) : undefined }} />
      </span>
      <span className="step-part-count">{part.quantity}×</span>
    </li>
  );
}

/**
 * Steps through the build as its instructions would: back, play and forward, a slider over every
 * step, the step's parts, and the step size the manual would use.
 */
export const StepBar = memo(function StepBar({
  loading,
  step,
  index,
  count,
  playing,
  size,
  go,
  move,
  togglePlaying,
  setSize,
  close,
}: {
  loading: boolean;
  step: InstructionStep | null;
  index: number;
  count: number;
  playing: boolean;
  size: StepSize;
  go: (index: number) => void;
  move: (direction: 1 | -1) => void;
  togglePlaying: () => void;
  setSize: (size: StepSize) => void;
  close: () => void;
}) {
  const copies = step?.section?.copies;
  return (
    <div className="step-bar floating" role="group" aria-label="Building steps">
      <div className="step-bar-row">
        <button
          className="icon-button"
          title="Previous step (←)"
          aria-label="Previous step"
          disabled={loading || index < 0}
          onClick={() => move(-1)}
        >
          <ChevronLeft size={18} />
        </button>
        <button
          className="icon-button"
          title={playing ? 'Pause (Space)' : 'Play (Space)'}
          aria-label={playing ? 'Pause' : 'Play'}
          aria-pressed={playing}
          disabled={loading || !count}
          onClick={togglePlaying}
        >
          {playing ? <Pause size={16} /> : <Play size={16} />}
        </button>
        <button
          className="icon-button"
          title="Next step (→)"
          aria-label="Next step"
          disabled={loading || index >= count - 1}
          onClick={() => move(1)}
        >
          <ChevronRight size={18} />
        </button>
        <span className="step-label" aria-live="polite">
          {loading ? (
            'Planning steps…'
          ) : index < 0 ? (
            'Start'
          ) : (
            <>
              Step <strong>{index + 1}</strong> of {count}
            </>
          )}
        </span>
        <input
          className="step-slider"
          type="range"
          min={-1}
          max={Math.max(0, count - 1)}
          value={index}
          disabled={loading}
          aria-label="Step"
          onChange={(event) => go(Number(event.target.value))}
        />
        <div className="segmented" role="group" aria-label="Step size">
          {(Object.keys(STEP_SIZES) as StepSize[]).map((id) => (
            <button
              key={id}
              aria-pressed={size === id}
              title={`At most ${STEP_SIZES[id].maxPiecesPerStep} pieces a step`}
              onClick={() => setSize(id)}
            >
              {STEP_SIZES[id].label}
            </button>
          ))}
        </div>
        <button
          className="icon-button"
          title="Stop stepping (Esc)"
          aria-label="Stop stepping"
          onClick={close}
        >
          <X size={16} />
        </button>
      </div>
      {step && (
        <ul className="step-parts" aria-label="Parts in this step">
          {step.parts.map((part) => (
            <CalloutPart key={`${part.partId}:${part.color}`} part={part} />
          ))}
          {copies && copies > 1 && (
            <li className="step-copies" title={`Build ${copies} of these side by side`}>
              {copies}x
            </li>
          )}
        </ul>
      )}
    </div>
  );
});
