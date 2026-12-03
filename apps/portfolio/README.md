# Portfolio

Lars's homepage: a desk built from bricks. The monitor runs a terminal you can type into
(`help`, `ls projects`, `open <project>`, `neofetch`…), each project is a boxed set on the desk
that opens as an instruction-booklet case study, the lamp is the dark-mode switch, and hovering
anything shows it like DevTools' element tooltip. `?plain` is the reader view; the same content is
always in the page as HTML for screen readers and search engines.

- **The booklets build along.** A booklet with a model (`src/desk/booklet-models.ts`) builds it
  above its pages as they are read: the engine's instruction planner splits it into steps, shared
  out over the pages, and each page scrolled to drops its share in.
- **The green plate is for visitors.** `build` (or the plate, or `/build`) hands out a brick; every
  click goes through the engine's `placeBrick`, and its answer shows as a console line, refusals
  with their reason (`src/desk/sandbox.ts`, `src/view/SandboxLayer.tsx`). What was built is kept
  in `localStorage`.
- **Sound** is off until switched on in the top bar, and synthesised (`src/audio/sfx.ts`): studs
  clicking as pieces land, the lamp's switch, the CRT warming up, keys, pages and boxes.
- **The window shows Utrecht now.** The sky follows Utrecht's clock (dawn, day, golden hour,
  dusk, night, from the day's sunrise and sunset) and its weather from Open-Meteo (no key, kept
  for half an hour; a clear sky worked out from the date if it can't be had), with rain, snow,
  fog, storms and autumn leaves, and the room takes its light (`src/desk/outside.ts`,
  `src/desk/sky.ts`). Clicking the window looks out of it, and `weather` and `neofetch` say what
  it is like. `?weather=snow` and `?time=dusk` show any of it.
- **Occasions.** Through December to Boxing Day a tree and presents, over Easter eggs (two
  hidden), and on 27 May a cake and balloons stand right of the figure, where the succulent makes
  way, and the terminal says so (`src/desk/occasions.ts`). `?occasion=birthday` shows one any day.
- **Links.** `/sets/<id>` opens a booklet and `/build` the plate; Back closes them. The build
  writes `sets/<id>/index.html` for each set with its own title and preview picture
  (`setPagesPlugin` in `vite.config.ts`, absolute with `SITE_URL` or Vercel's production URL), and
  `public/og.jpg` is the desk's.

```sh
pnpm dev:portfolio    # http://localhost:5173, or the next free port
pnpm build:portfolio
```

- `src/content.ts`: everything the site says (bio, links, projects). Placeholders are marked TODO.
- The desk is the engine's `retro-desk` example
  (`packages/brick-engine/src/examples/retro-desk.ts`), so the example tests check it; its
  `RETRO_DESK_ANCHORS` say where the app paints the terminal, the box art and the sky.
- `src/desk/`: grid-to-scene units, the box art and the night sky outside the window.
- `src/terminal/`: the shell (`terminal.ts`) and how it is drawn on the monitor (`screen.ts`).
- `src/view/`: the scene, the booklet, the reader view and the stats panel.
- Loading: the page's LDraw parts are parsed once at build time (`ldrawBakePlugin` in
  `vite.config.ts`, the lists in `src/desk/parts.ts`) and shipped as a gzipped bundle of about
  1 MB, so the browser parses no LDraw files and the build carries no library, only its licence
  files. The booklets' models' own parts are a second bundle (about 0.5 MB) that loads when a
  booklet first opens; their big baseplates are laid in the desk's plates so it stays small. The
  dev server bakes on its first request (a few seconds) and keeps the result.
