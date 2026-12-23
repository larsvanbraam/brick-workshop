import { useCallback, useMemo, useRef } from 'react';
import type { Addon, AddonHost, PeopleContext } from '@brick-workshop/game/extension.ts';
import { toWorld } from '@brick-workshop/game/frame.ts';
import { isDaytime } from '@brick-workshop/game/sky.ts';
import { signalTime } from '../world/roads/signals.ts';
import { isUnder } from '../world/metro/under.ts';
import { Apron } from './scene/Apron.tsx';
import { Arsenal } from './fights/Arsenal.tsx';
import { Safes } from './heists/Safes.tsx';
import { bankSpecs } from './heists/people.ts';
import { useHeists } from './heists/useHeists.ts';
import { Billboards } from './scene/Billboards.tsx';
import { useWinks } from './scene/useWinks.ts';
import { Blasts } from './wrecks/Blasts.tsx';
import { Loosened } from '@brick-workshop/vehicles/loose-parts';
import { Debris } from '@brick-workshop/game/Debris.tsx';
import { Ghost } from './building/Ghost.tsx';
import { Headlights } from './traffic/Headlights.tsx';
import { Hud, Purse, progressOf } from './hud/Hud.tsx';
import { Markers } from '@brick-workshop/game/Markers.tsx';
import { Rain } from './weather/Rain.tsx';
import { RunScene } from './scene/RunScene.tsx';
import { Skyhook } from './police/Skyhook.tsx';
import { Skyline } from './scene/Skyline.tsx';
import { StreetLights } from './scene/StreetLights.tsx';
import { Toppled } from './wrecks/Toppled.tsx';
import { TrafficLights } from './traffic/TrafficLights.tsx';
import { Tunnels } from './scene/Tunnels.tsx';
import { Windmill } from './scene/Windmill.tsx';
import { useCity } from './city/city.tsx';
import { mend } from './fights/health.ts';
import { heatLevel } from './police/heat.ts';
import { begin } from './jobs/jobs.ts';
import type { Kept } from './core/kept.ts';
import { GUARD, OFFICER, giverSpecs, officerSpecs, guardSpecs } from './jobs/people.ts';
import { useBorrowing } from './jobs/useBorrowing.ts';
import { useBuilding } from './building/useBuilding.ts';
import { useConsole } from './core/useConsole.ts';
import { useFights } from './fights/useFights.ts';
import { useHands } from './fights/useHands.ts';
import { useHud } from './hud/useHud.ts';
import { useJobs } from './jobs/useJobs.ts';
import { useMetro } from './metro/useMetro.ts';
import { CellGates } from './police/CellGates.tsx';
import { usePassage } from './core/usePassage.ts';
import { usePolice } from './police/usePolice.ts';
import { useRun, useLatest } from './core/useRun.ts';
import type { Now } from './core/useRun.ts';
import { useShore } from './scene/useShore.ts';
import { useTrade } from './trade/useTrade.ts';
import { useWrecks } from './wrecks/useWrecks.ts';
import { jobById, jobsOpen } from './jobs/story.ts';
import { useRadio } from './radio/useRadio.tsx';
import { packWeapons } from './fights/weapons.ts';

/**
 * What Brick & Run adds to the game. Each part of it is a hook in a folder of its own, given what they all
 * share (`core/useRun.ts`); here they are put together, stepped in order and drawn.
 */
