# Brick & Run

A send-up of open-world crime games: borrow cars, do odd jobs for odder people and keep ahead of
the Brick Separators, who only want to take you apart.

The city, Brickami, is an original map in the spirit of Miami: a mainland whose avenues fan out from
a round marina, a beach side of pastel hotels across the bay, two islands between them and six
bridges. It is laid out in districts: offices round the marina, a shopping mile, the works and the
container harbour, a football stadium, an airport and the hotels along the beach. Twelve buildings are one of a
kind, The Big Brick and the tower with a piece missing among them (`src/world/builds/icons.ts`, `towers.ts`). At Lost on Level
Three you can drive all the way up to the roof. There is also a farm, a swamp, the Evergreebles, and a mountain one brick high.

The Studium (`src/world/builds/arena.ts`) is a two-tier bowl with a roof all the way round: walk in through any of its four gates and
up to any seat, or drive in from Bracket Street. The score is always 2x4.

Loose Connection International is busy: baggage tugs go round the apron and stop for you, and every
now and then an airliner nobody is on lands, taxis round and leaves again (`src/play/scene/apron.ts`, drawn
by `Apron.tsx`). What stands about there is in `src/world/builds/hangar.ts`, and one more helicopter flies.

- **Borrow any car** with `E`. If someone was in it, that is trouble.
- **Test drive.** Vroom & Board, straight ahead of where you start, has supercars, the quickest thing on four
  wheels. The way out is through the glass (`src/world/builds/dealer.ts`). Leaving the lot is trouble.
- **Build.** What you smash ends up in your pockets as bricks. `B` turns them into a ramp that launches
  cars, a barricade that turns traffic round, a platform or a bunker. Knock one down for its bricks
  back. They stay, in each save game its own, but for one put where a smashed building will return.
- **Ram things.** What you hit flies off, what it held up comes down after it, and a building that
  loses too much of its footing collapses. People come apart and put themselves back together. It is
  all rebuilt by the time you come back.
- **Mind the lights.** Traffic stops for red and for anyone in the road. People keep to the pavements
  and cross at the zebra crossings, while the cars there are stopped.
- **Farm.** The Stud Farm, west of town along Gator Trail, has two tractors: slow, and hard to argue
  with. The gates are open. The cows do not seem to have noticed.
- **Fly.** The helicopter by the marina, a little plane at the airport or on Snap Field's runway in the northern
  woods, or one of three airliners at the airport. An airliner needs most of the runway, and buildings do not get out of the way.
- **Boats.** A speedboat and a jet ski lie at the jetty straight ahead of where you start, and more at Bricksby's
  jetty, along the bay, off Stud Beach and on Loch Click (`src/world/places/boats.ts`, which also has the course of a
  regatta). They stop at quays, run up beaches and always back off again. The bridges have arches to sail through
  (`src/world/roads/arches.ts`), and far out at sea a current turns you back.
- **Weapons** lie about the city: fifteen, from your own fists to The Great Separator. The better it is,
  the fewer there are and the further out of the way. A click or `G` uses one, `Q` or the wheel changes.
  Dynamite and rockets go off like a car does.
- **Take aim** with the right mouse button (LT): the camera comes in over the shoulder and shots go where they are meant to.
  The sight opens up as you fire or run and says what it is on. A shot at the head takes the hat off first, and then the
  head; whoever it was goes looking for it.
- **Slide.** The handbrake in a turn breaks the back away and leaves marks on the road; let it go and the tyres bite again.
- **The way there** is drawn along the roads on both maps (`src/world/roads/route.ts`). `N` opens the big one: click for a marker of
  your own, on it again to take it off, and hide the kinds of pin you do not need.
- **Bump cars.** Every car takes its share of a knock: it slides, spins and shunts the next one.
- **Wreck cars.** They come apart where they are hit: lamps and trim first, then doors, bonnet and windscreen, and at
  last a wheel, on three of which a car is slow and pulls to one side. Smoke is the last warning; the next knock leaves
  whoever drove it on foot in a pile of its bricks (`shed.ts` in `packages/brick-vehicles` says which piece goes when).
  Shots and blasts set a car on fire instead: three and a half seconds later it goes up, and takes what stands near
  with it. Planes, helicopters and trains only burn. A paint shop clicks everything back on, on anything with
  wheels, and so does your own garage.
