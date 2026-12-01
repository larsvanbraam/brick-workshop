import { memo } from 'react';
import { RefreshCw, Sparkles, X } from 'lucide-react';
import type { ServerStatus } from './generation-support';

/** The dialog's title, the server's status and the buttons that refresh it or close the dialog. */
export const GenerationHeader = memo(function GenerationHeader({
  status,
  busy,
  refreshStatus,
  onClose,
}: {
  status: ServerStatus | null;
  busy: boolean;
  refreshStatus: () => Promise<void>;
  onClose: () => void;
}) {
  return (
    <header className="generation-heading">
      <div>
        <Sparkles size={18} />
        <h2 id="generation-title">Generate a Build</h2>
      </div>
      <div className="generation-server">
        <span>
          {!status
            ? 'Server offline'
            : !status.configured
              ? 'API key not configured'
              : status.busy && !busy
                ? 'Server busy'
                : status.backend === 'claude-code'
                  ? `${status.model} · Claude Code login`
                  : status.model}
        </span>
        <button
          type="button"
          className="icon-button small"
          title="Refresh server status"
          aria-label="Refresh server status"
          onClick={() => void refreshStatus()}
        >
          <RefreshCw size={15} />
        </button>
        <button
          type="button"
          className="icon-button small"
          title="Close generation"
          aria-label="Close generation"
          onClick={onClose}
        >
          <X size={18} />
        </button>
      </div>
    </header>
  );
});
