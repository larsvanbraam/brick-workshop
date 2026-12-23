import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { Euler, Quaternion, Vector3 } from 'three';
import type { PerspectiveCamera } from 'three';
import { voiceFor } from '@brick-workshop/audio/voice';
import { chime } from '@brick-workshop/game/chime.ts';
import { CHUNK, chunkKey } from '@brick-workshop/game/chunks.ts';
import type { AddonHost, Cutscene } from '@brick-workshop/game/extension.ts';
import { Key } from '@brick-workshop/game/input-hint.tsx';
import { VEHICLES } from '@brick-workshop/vehicles/vehicle';
import type { Vehicle } from '@brick-workshop/vehicles/vehicle';
import { followDistance } from '@brick-workshop/walk/walk';
import { LAYER, toScene as sceneSpot, toWorld } from '@brick-workshop/game/frame.ts';
import { brickamiColumn } from '../../world/map/column.ts';
import { RAILS } from '../../world/metro/under.ts';
import { Cast } from './Cast.tsx';
import type { Rubble } from '@brick-workshop/game/Debris.tsx';
import { Screening } from './cutscene.ts';
import type { Effects, Line, Point, Scene, Shot } from './cutscene.ts';
import { INTRO } from './scenes.ts';

/**
 * Shows cut scenes: takes the player and the camera where the shot is, holds the player's place while
 * they are away, and puts everything back after.
 */

/** How fast the metro crosses its bridge in a scene, in studs a second. */
const TRAIN_PACE = 15;
/** The ways down the camera tries round the player, in radians. */
const STEEPER = [-0.16, -0.45, -0.8, -1.1] as const;
/** A pad's A. */
const PAD_A = 0;

/** A vehicle as it was: where it stood, and how it moved. */
type Pose = Pick<
  Vehicle,
  'x' | 'y' | 'z' | 'yaw' | 'pitch' | 'roll' | 'speed' | 'velocityX' | 'velocityY' | 'velocityZ'
>;
const poseOf = ({
  x, y, z, yaw, pitch, roll, speed, velocityX, velocityY, velocityZ,
}: Vehicle): Pose => ({ x, y, z, yaw, pitch, roll, speed, velocityX, velocityY, velocityZ }); // prettier-ignore

interface Run {
  screening: Screening;
  then?: () => void;
  /** Where the player was, in scene units, and what they sat in. */
  home: Point;
  vehicle: Vehicle | null;
  pose: Pose | null;
  /** The time it was, once a shot has changed it. */
  clock: number | null;
  /** Whether a shot has taken the player elsewhere, so that they have to be held in place. */
  moved: boolean;
  shot: Shot | null;
  said: Line | null;
  /** Where the metro was, once it has been borrowed. */
  train: { vehicle: Vehicle; distance: number; speed: number } | null;
  /** How far the camera hangs back from the player, easing out from behind walls. */
  far: number;
  /** How steeply it looks down on them: more where there is no room to hang back. */
  pitch: number;
  /** The lens the player sees through. */
  lens: number;
  /** Whether the camera is so near the player's own eyes that they see through them again. */
  inside: boolean;
}

/** What is on the screen now, for React. */
interface Shown {
  screening: Screening;
  index: number;
  line: Line | null;
  dark: boolean;
  skipped: boolean;
  inside: boolean;
  back: { x: number; y: number; z: number };
}

const nointro = () =>
  (import.meta.env.DEV || import.meta.env.MODE === 'bench') &&
  new URLSearchParams(window.location.search).has('nointro');

