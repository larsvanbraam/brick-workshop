import { useCallback, useMemo } from 'react';
import type { Addon, AddonHost, PeopleContext } from '@brick-workshop/game/extension.ts';
import { toWorld } from '@brick-workshop/game/frame.ts';
import { isDaytime } from '@brick-workshop/game/sky.ts';
import { signalTime } from '../world/signals.ts';
import { isUnder } from '../world/under.ts';
import { Apron } from './Apron.tsx';
import { Arsenal } from './Arsenal.tsx';
import { Blasts } from './Blasts.tsx';
import { Debris } from '@brick-workshop/game/Debris.tsx';
import { Ghost } from './Ghost.tsx';
import { Headlights } from './Headlights.tsx';
import { Hud, Purse, progressOf } from './Hud.tsx';
import { Markers } from '@brick-workshop/game/Markers.tsx';
import { Rain } from './Rain.tsx';
import { RunScene } from './RunScene.tsx';
import { Skyhook } from './Skyhook.tsx';
import { Skyline } from './Skyline.tsx';
import { StreetLights } from './StreetLights.tsx';
import { Toppled } from './Toppled.tsx';
import { TrafficLights } from './TrafficLights.tsx';
import { Windmill } from './Windmill.tsx';
import { useCity } from './city.tsx';
import { mend } from './health.ts';
import { heatLevel } from './heat.ts';
import { begin } from './jobs.ts';
import type { Kept } from './run/kept.ts';
import { GUARD, OFFICER, giverSpecs, officerSpecs, guardSpecs } from './run/people.ts';
import { useBorrowing } from './run/useBorrowing.ts';
import { useBuilding } from './run/useBuilding.ts';
import { useConsole } from './run/useConsole.ts';
import { useFights } from './run/useFights.ts';
import { useHands } from './run/useHands.ts';
import { useHud } from './run/useHud.ts';
import { useJobs } from './run/useJobs.ts';
import { useMetro } from './run/useMetro.ts';
import { usePolice } from './run/usePolice.ts';
import { useRun, useLatest } from './run/useRun.ts';
import type { Now } from './run/useRun.ts';
import { useShore } from './run/useShore.ts';
import { useTrade } from './run/useTrade.ts';
import { useWrecks } from './run/useWrecks.ts';
import { jobById, jobsOpen } from './story.ts';
import { useRadio } from './useRadio.tsx';
import { packWeapons } from './weapons.ts';

/**
 * What Brick & Run adds to the game. Each part of it is a hook in `run/`, given what they all share (`useRun`);
 * here they are put together, stepped in order and drawn.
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
  const police = usePolice(run, city, report);
  const wrecks = useWrecks(run, cityRef, police, report);
  const fights = useFights(run, cityRef, police, wrecks);
  const hands = useHands(run, cityRef);
  const building = useBuilding(run);
  const metro = useMetro(run, report);
  const trade = useTrade(run, hands, building, metro);
  const borrowing = useBorrowing(run, police);
  const jobs = useJobs(run, city, police, report);
  const { hud, step: display } = useHud(run);
  useConsole(run, hands, jobs, cityRef);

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
    for (const id of damage.step(delta)) {
      const due = vehicles.find((each) => each.id === id);
      if (due?.settled) wrecks.explode(due, walker);
    }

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
    metro.step(now);
    borrowing.step(now);
    trade.spray(now, near);
    hands.tread(now);
    display(now, building.planned.current, jobs.follow());
  };
  const stepRef = useLatest(step);
  const onFrame = useCallback((delta: number) => stepRef.current(delta), [stepRef]);

  const { doing, goal, marks, pins } = jobs;
  const { hazards, onKnocked, onHurt, onPunch } = fights;
  const people = useMemo(
    () => ({
      positions,
      specs: (context: PeopleContext) => [
        ...giverSpecs(jobsOpen(done), context),
        ...guardSpecs(active?.job.steps[active.progress.step], beaten, context),
        ...officerSpecs(officers, context),
        ...cityRef.current.specs(context, active?.job.steps ?? [], active?.progress.step ?? 0),
      ],
      hazards,
      scares: city.scares,
      onScared: (id: string) => cityRef.current.onScared(id),
      onKnocked,
      onHurt,
      onPunch,
    }),
    [
      positions,
      hazards,
      onKnocked,
      onHurt,
      onPunch,
      done,
      active,
      beaten,
      officers,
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
          counter={counter ? trade.accept : drawing === null ? null : building.build}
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
        <Debris rubble={rubble} />
        <Apron frame={frame} probe={probe} vehicles={vehicles} walk={walk} />
        <Toppled fallen={fallenOver} frame={frame} />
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
      (director.overlay ?? <Hud run={run} hud={hud} goal={goal} city={city} radio={radio} />),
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
