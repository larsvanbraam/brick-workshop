import { memo } from 'react';
import { Boxes, Eraser, Hammer, MousePointer2, Rotate3d, RotateCw } from 'lucide-react';
import type { Dispatch, RefObject, SetStateAction } from 'react';
import { COLORS, getPart } from '@brick-workshop/engine';
import type { Facing, Rotation } from '@brick-workshop/engine';
import { displayHex } from '@brick-workshop/render/ldraw-materials';
import { nextTip } from './placement';
import type { SceneMode } from './Scene';

const TOOLS = [
  { id: 'select', label: 'Select', key: 'V', icon: MousePointer2 },
  { id: 'place', label: 'Build', key: 'B', icon: Hammer },
  { id: 'erase', label: 'Erase', key: 'E', icon: Eraser },
] as const;

/** The tool dock: the parts tray on narrow screens, the tools, and the part in hand with its turn and tip. */
export const Dock = memo(function Dock({
  trayOpen,
  setTrayOpen,
  tool,
  chooseTool,
  partSearch,
  color,
  partId,
  rotation,
  setRotation,
  facing,
  setFacing,
}: {
  trayOpen: boolean;
  setTrayOpen: Dispatch<SetStateAction<boolean>>;
  tool: SceneMode;
  chooseTool: (next: SceneMode) => void;
  partSearch: RefObject<HTMLInputElement | null>;
  color: number;
  partId: string;
  rotation: Rotation;
  setRotation: Dispatch<SetStateAction<Rotation>>;
  facing: Facing | undefined;
  setFacing: Dispatch<SetStateAction<Facing | undefined>>;
}) {
  return (
    <div className="dock floating" role="toolbar" aria-label="Tools">
      <button
        className="dock-button narrow-only"
        aria-label="Parts"
        aria-pressed={trayOpen}
        onClick={() => setTrayOpen(!trayOpen)}
      >
        <Boxes size={18} />
      </button>
      {TOOLS.map(({ id, label, key, icon: Icon }) => (
        <button
          key={id}
          className="dock-button"
          aria-pressed={tool === id}
          title={`${label} (${key})`}
          onClick={() => chooseTool(id)}
        >
          <Icon size={18} />
          <span>{label}</span>
        </button>
      ))}
      <span className="divider" />
      <button
        className="dock-brush"
        title="Current part, click to change"
        onClick={() => {
          setTrayOpen(true);
          partSearch.current?.focus();
        }}
      >
        <span
          className="brush-color"
          style={{
            backgroundColor: displayHex(COLORS.find((entry) => entry.id === color)!),
          }}
        />
        <span className="brush-name">{getPart(partId).name}</span>
      </button>
      <button
        className="dock-button"
        title="Rotate piece (R)"
        aria-label={`Rotate piece, currently ${rotation} degrees`}
        onClick={() => setRotation(((rotation + 90) % 360) as Rotation)}
      >
        <RotateCw size={18} />
        <span className="mono">{rotation}°</span>
      </button>
      <button
        className="dock-button"
        title="Tip piece onto its side (T)"
        aria-label={`Tip piece, currently ${facing ? `on its side, top facing ${facing}` : 'upright'}`}
        aria-pressed={!!facing}
        onClick={() => setFacing(nextTip(facing, 1))}
      >
        <Rotate3d size={18} />
        <span className="mono">{facing ?? 'up'}</span>
      </button>
    </div>
  );
});
