import { useCallback, useEffect, useLayoutEffect, useRef, useState } from 'react';
import { evaluateAssemblyPolicy, previewPatch } from '@brick-workshop/engine';
import type {
  Assembly,
  AssemblyPatch,
  EditPolicy,
  PatchResult,
  PhysicalAssessment,
  PhysicalOptions,
  PolicyAssessment,
} from '@brick-workshop/engine';
import { PhysicsClient } from './physics-client';
import { UNCHECKED, runtimePartsOf } from './app-support';

/**
 * The policy with its physical check made quick: an edit or preview only needs to know whether
 * the build stands, which a quick check decides exactly. The forces shown come from each build's
 * full check.
 */
function quickly(policy: EditPolicy): EditPolicy {
  return policy.physical && !policy.physical.quick
    ? { ...policy, physical: { ...policy.physical, quick: true } }
    : policy;
}

/**
 * Checking edits against the policy, with the static solve run in a worker: `checkAssembly` for
 * a whole build and `checkPatch` for a patch, like applyPatch.
 */
export function useEditChecks(editPolicy: EditPolicy) {
  // The static solve runs in a worker. Its client is made on first use, so React's development
  // double mount, which disposes it, simply makes another.
  const physicsRef = useRef<PhysicsClient | null>(null);
  const physics = useCallback(() => (physicsRef.current ??= new PhysicsClient()), []);
  const fullCheckRef = useRef<PhysicsClient | null>(null);
  useEffect(
    () => () => {
      physicsRef.current?.dispose();
      physicsRef.current = null;
      fullCheckRef.current?.dispose();
      fullCheckRef.current = null;
    },
    [],
  );
  const policyRef = useRef(editPolicy);
  useLayoutEffect(() => {
    policyRef.current = editPolicy;
  }, [editPolicy]);
  /** The policy check of a build, with its physical part run in the worker first. */
  async function checkAssembly(
    next: Assembly,
    given = policyRef.current,
    key?: string,
  ): Promise<PolicyAssessment> {
    const policy = quickly(given);
    if (policy.physical)
      // On failure the policy check below assesses it here instead.
      await physics()
        .assess(next, policy.physical, runtimePartsOf(next), key)
        .catch(() => {});
    return evaluateAssemblyPolicy(next, policy);
  }
  /** A patch's result, like applyPatch's, with the physical check run in the worker. */
  async function checkPatch(
    base: Assembly,
    patch: AssemblyPatch,
    policy = policyRef.current,
    key?: string,
  ): Promise<PatchResult> {
    const draft = previewPatch(base, patch, { policy: { ...policy, assessPhysics: false } });
    if (!draft.ok) return draft;
    const assessment = await checkAssembly(draft.assembly, policy, key);
    if (assessment.allowed) return { ok: true, revision: 0, assembly: draft.assembly, assessment };
    const issue = assessment.issues[0];
    return {
      ok: false,
      revision: 0,
      error: { code: issue.code, message: issue.message, issues: issue.details },
      assessment,
    };
  }
  return { physics, fullCheckRef, checkAssembly, checkPatch };
}

/**
 * The physical check shown for the current build: the worker's answer for each build and set
 * of options, and the full check, run on request past the solver's piece limit.
 */
export function usePhysicalAssessment(
  assembly: Assembly,
  physicalOptions: PhysicalOptions,
  { physics, fullCheckRef }: Pick<ReturnType<typeof useEditChecks>, 'physics' | 'fullCheckRef'>,
  setMessage: (message: string) => void,
) {
  const [assessed, setAssessed] = useState<{
    assembly: Assembly;
    options: PhysicalOptions;
    report: PhysicalAssessment;
  } | null>(null);
  useEffect(() => {
    let live = true;
    physics()
      .assess(assembly, physicalOptions, runtimePartsOf(assembly), 'display')
      .then((report) => live && setAssessed({ assembly, options: physicalOptions, report }))
      .catch(() => {});
    return () => {
      live = false;
    };
  }, [assembly, physicalOptions, physics]);
  // Past the solver's piece limit only tipping is checked; a full check runs on request, on its own
  // worker so edits are not held up, and stops when the build changes.
  const [fullCheck, setFullCheck] = useState<{
    assembly: Assembly;
    report: PhysicalAssessment | null;
  } | null>(null);
  function cancelFullCheck() {
    fullCheckRef.current?.dispose();
    fullCheckRef.current = null;
    setFullCheck(null);
  }
  function runFullCheck() {
    fullCheckRef.current?.dispose();
    const client = (fullCheckRef.current = new PhysicsClient());
    const target = assembly;
    setFullCheck({ assembly: target, report: null });
    client
      .assess(target, { ...physicalOptions, fullCheck: true }, runtimePartsOf(target))
      .then((report) =>
        setFullCheck((state) =>
          state?.assembly === target ? { assembly: target, report } : state,
        ),
      )
      .catch((error: unknown) => {
        if (fullCheckRef.current === client) {
          setFullCheck(null);
          setMessage(`Full check failed. ${error instanceof Error ? error.message : ''}`.trim());
        }
      })
      .finally(() => {
        client.dispose();
        if (fullCheckRef.current === client) fullCheckRef.current = null;
      });
  }
  useEffect(() => {
    // A full check is of one build; an edit stops its worker. Its state then belongs to another
    // build, which the derived values below already treat as no check at all.
    if (fullCheck && fullCheck.assembly !== assembly) {
      fullCheckRef.current?.dispose();
      fullCheckRef.current = null;
    }
  }, [assembly, fullCheck, fullCheckRef]);
  const physicsCurrent = assessed?.assembly === assembly && assessed.options === physicalOptions;
  const fullReport = fullCheck?.assembly === assembly ? fullCheck.report : null;
  // Until this build's check returns, the last one stays up, marked as checking.
  const physical = fullReport ?? assessed?.report ?? UNCHECKED;
  const fullCheckState: 'none' | 'available' | 'running' | 'done' = fullReport
    ? 'done'
    : fullCheck?.assembly === assembly
      ? 'running'
      : // Standing groups with gravity unassessed means a limit skipped the solve: the worker's
        // on HiGHS, or the built-in solver's if HiGHS failed to load.
        physicsCurrent && physical.gravity === 'not-assessed' && physical.groundedGroups.length > 0
        ? 'available'
        : 'none';
  return { physical, physicsCurrent, fullReport, fullCheckState, runFullCheck, cancelFullCheck };
}
