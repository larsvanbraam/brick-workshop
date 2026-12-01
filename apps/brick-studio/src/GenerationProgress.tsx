import { memo } from 'react';
import { LoaderCircle } from 'lucide-react';
import type { DraftResult, GenerationEvent } from './generation';
import { formatElapsed } from './generation-support';

/** Where the run stands: the turn and time, the token usage and the latest tool and text events. */
export const GenerationProgress = memo(function GenerationProgress({
  busy,
  turn,
  maxTurns,
  elapsed,
  result,
  usage,
  events,
}: {
  busy: boolean;
  turn: number;
  maxTurns: number;
  elapsed: number;
  result: DraftResult | null;
  usage: DraftResult['usage'];
  events: GenerationEvent[];
}) {
  return (
    <>
      <div className="generation-progress" role="status">
        <span>
          {busy && <LoaderCircle size={12} className="generation-spinner" />}
          {busy
            ? `Turn ${turn} / ${maxTurns} · ${formatElapsed(elapsed)}`
            : result
              ? result.complete
                ? 'Draft ready'
                : 'Partial draft'
              : 'Not started'}
        </span>
        <span>
          {usage.inputTokens.toLocaleString()} new input
          {usage.cachedInputTokens
            ? ` + ${usage.cachedInputTokens.toLocaleString()} cached`
            : ''} /{' '}
          {usage.outputTokens.toLocaleString()} output tokens
        </span>
      </div>
      {events.length > 0 && (
        <ol className="generation-events">
          {events.map((event, index) => (
            <li key={index} className={event.ok === false ? 'rejected' : ''}>
              {event.type === 'tool'
                ? `${event.tool} / ${event.ok ? 'accepted' : 'rejected'} / ${event.pieces} pieces`
                : event.text}
            </li>
          ))}
        </ol>
      )}
    </>
  );
});