export function useDirector(host: AddonHost, rubble: Rubble, onOutOfDark: () => void) {
  const { seed, frame, walk, probe, clock, vehicles, driving, playing, isDrawn, utter } = host;
  const cut = useRef<Run | null>(null);
  const [shown, setShown] = useState<Shown | null>(null);
  /** A new game begins with the intro, the first time it is played: one with a save has begun. */
  const due = useRef(host.saved === undefined && !nointro());
  /** A press to skip it waiting to be acted on: Escape always counts. */
  const asked = useRef<'any' | 'escape' | null>(null);
  const padDown = useRef(true);
  const drivingRef = useRef(driving);
  useEffect(() => {
    drivingRef.current = driving;
  }, [driving]);

  const play = useCallback(
    (scene: Scene, then?: () => void) => {
      const walker = probe.current?.walker;
      if (cut.current || !walker) return;
      const vehicle = vehicles.find(({ id }) => id === drivingRef.current) ?? null;
      asked.current = null;
      padDown.current = true;
      cut.current = {
        screening: new Screening(scene),
        then,
        home: [walker.x, walker.y, walker.z],
        vehicle,
        pose: vehicle && poseOf(vehicle),
        clock: null,
        moved: false,
        shot: null,
        said: null,
        train: null,
        far: 0,
        pitch: 0,
        lens: 0,
        inside: false,
      };
    },
    [probe, vehicles],
  );

  const lit = useRef(onOutOfDark);
  useEffect(() => {
    lit.current = onOutOfDark;
  });

  const actions = useMemo(() => {
    const toScene = ([x, y, z]: Point) => ({ y, ...sceneSpot({ x, z }, frame) });
    const worldOf = ([x, , z]: Point) => toWorld({ x, z }, frame);
    const effects = (run: Run): Effects => ({
      here: [worldOf(run.home).x, run.home[1], worldOf(run.home).z],
      burst: (at, colors, size) => rubble.burst(toScene(at), colors, { x: 0, z: 0 }, size),
      sound: chime,
    });
    /** Whether what is round a spot is on the screen in full. */
    const drawnRound = (x: number, z: number, reach: number) => {
      const [cx, cz] = [Math.floor(x / CHUNK), Math.floor(z / CHUNK)];
      for (let dx = -reach; dx <= reach; dx++)
        for (let dz = -reach; dz <= reach; dz++)
          if (!isDrawn(chunkKey(cx + dx, cz + dz))) return false;
      return true;
    };
    const drawn = ({ screening, home }: Run) => {
      const { at } = screening;
      if (at) return drawnRound(at.x, at.z, 1);
      const { x, z } = worldOf(home);
      return drawnRound(x, z, screening.skipped ? 0 : 1);
    };

    const clear = (shot: Shot | null) => {
      for (const { id } of shot?.extras ?? []) {
        const extra = vehicles.find((each) => each.id === id);
        if (extra) Object.assign(extra, { settled: false, speed: 0, occupied: false });
      }
    };
    /** Moves on what a shot has driving past. */
    const drive = (run: Run, shot: Shot, delta: number) => {
      const { time } = run.screening;
      for (const { id, kind, paint, from, to, at = 0 } of shot.extras ?? []) {
        const extra = vehicles.find((each) => each.id === id);
        if (!extra) continue;
        const [a, b] = [toScene(from), toScene(to)];
        const t = Math.max(0, time - at);
        const length = Math.hypot(b.x - a.x, b.z - a.z);
        // Pulls away, then keeps its pace.
        const pace = Math.min(16, t * 8);
        const along = Math.min(1, (t < 2 ? 4 * t * t : 16 * (t - 1)) / length);
        Object.assign(extra, {
          kind,
          paint,
          x: a.x + (b.x - a.x) * along,
          y: a.y + (b.y - a.y) * along,
          z: a.z + (b.z - a.z) * along,
          yaw: Math.atan2(-(b.x - a.x), -(b.z - a.z)),
          pitch: 0,
          roll: 0,
          steer: 0,
          speed: along < 1 ? pace : 0,
          wheelTurn: extra.wheelTurn + (pace * delta) / 0.9,
          grounded: true,
          settled: true,
          occupied: true,
        });
      }
      if (shot.train === undefined) return;
      const vehicle = vehicles.find((each) => each.kind === 'metro' && !each.driven);
      if (!vehicle?.rail) return;
      const { train, path } = vehicle.rail;
      if (!run.train) {
        run.train = { vehicle, distance: train.distance, speed: train.speed };
        // Where along its loop the line is over that spot.
        let best = Infinity;
        for (let distance = 0; distance < path.length; distance += 2) {
          const { x, z } = toWorld(path.pointAt(distance), frame);
          const off = Math.hypot(x - shot.train, z - RAILS.z);
          if (off < best) [best, train.distance] = [off, distance];
        }
      }
      train.speed = TRAIN_PACE;
    };

    const end = (run: Run) => {
      clear(run.shot);
      if (run.clock !== null) clock.set(run.clock);
      if (run.train) {
        const { vehicle, distance, speed } = run.train;
        Object.assign(vehicle.rail!.train, { distance, speed });
      }
      if (run.moved) hold(run, true);
      if (run.vehicle && VEHICLES[run.vehicle.kind].handling !== 'ground')
        Object.assign(run.vehicle, run.pose);
      const { rail } = run.vehicle ?? {};
      if (rail) rail.train.speed = run.pose!.speed;
      utter(null);
      cut.current = null;
      setShown(null);
      // Cut short it ends in the dark; otherwise the last shot has already come home.
      if (run.moved && run.screening.skipped) lit.current();
      run.then?.();
    };

    /** Holds the player where the shot is, or at home, and whatever they drive where they left it. */
    const hold = (run: Run, atHome: boolean) => {
      const walker = probe.current?.walker;
      if (!walker) return;
      const { vehicle, pose, screening, home } = run;
      const at = atHome ? undefined : screening.at;
      if (at) {
        const ground = brickamiColumn(seed, Math.floor(at.x), Math.floor(at.z)).height * LAYER;
        Object.assign(walker, sceneSpot(at, frame), { y: ground + 0.3 });
      } else Object.assign(walker, { x: home[0], y: home[1], z: home[2] });
      walker.velocityY = 0;
      if (vehicle && pose) Object.assign(vehicle, pose, { speed: 0 });
    };

    /** A frame of whatever scene is on. Says whether one is. */
    const step = (delta: number) => {
      if (due.current) {
        due.current = false;
        play(INTRO);
      }
      const run = cut.current;
      if (!run) return false;
      const { screening } = run;
      const pads = navigator.getGamepads?.() ?? [];
      const down = [...pads].some((pad) => pad?.connected && pad.buttons[PAD_A]?.pressed);
      if (down && !padDown.current) asked.current ??= 'any';
      padDown.current = down;
      if (asked.current === 'escape' || (asked.current && screening.skippable)) screening.skip();
      asked.current = null;

      const { shot } = screening;
      if (shot !== run.shot) {
        clear(run.shot);
        run.shot = shot;
        run.far = 0;
        if (shot.at) run.moved = true;
        if (shot.time !== undefined) {
          run.clock ??= clock.time;
          clock.set(shot.time);
        } else if (run.clock !== null) clock.set(run.clock);
      }
      for (const cue of screening.step(delta, drawn(run))) cue.run(effects(run));
      if (screening.over) {
        end(run);
        return true;
      }
      if (screening.shot === shot && screening.waited === null) drive(run, shot, delta);
      // A car left to itself rolls to a stop; what flies or runs on rails waits where it is.
      const { vehicle, pose } = run;
      if (vehicle && !run.moved) {
        if (VEHICLES[vehicle.kind].handling === 'ground') vehicle.speed *= Math.exp(-2.5 * delta);
        else Object.assign(vehicle, pose, { speed: 0 });
        if (vehicle.rail) vehicle.rail.train.speed = 0;
      }
      const { line } = screening;
      if (line !== run.said) {
        run.said = line;
        if (line) utter(line.text, voiceFor(line.who.length * 977, line.voice));
      }
      const { index, dark, skipped } = screening;
      const { inside, home } = run;
      setShown((now) =>
        now &&
        now.screening === screening &&
        now.index === index &&
        now.line === line &&
        now.dark === dark &&
        now.skipped === skipped &&
        now.inside === inside
          ? now
          : {
              screening,
              index,
              line,
              dark,
              skipped,
              inside,
              back: { x: home[0], y: home[1], z: home[2] },
            },
      );
      return true;
    };

    const eye = new Vector3();
    const look = new Vector3();
    const behind = new Vector3();
    const angles = new Euler();
    const own = { at: new Vector3(), turn: new Quaternion() };
    const mix = (to: Vector3, a: Point, b: Point, t: number) =>
      to.set(
        a[0] + (b[0] - a[0]) * t - frame / 2,
        a[1] + (b[1] - a[1]) * t,
        frame / 2 - (a[2] + (b[2] - a[2]) * t),
      );

    const camera = (lens: PerspectiveCamera, delta: number) => {
      const run = cut.current;
      const live = probe.current;
      if (!run || !live) return;
      run.lens ||= lens.fov;
      if (run.moved) hold(run, false);
      const { screening } = run;
      const { shot, along } = screening;
      const { walker } = live;
      // The player's own view, as walking or driving has just set it.
      own.at.copy(lens.position);
      own.turn.copy(lens.quaternion);
      if (shot.orbit) {
        const { from, to, far } = shot.orbit;
        const spec = run.vehicle && VEHICLES[run.vehicle.kind];
        // They wave, if they have a hand free.
        if (!run.vehicle) live.arm = 2.7;
        const yaw = (run.vehicle?.yaw ?? live.look.yaw) + from + (to - from) * along;
        look.set(walker.x, walker.y + (spec ? spec.height * 0.6 : 3), walker.z);
        const most = Math.max(far, spec ? spec.follow * 1.1 : 0);
        // Over whatever is in the way, if it can.
        const steep =
          STEEPER.find((pitch) => {
            behind.set(0, 0, 1).applyEuler(angles.set(pitch, yaw, 0, 'YXZ'));
            return followDistance(walk, look, behind, most) > most * 0.75;
          }) ?? STEEPER.at(-1)!;
        run.pitch = run.far ? run.pitch + (steep - run.pitch) * Math.min(1, delta * 3) : steep;
        angles.set(run.pitch, yaw, 0, 'YXZ');
        behind.set(0, 0, 1).applyEuler(angles);
        const room = followDistance(walk, look, behind, most);
        run.far =
          !run.far || room < run.far ? room : run.far + (room - run.far) * Math.min(1, delta * 4);
        lens.position.copy(look).addScaledVector(behind, run.far);
        lens.quaternion.setFromEuler(angles);
      } else if (shot.from) {
        const to = shot.to ?? shot.from;
        lens.position.copy(mix(eye, shot.from.eye, to.eye, along));
        lens.lookAt(mix(look, shot.from.look, to.look, along));
      }
      let sees = shot.lens ?? run.lens;
      if (shot.home) {
        // The second half of it is the way back into the player's own head.
        const t = Math.max(0, Math.min(1, (screening.time / shot.seconds - 0.5) / 0.48));
        const near = t * t * (3 - 2 * t);
        lens.position.lerp(own.at, near);
        lens.quaternion.slerp(own.turn, near);
        sees += (run.lens - sees) * near;
        run.inside = lens.position.distanceTo(own.at) < 2.4;
      }
      if (lens.fov !== sees) {
        lens.fov = sees;
        lens.updateProjectionMatrix();
      }
    };
    return { step, camera };
  }, [seed, frame, walk, probe, clock, vehicles, isDrawn, utter, rubble, play]);

  const on = shown !== null;
  // Anything skips it: a key, a click, a tap, A on a controller. The mouse coming loose is Escape,
  // which the browser keeps to itself while it holds the mouse.
  useEffect(() => {
    if (!on || !playing) return;
    const key = (event: KeyboardEvent) => {
      if (!['Space', 'Enter', 'NumpadEnter', 'Escape'].includes(event.code)) return;
      event.preventDefault();
      if (event.code === 'Escape') asked.current = 'escape';
      else if (!event.repeat) asked.current ??= 'any';
    };
    const press = () => {
      asked.current ??= 'any';
    };
    let locked = document.pointerLockElement !== null;
    const loose = () => {
      const now = document.pointerLockElement !== null;
      if (locked && !now && document.hasFocus()) asked.current = 'escape';
      locked = now;
    };
    window.addEventListener('keydown', key, true);
    window.addEventListener('pointerdown', press);
    document.addEventListener('pointerlockchange', loose);
    return () => {
      window.removeEventListener('keydown', key, true);
      window.removeEventListener('pointerdown', press);
      document.removeEventListener('pointerlockchange', loose);
    };
  }, [on, playing]);

  const cutscene = useMemo<Cutscene | null>(() => {
    if (!shown) return null;
    const shot = shown.screening.scene.shots[shown.index]!;
    const present = !shown.skipped && (shot.orbit !== undefined || shot.home === true);
    return {
      camera: actions.camera,
      back: shown.back,
      ...(shown.inside ? {} : { figure: present }),
    };
  }, [shown, actions]);

  return {
    /** The scene that is on, if one is. */
    cut,
    play,
    step: actions.step,
    cutscene,
    scene: shown && (
      <Cast key={shown.screening.scene.id} screening={shown.screening} frame={frame} />
    ),
    overlay: shown && <Screen shown={shown} />,
  };
}

