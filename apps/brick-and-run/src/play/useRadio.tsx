import { useCallback, useEffect, useRef, useState } from 'react';
import type { ReactNode } from 'react';
import { Radio } from '@brick-workshop/audio/radio';
import type { Item } from '@brick-workshop/audio/program';
import type { AddonHost } from '@brick-workshop/game/extension.ts';
import { readPads } from '@brick-workshop/game/gamepad.ts';
import { Key } from '@brick-workshop/game/input-hint.tsx';
import { hasRadio, saying, stationById, STATIONS, tunedTo, whatToSay } from './stations.ts';
import type { Facts, Station } from './stations.ts';

/**
 * The radio in whatever the player drives: which station it is on, what is said between the songs, and
 * the words on the screen that go with it.
 */

/** Turned down for the menu, and heard from the pavement for a moment after getting out. */
const OUTSIDE = { volume: 0.4, tone: 0.2, seconds: 2.2 } as const;
/** Louder than the piano it takes over from. */
const LOUD = 1.15;
/** Seconds the display stays lit. */
const LIT = 4.5;
/** Tuned in to later than this into a talk, in seconds, the player waits for the next one. */
const MISSED = 2.5;
/** How many things the newsroom remembers. */
const DESK = 6;
/** The stations, and silence at the end of the dial. */
const DIAL: readonly string[] = [...STATIONS.map(({ id }) => id), 'off'];

interface Shown {
  key: string;
  head: string;
  text: ReactNode;
}

export function useRadio({
  host,
  saved,
  mute,
  facts,
}: {
  host: AddonHost;
  /** What the save game kept: the station picked last. */
  saved: unknown;
  /** Off the air, as in a cut scene. */
  mute: boolean;
  facts: () => Omit<Facts, 'lately'>;
}) {
  const { vehicles, driving, playing, musicVolume, utter } = host;
  const [radio] = useState(() => new Radio());
  /** The player's own choice, which goes with them from car to car. */
  const [picked, setPicked] = useState<string | null>(() =>
    typeof saved === 'string' && DIAL.includes(saved) ? saved : null,
  );
  const [shown, setShown] = useState<Shown | null>(null);
  const [state] = useState(() => ({
    lately: [] as string[],
    /** The news each station has told. */
    told: new Map<string, Set<string>>(),
    timers: new Set<ReturnType<typeof setTimeout>>(),
    talking: false,
  }));

  const vehicle = vehicles.find(({ id }) => id === driving);
  const there = vehicle !== undefined && hasRadio(vehicle.kind) && !mute;
  const tuned = there ? (picked ?? tunedTo(vehicle)) : null;
  const station = stationById(tuned);

  const later = useCallback(
    (seconds: number, then: () => void) => {
      const timer = setTimeout(() => {
        state.timers.delete(timer);
        then();
      }, seconds * 1000);
      state.timers.add(timer);
    },
    [state],
  );
  /** Nobody finishes a sentence on a station that is no longer on. */
  const hush = useCallback(() => {
    for (const timer of state.timers) clearTimeout(timer);
    state.timers.clear();
    if (state.talking) utter(null);
    state.talking = false;
  }, [state, utter]);

  const factsRef = useRef(facts);
  useEffect(() => {
    factsRef.current = facts;
  });

  const onItem = useCallback(
    (on: Station, item: Item, into: number, round: number) => {
      hush();
      if (item.kind === 'song') {
        const head = `${on.name} ${on.at}`;
        setShown({ key: item.title, head, text: `“${item.title}”, ${item.by}` });
        return later(LIT, () => setShown(null));
      }
      const head = `${on.name} ${on.at}`;
      if (into > MISSED) {
        setShown({ key: head, head, text: on.host.who });
        return later(LIT, () => setShown(null));
      }
      const told = state.told.get(on.id) ?? new Set<string>();
      state.told.set(on.id, told);
      const breaks = on.program.items.filter(({ kind }) => kind === 'talk').length;
      const { lines, news } = whatToSay(
        on,
        item.slot + round * breaks,
        { ...factsRef.current(), lately: state.lately },
        told,
      );
      if (news) told.add(news);
      let at = 0.4;
      for (const { who, voice, text } of lines) {
        later(at, () => {
          state.talking = true;
          utter(text, voice);
          setShown({ key: text, head: who, text });
        });
        at += saying(text);
      }
      later(at, () => {
        state.talking = false;
        setShown(null);
      });
    },
    [hush, later, state, utter],
  );

  useEffect(() => {
    if (station) {
      radio.onItem = (item, into, round) => onItem(station, item, into, round);
      radio.set(0, 1);
      radio.tune(station.program);
      return;
    }
    // Out of the car it is heard through the door for a moment.
    hush();
    radio.onItem = null;
    setShown(
      tuned === null
        ? null
        : { key: 'off', head: 'Radio off', text: 'Only the engine, and your thoughts' },
    );
    if (tuned) later(LIT / 2, () => setShown(null));
    const timer = setTimeout(() => radio.tune(null), tuned ? 0 : OUTSIDE.seconds * 1000);
    return () => clearTimeout(timer);
  }, [radio, station, tuned, onItem, hush, later]);
  useEffect(() => {
    const volume = musicVolume * LOUD;
    if (station) radio.set(volume, 1, 0.3);
    else if (mute) radio.set(0, 1, 0.4);
    else radio.set(volume * OUTSIDE.volume, OUTSIDE.tone, 0.5);
  }, [radio, station, musicVolume, mute]);
  useEffect(
    () => () => {
      radio.dispose();
      hush();
    },
    [radio, hush],
  );

  const turn = useCallback(
    (by: number) => {
      if (!tuned) return;
      setPicked(DIAL[(DIAL.indexOf(tuned) + by + DIAL.length) % DIAL.length]!);
    },
    [tuned],
  );
  useEffect(() => {
    if (!there || !playing) return;
    const keydown = (event: KeyboardEvent) => {
      if (event.code !== 'KeyR' || event.repeat || event.metaKey || event.ctrlKey || event.altKey)
        return;
      turn(event.shiftKey ? -1 : 1);
    };
    window.addEventListener('keydown', keydown);
    // A controller's d-pad, left and right.
    let held = true;
    let frame = 0;
    const poll = () => {
      frame = requestAnimationFrame(poll);
      const down = readPads(navigator.getGamepads?.() ?? [])?.down;
      const way = down?.has('right') ? 1 : down?.has('left') ? -1 : 0;
      if (way && !held) turn(way);
      held = way !== 0;
    };
    poll();
    return () => {
      window.removeEventListener('keydown', keydown);
      cancelAnimationFrame(frame);
    };
  }, [there, playing, turn]);

  /** Something for the newsroom, as in `NEWS`: what happened, and what it was about. */
  const report = useCallback(
    (kind: string, about = '') => {
      const news = `${kind}|${about}`;
      state.lately = [...state.lately.filter((each) => each !== news), news].slice(-DESK);
      // It has happened again: that is news again.
      for (const told of state.told.values()) told.delete(news);
    },
    [state],
  );

  return {
    report,
    /** Whether there is music on that the game's own should make way for. */
    on: station !== null,
    save: () => picked,
    hint: there ? (
      <span>
        <Key k="R" pad="D-pad ◂▸" /> radio
      </span>
    ) : null,
    card: shown ? (
      <div key={shown.key} className="run-card radio" role="status">
        <strong>{shown.head}</strong>
        <span>{shown.text}</span>
      </div>
    ) : null,
  };
}
export type RadioState = ReturnType<typeof useRadio>;
export type Report = RadioState['report'];
