import { useEffect, useState } from 'react';
import type { Assembly, EditPolicy, PolicyAssessment } from '@brick-workshop/engine';
import type { DraftResult } from './generation';

/**
 * The policy check of the current draft. It is null until the check for this draft and this policy
 * has finished, so a stale answer is never shown.
 */
export function useDraftAssessment(
  result: DraftResult | null,
  policy: EditPolicy,
  /** The policy check of a draft, with its physical part run off the main thread. */
  checkAssembly: (draft: Assembly) => Promise<PolicyAssessment>,
) {
  const [checked, setChecked] = useState<{
    draft: Assembly;
    policy: EditPolicy;
    assessment: PolicyAssessment;
  } | null>(null);
  useEffect(() => {
    if (!result) return;
    let live = true;
    const draft = result.assembly;
    void checkAssembly(draft).then(
      (assessment) => live && setChecked({ draft, policy, assessment }),
    );
    return () => {
      live = false;
    };
    // The check follows the draft and the policy, not the callback's identity.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [result, policy]);
  return result && checked?.draft === result.assembly && checked.policy === policy
    ? checked.assessment
    : null;
}
