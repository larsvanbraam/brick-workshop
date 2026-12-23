import { useMemo, useState } from 'react';
import { voiceFor } from '@brick-workshop/audio/voice';
import type { MapPin } from '@brick-workshop/game/Minimap.tsx';
import { chime } from '@brick-workshop/game/chime.ts';
import { LAYER, toScene } from '@brick-workshop/game/frame.ts';
import { brickamiColumn } from '../../world/map/column.ts';
import type { Mark } from '@brick-workshop/game/Markers.tsx';
import type { City } from '../city/city.tsx';
import { advance, begin, giverId, nextFare, setsOffAlarm } from './jobs.ts';
import type { Spot } from './jobs.ts';
import { bow, ending } from '../cutscenes/scenes.ts';
import { stranger } from '../city/shifts.ts';
import { FINALE, MANOR, isStory, jobById, jobsOpen } from './story.ts';
import { VENUES } from '../trade/trade.ts';
import type { Report } from '../radio/useRadio.tsx';
import { leftToDo } from '../core/kept.ts';
import { GUARD } from './people.ts';
import { leadOf, FAILED } from './stage.ts';
import type { Police } from '../police/usePolice.ts';
import { fareJob } from '../core/useRun.ts';
import type { Run, Active, Now } from '../core/useRun.ts';

