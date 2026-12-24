# Brick Workshop

**Build with real LDraw parts, in the browser.** One engine that knows what holds together
and what falls over, a workshop to design with it, and four games where a minifigure runs
loose in worlds made of the same bricks.

<p align="center">
  <a href="#brick-studio"><b>Brick Studio</b></a> ·
  <a href="#brick-world"><b>Brick World</b></a> ·
  <a href="#brick-island"><b>Brick Island</b></a> ·
  <a href="#brick--run"><b>Brick & Run</b></a> ·
  <a href="#brick-shift"><b>Brick Shift</b></a> ·
  <a href="#getting-started">Getting started</a> ·
  <a href="#how-its-organised">How it's organised</a>
</p>

---

## Brick Studio

<p align="center">
  <a href="https://brick-studio.larsvanbraam.nl"><img src="apps/brick-studio/public/og-image.jpg" alt="Brick Studio" width="720"></a>
</p>

**The workshop.** Place pieces one by one and the engine checks every connection, collision
and support. Print a finished build as a step-by-step manual, or let Claude draft a starting point
for you to place on the canvas and finish by hand.

- Validates every placement and checks whether the build would stand, tip or need clutch.
- Imports LDraw and assembly files, and turns 3D models (`.skp`, `.dae`, `.glb`) into bricks.
- Prints building instructions as a PDF manual.
- Generates a draft with Claude from a description or reference photos; apply it to the canvas and take over by hand.

