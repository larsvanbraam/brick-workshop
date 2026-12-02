import { memo } from 'react';
import { Clapperboard, ListOrdered, Layers3, Maximize } from 'lucide-react';
import type { Dispatch, SetStateAction } from 'react';
import { MAX_HEIGHT } from '@brick-workshop/engine';
import type { PointerDevice, SceneMode } from './Scene';

/**
 * The floating camera controls: the view, the layers popover with explode, balance and
 * scrolling, reset, stepping through the build and the cinematic view.
 */
export const ViewControls = memo(function ViewControls({
  view,
  setView,
  setCameraRevision,
  layersOpen,
  setLayersOpen,
  visibleLayer,
  height,
  setLayer,
  explode,
  setExplode,
  setTool,
  showBalance,
  setShowBalance,
  scrollSetting,
  chooseScrollSetting,
  trackpad,
  resetView,
  empty,
  enterCinematic,
  steps,
  startSteps,
}: {
  view: 'perspective' | 'top' | 'front';
  setView: Dispatch<SetStateAction<'perspective' | 'top' | 'front'>>;
  setCameraRevision: Dispatch<SetStateAction<number>>;
  layersOpen: boolean;
  setLayersOpen: Dispatch<SetStateAction<boolean>>;
  visibleLayer: number;
  height: number;
  setLayer: Dispatch<SetStateAction<number>>;
  explode: boolean;
  setExplode: Dispatch<SetStateAction<boolean>>;
  setTool: Dispatch<SetStateAction<SceneMode>>;
  showBalance: boolean;
  setShowBalance: Dispatch<SetStateAction<boolean>>;
  scrollSetting: 'auto' | PointerDevice;
  chooseScrollSetting: (value: 'auto' | PointerDevice) => void;
  trackpad: boolean;
  resetView: () => void;
  empty: boolean;
  enterCinematic: () => void;
  /** The build is shown a building step at a time. */
  steps: boolean;
  startSteps: () => void;
}) {
  return (
    <div className="view-controls floating">
      <div className="segmented" role="group" aria-label="Camera view">
        {(['perspective', 'top', 'front'] as const).map((entry) => (
          <button
            key={entry}
            aria-pressed={view === entry}
            onClick={() => {
              setView(entry);
              setCameraRevision((revision) => revision + 1);
            }}
          >
            {entry === 'perspective' ? '3D' : entry === 'top' ? 'Top' : 'Front'}
          </button>
        ))}
      </div>
      <span className="divider" />
      <div className="layers">
        <button
          className="icon-button"
          title="Layers"
          aria-label="Layers"
          aria-expanded={layersOpen}
          aria-pressed={visibleLayer < height}
          onClick={() => setLayersOpen(!layersOpen)}
        >
          <Layers3 size={16} />
        </button>
        {layersOpen && (
          <div className="layers-popover floating">
            <label htmlFor="layer-slider">
              Show up to layer <strong>{visibleLayer}</strong> of {height}
            </label>
            <input
              id="layer-slider"
              type="range"
              step={0.5}
              min={0}
              max={height}
              value={visibleLayer}
              onChange={(event) => setLayer(Number(event.target.value))}
            />
            <div className="button-row">
              <label className="switch">
                <span>Explode</span>
                <input
                  type="checkbox"
                  role="switch"
                  checked={explode}
                  onChange={(event) => {
                    setExplode(event.target.checked);
                    if (event.target.checked) setTool('select');
                  }}
                />
              </label>
              <label
                className="switch"
                title="Where the build's weight sits over what it stands on"
              >
                <span>Balance</span>
                <input
                  type="checkbox"
                  role="switch"
                  checked={showBalance}
                  onChange={(event) => setShowBalance(event.target.checked)}
                />
              </label>
              <button className="quiet" onClick={() => setLayer(MAX_HEIGHT)}>
                Show all
              </button>
            </div>
            <div className="scroll-setting">
              <span>Two-finger scroll</span>
              <div className="segmented" role="group" aria-label="Scrolling">
                {(['auto', 'mouse', 'trackpad'] as const).map((value) => (
                  <button
                    key={value}
                    aria-pressed={scrollSetting === value}
                    onClick={() => chooseScrollSetting(value)}
                  >
                    {value === 'auto' ? 'Auto' : value === 'mouse' ? 'Zooms' : 'Orbits'}
                  </button>
                ))}
              </div>
              <small>
                {trackpad
                  ? 'Scroll orbits, ⇧ scroll pans, pinch zooms.'
                  : 'Scroll and pinch zoom toward the pointer.'}
              </small>
            </div>
          </div>
        )}
      </div>
      <button
        className="icon-button"
        title="Reset camera"
        aria-label="Reset camera"
        onClick={resetView}
      >
        <Maximize size={16} />
      </button>
      <button
        className="icon-button"
        title="Step through the build"
        aria-label="Step through the build"
        aria-pressed={steps}
        disabled={empty || steps}
        onClick={startSteps}
      >
        <ListOrdered size={16} />
      </button>
      <button
        className="icon-button"
        title="Cinematic view"
        aria-label="Cinematic view"
        disabled={empty}
        onClick={enterCinematic}
      >
        <Clapperboard size={16} />
      </button>
    </div>
  );
});