- **After dark** headlights come on, and the lampposts, bridges and stadium light up, unless you have driven through them.
- **Weather.** Mostly sunny, with clouds, a downpour now and then, a thunderstorm at times and mist on
  some mornings (`src/play/weather/weather.ts`, drawn by `Rain.tsx`). Cars and lamps light up in the murk.
  In development, `brickAndRun.weather('storm')` holds one (`clear`, `cloudy`, `rain`, `storm`, `mist`),
  `brickAndRun.weather(null)` lets it go again.
- **Banks.** Stud & Savings, on either side of the bay (🏦), keeps its money in a vault at the back. Turn the dial and stop it
  where it clicks, three times over, or throw dynamite at it, which costs you a third of what is in it. The guard minds
  either way. The money is only yours once you have lost the Separators; they take it back if they catch you. A bank is full
  again some eight minutes later. Twelve more safes are hidden about the map (`src/world/places/safes.ts`, `src/play/heists`).
- **Nonsense** stands all over town, with a pin on the map and something to be said about it: four foreheads in the side
  of Mount Brickmore, a rubber duck the size of a ferry, Brickhenge and more (`src/world/builds/winks.ts` has their
  shapes, `src/world/places/winks.ts` where they are). Sixteen billboards sell what nobody needs, front and back; what
  is on them is in `src/play/scene/ads.ts`.
- **Heat** brings up to four patrol cars. A crash is nobody's business, unless it is into a patrol car or the
  ambulance. Stay out of sight to cool down, or stop at a
  Spray It Don't Say It (100 studs) for a new colour. Stand still beside a Separator and you are
  separated: 10% of your studs, and you wake up in the cell of the nearest Separation Station. Its gate opens
  after five seconds.
- **Health.** Hit someone and they hit back; it takes a few blows before they fall apart. Punches and blasts wear
  you down, rest brings you back, and with nothing left you wake up at the nearest hospital, 5% lighter.
- **Suit Yourself**, on either side of the bay (👔), sells ten outfits besides the two you start with and shuffles whatever else is in the drawer. Pick one
  to try it on. What you have bought hangs in every house you own. The clothes are in `src/play/wardrobe`: `outfits.ts` says
  what is worn with what, `prints.ts` draws what is printed on it.
- **The look** is the game's poster (`art/poster.jpg`), in `src/look`: `poster.tsx` puts its panels up behind the title
  screen, `sky.ts` colours the day (sunny at noon, gold in the afternoon, pink for as long as the sunset lasts, violet at
  night) and `look.css` everything over the picture. `run.css` says where that goes.
- **Plate Armor** (200 studs at Arms and Legs, less for a worn one) takes punches and blasts until it breaks, and does
  not mend. Three lie about, none of them where it is safe. It is no help against being separated, or in a car that goes up.
- **Studs** buy weapons at Arms and Legs, houses with a bed and a drive that keeps a car, and the paint
  shops, which then fill a till and paint you for nothing. Stand in a marker; what you fire with, buys.
- **The story** is seven jobs, one after the other, marked ⭐ on the map (`src/play/jobs/story.ts`). Besides
  getting somewhere, a step can be to tail a car, stop one, guard one, hold a spot or beat its guards.
  The last one wins the manor.
  Whatever a step is about has a sign over it, with how far it is (`Markers.tsx` in `packages/brick-game`).
- **Cut scenes** open a new game, close the story and mark each of its jobs done. Space, Enter, Escape,
  a click or a controller's A skips them.
- **The metro** has eight stops, marked 🚇. Walk down the stairs, or stand in the marker: driving the
  train is free (and stopping it well at a platform pays), a ticket straight to another stop is 10
  studs. Its loop lies far south of the map (`src/world/metro/under.ts`), where the stairs lead.
  After Last Stop Lane it comes out of Mount Brickmore and crosses the bay on a bridge
  (`src/world/metro/viaduct.ts`).
- **The Separators** come by car at first. From the second stud of heat they get out and run, from the
  third they block the road ahead, and at the fourth their helicopter finds you anywhere without a roof.
- **Jobs** come from six people marked on the map (`N`). Talk to them with `T`.
- **Yellow cabs** come with passengers: get in one and the fares start. Stop beside whoever is waiting; the more
  fares in a row, the better they tip.
- **Shifts.** An ambulance stands outside each hospital: get in, and there are patients to fetch. In a patrol car,
  once nobody is after you, Dispatch takes you for one of theirs (`src/play/city/shifts.ts`).
