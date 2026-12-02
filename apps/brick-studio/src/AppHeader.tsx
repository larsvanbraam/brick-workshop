import { memo } from 'react';
import {
  ChevronDown,
  Download,
  FilePlus2,
  Keyboard,
  Leaf,
  Maximize,
  Minimize,
  PanelRight,
  Redo2,
  Save,
  Sparkles,
  Spline,
  Undo2,
  Upload,
} from 'lucide-react';
import type { Dispatch, RefObject, SetStateAction } from 'react';
import { EXAMPLES } from '@brick-workshop/engine';
import { GENERATION_ENABLED } from './generation';
import { Menu } from './Menu';
import type { PartsListFormat } from './DetailsPanel';
import type { MenuSection } from './Menu';
import { SAVED_BUILDS_ENABLED } from './saved-builds';
import brickLogo from './assets/brick-logo.svg';

/** The header: the build's name, the File menu, undo and redo, fullscreen, details, export and Generate. */
export const AppHeader = memo(function AppHeader({
  name,
  rename,
  newBuild,
  empty,
  hasIssues,
  saveCurrent,
  smoothBuild,
  assemblyFile,
  savedBuildsSection,
  loadExample,
  importAssemblyFile,
  canUndo,
  canRedo,
  undo,
  redo,
  fullscreenSupported,
  fullscreenActive,
  toggleFullscreen,
  detailsOpen,
  setDetailsOpen,
  exportAssembly,
  exportParts,
  openGeneration,
  openShortcuts,
}: {
  name: string;
  rename: (name: string) => void;
  newBuild: () => void;
  empty: boolean;
  hasIssues: boolean;
  saveCurrent: () => Promise<void>;
  smoothBuild: (accents: boolean) => void;
  assemblyFile: RefObject<HTMLInputElement | null>;
  savedBuildsSection: MenuSection[];
  loadExample: (id: string) => void;
  importAssemblyFile: (file?: File) => Promise<void>;
  canUndo: boolean;
  canRedo: boolean;
  undo: () => void;
  redo: () => void;
  fullscreenSupported: boolean;
  fullscreenActive: boolean;
  toggleFullscreen: () => void;
  detailsOpen: boolean;
  setDetailsOpen: Dispatch<SetStateAction<boolean>>;
  exportAssembly: (format: 'ldr' | 'json') => void;
  exportParts: (format?: PartsListFormat) => void;
  openGeneration: (prompt?: string) => void;
  openShortcuts: () => void;
}) {
  return (
    <header className="app-header">
      <div className="brand">
        <img className="brand-logo" src={brickLogo} alt="" width={30} height={30} />
        <h1 className="visually-hidden">Brick Studio</h1>
        <input
          key={name}
          className="build-name"
          aria-label="Build name"
          defaultValue={name}
          onBlur={(event) => rename(event.target.value)}
          onKeyDown={(event) => {
            if (event.key === 'Enter') event.currentTarget.blur();
            if (event.key === 'Escape') {
              event.currentTarget.value = name;
              event.currentTarget.blur();
            }
          }}
        />
        <Menu
          label="File"
          className="icon-button"
          align="start"
          trigger={<ChevronDown size={16} />}
          sections={[
            {
              items: [
                {
                  label: 'New build',
                  icon: <FilePlus2 size={15} />,
                  onSelect: newBuild,
                },
                ...(SAVED_BUILDS_ENABLED
                  ? [
                      {
                        label: 'Save',
                        icon: <Save size={15} />,
                        hint: '⌘S',
                        disabled: empty || hasIssues,
                        onSelect: () => void saveCurrent(),
                      },
                    ]
                  : []),
                {
                  label: 'Smooth surfaces',
                  icon: <Spline size={15} />,
                  disabled: empty || hasIssues,
                  onSelect: () => smoothBuild(false),
                },
                {
                  label: 'Smooth surfaces and add flowers',
                  icon: <Leaf size={15} />,
                  disabled: empty || hasIssues,
                  onSelect: () => smoothBuild(true),
                },
                {
                  label: 'Import JSON…',
                  icon: <Upload size={15} />,
                  onSelect: () => assemblyFile.current?.click(),
                },
              ],
            },
            ...savedBuildsSection,
            {
              title: 'Examples',
              items: EXAMPLES.map((example) => ({
                label: example.name,
                onSelect: () => loadExample(example.id),
              })),
            },
          ]}
        />
        <input
          ref={assemblyFile}
          type="file"
          accept=".json,application/json"
          hidden
          aria-label="Import assembly JSON"
          onChange={(event) => {
            void importAssemblyFile(event.target.files?.[0]);
            event.target.value = '';
          }}
        />
      </div>
      <div className="header-actions">
        <div className="button-group">
          <button
            className="icon-button"
            title="Undo (⌘Z)"
            aria-label="Undo"
            disabled={!canUndo}
            onClick={undo}
          >
            <Undo2 size={17} />
          </button>
          <button
            className="icon-button"
            title="Redo (⇧⌘Z)"
            aria-label="Redo"
            disabled={!canRedo}
            onClick={redo}
          >
            <Redo2 size={17} />
          </button>
        </div>
        {fullscreenSupported && (
          <button
            className="icon-button"
            title={fullscreenActive ? 'Exit fullscreen' : 'Fullscreen'}
            aria-label={fullscreenActive ? 'Exit fullscreen' : 'Fullscreen'}
            aria-pressed={fullscreenActive}
            onClick={toggleFullscreen}
          >
            {fullscreenActive ? <Minimize size={17} /> : <Maximize size={17} />}
          </button>
        )}
        <button
          className="icon-button wide-only"
          title="Keyboard shortcuts (?)"
          aria-label="Keyboard shortcuts"
          onClick={openShortcuts}
        >
          <Keyboard size={17} />
        </button>
        <button
          className="icon-button"
          title="Details"
          aria-label="Details"
          aria-pressed={detailsOpen}
          onClick={() => setDetailsOpen(!detailsOpen)}
        >
          <PanelRight size={17} />
        </button>
        <Menu
          label="Export"
          className="secondary compact"
          trigger={
            <>
              <Download size={15} />
              <span className="wide-only">Export</span>
            </>
          }
          sections={[
            {
              items: [
                {
                  label: 'LDraw model',
                  hint: '.ldr',
                  disabled: empty || hasIssues,
                  onSelect: () => exportAssembly('ldr'),
                },
                {
                  label: 'Assembly',
                  hint: '.json',
                  disabled: empty || hasIssues,
                  onSelect: () => exportAssembly('json'),
                },
                {
                  label: 'Parts list',
                  hint: '.json',
                  disabled: empty,
                  onSelect: () => exportParts('json'),
                },
              ],
            },
            {
              title: 'Buy the parts',
              items: [
                {
                  label: 'BrickLink wanted list',
                  hint: '.ldr',
                  disabled: empty,
                  onSelect: () => exportParts('bricklink-ldr'),
                },
                {
                  label: 'Copy BrickLink XML',
                  hint: 'XML',
                  disabled: empty,
                  onSelect: () => exportParts('bricklink'),
                },
                {
                  label: 'Rebrickable parts list',
                  hint: '.csv',
                  disabled: empty,
                  onSelect: () => exportParts('rebrickable'),
                },
              ],
            },
            {
              items: [
                {
                  label: 'Building instructions…',
                  hint: '.pdf',
                  disabled: empty || hasIssues,
                  // The autosave already holds the current build, so the new tab reads it.
                  onSelect: () => window.open('/instructions.html?build=current', '_blank'),
                },
              ],
            },
          ]}
        />
        {GENERATION_ENABLED && (
          <button className="primary compact generate-button" onClick={() => openGeneration()}>
            <Sparkles size={15} />
            Generate
          </button>
        )}
      </div>
    </header>
  );
});
