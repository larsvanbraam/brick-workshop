import { memo } from 'react';
import type { ComponentProps } from 'react';
import { Sparkles, Square } from 'lucide-react';
import { MAX_PIECES } from '@brick-workshop/engine';
import type { DraftResult, GenerationEvent } from './generation';
import type { ServerStatus } from './generation-support';
import { AdvancedOptions } from './AdvancedOptions';
import { GenerationProgress } from './GenerationProgress';
import { StartingPoint } from './StartingPoint';

/**
 * The generation form: the starting point and advanced options, the consent box, the error line,
 * the Generate or Cancel button and the run's progress. Submitting starts a run.
 */
export const GenerationForm = memo(function GenerationForm({
  status,
  busy,
  processing,
  result,
  source,
  prompt,
  consent,
  setConsent,
  error,
  stale,
  maxPieces,
  maxTurns,
  turn,
  elapsed,
  usage,
  events,
  generate,
  cancel,
  startingPoint,
  advanced,
}: {
  status: ServerStatus | null;
  busy: boolean;
  processing: boolean;
  result: DraftResult | null;
  source: 'new' | 'current' | 'draft';
  prompt: string;
  consent: boolean;
  setConsent: (consent: boolean) => void;
  error: string;
  stale: boolean;
  maxPieces: number;
  maxTurns: number;
  turn: number;
  elapsed: number;
  usage: DraftResult['usage'];
  events: GenerationEvent[];
  generate: () => Promise<void>;
  cancel: () => void;
  /** The starting point fieldset's props, minus the ones the form already holds. */
  startingPoint: Omit<
    ComponentProps<typeof StartingPoint>,
    'busy' | 'processing' | 'result' | 'source' | 'prompt' | 'setConsent' | 'children'
  >;
  advanced: ComponentProps<typeof AdvancedOptions>;
}) {
  return (
    <form
      className="generation-form"
      onSubmit={(event) => {
        event.preventDefault();
        void generate();
      }}
    >
      <StartingPoint
        {...startingPoint}
        busy={busy}
        processing={processing}
        result={!!result}
        source={source}
        prompt={prompt}
        setConsent={setConsent}
      >
        <AdvancedOptions {...advanced} />
      </StartingPoint>
      <label className="generation-checkbox generation-consent">
        <input
          type="checkbox"
          checked={consent}
          disabled={busy || processing}
          onChange={(event) => setConsent(event.target.checked)}
        />
        <span>
          Send the brief, build, policy data and photos to Anthropic.{' '}
          {status?.backend === 'claude-code'
            ? 'Uses your Claude Code subscription limits.'
            : 'API usage is billed.'}
        </span>
      </label>
      {(error || stale) && (
        <p className="generation-error" role="alert">
          {stale ? 'The current build changed. Reopen generation before applying a draft.' : error}
        </p>
      )}
      {busy ? (
        <button type="button" className="secondary" onClick={cancel}>
          <Square size={14} />
          Cancel generation
        </button>
      ) : (
        <button
          className="primary"
          type="submit"
          disabled={
            !status?.configured ||
            status.busy ||
            !consent ||
            processing ||
            !prompt.trim() ||
            stale ||
            !Number.isInteger(maxPieces) ||
            maxPieces < 1 ||
            maxPieces > MAX_PIECES ||
            !Number.isInteger(maxTurns) ||
            maxTurns < 1 ||
            maxTurns > 32
          }
        >
          <Sparkles size={16} />
          {result && source === 'draft' ? 'Revise draft' : 'Generate draft'}
        </button>
      )}
      <GenerationProgress
        busy={busy}
        turn={turn}
        maxTurns={maxTurns}
        elapsed={elapsed}
        result={result}
        usage={usage}
        events={events}
      />
    </form>
  );
});