- **Races** start where a car stops in a white marker: five over the roads against three others, one by boat and
  one through rings in the air against the clock (`src/play/city/races.ts`).
- **Stunt ramps**, twelve of them, 📐 on the map until they are jumped (`src/world/roads/ramps.ts` for where they are,
  `src/play/city/stunts.ts` for what counts). Nothing grows on the way up to one.
- **Gangs.** The Knock-Offs and the Tile Set have three corners each. Hang about and they mind; take all four of them
  apart and the corner is yours, with a cut of its takings (`src/play/city/gangs.ts`).
- **Radio.** Cars, boats with a seat and helicopters have one: `R` turns the dial through six stations and off. The
  songs are written and played on the fly, the hosts talk between them, and the news is about whatever the player has
  just done (`src/play/radio/stations.ts`; the band is `band` and `radio` in `packages/brick-audio`).
- **Things happen.** People run from shots, bangs and cars on the pavement. Now and then there is a pickpocket to
  catch, or a getaway car with a Separator behind it.
- **Twenty lost bricks** lie about, to be found on foot, by foot.

The north of the mainland is wild: Mount Brickmore, 60 bricks tall, with a road up to the lookout on its
summit, in a forest with a lake (`src/world/places/wild.ts`). From further off than the world is drawn, a
coarse shape stands in for it (`src/play/scene/Skyline.tsx`). Off the forest road stands Castle Clutchalot
(`src/world/places/castle.ts` for the ground, `src/world/builds/keep.ts` for what stands on it): over the drawbridge, round the walls and
up the keep, where there is a sword in a stone. Loop Key is a private island, with Bricksby Manor,
its gardens, pool and yacht (`src/world/places/estate.ts` for the ground, `src/world/builds/manor.ts` for what stands on it).
The manor is for sale. The farm works the same way: `src/world/places/farm.ts` has its ground and what grows where,
`farmyard.ts` its buildings, and `src/play/scene/Windmill.tsx` turns the mill's sails.

Homes and shops come in a dozen kinds (`src/world/builds/homes.ts`), mixed by district: stilt houses by the
water, awnings and diners on the shopping mile. Hotels and factories do too (`src/world/builds/works.ts`).

`src/play` has a folder for each part of the game (`fights`, `police`, `metro`, `trade` and so on) with its rules, what
is drawn of it, its tests and the hook that runs it. `addon.tsx` puts them together, given what they all share
(`core/useRun.ts`), and steps each once a frame.

What the city gets up to besides jobs (races, jumps, shifts, gangs, happenings) comes together in
`src/play/city/city.tsx`, with a hook for each beside it; `brickAndRun.city()` in the console shows its state.

`src/world` is the city the game is played in: `map` (the drawn map, its coast and the ground they come to), `places`
(the ground of what has land of its own: airport, castle, farm, manor, mountain), `roads`, `builds` (the models, each
facing +z), `metro`, and `city`, which says what stands where in each part of town, put down in order by
`structures.ts`.

```sh
pnpm dev:run    # http://localhost:5173, or the next free port
pnpm build:run
```

On a controller, shots and swings that nearly point at somebody go to them (`src/play/fights/aim.ts`). There is
no flying on foot, but for whoever has the debug window open (`?debug`, or the backquote key).

In development, `?weapons` in the address starts you with every weapon, full; so does
`brickAndRun.arm()` in the browser's console, at any time.

The screen is kept clear (`quiet` in `src/game.ts`): hints and tips fold away once they have been read, and how much of
everything is done is on the Progress page of the menu.

A knock is felt through `jolt` (`feel` in `packages/brick-game`), which shakes the camera and a controller, unless the
system asks for less motion. What blows, shots and crashes sound like is in `src/play/fights/impact.ts`.

Cut scenes are data (`src/play/cutscenes/scenes.ts`): shots with a camera's way, lines, actors and cues.
`src/play/cutscenes/cutscene.ts` keeps their time and `Director.tsx` shows them. In development, `?nointro` starts a
new game without the first one, and `brickAndRun.scene('intro')` (or `'ending'`, or a story job's ID)
shows one.

The [trailer](trailer/README.md) is filmed in the game by a script: `pnpm --filter @brick-workshop/brick-and-run trailer`
makes it again.
