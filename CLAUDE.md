# Brick Workshop

A LEGO assembly playground: a UI-free engine (`packages/brick-engine`), a Claude adapter
(`packages/claude-adapter`), the workshop app (`apps/brick-studio`) and Brick World (`apps/brick-world`), a
game where a minifigure explores and builds in an endless generated world. The game core lives in
`packages/brick-game`, which knows no game by name; `apps/brick-world`, `apps/brick-island` and `apps/brick-and-run` each hold their
game (world, map, extras) and pass it a `GameConfig`. All of them draw with
`packages/brick-render` (LDraw loading, batched drawing, the cinematic look, the loading card
and the LDraw library's Vite plugin) and walk with `packages/brick-walk` (the minifigure
controller). The [engine README](packages/brick-engine/README.md) cover the engine's rules (coordinates, parts, connections,
physics); read it before placing pieces.

```sh
pnpm dev:studio  # workshop on http://localhost:5173
pnpm dev:world   # Brick World on http://localhost:5173 (or the next free port)
pnpm dev:run     # Brick & Run, the open-world driving game (see apps/brick-and-run/README.md)
pnpm dev:shift   # Brick Shift, the gravity puzzle-platformer (see apps/brick-shift/README.md)
pnpm test        # Vitest, everything
pnpm test:fast   # Vitest without the *.slow.test.ts files, for quick iteration
pnpm check       # format, lint and typecheck; run before every commit
pnpm fmt         # format the workspace
```

Commit straight to `main`; this repo has no feature branches. Commit only when asked.

When a feature built in a worktree is done, land it on `main` and sync the main checkout:

1. Commit in the worktree, then rebase on the latest `main` (`git fetch origin && git rebase
   origin/main`).
2. Merge it into `main` and push: `git push origin HEAD:main`.
3. Pull `main` in the main checkout so it has the work: `git -C <repo root> pull --ff-only
   origin main`.

## Example builds

Most work here is making example builds: TypeScript files in
`packages/brick-engine/src/examples/` registered in `registry.ts`. **Use the `build-example`
skill** (`.claude/skills/build-example/`) when making or reworking one: it holds the workflow,
the helpers and the checklist. The standard every build is held to is
[docs/build-standard.md](docs/build-standard.md), and [docs/techniques/](docs/techniques/README.md) says how to
reach it per subject (walls, facades, roofs, flora and terrain, vehicles, fauna, city props).

Rules the registry and the tests enforce, whoever edits an example:

- **Build order.** Every piece comes after whatever holds it up. The registry lays pieces
  bottom-up whatever order `build` draws them in (upright by height, then tilted, then
  side-mounted), and `build-order.slow.test.ts` replays every example a piece at a time and
  names the first piece that still comes before what holds it.
- **Piece count.** `expectedPieceCount` must match; a wrong count throws in the app and the
  workshop hangs on "Preparing build…".
- **The demo build.** `courtyard-house` is also `createDemoAssembly`; `examples.test.ts` describes it
  in detail (piece count, board size, windows, roof profile, brick IDs). Update those tests when
  you change it.
- **Physics and instructions.** The full gravity solve runs up to `getPhysicsLimits().maxPieces`:
  4,000 pieces on HiGHS, which the tests (`highs.test-setup.ts`), the workshop and Claude all use,
  and 1,000 on the built-in simplex; above that only tipping is checked. Examples under 2,500 pieces also run through the building
  instructions tests.
