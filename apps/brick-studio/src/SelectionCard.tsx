import { memo } from 'react';
import {
  ChevronDown,
  ChevronUp,
  Copy,
  CopyPlus,
  Rotate3d,
  RotateCcw,
  RotateCw,
  Trash2,
} from 'lucide-react';
import type { Dispatch, SetStateAction } from 'react';
import { COLORS, getPart } from '@brick-workshop/engine';
import type { Brick } from '@brick-workshop/engine';
import { displayHex } from '@brick-workshop/render/ldraw-materials';
import { QUICK_COLORS, StableColorPicker, colorName } from './app-support';
import { LIFT_STEP } from './placement';

/**
 * The selected pieces: their color, name and part, and the buttons that turn, tip, lift, copy or
 * remove them. Several pieces turn about their middle and move together; only one tips.
 */
export const SelectionCard = memo(function SelectionCard({
  selection,
  selectionColorsOpen,
  setSelectionColorsOpen,
  recolorSelected,
  rotateSelected,
  tipSelected,
  liftSelected,
  pickUp,
  duplicateSelection,
  removeSelected,
}: {
  selection: readonly Brick[];
  selectionColorsOpen: boolean;
  setSelectionColorsOpen: Dispatch<SetStateAction<boolean>>;
  recolorSelected: (id: number) => void;
  rotateSelected: (direction?: 1 | -1) => void;
  tipSelected: (direction?: 1 | -1) => void;
  liftSelected: (plates: number) => void;
  pickUp: (brick: Brick) => void;
  duplicateSelection: () => void;
  removeSelected: () => void;
}) {
  const selected = selection[0];
  const single = selection.length === 1;
  const thing = single ? 'piece' : 'pieces';
  const colors = new Set(selection.map((brick) => brick.color));
  const parts = new Set(selection.map((brick) => brick.partId));
  return (
    <div
      className="selection-card floating"
      aria-label={single ? 'Selected piece' : 'Selected pieces'}
    >
      {selectionColorsOpen && (
        <div className="selection-colors floating" aria-label={`Recolor ${thing}`}>
          <div className="quick-colors" role="group" aria-label="Common colors">
            {QUICK_COLORS.map((id) => {
              const entry = COLORS.find((item) => item.id === id)!;
              return (
                <button
                  key={id}
                  className="swatch"
                  aria-label={entry.name}
                  aria-pressed={colors.size === 1 && selected.color === id}
                  title={entry.name}
                  style={{ backgroundColor: displayHex(entry) }}
                  onClick={() => recolorSelected(id)}
                />
              );
            })}
          </div>
          <StableColorPicker color={selected.color} onChange={recolorSelected} />
        </div>
      )}
      <button
        className="selection-color"
        title="Change color"
        aria-label={
          colors.size === 1
            ? `Change color, currently ${colorName(selected.color)}`
            : `Change color of ${selection.length} pieces in ${colors.size} colors`
        }
        aria-expanded={selectionColorsOpen}
        style={{
          backgroundColor: displayHex(COLORS.find((entry) => entry.id === selected.color)!),
        }}
        onClick={() => setSelectionColorsOpen(!selectionColorsOpen)}
      />
      <div className="selection-copy">
        {single ? (
          <>
            <strong>{getPart(selected.partId).name}</strong>
            <small>
              {colorName(selected.color)} · #{selected.partId}
            </small>
          </>
        ) : (
          <>
            <strong>{selection.length} pieces</strong>
            <small>
              {parts.size} {parts.size === 1 ? 'part' : 'parts'} · {colors.size}{' '}
              {colors.size === 1 ? 'color' : 'colors'}
            </small>
          </>
        )}
      </div>
      <button
        className="icon-button"
        title="Rotate left (⇧R)"
        aria-label={`Rotate ${thing} counter-clockwise`}
        onClick={() => rotateSelected(-1)}
      >
        <RotateCcw size={16} />
      </button>
      <button
        className="icon-button"
        title="Rotate right (R)"
        aria-label={`Rotate ${thing} clockwise`}
        onClick={() => rotateSelected(1)}
      >
        <RotateCw size={16} />
      </button>
      {single && (
        <button
          className="icon-button"
          title="Tip onto its side (T)"
          aria-label="Tip piece onto its side"
          onClick={() => tipSelected(1)}
        >
          <Rotate3d size={16} />
        </button>
      )}
      <button
        className="icon-button"
        title="Move up half a plate (↑)"
        aria-label={`Move ${thing} up`}
        onClick={() => liftSelected(LIFT_STEP)}
      >
        <ChevronUp size={16} />
      </button>
      <button
        className="icon-button"
        title="Move down half a plate (↓)"
        aria-label={`Move ${thing} down`}
        onClick={() => liftSelected(-LIFT_STEP)}
      >
        <ChevronDown size={16} />
      </button>
      {single && (
        <button
          className="icon-button"
          title="Build with this part and color (⌥ click)"
          aria-label="Build with this part and color"
          onClick={() => pickUp(selected)}
        >
          <Copy size={16} />
        </button>
      )}
      <button
        className="icon-button"
        title="Duplicate and place the copy (⌘D)"
        aria-label={`Duplicate ${thing}`}
        onClick={duplicateSelection}
      >
        <CopyPlus size={16} />
      </button>
      <button
        className="icon-button danger"
        title="Remove (Delete)"
        aria-label={`Remove ${thing}`}
        onClick={removeSelected}
      >
        <Trash2 size={16} />
      </button>
    </div>
  );
});
