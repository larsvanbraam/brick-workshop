import { memo } from 'react';
import { ArrowUp, ChevronDown, Hammer, Sparkles } from 'lucide-react';
import type { Dispatch, SetStateAction } from 'react';
import { EXAMPLES } from '@brick-workshop/engine';
import { BOARD_SIZES } from './DetailsPanel';
import { GENERATION_ENABLED } from './generation';
import { Menu } from './Menu';
import type { MenuSection } from './Menu';
import type { SavedBuildSummary } from './saved-builds';
import type { SceneMode } from './Scene';

/** What an empty board offers: a prompt for Claude, the board size, building by hand and the examples. */
export const EmptyState = memo(function EmptyState({
  brief,
  setBrief,
  openGeneration,
  buildArea,
  resizeBoard,
  chooseTool,
  savedBuildsSection,
  savedBuilds,
  loadExample,
}: {
  brief: string;
  setBrief: Dispatch<SetStateAction<string>>;
  openGeneration: (prompt?: string) => void;
  buildArea: number;
  resizeBoard: (size: number) => void;
  chooseTool: (next: SceneMode) => void;
  savedBuildsSection: MenuSection[];
  savedBuilds: SavedBuildSummary[];
  loadExample: (id: string) => void;
}) {
  return (
    <div className="empty-state floating">
      <Sparkles size={22} className="empty-icon" />
      <h2>What do you want to build?</h2>
      <p>
        {GENERATION_ENABLED
          ? 'Describe it and Claude drafts it, or build it yourself brick by brick.'
          : 'Build it yourself brick by brick, or start from an example.'}
      </p>
      {GENERATION_ENABLED && (
        <form
          className="prompt-field"
          onSubmit={(event) => {
            event.preventDefault();
            openGeneration(brief);
          }}
        >
          <input
            aria-label="Describe a build"
            placeholder="A small cottage with a red roof"
            value={brief}
            onChange={(event) => setBrief(event.target.value)}
          />
          <button
            className="primary icon-button"
            type="submit"
            aria-label="Generate"
            title="Generate"
          >
            <ArrowUp size={17} />
          </button>
        </form>
      )}
      <div className="board-setting">
        <span>Board</span>
        <div className="segmented" role="group" aria-label="Board size">
          {BOARD_SIZES.map((size) => (
            <button
              key={size}
              aria-pressed={buildArea === size}
              title={`${size} × ${size} studs`}
              onClick={() => resizeBoard(size)}
            >
              {size}
            </button>
          ))}
        </div>
      </div>
      <div className="empty-actions">
        <button className="secondary" onClick={() => chooseTool('place')}>
          <Hammer size={15} />
          Build by hand
        </button>
        <Menu
          label="Open an example"
          className="secondary"
          align="start"
          trigger={
            <>
              Open an example
              <ChevronDown size={14} />
            </>
          }
          sections={[
            ...savedBuildsSection,
            {
              title: savedBuilds.length ? 'Examples' : undefined,
              items: EXAMPLES.map((example) => ({
                label: example.name,
                onSelect: () => loadExample(example.id),
              })),
            },
          ]}
        />
      </div>
    </div>
  );
});