/** Jobs, fares and calls: who gives them, how the one in hand goes, and what comes of it. */
export function useJobs(run: Run, city: City, { trouble }: Police, report: Report) {
  const {
    seed,
    frame,
    speak,
    done,
    setDone,
    active,
    owned,
    setOwned,
    quarry,
    setQuarry,
    positions,
    damage,
    live,
    director,
    pilots,
    earn,
    show,
    setJob,
  } = run;
  const [asked] = useState(() => new Map<string, number>());
  const step = (now: Now) => {
    const { at, vehicle, speed, delta } = now;
    const job = live.current.active;
    const state = live.current;
    if (!job) return;
    const next = advance(
      job.job,
      job.progress,
      {
        ...at,
        driving: vehicle !== null,
        heat: pilots.wanted,
        speed,
        lead: job.job.steps[job.progress.step]!.car ? leadOf(pilots, damage, frame) : null,
        beaten: state.beaten.size,
      },
      delta,
    );
    if (next.outcome === 'going') job.progress = next.progress;
    else if (next.outcome === 'step') {
      if (setsOffAlarm(job.job.id, job.progress.step)) trouble('job');
      const { says } = job.job.steps[job.progress.step]!;
      setJob({ ...job, progress: next.progress });
      chime('pick');
      if (says) show({ title: 'All aboard', text: says, tone: 'good' });
    } else if (next.outcome === 'done') finish(job, at);
    else {
      setJob(null);
      chime('place');
      show({ ...FAILED[next.outcome], tone: 'bad' });
    }
  };

  /** The map follows whoever is followed, in steps. Says who that is. */
  const follow = () => {
    const state = live.current;
    const lead = state.active?.job.steps[state.active.progress.step]?.car
      ? leadOf(pilots, damage, frame)
      : null;
    if (lead && !lead.gone)
      setQuarry((now) => (now && Math.hypot(now.x - lead.x, now.z - lead.z) < 12 ? now : lead));
    return lead;
  };

  const finish = (current: Active, at: Spot) => {
    earn(current.job.pay);
    chime('done');
    if (current.job.id === 'fare') {
      show({
        title: `Fare paid: ${current.job.pay} studs`,
        text: `Five studs out of five.${live.current.fares ? ` That is ${live.current.fares + 1} in a row, and they tip for that.` : ''}`,
        tone: 'good',
      });
      const fare = nextFare(at, Math.random, ++live.current.fares, stranger(Math.random));
      live.current.fare = fare;
      return setJob(fareJob(fare));
    }
    if (city.finish(current.job, at)) return;
    const job = jobById(current.job.id)!;
    live.current.done = new Set(live.current.done).add(job.id);
    setDone(live.current.done);
    setJob(null);
    if (isStory(job.id)) report(job.id === FINALE ? 'finale' : 'story');
    if (job.id === FINALE) {
      live.current.owned = new Set(live.current.owned).add(MANOR);
      setOwned(live.current.owned);
      chime('all');
      return director.play(ending(leftToDo(live.current)), () =>
        show({
          title: `${job.pay.toLocaleString()} studs and a manor`,
          text: 'Bricksby Manor is yours. Max left the key in the box, with himself.',
          tone: 'good',
        }),
      );
    }
    if (isStory(job.id)) return director.play(bow(job));
    show({
      title: `${job.name}: ${job.pay} studs`,
      text: `${job.giver.name}: ${job.thanks}`,
      tone: 'good',
    });
  };

  const talkTo = (id: string) => {
    if (city.owns(id)) return city.talkTo(id);
    const job = jobsOpen(live.current.done).find((each) => giverId(each) === id);
    if (!job) return;
    const { giver } = job;
    const voice = voiceFor(job.id.length * 977 + job.pay, giver.voice);
    const say = (text: string) => speak(id, giver.name, text, voice);
    const state = live.current;
    if (state.active?.job.id === job.id)
      return say(`${job.steps[state.active.progress.step]!.text}. Off you pop.`);
    if (state.active || city.busy()) return say('You look busy. Come back when you are done.');
    if (state.done.has(job.id)) return say(job.thanks);
    // Whoever has heard it all before, and made a mess of it, is only told the last of it.
    const count = asked.get(id) ?? 0;
    say(job.ask[count]!);
    if (count + 1 < job.ask.length) return void asked.set(id, count + 1);
    asked.set(id, job.ask.length - 1);
    chime('start');
    setJob({ job, progress: begin(job) });
  };
  const doing = active ? active.job.steps[active.progress.step]! : null;
  /** The signs over what the job in hand is about, in scene units. */
  const marks = (): readonly Mark[] => {
    const now = live.current.active;
    const step = now?.job.steps[now.progress.step];
    if (!step) return city.marks();
    if (step.kind === 'fight')
      return [...positions]
        .filter(([id]) => id.startsWith(GUARD))
        .map(([, { x, y, z }]) => ({ x, y: y + 6.4, z, label: 'Max’s people', tone: 'foe' }));
    const lead = step.car ? pilots.part('actor0') : null;
    if (lead && !lead.gone) {
      const { x, y, z } = lead.vehicle;
      const signs: Mark[] = [
        {
          x,
          y: y + 7,
          z,
          label: step.sign ?? step.text,
          tone: step.kind === 'guard' ? 'friend' : 'goal',
        },
      ];
      // Whoever is after it, once they come out of hiding.
      for (const id of ['actor1', 'actor2', 'actor3']) {
        const foe = pilots.part(id);
        if (foe && !foe.gone && foe.hunting)
          signs.push({
            x: foe.vehicle.x,
            y: foe.vehicle.y + 6,
            z: foe.vehicle.z,
            label: 'Ram this one',
            tone: 'foe',
          });
      }
      return signs;
    }
    const height = brickamiColumn(seed, Math.floor(step.x), Math.floor(step.z)).height * LAYER;
    return [
      {
        ...toScene(step, frame),
        y: height + 7,
        label: step.sign ?? (step.by === 'wheels' ? 'Drive here' : 'Go here'),
        tone: 'goal',
      },
    ];
  };
  const goal = doing && (doing.kind === 'stop' ? { ...doing, ...quarry } : doing);
  const pins = useMemo<MapPin[]>(
    () => [
      ...jobsOpen(done)
        .filter((job) => !done.has(job.id) && job.id !== active?.job.id)
        .map((job) => ({
          x: job.giver.x,
          z: job.giver.z,
          kind: 'jobs',
          icon: job.icon,
          name: job.giver.name,
        })),
      ...VENUES.flatMap((venue): MapPin[] => {
        const mine = owned.has(venue.id);
        // The paint shops and the metro are on the map as it is.
        if (venue.kind === 'metro') return [];
        if (venue.kind === 'business' && !mine) return [];
        const icon = venue.kind === 'business' ? '💰' : mine ? '🔑' : venue.icon;
        const price = venue.price && !mine ? ` (${venue.price})` : '';
        return [{ x: venue.x, z: venue.z, kind: 'shops', icon, name: `${venue.name}${price}` }];
      }),
      ...(goal && active
        ? [
            quarry && doing?.kind !== 'stop'
              ? { ...quarry, icon: '🚗', target: true }
              : { x: goal.x, z: goal.z, icon: '📍', target: true },
          ]
        : []),
      ...city.pins,
    ],
    [done, active, goal, doing, quarry, owned, city.pins],
  );

  return { step, follow, talkTo, doing, goal, marks, pins };
}
export type Jobs = ReturnType<typeof useJobs>;
