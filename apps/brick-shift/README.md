# Brick Shift

A puzzle-platformer where gravity follows the studs under your feet. Walk into a stud wall and
it becomes the floor; walk off a studded edge and you wrap over it; jump at a stud face and it
catches you. Only studs hold you sideways or upside down: step onto smooth tiles on a wall or
ceiling and you fall to the floor, where tiles hardly grip. A pocketful of
bricks (brackets, plates and tiles) snaps onto studs within six studs' reach, and <kbd>R</kbd>
recalls them all, so no puzzle can be left unsolvable.

```sh
pnpm dev:shift     # http://localhost:5173, or the next free port
pnpm build:shift
```

`?chamber=<id>` opens a chamber directly (`01`–`15`, `sandbox`), and `?endless=<seed>&room=<n>`
a room of the endless run; in dev, `?debug` plays without
the pointer lock and puts the game on `window.shift`, for driving it from a headless browser.

## The look

Studs are coloured by the way they face, so the colour underfoot says which way is down: floors
bright light yellow, ceilings lavender, east and west walls azure, north and south walls coral
(the note when gravity turns uses the same colours). Smooth tiles are an icy mosaic of blues, the
insides of thick slabs sand blue, switches green, things you use orange and your own bricks red.
Every room has glowing strips along its inside edges.

## Puzzle pieces

Chambers 11 to 15 each bring in one of these, on top of plates, doors, turntables and lasers:

- **Beams** (`c.beam`): a black emitter fires one beam per stud of its face. Each runs on to
  the first solid in its way, so cubes (carried ones too), your bricks and doors cast shadows
  to walk through; the minifigure is caught by them like a laser. A **receiver** (`c.receiver`)
  is a switch that is on while a beam reaches it.
- **Timed buttons** (`c.button`): lime switches that stay on for a few seconds after you (or a
  cube) step off, with a tick for each second left.
- **Switchable studs** (`c.phase('a' | 'b', …)`, `c.phaseWith(…)`): studs in set A grip until
  every switch named by `phaseWith` is on, then set B's do instead. Switched-off studs are dark
  grey and give no grip, so you fall off them, and bricks won't snap to them.
- **Gravity cubes** (`c.gravityCube`): magenta, too heavy to pick up, and always falling the way
  you stand, so you steer them by choosing your floor.

Plates, buttons and receivers are all switches in one set (`Game.pressed`). Doors, lasers,
beams, turntables and the switchable studs all take switch ids, and `!id` means "while that
switch is off", say a gate that opens while a receiver is dark.
`puzzles.test.ts` plays each puzzle chamber through and checks the shortcut it is built to stop.

## Falling to pieces

A laser blows the minifigure into its own parts (head, torso, hips, legs, arms, hands), which
bounce about the chamber under the gravity they had and then fly back to the spawn, snapping on
from the feet up. A landing from more than about 9 studs (`TUMBLE_SPEED`) knocks it apart where it
stands for a moment, with no respawn. While in pieces it can look round but not move or build
(`Game.downed`); [`FigureBits.tsx`](src/view/FigureBits.tsx) draws it.

## S.T.U.D.

S.T.U.D., the Structural Testing & Upkeep Droid (an orange 1×2 brick with stud eyes), talks you
through the game from the lower left: a hello for each chamber and milestone room, a line the
first time something happens (a gravity turn, the ceiling, a snapped bracket, a fall), a count of
your falls over the visit, remarks on what is happening (on a wall or the ceiling for a while, sliding on tiles, a long fall, near a laser or the exit, standing on your own bracket or the cube, gravity turning over and over, falling into the same beams again), a nudge when you stand still, a random musing when nothing else is going on and a send-off when you clear a chamber. The remarks and how it reads the moment are in [`remarks.ts`](src/game/remarks.ts). It speaks in the Simlish babble of Brick Island's people (`@brick-workshop/audio/voice`), small, quick and high, shifting with its mood, and its words are typed out as fast as they are said.
Its lines and timing live in [`studbot.ts`](src/game/studbot.ts), tested headless; chatter never
queues up behind other lines, so it only comments on what just happened. Settings can make it
quiet.

## How it is built

Unlike Brick World and Brick Island this is not a `brick-game` game: it has no endless world
and its player is not the Y-up walker. It reuses the shared packages for the rest: LDraw loading,
batching and the cinematic look from `brick-render`, the minifigure rig and footsteps from
`brick-walk`, parts and footprints from `brick-engine`, and the mixer from `brick-audio`.