/** The bars, what is said, where it is, and how to be rid of it. */
function Screen({ shown }: { shown: Shown }) {
  const { screening, index, line, dark, skipped } = shown;
  const { place, title } = screening.scene.shots[index]!;
  return (
    <div className="cut">
      <div className={dark ? 'cut-dark on' : 'cut-dark'} aria-hidden />
      {!skipped && (
        <>
          <div className="cut-bar" />
          {place && (
            <div key={`place${index}`} className="cut-place">
              {place}
            </div>
          )}
          {title && !dark && (
            <div key={`title${index}`} className={title.credits ? 'cut-title end' : 'cut-title'}>
              <strong>{title.text}</strong>
              <span>{title.under}</span>
              {title.credits && (
                <ul>
                  {title.credits.map((credit, i) => (
                    <li key={credit} style={{ animationDelay: `${1.6 + i * 0.9}s` }}>
                      {credit}
                    </li>
                  ))}
                </ul>
              )}
            </div>
          )}
          <div className="cut-bar low">
            <p className="cut-line" role="status" aria-live="polite">
              {line && (
                <>
                  <b>{line.who}</b> {line.text}
                </>
              )}
            </p>
            <small className="cut-skip">
              <Key k="Space" pad="A" /> skip
            </small>
          </div>
        </>
      )}
    </div>
  );
}
