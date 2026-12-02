import { useEffect, useMemo, useRef, useState } from 'react';
import type { Assembly, InstructionStep } from '@brick-workshop/engine';
import { readSetting, writeSetting } from './app-support';
import { STEP_SIZES } from './instructions/layout';
import type { StepSize } from './instructions/layout';
import { planSteps } from './steps-client';

const SIZE_KEY = 'brick-workshop-step-size-v1';
/** How long a step stays on screen while playing. */
export const STEP_INTERVAL = 1200;

/** Steps planned for one build at one step size. */
interface Plan {
  assembly: Assembly;
  size: StepSize;
  steps: InstructionStep[];
}

/**
 * Steps through the build the way its building instructions would: the same planner as the PDF
 * manual, so each step adds its pieces after everything they rest on. The scene shows the steps
 * so far, with the current step's pieces outlined. An edit to the build ends it: the steps no
 * longer describe what is on the canvas.
 */
export function useStepThrough(assembly: Assembly, setMessage: (message: string) => void) {
  const [open, setOpen] = useState(false);
  const [size, setSizeState] = useState<StepSize>(() =>
    readSetting(SIZE_KEY, Object.keys(STEP_SIZES) as StepSize[], 'standard'),
  );
  const [plan, setPlan] = useState<Plan | null>(null);
  /** 0-based index of the step shown; -1 shows the bare board. */
  const [index, setIndex] = useState(0);
  const [playing, setPlaying] = useState(false);
  const request = useRef(0);

  const current = open && plan?.assembly === assembly && plan.size === size ? plan : null;
  const steps = current?.steps ?? null;
  const loading = open && !current;

  // Plans when opened, or when the step size changes while open.
  useEffect(() => {
    if (!open || (plan?.assembly === assembly && plan.size === size)) return;
    const id = ++request.current;
    const { label: _label, ...options } = STEP_SIZES[size];
    planSteps(assembly, options).then(
      (planned) => {
        if (id !== request.current) return;
        setPlan({ assembly, size, steps: planned });
      },
      (error: unknown) => {
        if (id !== request.current) return;
        setOpen(false);
        setMessage(
          `Can't step through this build. ${error instanceof Error ? error.message : ''}`.trim(),
        );
      },
    );
    // Planned once per build and size: a new plan for the same pair would be the same.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [open, size]);

  // An edit (or undo) while open: the steps describe a build that is gone.
  const planned = useRef(assembly);
  useEffect(() => {
    if (planned.current === assembly) return;
    planned.current = assembly;
    if (open) {
      setOpen(false);
      setPlaying(false);
    }
  }, [assembly, open]);

  const count = steps?.length ?? 0;
  const at = Math.min(index, count - 1);
  useEffect(() => {
    if (!playing || !steps) return;
    if (at >= count - 1) {
      setPlaying(false);
      return;
    }
    const timer = setTimeout(() => setIndex(at + 1), STEP_INTERVAL);
    return () => clearTimeout(timer);
  }, [playing, steps, at, count]);

  const shownIds = useMemo(() => {
    if (!steps) return null;
    return new Set(steps.slice(0, at + 1).flatMap((step) => step.brickIds));
  }, [steps, at]);
  const step = steps && at >= 0 ? steps[at] : null;

  return {
    open,
    loading,
    steps,
    step,
    /** 0-based; -1 before the first step. */
    index: at,
    count,
    size,
    playing,
    /** Pieces the scene shows: every piece up to and including the current step. */
    shownIds: open ? (shownIds ?? EMPTY) : null,
    /** The current step's pieces, outlined. */
    stepIds: step?.brickIds ?? NO_IDS,
    start() {
      planned.current = assembly;
      setIndex(0);
      setPlaying(false);
      setOpen(true);
    },
    close() {
      setOpen(false);
      setPlaying(false);
    },
    go(next: number) {
      setPlaying(false);
      setIndex(Math.max(-1, Math.min(count - 1, next)));
    },
    /** Moves by one step, keeping playback going. */
    move(direction: 1 | -1) {
      setIndex(Math.max(-1, Math.min(count - 1, at + direction)));
      if (direction < 0) setPlaying(false);
    },
    togglePlaying() {
      // Playing from the last step starts over.
      if (!playing && at >= count - 1) setIndex(-1);
      setPlaying(!playing);
    },
    setSize(next: StepSize) {
      setSizeState(next);
      writeSetting(SIZE_KEY, next);
      setIndex(0);
      setPlaying(false);
    },
  };
}

const EMPTY: ReadonlySet<string> = new Set();
const NO_IDS: readonly string[] = [];
