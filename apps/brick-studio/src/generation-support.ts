import type { GenerationEvent } from './generation';

/** Where a generation starts: an empty board, the current build, or the last draft. */
export type GenerationSource = 'new' | 'current' | 'draft';
/** The camera angle of the draft preview. */
export type DraftView = 'perspective' | 'top' | 'front';
/** What the preview shows: the draft or one of the reference photos. */
export type PreviewMode = 'draft' | 'reference';

/** What the workshop server reports about itself. */
export interface ServerStatus {
  configured: boolean;
  backend?: 'api' | 'claude-code' | null;
  busy: boolean;
  model: string;
}

/** What each workshop tool call means, shown while Claude works. */
const TOOL_ACTIVITY: Record<string, string> = {
  brick_catalog: 'Browsing the brick catalog',
  brick_techniques: 'Looking up building techniques',
  brick_candidates: 'Choosing parts',
  brick_color_status: 'Checking colors',
  brick_board: 'Reviewing the board',
  brick_inspect: 'Inspecting the build',
  brick_connection: 'Checking connections',
  brick_physics: 'Testing stability',
  brick_preview_patch: 'Trying out pieces',
  brick_apply_patch: 'Placing bricks',
  brick_place: 'Placing bricks',
  brick_remove: 'Removing bricks',
  brick_export: 'Finishing the draft',
};

/** A short phrase for the latest event, shown while Claude works. */
export function describeActivity(event: GenerationEvent | undefined) {
  if (!event) return 'Reading the brief';
  if (event.type === 'text') return 'Planning the build';
  const activity = TOOL_ACTIVITY[event.tool ?? ''] ?? 'Working';
  return event.ok === false ? `${activity} (retrying)` : activity;
}

/** Seconds as `m:ss`. */
export function formatElapsed(seconds: number) {
  return `${Math.floor(seconds / 60)}:${String(seconds % 60).padStart(2, '0')}`;
}
