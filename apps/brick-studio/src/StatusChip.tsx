import { memo } from 'react';
import type { BuildabilityReport } from '@brick-workshop/engine';

/** The piece count and whether the build is valid, opening the details on click. */
export const StatusChip = memo(function StatusChip({
  pieces,
  issues,
  buildability,
  onOpen,
}: {
  pieces: number;
  issues: number;
  buildability: BuildabilityReport;
  onOpen: () => void;
}) {
  const healthy = !issues && buildability.status !== 'failed';
  return (
    <button
      className={`status-chip ${healthy ? 'ok' : issues ? 'failed' : 'warning'}`}
      title={buildability.label}
      onClick={onOpen}
    >
      <span className="status-dot" />
      {pieces} {pieces === 1 ? 'piece' : 'pieces'}
      <span className="status-chip-detail">
        {issues
          ? `${issues} ${issues === 1 ? 'issue' : 'issues'}`
          : buildability.status === 'failed'
            ? 'Unstable'
            : 'Valid'}
      </span>
    </button>
  );
});
