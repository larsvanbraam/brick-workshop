import { memo } from 'react';
import { useState } from 'react';
import { ChevronDown, Leaf, LibraryBig, Search } from 'lucide-react';
import type { Dispatch, RefObject, SetStateAction } from 'react';
import { COLORS } from '@brick-workshop/engine';
import type { Part } from '@brick-workshop/engine';
import { displayHex } from '@brick-workshop/render/ldraw-materials';
import { usePartThumbnail } from '@brick-workshop/render/part-thumbnails';
import { QUICK_COLORS, StableColorPicker, colorName } from './app-support';

const CATEGORIES = [
  ['all', 'All'],
  ['brick', 'Bricks'],
  ['plate', 'Plates'],
  ['tile', 'Tiles'],
  ['slope', 'Slopes'],
  ['round', 'Round'],
  ['tall', 'Tall'],
  ['arch', 'Arches'],
  ['window', 'Windows'],
  ['door', 'Doors'],
  ['baseplate', 'Baseplates'],
  ['cone', 'Cones'],
  ['detail', 'Details'],
  ['foliage', 'Foliage'],
] as const;

function PartTile({
  part,
  active,
  onSelect,
}: {
  part: Part;
  active: boolean;
  onSelect: (id: string) => void;
}) {
  const [element, setElement] = useState<HTMLButtonElement | null>(null);
  const thumbnail = usePartThumbnail(part.id, element);
  return (
    <button
      ref={setElement}
      className={`part-tile ${active ? 'active' : ''}`}
      aria-pressed={active}
      title={`${part.name} (${part.id})`}
      onClick={() => onSelect(part.id)}
    >
      {thumbnail ? (
        <img className="part-thumbnail" src={thumbnail} alt="" draggable={false} />
      ) : (
        <span className={`part-visual ${part.kind} ${part.family ?? ''}`}>
          {part.family === 'foliage' && <Leaf size={22} aria-hidden="true" />}
          <span
            className="mini-studs"
            style={{
              gridTemplateColumns: `repeat(${part.depth * 2}, minmax(0, 1fr))`,
              gridTemplateRows: `repeat(${part.width * 2}, minmax(0, 1fr))`,
            }}
          >
            {part.connections.topStuds.map((site) => (
              <i
                key={`${site.x}:${site.z}`}
                style={{
                  gridRow: `${site.x * 2 + 1} / span 2`,
                  gridColumn: `${site.z * 2 + 1} / span 2`,
                }}
              />
            ))}
          </span>
        </span>
      )}
      <span className="part-name">{part.name}</span>
    </button>
  );
}

const PartGrid = memo(function PartGrid({
  parts,
  partId,
  onSelect,
}: {
  parts: readonly Part[];
  partId: string;
  onSelect: (id: string) => void;
}) {
  return (
    <div className="part-grid">
      {parts.map((part) => (
        <PartTile key={part.id} part={part} active={partId === part.id} onSelect={onSelect} />
      ))}
      {parts.length === 0 && <p className="empty-text">No matching parts</p>}
    </div>
  );
});

/** The parts tray: search, categories, the parts, the full library, and the color of the brush or of the selected piece. */
export const PartsTray = memo(function PartsTray({
  trayOpen,
  partSearch,
  search,
  setSearch,
  category,
  setCategory,
  parts,
  partId,
  choosePart,
  setBrowserOpen,
  editingSelection,
  colorStatus,
  activeColor,
  pickColor,
  moreColors,
  setMoreColors,
}: {
  trayOpen: boolean;
  partSearch: RefObject<HTMLInputElement | null>;
  search: string;
  setSearch: Dispatch<SetStateAction<string>>;
  category: string;
  setCategory: Dispatch<SetStateAction<string>>;
  parts: readonly Part[];
  partId: string;
  choosePart: (id: string) => void;
  setBrowserOpen: Dispatch<SetStateAction<boolean>>;
  editingSelection: boolean;
  colorStatus: { manufactured: string; reason: string };
  activeColor: number;
  pickColor: (id: number) => void;
  moreColors: boolean;
  setMoreColors: Dispatch<SetStateAction<boolean>>;
}) {
  return (
    <aside className={`tray ${trayOpen ? 'open' : ''}`} aria-label="Parts">
      <div className="tray-header">
        <label className="search-field">
          <Search size={15} />
          <input
            ref={partSearch}
            aria-label="Search parts"
            placeholder="Search parts"
            value={search}
            onChange={(event) => setSearch(event.target.value)}
          />
          <kbd>/</kbd>
        </label>
        <div className="chips" aria-label="Part category">
          {CATEGORIES.map(([value, label]) => (
            <button
              key={value}
              aria-pressed={category === value}
              onClick={() => setCategory(value)}
            >
              {label}
            </button>
          ))}
        </div>
      </div>
      <PartGrid parts={parts} partId={partId} onSelect={choosePart} />
      <button className="quiet browse-library-button" onClick={() => setBrowserOpen(true)}>
        <LibraryBig size={15} />
        Browse full library
      </button>
      <section className="color-section" aria-label="Color">
        <div className="section-heading">
          <h2>{editingSelection ? 'Selected piece color' : 'Color'}</h2>
          <span
            className="muted"
            title={`Manufacturing: ${colorStatus.manufactured === 'observed' ? 'inventory observed' : 'unknown'}. ${colorStatus.reason}`}
          >
            {colorName(activeColor)}
            {colorStatus.manufactured !== 'observed' && ' · unverified'}
          </span>
        </div>
        <div className="quick-colors" role="group" aria-label="Common colors">
          {QUICK_COLORS.map((id) => {
            const entry = COLORS.find((item) => item.id === id)!;
            return (
              <button
                key={id}
                className="swatch"
                aria-label={entry.name}
                aria-pressed={activeColor === id}
                title={entry.name}
                style={{ backgroundColor: displayHex(entry) }}
                onClick={() => pickColor(id)}
              />
            );
          })}
        </div>
        <button
          className="quiet more-colors"
          aria-expanded={moreColors}
          onClick={() => setMoreColors(!moreColors)}
        >
          {moreColors ? 'Fewer colors' : 'More colors'}
          <ChevronDown size={14} className={moreColors ? 'flipped' : ''} />
        </button>
        {moreColors && <StableColorPicker color={activeColor} onChange={pickColor} />}
      </section>
    </aside>
  );
});