[**Open Brick Studio**](https://brick-studio.larsvanbraam.nl) · run it locally with `pnpm dev:studio` ·
[Brick Studio details](apps/brick-studio/README.md)

---

## Brick World

<p align="center">
  <a href="https://brick-world.larsvanbraam.nl"><img src="apps/brick-world/public/og-image.jpg" alt="Brick World" width="720"></a>
</p>

**An endless world to wander and build in.** The land is generated from a seed and goes on
in every direction. Pick bricks from the box, put them down and take them off again; every
world keeps its own building.

[**Play Brick World**](https://brick-world.larsvanbraam.nl) · run it locally with `pnpm dev:world` ·
[Brick World details](apps/brick-world/README.md)

---

## Brick Island

<p align="center">
  <a href="https://brick-island.larsvanbraam.nl"><img src="apps/brick-island/public/og-image.jpg" alt="Brick Island" width="720"></a>
</p>

**One hand-drawn island, made for exploring.** A harbour town, a farm, a lake and a mountain,
always in bright morning light. Walk round with the minimap, talk to the townsfolk and drive
the vehicles parked about the island. There's no building here, just somewhere to roam.

[**Play Brick Island**](https://brick-island.larsvanbraam.nl) · run it locally with `pnpm dev:island` ·
[Brick Island details](apps/brick-island/README.md)

---

## Brick & Run

<p align="center">
  <a href="https://brick-and-run.larsvanbraam.nl"><img src="apps/brick-and-run/public/og-image.jpg" alt="Brick & Run" width="720"></a>
</p>

**A send-up of open-world crime games.** Borrow cars, do odd jobs and knock down buildings in Brickami,
a sunny city of bricks, while the Brick Separators try to take you apart.

- Drive, sail or fly whatever you find, from tractors and jet skis to an airliner.
- Smash things for their bricks, then build ramps, barricades and bunkers with them.
- Crack bank vaults, find fifteen weapons and dress for the occasion.

[**Play Brick & Run**](https://brick-and-run.larsvanbraam.nl) · run it locally with `pnpm dev:run` ·
[Brick & Run details](apps/brick-and-run/README.md)

---

## Brick Shift

<p align="center">
  <a href="https://brick-shift.larsvanbraam.nl"><img src="apps/brick-shift/public/og-image.jpg" alt="Brick Shift" width="720"></a>
</p>

**A puzzle-platformer where gravity follows the studs under your feet.** Walk into a stud wall and
it becomes the floor; step onto smooth tiles up there and you fall. Fifteen chambers of lasers, doors
and turntables, a pocketful of bricks to make your own way with, and an endless run after that.

[**Play Brick Shift**](https://brick-shift.larsvanbraam.nl) · run it locally with `pnpm dev:shift` ·
[Brick Shift details](apps/brick-shift/README.md)

---

## Getting started

Requires Node.js 22.18+, 24.11+ or 26+ and pnpm 12.16.1.

```sh
pnpm install
pnpm ldraw:fetch   # optional: download the LDraw library into data/ldraw
pnpm dev:studio    # or dev:world, dev:island, dev:run, dev:shift, dev:portfolio
```

Each dev server starts on http://localhost:5173, or the next free port. Without the LDraw
library the apps fall back to simplified procedural geometry; see
[data/README.md](data/README.md) to use a library elsewhere.

```sh
pnpm test    # Vitest via Vite Plus
pnpm check   # format, lint and typecheck
pnpm build   # typecheck, all apps, engine and adapter packages
pnpm fmt     # format the workspace
```

`pnpm build:studio` builds one app only; there are also `build:world`, `build:island`,
`build:run`, `build:shift`, `build:portfolio` and `build:packages`.

## How it's organised

Everything builds on `brick-engine`; the apps sit on top.

| Package                                     | What it does                                                                                                             |
| ------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------ |
| [`brick-engine`](packages/brick-engine)     | Part catalogue, placement, collision and support checks, physics, export, instructions and the example builds. No UI.    |
| [`claude-adapter`](packages/claude-adapter) | Lets Claude build through the engine's tools; the generation CLI and workshop server.                                    |
| [`brick-render`](packages/brick-render)     | LDraw loading, batched drawing, the cinematic look and the loading card.                                                 |
| [`brick-game`](packages/brick-game)         | The game's core: world generation, building, menus, saves and the map. Each game's own world and extras live in its app. |
| [`brick-walk`](packages/brick-walk)         | The minifigure controller: walking, gamepad and footsteps.                                                               |
| [`brick-npc`](packages/brick-npc)           | Wandering townsfolk and animals, and their talk.                                                                         |
| [`brick-vehicles`](packages/brick-vehicles) | Drivable vehicles, their models and sounds.                                                                              |
| [`brick-audio`](packages/brick-audio)       | The music composer and voices.                                                                                           |

`apps/brick-world`, `apps/brick-island` and `apps/brick-and-run` each hold a game on top of `brick-game`: its world, its extras
and the [`GameConfig`](packages/brick-game/README.md#games-are-apps) it passes in. `apps/brick-shift` has a core of its own, as its
gravity turns, and shares the drawing, minifigure and sound packages. [`apps/portfolio`](apps/portfolio/README.md) is a homepage
in the shape of a brick-built desk. `data` holds the local, Git-ignored LDraw library and inventory downloads.

## Go deeper

- [The engine](packages/brick-engine/README.md): coordinates, parts, connections, physics, colours and the example builds.
- [The workshop](apps/brick-studio/README.md) and [the Claude adapter](packages/claude-adapter/README.md): saving, importing, generating with Claude.
- [The build standard](docs/build-standard.md): what a good build looks like.
- [Benchmarks against real sets](docs/rebrickable-benchmarks.md): how the examples compare with LEGO's own.

## Deploying

`apps/brick-studio/vercel.json` deploys the workshop as a static site: the build fetches the LDraw
library, packages only the supported parts with their attribution and licences,
and sets `VITE_WORKSHOP_GENERATION=false` to hide generation. Saving to
`builds/` and previews of arbitrary library parts need the local server.

The games deploy as their own Vercel projects from the same repository. Set a project's
**Root Directory** to the game's folder, such as `apps/brick-and-run` (leave "Include files
outside the root directory" on) and that app's `vercel.json` does the rest. It fetches the
same LDraw library, builds the game as a static site into the app's `dist` and needs no
environment variables.

The LDraw library is community-maintained, not LEGO-authored; keep its
attribution and licences when redistributing meshes or the palette.
