import highsLoader from 'highs';
import { createHighsSolver, setLinearSolver } from './physics.ts';

// Tests solve with HiGHS, as the workshop and the Claude adapter do, so they run the static
// solve up to the same piece limit. Tests of the built-in simplex switch to it themselves.
setLinearSolver(createHighsSolver(await highsLoader()));
