import { memo } from 'react';
import { ChevronDown, ChevronUp, Copy, Rotate3d, RotateCcw, RotateCw, Trash2 } from 'lucide-react';
import type { Dispatch, SetStateAction } from 'react';
import { COLORS, getPart } from '@brick-workshop/engine';
import type { Brick } from '@brick-workshop/engine';
import { displayHex } from '@brick-workshop/render/ldraw-materials';
import { QUICK_COLORS, StableColorPicker, colorName } from './app-support';
import { LIFT_STEP } from './placement';

/** The selected piece: its color, name and part, and the buttons that turn, tip, lift, copy or remove it. */
export const SelectionCard = memo(function SelectionCard({
  selected,
  selectionColorsOpen,
  setSelectionColorsOpen,
  recolorSelected,
  rotateSelected,
  tipSelected,
  liftSelected,
  pickUp,
  removeBrick,
}: {
  selected: Brick;
  selectionColorsOpen: boolean;
  setSelectionColorsOpen: Dispatch<SetStateAction<boolean>>;
  recolorSelected: (id: number) => void;
  rotateSelected: (direction?: 1 | -1) => void;
  tipSelected: (direction?: 1 | -1) => void;
  liftSelected: (plates: number) => void;
  pickUp: (brick: Brick) => void;
  removeBrick: (id: string) => void;
}) {
  return (
    <div className="selection-card floating" aria-label="Selected piece">
      {selectionColorsOpen && (
        <div className="selection-colors floating" aria-label="Recolor piece">
          <div className="quick-colors" role="group" aria-label="Common colors">
            {QUICK_COLORS.map((id) => {
              const entry = COLORS.find((item) => item.id === id)!;
              return (
                <button
                  key={id}
                  className="swatch"
                  aria-label={entry.name}
                  aria-pressed={selected.color === id}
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
        aria-label={`Change color, currently ${colorName(selected.color)}`}
        aria-expanded={selectionColorsOpen}
        style={{
          backgroundColor: displayHex(COLORS.find((entry) => entry.id === selected.color)!),
        }}
        onClick={() => setSelectionColorsOpen(!selectionColorsOpen)}
      />
      <div className="selection-copy">
        <strong>{getPart(selected.partId).name}</strong>
        <small>
          {colorName(selected.color)} · #{selected.partId}
        </small>
      </div>
      <button
        className="icon-button"
        title="Rotate left (⇧R)"
        aria-label="Rotate piece counter-clockwise"
        onClick={() => rotateSelected(-1)}
      >
        <RotateCcw size={16} />
      </button>
      <button
        className="icon-button"
        title="Rotate right (R)"
        aria-label="Rotate piece clockwise"
        onClick={() => rotateSelected(1)}
      >
        <RotateCw size={16} />
      </button>
      <button
        className="icon-button"
        title="Tip onto its side (T)"
        aria-label="Tip piece onto its side"
        onClick={() => tipSelected(1)}
      >
        <Rotate3d size={16} />
      </button>
      <button
        className="icon-button"
        title="Move up half a plate (↑)"
        aria-label="Move piece up"
        onClick={() => liftSelected(LIFT_STEP)}
      >
        <ChevronUp size={16} />
      </button>
      <button
        className="icon-button"
        title="Move down half a plate (↓)"
        aria-label="Move piece down"
        onClick={() => liftSelected(-LIFT_STEP)}
      >
        <ChevronDown size={16} />
      </button>
      <button
        className="icon-button"
        title="Build with this part and color"
        aria-label="Build with this part and color"
        onClick={() => pickUp(selected)}
      >
        <Copy size={16} />
      </button>
      <button
        className="icon-button danger"
        title="Remove (Delete)"
        aria-label="Remove piece"
        onClick={() => removeBrick(selected.id)}
      >
        <Trash2 size={16} />
      </button>
    </div>
  );
});