export function useRunAddon(host: AddonHost): Addon {
  const run = useRun(host);
  const {
    seed,
    frame,
    vehicles,
    driving,
    playing,
    walk,
    probe,
    climate,
    director,
    cut,
    live,
    kept,
    pilots,
    positions,
  } = run;
  const {
    active,
    done,
    beaten,
    officers,
    counter,
    drawing,
    found,
    owned,
    weapon,
    fireworks,
    broken,
    buildings,
    damage,
    fallenOver,
    strays,
    rubble,
    earn,
    show,
    setJob,
  } = run;
  const radio = useRadio({
    host,
    saved: kept?.radio,
    mute: director.cutscene !== null,
    facts: () => ({
      heat: heatLevel(live.current.heat),
      weather: climate.kind,
      daytime: isDaytime(host.clock.time),
    }),
  });
  const { report } = radio;
  const city = useCity({
    host,
    report,
    pilots,
    positions,
    saved: kept?.city,
    earn,
    show,
    setCall: (call) => setJob(call && { job: call, progress: begin(call) }),
  });
  const cityRef = useLatest(city);
  useShore(run);
  const passage = usePassage(run);
  const police = usePolice(run, passage, city, report);
  const wrecks = useWrecks(run, cityRef, police, report);
  const fights = useFights(run, cityRef, police, wrecks);
  const hands = useHands(run, cityRef);
  const building = useBuilding(run);
  const metro = useMetro(run, passage, report);
  const trade = useTrade(run, hands, building, metro);
  const borrowing = useBorrowing(run, police);
  const winks = useWinks(run);
  const heists = useHeists(run, police, cityRef);
  const jobs = useJobs(run, city, police, report);
  const { hud, step: display } = useHud(run);
  useConsole(run, hands, jobs, cityRef);

  /** Whether the player has stood still for a moment. */
  const standing = useRef(
    (() => {
      const last = { x: 0, z: 0, still: 0 };
      return ({ x, z }: { x: number; z: number }, delta: number) => {
        const moved = Math.hypot(x - last.x, z - last.z) > 0.6 * delta;
        Object.assign(last, { x, z, still: moved ? 0 : last.still + delta });
        return last.still > 0.35;
      };
    })(),
  );
  const step = (delta: number) => {
    const walker = probe.current?.walker;
    if (!walker || !playing) return;
    const state = live.current;
    const vehicle = vehicles.find(({ id }) => id === driving) ?? null;
    const speed = vehicle?.speed ?? 0;
    // Clear in a cut scene and down in the metro.
    const unseen = director.cutscene !== null || isUnder(toWorld(walker, frame).z);
    climate.step(delta, host.clock.time, unseen);
    if (director.step(delta)) {
      // Traffic goes on, and nobody is after anyone.
      pilots.wanted = 0;
      const here = cut.current?.moved ? null : vehicle;
      return pilots.watch(
        { x: walker.x, y: walker.y, z: walker.z, speed: 0, vehicle: here },
        delta,
      );
    }
    pilots.watch({ x: walker.x, y: walker.y, z: walker.z, speed, vehicle }, delta);
    const at = toWorld(walker, frame);
    wrecks.step(delta, walker);

    const now: Now = { walker, at, vehicle, speed, delta };
    const { separated, near } = police.step(now);
    state.health = mend(state.health, delta);
    for (const [id, spot] of broken)
      if (Math.hypot(spot.x - at.x, spot.z - at.z) > 200) broken.delete(id);

    // Whoever has just been taken apart does nothing else this frame.
    if (!separated) {
      jobs.step(now);
      const job = state.active?.job.id ?? null;
      city.step({ walker, at, vehicle, heat: pilots.wanted, job }, delta);
    }
    building.step(now);
    trade.step(now);
    passage.step(now);
    metro.step(now);
    borrowing.step(now);
    winks.step(now);
    heists.step(now);
    trade.spray(now, near);
    hands.tread(now);
    // Standing still at the mirror, they turn round to be looked at.
    if (probe.current)
      probe.current.posing = hands.looking && !vehicle && standing.current(walker, delta);
    display(now, building.planned.current, jobs.follow());
  };
  const stepRef = useLatest(step);
  const onFrame = useCallback((delta: number) => stepRef.current(delta), [stepRef]);

  const { doing, goal, marks, pins } = jobs;
  const { hazards, onKnocked, onHurt, onLost, onFound, onPunch } = fights;
  const people = useMemo(
    () => ({
      positions,
      specs: (context: PeopleContext) => [
        ...giverSpecs(jobsOpen(done), context),
        ...guardSpecs(active?.job.steps[active.progress.step], beaten, context),
        ...officerSpecs(officers, context),
        ...cityRef.current.specs(context, active?.job.steps ?? [], active?.progress.step ?? 0),
        ...bankSpecs(heists.angry, context),
      ],
      hazards,
      scares: city.scares,
      onScared: (id: string) => cityRef.current.onScared(id),
      onKnocked,
      onHurt,
      onLost,
      onFound,
      onPunch,
    }),
    [
      positions,
      hazards,
      onKnocked,
      onHurt,
      onLost,
      onFound,
      onPunch,
      done,
      active,
      beaten,
      officers,
      heists.angry,
      city.scares,
      city.revision,
    ],
  );

  return {
    outfit: hands.outfit,
    scene: (
      <>
        <Arsenal
          frame={frame}
          probe={probe}
          active={playing && driving === null && !director.cutscene}
          weapon={weapon}
          strikes={fights.strikes}
          targets={fights.targets}
          counter={
            counter ? trade.accept : (heists.press ?? (drawing === null ? null : building.build))
          }
          onBuild={() => {
            if (!live.current.counter) building.drawUp(live.current.drawing === null ? 0 : null);
          }}
          onUse={hands.useShot}
          onLand={fights.land}
          onSwing={fights.swingAt}
          onPick={trade.choose}
          onFind={hands.find}
        />
        <RunScene
          seed={seed}
          onFrame={onFrame}
          frame={frame}
          goal={doing?.car ? null : goal}
          vehicles={vehicles}
          marked={doing?.car ? 'actor0' : null}
          found={found}
          owned={owned}
          bare={director.cutscene !== null}
        />
        {director.scene}
        {city.scene}
        <Ghost plan={building.planned} frame={frame} />
        <Billboards seed={seed} frame={frame} clock={host.clock} broken={broken} />
        <Safes
          frame={frame}
          probe={probe}
          isOpen={heists.isOpen}
          turning={() =>
            heists.at?.cracking ? { id: heists.at.id, at: heists.dial.current.at } : null
          }
        />
        <Debris rubble={rubble} />
        <Apron frame={frame} probe={probe} vehicles={vehicles} walk={walk} />
        <Toppled fallen={fallenOver} frame={frame} />
        <CellGates frame={frame} shut={police.shut} />
        <Tunnels frame={frame} isDrawn={host.isDrawn} />
        <Loosened parts={strays} />
        <TrafficLights frame={frame} probe={probe} time={signalTime} broken={broken} />
        {playing && !director.cutscene && <Markers marks={marks} />}
        <Skyhook pilots={pilots} probe={probe} covered={police.sheltered} />
        <Windmill frame={frame} probe={probe} broken={broken} />
        <Blasts fireworks={fireworks} damage={damage} vehicles={vehicles} />
        <Headlights vehicles={vehicles} clock={host.clock} weather={climate} />
        <Skyline seed={seed} frame={frame} clock={host.clock} weather={climate} />
        <Rain
          weather={climate}
          probe={probe}
          walk={walk}
          seed={seed}
          frame={frame}
          playing={playing}
        />
        <StreetLights
          seed={seed}
          frame={frame}
          clock={host.clock}
          probe={probe}
          broken={broken}
          fireworks={fireworks}
          weather={climate}
        />
      </>
    ),
    cutscene: director.cutscene,
    hushMusic: radio.on,
    driveHint: radio.hint,
    overlay:
      playing &&
      (director.overlay ?? (
        <Hud run={run} hud={hud} goal={goal} city={city} radio={radio} heists={heists} />
      )),
    status: <Purse studs={run.studs} />,
    progress: progressOf(run, city),
    pins,
    people,
    standing: building.standing,
    indoors: metro.below,
    weather: climate,
    save: () =>
      ({
        studs: live.current.studs,
        done: [...live.current.done],
        found: [...live.current.found],
        weapons: packWeapons(live.current.carried),
        held: live.current.held,
        armor: live.current.armor,
        bricks: live.current.bricks,
        buildings: buildings.save(),
        city: city.save(),
        radio: radio.save(),
        safes: [...live.current.cracked],
        closet: { wears: live.current.closet.wears, owned: [...live.current.closet.owned] },
        estate: {
          owned: [...live.current.owned],
          tills: Object.fromEntries(live.current.tills),
          garages: live.current.garages,
        },
      }) satisfies Kept,
    owns: (id) =>
      city.owns(id) || id.startsWith('job:') || id.startsWith(GUARD) || id.startsWith(OFFICER),
    talkTo: jobs.talkTo,
    nameOf: (id) => city.nameOf(id) ?? jobById(id.replace('job:', ''))?.giver.name ?? null,
    action: () => null,
    changeHat: () => false,
  };
}