| Folder         | What it holds                                                                                                                                                                                                                                                                                  |
| -------------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `src/core`     | The six gravity directions, exact quarter-turn matrices, the world of solid boxes (each knowing which faces carry studs) and the gravity body: steering, jumping, box collision and the three gravity turns (corner, edge, mid-air capture).                                                   |
| `src/chambers` | The chamber builder (slabs of real plates, bricks and tiles filled in a frame stood on their stud face, panels with inlaid stud strips, plates, doors, rotors, lasers, beam emitters and receivers, timed buttons, switchable studs, gravity cubes) and the fifteen chambers plus the sandbox. |
| `src/game`     | One chamber in play: the camera's gravity frame, weighted cubes, the pocket and its ghost, plates, doors and bridges, turntables and hinges, lasers and respawning. Pure logic, tested headless.                                                                                               |
| `src/view`     | The R3F stage (one LDraw batch per stud direction), the HUD with the note when gravity turns, input and sound.                                                                                                                                                                                 |

## The endless run

Past the fifteen chambers, the endless run builds room after room from a seed
([`endless.ts`](src/chambers/endless.ts)). A room is a corridor of segments laid end to end,
each a small hand-made puzzle with a few knobs: a wall to walk over (5 to 9 high), a laser pit
to cross along a studded side wall (12 to 16 long, past a running jump's 9), a smooth block to
bracket up (2 or 3 strips). From room 5 come segments that need two moves together, one
setting up the other: a wall run whose studs start too high to jump at from the floor, reached
by bracketing up the side wall; a wall run that stops short over the pit, so you leap off the
wall to a stud pillar; a bracket climb whose back drops into a pit, left by walking off its
top onto the side wall; and a cube to carry over a wall and drop on the plate that holds a gate
open (the plate is too far from the gate to hold it yourself). From room 3 the device puzzles
come in, one a room, each leading the room it first turns up in: beams across the corridor at
head height, crossed in the shadow of a cube set on the shelf under them (later on a higher
shelf, or two bands from opposite walls, the cube moved from one shelf to the next); a wall run
of switchable studs, whose near part the timed button lights and whose far part it darkens, so
you run to the patch between and wait there for the swap back (one a room, as the studs answer
to one set of switches); a gravity cube in a trench, steered onto a ceiling plate by the wall
you climb (later the plate is across the ceiling, so you step onto the other wall's high studs
and back), with the gate it holds crossed upside down; and two timed buttons, a short one at
the start and a long one high up the wall near the gate, pressed far one first. From room 9 the
run is the combinations, the puzzles and the bracket climb. Rooms get longer and the knobs turn
up as the run goes on: one segment in room 1, four from room 7. Each segment comes in and
leaves on the floor, so any chain of them plays through; `endless.test.ts` plays every kind at
its hardest settings, a whole chained room on the controls alone, and checks the shortcuts
(jumping a pit or a block) fail, and `endless-puzzles.test.ts` does the same for the device
puzzles. A new kind of segment needs the same: a test that solves it and one that it can't be
skipped. The deepest room reached is kept as the run's best.

## Rules worth knowing when making a chamber

- Scene units: a stud is 1, a plate 0.4, y up. Slab sides land on whole studs and their depth on
  whole plates, so every piece fills its box exactly and never overlaps its neighbour: the builder
  throws on a slab that is not whole studs across its face (a stud strip is 1 stud, not 0.8).
- The minifigure is 4.8 tall and 1.4 wide and jumps 2.6. A jump at studs holds only if it leaves
  the minifigure's middle on them: from the floor the middle reaches 5, so studs from 6 up can't
  be jumped onto from the floor. A jump off a wall carries about 8.9 across. A gravity turn needs room for it to
  stand out from the new ground, so a stud face with less than about 5 studs of space in front
  of it can't be turned onto.
- A corner turn needs studs reaching down to the feet; a band of studs overhead has to be jumped
  at. Faces narrower than the minifigure (stud strips) can't be stood on, only built on.
- A bracket on a narrow strip sits flush with the strip's top edge, so strips 2 apart make a
  staircase of jumps.
- `mechanics.test.ts` plays the key move of each chamber; add one for a new chamber.
