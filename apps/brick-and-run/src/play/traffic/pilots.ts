import { PLATE_HEIGHT } from '@brick-workshop/engine';
import {
  IDLE,
  VEHICLES,
  floatsAt,
  forwardOf,
  groundAt,
  hasGround,
  isAtRest,
  isBoat,
  settleVehicle,
  stepVehicle,
} from '@brick-workshop/vehicles/vehicle';
import type { Vehicle } from '@brick-workshop/vehicles/vehicle';
import { toScene, toWorld } from '@brick-workshop/game/frame.ts';
import { knock, massOf, spinFrom, touch } from './crash.ts';
import type { WalkWorld } from '@brick-workshop/walk/walk';
import { SHOWPIECE, isFancy } from '../../world/builds/dealer.ts';
import { lightsAhead, signalTime } from '../../world/roads/signals.ts';
import type { Terrain } from '@brick-workshop/game/world/terrain.ts';
import {
  JUNCTIONS,
  laneSpot,
  nearestJunction,
  nearestRoad,
  roadLength,
  towards,
} from '../../world/roads/roads.ts';

/**
 * Who drives Brickami's other cars. Traffic keeps to the right-hand lanes, turns where it likes at
 * junctions and stops for whatever is in front of it. The Brick Separators drive the same roads,
 * but toward the player, and leave them to give chase once they are close. Cars left far behind come
 * back on a road nearer the player, so a dozen of them fill a big city.
 */

/** Cars appear this far from the player, in studs, and are taken off the road past `GONE`. */
const APPEAR = { from: 62, to: 105 } as const;
const GONE = 125;
const CRUISE = 12;
/** Closing speeds under this are a nudge: bumpers touch, and nobody minds. */
const NUDGE = 3;
/** Within this many studs a Separator stops following the road and comes straight at you. */
const CLOSE = 30;
/** The turntable stands still while there is nobody within this many studs to see it. */
const SHOWN = 90;
/** How far a Separator sees. */
export const SIGHT = 48;

export interface Player {
  x: number;
  y: number;
  z: number;
  speed: number;
  vehicle: Vehicle | null;
}

interface Route {
  from: number;
  to: number;
  along: number;
}

/** What a car does in a job, instead of driving about. */
export interface Role {
  /** The junctions it drives to, one after the other. */
  goals: readonly number[];
  /** Whether it starts over after the last. */
  loops?: boolean;
  pace: number;
  /** Lets nothing hold it up: no lights, no queue. */
  rush?: boolean;
  /** Stays where it is until told, and stops whenever the player is further off than `waits`. */
  waiting?: boolean;
  waits?: number;
  /** The car it is out to wreck, once that comes near. */
  prey?: string;
  /** How far along its first road it stands to begin with, in studs. */
  out?: number;
}

interface Part extends Role {
  at: number;
  arrived: boolean;
  gone: boolean;
  /** Seconds before it rams again. */
  rest: number;
}

/** Heat from which roads are blocked, and from which the helicopter comes. */
export const BLOCKS = 3;
export const FLIES = 4;
/** Seconds between one roadblock and the next, and how far ahead they are, in studs. */
const BLOCK_EVERY = 16;
const BLOCK_AHEAD = { from: 100, to: 165 } as const;

interface State {
  role: Part | null;
  vehicle: Vehicle;
  separator: boolean;
  /** One of the city's parked vehicles, aircraft too: it goes nowhere unless it is driven or shoved. */
  parked: boolean;
  route: Route | null;
  /** The player drove it: it is theirs to leave where they like. */
  taken: boolean;
  /** Seconds it still sits stunned after a knock, and the way it is shoved. */
  stunned: number;
  push: { x: number; z: number };
  /** How fast a knock spins it, in radians a second. */
  spin: number;
  waited: number;
  /** Standing at a red light, or in the queue behind someone who is. */
  queued: boolean;
  /** Seconds left of squeezing past whatever held it up. */
  squeeze: number;
  /** Seconds held up by something built across the road, and of turning round for it. */
  walled: number;
  turning: number;
  /** Seconds spent off the road. */
  lost: number;
  /** Seconds of backing out of whatever it is stuck against, and of having been stuck. */
  reverse: number;
  stuck: number;
  /** Seconds before one blown up may be seen again. */
  out: number;
  /** Where a parked one stands, for its replacement. */
  home: { x: number; y: number; z: number; yaw: number };
}

export interface PilotEvents {
  /**
   * Two cars met, at a spot and a closing speed: `by` ran into `vehicle`. `fault` when it was the
   * player's doing.
   */
  onBump: (
    vehicle: Vehicle,
    at: { x: number; z: number },
    closing: number,
    by: Vehicle,
    fault: boolean,
  ) => void;
  /** A car comes onto the road as another one: whatever happened to it before is forgotten. */
  onFresh?: (vehicle: Vehicle) => void;
  /** One car in a job rams another. */
  onRam?: (prey: Vehicle, by: Vehicle) => void;
}

const wrap = (angle: number) => Math.atan2(Math.sin(angle), Math.cos(angle));

export class Pilots {
  /** How many Separators are after the player: the heat level. */
  wanted = 0;
  player: Player | null = null;
  /** How high the roofs stand round a spot in world studs, in scene units, for what flies over them. */
  roofs: (x: number, z: number) => number = () => 0;
  private blockIn = 4;
  /** What the player has built, in world studs: cars stop for it, and turn round. */
  built: readonly { x0: number; z0: number; x1: number; z1: number }[] = [];
  private readonly states = new Map<string, State>();
  private readonly frame: number;
  private readonly walk: WalkWorld;
  private readonly terrain: Terrain;
  private readonly events: PilotEvents;
  private readonly dice: () => number;
  private readonly people: () => Iterable<{ x: number; y: number; z: number }>;
  private readonly time: () => number;

  constructor(options: {
    vehicles: readonly Vehicle[];
    frame: number;
    walk: WalkWorld;
    terrain: Terrain;
    events: PilotEvents;
    dice?: () => number;
    /** Where people stand, for cars to stop for. */
    people?: () => Iterable<{ x: number; y: number; z: number }>;
    /** The traffic lights' clock, in seconds. */
    time?: () => number;
  }) {
    this.frame = options.frame;
    this.walk = options.walk;
    this.terrain = options.terrain;
    this.events = options.events;
    this.dice = options.dice ?? Math.random;
    this.people = options.people ?? (() => []);
    this.time = options.time ?? signalTime;
    for (const vehicle of options.vehicles) {
      const separator = vehicle.id.startsWith('separator');
      const parked = !separator && !/^(traffic|actor|blockade|skyhook)/.test(vehicle.id);
      if (VEHICLES[vehicle.kind].handling === 'rail') continue;
      this.states.set(vehicle.id, {
        role: null,
        vehicle,
        separator,
        parked,
        route: null,
        taken: vehicle.driven,
        stunned: 0,
        push: { x: 0, z: 0 },
        spin: 0,
        waited: 0,
        queued: false,
        squeeze: 0,
        walled: 0,
        turning: 0,
        lost: 0,
        reverse: 0,
        stuck: 0,
        out: 0,
        // On top of whatever is there, but for the dealer's, which have a roof over them.
        home: {
          x: vehicle.x,
          y: isFancy(vehicle.id) ? vehicle.y : Number.NaN,
          z: vehicle.z,
          yaw: vehicle.yaw,
        },
      });
    }
  }

  /** Takes the wheel of every vehicle. */
  attach() {
    for (const state of this.states.values()) {
      state.vehicle.pilot = (_, delta) => this.step(state, delta);
      state.vehicle.transient = !state.parked;
    }
  }

  /** Lets go of every vehicle. */
  dispose() {
    for (const { vehicle } of this.states.values()) delete vehicle.pilot;
  }

  /** Called once a frame before the pilots, with where the player is. */
  watch(player: Player, delta = 1 / 60) {
    this.player = player;
    const about: State[] = [];
    for (const state of this.states.values()) {
      if (state.vehicle.driven) {
        state.taken = true;
        state.stunned = 0;
      } else if (state.vehicle.settled) about.push(state);
    }
    this.blockade(player, delta);
    if (player.vehicle?.grounded)
      for (const state of about) this.hitByPlayer(player.vehicle, state);
    // One knocked into another passes it on.
    for (const state of about)
      if (state.stunned > 0)
        for (const other of about) if (other !== state) this.passOn(state, other);
  }

  /** The helicopter, while it is up. */
  skyhook() {
    const vehicle = this.states.get('skyhook')?.vehicle;
    return vehicle?.settled ? vehicle : null;
  }

  /** Blocks a road some way ahead of a player who drives off, now and then. */
  private blockade(player: Player, delta: number) {
    this.blockIn -= delta;
    if (this.wanted < BLOCKS || !player.vehicle?.grounded || player.speed < 9 || this.blockIn > 0)
      return;
    const cars = [this.states.get('blockade0'), this.states.get('blockade1')];
    if (cars.some((state) => !state || state.vehicle.settled || state.out > 0 || state.taken))
      return;
    const here = this.toWorld(player.x, player.z);
    const ahead = forwardOf(player.vehicle.yaw);
    const [fx, fz] = [ahead.x, -ahead.z];
    let best: { x: number; z: number; dx: number; dz: number; score: number } | null = null;
    for (const { id, next } of JUNCTIONS)
      for (const to of next) {
        const length = roadLength(id, to);
        if (length < 40) continue;
        const { x, z, dx, dz } = laneSpot(id, to, length / 2);
        const [ox, oz] = [x - here.x, z - here.z];
        const away = Math.hypot(ox, oz);
        if (away < BLOCK_AHEAD.from || away > BLOCK_AHEAD.to) continue;
        // On the road they are on, or the one it turns into: ahead of them, and going their way.
        const score = (ox * fx + oz * fz) / away + (dx * fx + dz * fz) * 0.6;
        if (score > 1.25 && score > (best?.score ?? 0)) best = { x, z, dx, dz, score };
      }
    if (!best) return;
    this.blockIn = BLOCK_EVERY;
    cars.forEach((state, i) => {
      // Nose to tail across both lanes, with room for the brave along the pavement.
      const across = i ? 6.2 : -1.2;
      const at = this.toScene(best.x - best.dz * across, best.z + best.dx * across);
      this.events.onFresh?.(state!.vehicle);
      state!.stunned = 0;
      Object.assign(state!.vehicle, {
        ...at,
        y: this.heightAt(at.x, at.z, 0),
        yaw: Math.atan2(-best.dx, best.dz) + Math.PI / 2,
        speed: 0,
        pitch: 0,
        roll: 0,
        grounded: true,
        settled: true,
        siren: true,
      });
    });
  }

  /** The helicopter: circles over the player, above the roofs, and leaves when it is called off. */
  private hover(state: State, player: Player, delta: number) {
    const { vehicle } = state;
    if (!vehicle.settled) {
      if (this.wanted < FLIES) return;
      this.events.onFresh?.(vehicle);
      const angle = this.dice() * Math.PI * 2;
      Object.assign(vehicle, {
        x: player.x + Math.cos(angle) * 170,
        z: player.z + Math.sin(angle) * 170,
        y: player.y + 60,
        yaw: 0,
        pitch: 0,
        roll: 0,
        velocityX: 0,
        velocityZ: 0,
        grounded: false,
        settled: true,
      });
    }
    const time = performance.now() / 1000;
    const leaving = this.wanted < FLIES;
    const goal = leaving
      ? { x: vehicle.x + 60, z: vehicle.z + 60 }
      : { x: player.x + Math.cos(time * 0.35) * 17, z: player.z + Math.sin(time * 0.35) * 17 };
    const [dx, dz] = [goal.x - vehicle.x, goal.z - vehicle.z];
    const away = Math.hypot(dx, dz);
    const pace = Math.min(46, away * 1.6);
    const ease = Math.min(1, delta * 1.8);
    vehicle.velocityX += ((dx / (away || 1)) * pace - vehicle.velocityX) * ease;
    vehicle.velocityZ += ((dz / (away || 1)) * pace - vehicle.velocityZ) * ease;
    vehicle.x += vehicle.velocityX * delta;
    vehicle.z += vehicle.velocityZ * delta;
    const at = this.toWorld(vehicle.x, vehicle.z);
    const high = Math.max(player.y + 27, this.roofs(at.x, at.z) + 9) + (leaving ? 40 : 0);
    vehicle.y += Math.max(-9, Math.min(16, (high - vehicle.y) * 1.4)) * delta;
    // Looks where it goes on the way there, and at the player once it is over them.
    const look =
      away > 40 ? { x: dx, z: dz } : { x: player.x - vehicle.x, z: player.z - vehicle.z };
    const turn = wrap(Math.atan2(-look.x, -look.z) - vehicle.yaw);
    vehicle.yaw += Math.max(-1.6, Math.min(1.6, turn * 2)) * delta;
    vehicle.pitch += (-Math.min(1, pace / 46) * 0.2 - vehicle.pitch) * ease;
    vehicle.engine = 1;
    vehicle.propeller += 26 * delta;
    vehicle.occupied = true;
    if (Math.hypot(vehicle.x - player.x, vehicle.z - player.z) > 220 && leaving) this.hide(state);
  }

  /** Puts a car on the road into a junction, `out` studs short of it. */
  drive(id: string, junction: number, out: number) {
    const state = this.states.get(id);
    if (!state) return;
    const at = this.toWorld(state.vehicle.x, state.vehicle.z);
    const far = ({ x, z }: { x: number; z: number }) => Math.hypot(x - at.x, z - at.z);
    const from = JUNCTIONS[junction]!.next.reduce((best, next) => {
      const ways = [best, next].map((each) => {
        const length = roadLength(junction, each);
        return far(laneSpot(each, junction, length - out));
      });
      return ways[1]! < ways[0]! ? next : best;
    });
    state.route = { from, to: junction, along: roadLength(from, junction) - out };
  }

  /** Gives a car a part to play, on the road out of the junction nearest a spot in world studs. */
  cast(id: string, at: { x: number; z: number }, role: Role) {
    const state = this.states.get(id);
    if (!state) return;
    const from = nearestJunction(at.x, at.z);
    const goal = role.goals.find((each) => each !== from) ?? JUNCTIONS[from]!.next[0]!;
    const to = towards(from, goal);
    const along = Math.min(role.out ?? 14, roadLength(from, to) * (role.out ? 0.9 : 0.5));
    this.events.onFresh?.(state.vehicle);
    state.role = { ...role, at: 0, arrived: false, gone: false, rest: 0 };
    state.taken = false;
    state.out = 0;
    state.vehicle.occupied = true;
    this.setDown(state, { from, to, along });
  }

  /** Changes what a car in a job does. */
  direct(id: string, change: Partial<Role>) {
    const role = this.states.get(id)?.role;
    if (role) Object.assign(role, change);
  }

  /** How a car in a job is getting on. */
  part(id: string) {
    const state = this.states.get(id);
    if (!state?.role) return null;
    const { arrived, gone, prey, waiting, at } = state.role;
    const hunting = prey !== undefined && !waiting;
    return { vehicle: state.vehicle, at, arrived, gone: gone || state.taken, hunting };
  }

  /** The job is over: its cars leave, but for one the player is in. */
  dismiss() {
    for (const state of this.states.values()) {
      if (!state.role) continue;
      state.role = null;
      if (!state.taken) this.hide(state);
    }
  }

  /** The Separators on the road, nearest first, by their distance from the player. */
  separators() {
    const { player } = this;
    if (!player) return [];
    return [...this.states.values()]
      .filter(({ separator, vehicle, taken }) => separator && vehicle.settled && !taken)
      .map(({ vehicle }) => ({
        vehicle,
        distance: Math.hypot(vehicle.x - player.x, vehicle.z - player.z),
      }))
      .sort((a, b) => a.distance - b.distance);
  }

  /** Stands a parked vehicle somewhere from now on, in world studs, facing down the map. */
  park(vehicle: Vehicle, at: { x: number; z: number }) {
    const state = this.states.get(vehicle.id);
    if (!state) return;
    state.home = { ...this.toScene(at.x, at.z), y: Number.NaN, yaw: 0 };
    state.out = state.stunned = 0;
    Object.assign(vehicle, state.home, {
      speed: 0,
      roll: 0,
      pitch: 0,
      settled: false,
    });
  }

  /** Takes a blown up vehicle off the street, for a while. */
  wreck(vehicle: Vehicle) {
    const state = this.states.get(vehicle.id);
    if (!state) return;
    state.taken = false;
    state.stunned = 0;
    state.out = 7;
    if (state.role) state.role.gone = true;
    this.hide(state);
  }

  /** Pushes a car from a blow at a spot, in studs a second. */
  strike(id: string, at: { x: number; z: number }, push: { x: number; z: number }) {
    const state = this.states.get(id);
    if (!state || state.vehicle.driven) return;
    const { vehicle } = state;
    const force = Math.hypot(push.x, push.z);
    if (force < 1) return;
    const [nx, nz] = [push.x / force, push.z / force];
    const weight = massOf(vehicle);
    const spin = spinFrom(vehicle, { nx, nz, depth: 0, x: at.x, z: at.z }, force * 1.6);
    this.shove(state, push.x / weight, push.z / weight, spin, force);
  }

  /** Throws every car near a blast away from it. */
  blast(at: { x: number; y: number; z: number }, radius: number) {
    for (const state of this.states.values()) {
      const { vehicle } = state;
      if (!vehicle.settled || vehicle.driven || Math.abs(vehicle.y - at.y) > 5) continue;
      const [dx, dz] = [vehicle.x - at.x, vehicle.z - at.z];
      const away = Math.hypot(dx, dz);
      if (away > radius || away < 0.01) continue;
      const force = (17 * (1 - away / radius)) / massOf(vehicle);
      const spin = (this.dice() - 0.5) * 5 * (1 - away / radius);
      this.shove(state, (dx / away) * force, (dz / away) * force, spin, force);
    }
  }

  /** Sends every Separator home, once the player is separated or resprayed. */
  callOff() {
    for (const state of this.states.values())
      if ((state.separator || /^(blockade|skyhook)/.test(state.vehicle.id)) && !state.taken)
        this.hide(state);
    this.blockIn = 4;
  }

  private hide(state: State) {
    state.route = null;
    state.vehicle.settled = false;
    state.vehicle.speed = 0;
    state.vehicle.siren = false;
    state.vehicle.occupied = false;
  }

  private toScene(x: number, z: number) {
    return toScene({ x, z }, this.frame);
  }

  private toWorld(x: number, z: number) {
    return toWorld({ x, z }, this.frame);
  }

  private heightAt(x: number, z: number, below: number) {
    const world = this.toWorld(x, z);
    const column = this.terrain.column(Math.floor(world.x), Math.floor(world.z));
    const ground = Math.max(column.height, column.water) * 3 * PLATE_HEIGHT;
    if (!hasGround(this.walk, x, z)) return ground;
    return groundAt(this.walk, x, z, Math.max(below, ground) + 0.6) || ground;
  }

  private step(state: State, delta: number) {
    const { vehicle, separator } = state;
    const { player } = this;
    if (!player) return;
    if (state.out > 0) {
      state.out -= delta;
      // A parked one is replaced behind the player's back, not under their nose.
      const { home } = state;
      const near = Math.hypot(home.x - player.x, home.z - player.z) < GONE;
      if (state.parked && near) state.out = Math.max(state.out, 1);
      if (state.out > 0) return;
      if (state.parked) Object.assign(vehicle, home, { roll: 0, pitch: 0 });
      this.events.onFresh?.(vehicle);
    }
    const away = Math.hypot(vehicle.x - player.x, vehicle.z - player.z);
    if (vehicle.kind === 'helicopter' && !state.parked) return this.hover(state, player, delta);
    if (state.stunned > 0) return this.slide(state, delta);
    if (state.parked) {
      if (!vehicle.settled) settleVehicle(this.walk, vehicle);
      else if (!isAtRest(vehicle) || vehicle.engine > 0)
        stepVehicle(this.walk, vehicle, IDLE, delta);
      // The showpiece goes round on its turntable for as long as nobody has touched it.
      else if (vehicle.id === SHOWPIECE && !state.taken && away < SHOWN) vehicle.yaw += delta * 0.3;
      return;
    }
    if (state.role && !state.taken) return this.act(state, state.role, player, away, delta);
    // A roadblock stands where it was put, until the player is well past it.
    if (!state.taken && vehicle.id.startsWith('blockade')) {
      if (vehicle.settled && (away > 185 || (this.wanted < BLOCKS && away > 70))) this.hide(state);
      return;
    }
    // Only ever seen in a job.
    if (!state.taken && vehicle.id.startsWith('actor')) return;
    if (state.taken) {
      // Left by the player: it rolls to a stop and stays, until they are long gone.
      vehicle.occupied = false;
      if (away > GONE) {
        state.taken = false;
        this.hide(state);
      } else if (vehicle.settled) stepVehicle(this.walk, vehicle, IDLE, delta);
      return;
    }
    if (separator) {
      const order = Number(vehicle.id.slice('separator'.length));
      // One on patrol in quiet times, one for each level of heat otherwise.
      if (order >= Math.max(1, this.wanted)) {
        if (vehicle.settled && away > 60) this.hide(state);
        if (!vehicle.settled) return;
      }
    }
    if (!state.route || away > GONE) {
      if (!this.appear(state)) return this.hide(state);
    }
    vehicle.occupied = true;
    vehicle.siren = separator && this.wanted > 0;
    if (vehicle.siren) this.chase(state, player, away, delta);
    else this.cruise(state, player, delta, CRUISE);
  }

  /** Puts a car on a road near the player, clear of the others. Says whether it found a spot. */
  private appear(state: State) {
    const { player } = this;
    if (!player) return false;
    const here = this.toWorld(player.x, player.z);
    const near = JUNCTIONS.filter(({ x, z }) => Math.hypot(x - here.x, z - here.z) < 260);
    for (let attempt = 0; attempt < 14 && near.length; attempt++) {
      const from = near[Math.floor(this.dice() * near.length)]!;
      const to = from.next[Math.floor(this.dice() * from.next.length)]!;
      const along = this.dice() * roadLength(from.id, to);
      const spot = laneSpot(from.id, to, along);
      const away = Math.hypot(spot.x - here.x, spot.z - here.z);
      if (away < APPEAR.from || away > APPEAR.to) continue;
      const { x, z } = this.toScene(spot.x, spot.z);
      let clear = true;
      for (const other of this.states.values())
        if (other !== state && other.vehicle.settled)
          clear &&= Math.hypot(other.vehicle.x - x, other.vehicle.z - z) > 16;
      // Nor in the middle of something built.
      for (const { x0, z0, x1, z1 } of this.built)
        clear &&= spot.x < x0 - 8 || spot.x > x1 + 8 || spot.z < z0 - 8 || spot.z > z1 + 8;
      if (!clear) continue;
      this.events.onFresh?.(state.vehicle);
      this.setDown(state, { from: from.id, to, along });
      return true;
    }
    return false;
  }

  /** Stands a car on a road, moving off. */
  private setDown(state: State, route: Route) {
    const spot = laneSpot(route.from, route.to, route.along);
    const { x, z } = this.toScene(spot.x, spot.z);
    state.route = route;
    state.stunned = state.waited = state.reverse = state.stuck = state.lost = 0;
    Object.assign(state.vehicle, {
      x,
      z,
      y: this.heightAt(x, z, 0),
      yaw: Math.atan2(-spot.dx, spot.dz),
      speed: state.role?.waiting ? 0 : CRUISE / 2,
      steer: 0,
      pitch: 0,
      roll: 0,
      velocityY: 0,
      grounded: true,
      settled: true,
    });
  }

  /** How a car is moving over the ground: along its heading, or whichever way it was shoved. */
  private motion({ vehicle, stunned, push }: State) {
    if (stunned > 0) return push;
    const ahead = forwardOf(vehicle.yaw);
    return { x: ahead.x * vehicle.speed, z: ahead.z * vehicle.speed };
  }

  /** Sends a car sliding from a push at a point. */
  private shove(state: State, x: number, z: number, spin: number, closing: number) {
    const { vehicle } = state;
    const motion = this.motion(state);
    state.push = { x: motion.x + x, z: motion.z + z };
    state.spin = spin;
    state.stunned = Math.max(state.stunned, 1 + Math.min(1.4, closing / 14));
    vehicle.speed = 0;
  }

  /** The player's car meets another: both take their share of the knock and carry on moving. */
  private hitByPlayer(mine: Vehicle, state: State) {
    const { vehicle } = state;
    if (Math.abs(mine.y - vehicle.y) > 3) return;
    const contact = touch(mine, vehicle);
    if (!contact) return;
    const { nx, nz, depth } = contact;
    const ahead = forwardOf(mine.yaw);
    const own = { x: ahead.x * mine.speed, z: ahead.z * mine.speed };
    const [mass, weight] = [massOf(mine), massOf(vehicle)];
    const { closing, push } = knock(contact, own, mass, this.motion(state), weight);
    // Out of each other: the one that was hit gives way, unless a wall is behind it.
    if (this.open(vehicle, nx * depth, nz * depth)) {
      vehicle.x += nx * depth;
      vehicle.z += nz * depth;
    } else {
      mine.x -= nx * depth;
      mine.z -= nz * depth;
    }
    if (closing <= 0) return;
    mine.speed -= ((ahead.x * nx + ahead.z * nz) * push) / mass;
    if (closing < NUDGE) return;
    const turn = spinFrom(mine, contact, -push);
    mine.yaw += Math.max(-0.25, Math.min(0.25, turn * 0.08));
    this.shove(
      state,
      (nx * push) / weight,
      (nz * push) / weight,
      spinFrom(vehicle, contact, push),
      closing,
    );
    // Only the player's own doing is held against them.
    const fault = own.x * nx + own.z * nz > NUDGE;
    this.events.onBump(vehicle, contact, closing, mine, fault);
  }

  /** A car sliding from a knock runs into the next one. */
  private passOn(state: State, other: State) {
    const contact = touch(state.vehicle, other.vehicle);
    if (!contact) return;
    const { nx, nz } = contact;
    const [mass, weight] = [massOf(state.vehicle), massOf(other.vehicle)];
    const { closing, push } = knock(contact, state.push, mass, this.motion(other), weight);
    if (closing < NUDGE) return;
    state.push.x -= (nx * push) / mass;
    state.push.z -= (nz * push) / mass;
    this.shove(
      other,
      (nx * push) / weight,
      (nz * push) / weight,
      spinFrom(other.vehicle, contact, push),
      closing,
    );
    this.events.onBump(other.vehicle, contact, closing, state.vehicle, false);
  }

  /** Whether a car could move over by this much: level ground at its middle and both its ends. */
  private open(vehicle: Vehicle, dx: number, dz: number) {
    // A boat goes wherever there is water to float it.
    if (isBoat(vehicle.kind)) return floatsAt(this.walk, vehicle, vehicle.x + dx, vehicle.z + dz);
    const ahead = forwardOf(vehicle.yaw);
    const end = VEHICLES[vehicle.kind].length / 2;
    return [-end, 0, end].every((along) => {
      const x = vehicle.x + dx + ahead.x * along;
      const z = vehicle.z + dz + ahead.z * along;
      const y = this.heightAt(x, z, vehicle.y);
      return Math.abs(y - vehicle.y) < 1.4 && groundAt(this.walk, x, z, y + 0.6, true) !== Infinity;
    });
  }

  private slide(state: State, delta: number) {
    const { vehicle, push } = state;
    state.stunned -= delta;
    const [dx, dz] = [push.x * delta, push.z * delta];
    if (this.open(vehicle, dx, dz)) {
      vehicle.x += dx;
      vehicle.z += dz;
      if (!isBoat(vehicle.kind)) vehicle.y = this.heightAt(vehicle.x, vehicle.z, vehicle.y);
      vehicle.yaw += state.spin * delta;
    } else {
      // Off the wall, with most of it gone.
      push.x *= -0.3;
      push.z *= -0.3;
      state.spin *= 0.3;
    }
    const drag = Math.max(0, 1 - delta * 1.9);
    push.x *= drag;
    push.z *= drag;
    state.spin *= drag;
    // Nobody waits about once it has come to rest.
    if (Math.hypot(push.x, push.z) < 0.4) state.stunned = Math.min(state.stunned, 0.4);
  }

  /** The spot a few studs ahead in the lane, moving on to the next road at each junction. */
  private carrot(state: State, ahead: number, goal: number | null) {
    const { vehicle } = state;
    const route = state.route!;
    const here = this.toWorld(vehicle.x, vehicle.z);
    for (let hops = 0; hops < 4; hops++) {
      const length = roadLength(route.from, route.to);
      const start = JUNCTIONS[route.from]!;
      const lane = laneSpot(route.from, route.to, 0);
      const along = (here.x - start.x) * lane.dx + (here.z - start.z) * lane.dz;
      route.along = Math.max(0, along);
      if (route.along + ahead * 0.6 < length) break;
      const { next } = JUNCTIONS[route.to]!;
      const ways = next.filter((id) => id !== route.from);
      // At a dead end, back the way it came.
      const onward = ways.length ? ways : next;
      const pick =
        goal === null || goal === route.to
          ? onward[Math.floor(this.dice() * onward.length)]!
          : towards(route.to, goal);
      state.route = { from: route.to, to: pick, along: 0 };
      Object.assign(route, state.route);
      state.route = route;
      // Measured again on the new road, which starts ahead of the car.
      break;
    }
    const reach = Math.min(route.along + ahead, roadLength(route.from, route.to));
    const spot = laneSpot(route.from, route.to, reach);
    return this.toScene(spot.x, spot.z);
  }

  /** Whether something the player built stands just ahead of its nose. */
  private walledOff({ x, z, yaw }: Vehicle) {
    if (!this.built.length) return false;
    const ahead = forwardOf(yaw);
    return [5.5, 8].some((along) => {
      const at = this.toWorld(x + ahead.x * along, z + ahead.z * along);
      for (const { x0, z0, x1, z1 } of this.built)
        if (at.x > x0 - 1 && at.x < x1 + 1 && at.z > z0 - 1 && at.z < z1 + 1) return true;
      return false;
    });
  }

  /** Whether something stands in the way just ahead. */
  private blocked(state: State, player: Player) {
    const { vehicle } = state;
    const [fx, fz] = [-Math.sin(vehicle.yaw), -Math.cos(vehicle.yaw)];
    const ahead = (x: number, z: number, y: number) => {
      const [dx, dz] = [x - vehicle.x, z - vehicle.z];
      const along = dx * fx + dz * fz;
      return (
        along > 2 && along < 14 && Math.abs(dx * fz - dz * fx) < 3.6 && Math.abs(y - vehicle.y) < 4
      );
    };
    state.queued = false;
    if (state.role?.rush) return false;
    if (ahead(player.x, player.z, player.y)) return true;
    // Patrol cars push through, and traffic held up for long squeezes past, so no two cars wait
    // for each other for ever.
    if (vehicle.siren || state.squeeze > 0) return false;
    for (const other of this.states.values())
      if (other !== state && other.vehicle.settled && !other.vehicle.driven)
        if (ahead(other.vehicle.x, other.vehicle.z, other.vehicle.y)) {
          // Behind someone at a red light there is nothing to squeeze past: it is a queue.
          state.queued = other.queued;
          return true;
        }
    for (const { x, y, z } of this.people()) if (ahead(x, z, y)) return true;
    return this.atRed(state);
  }

  /** Whether the lights just ahead say stop, and there is still room to. */
  private atRed(state: State) {
    const { vehicle } = state;
    const at = this.toWorld(vehicle.x, vehicle.z);
    const ahead = forwardOf(vehicle.yaw);
    const lights = lightsAhead(at.x, at.z, ahead.x, -ahead.z, this.time());
    if (!lights || lights.light === 'green') return false;
    // From its nose to the line. Past it, it clears the junction; on amber it stops if it can.
    const room = lights.distance - VEHICLES[vehicle.kind].length / 2;
    const least = lights.light === 'amber' ? 3 : -1.5;
    state.queued = room > least && room < 4.5;
    return state.queued;
  }

  /** Keeps to its lane, on rails as it were: cheap, and it needs no loaded ground. */
  private cruise(
    state: State,
    player: Player,
    delta: number,
    pace: number,
    goal: number | null = null,
  ) {
    const { vehicle } = state;
    state.turning = Math.max(0, state.turning - delta);
    const walled = state.turning <= 0 && this.walledOff(vehicle);
    state.walled = walled ? state.walled + delta : 0;
    if (state.walled > 2.5 && state.route) {
      // It is not going to move. Back the way it came.
      const { from, to } = state.route;
      state.route = { from: to, to: from, along: 0 };
      state.walled = 0;
      state.turning = 3;
    }
    const held = walled || this.blocked(state, player);
    state.squeeze = Math.max(0, state.squeeze - delta);
    state.waited = held && !state.queued ? state.waited + delta : 0;
    if (state.waited > 4) [state.waited, state.squeeze] = [0, 2.5];
    // Knocked or chased off the road, it does not plough home through the houses: once the player is
    // not looking too closely it carries on from somewhere on the road.
    const at = this.toWorld(vehicle.x, vehicle.z);
    const lost = (nearestRoad(at.x, at.z)?.distance ?? Infinity) > 11;
    state.lost = lost ? state.lost + delta : 0;
    if (state.role) {
      // In a job it has to get there, so it is put back on its road where it left it.
      if (state.lost > 2.5 && state.route) return this.setDown(state, state.route);
    } else if (state.lost > 0 && Math.hypot(vehicle.x - player.x, vehicle.z - player.z) > 28) {
      if (this.appear(state)) state.lost = 0;
      else this.hide(state);
      return;
    }
    const target = this.carrot(state, 8, goal);
    const [dx, dz] = [target.x - vehicle.x, target.z - vehicle.z];
    const turn = wrap(Math.atan2(-dx, -dz) - vehicle.yaw);
    const limp = vehicle.shed?.limp ? 0.6 : 1;
    const wish = held ? 0 : pace * limp * (Math.abs(turn) > 0.5 ? 0.55 : 1);
    const change = (wish < vehicle.speed ? 22 : 7) * delta;
    vehicle.speed += Math.max(-change, Math.min(change, wish - vehicle.speed));
    if (vehicle.speed > 0.1) {
      const swing = 2.6 * delta;
      vehicle.yaw += Math.max(-swing, Math.min(swing, turn));
    }
    vehicle.steer = Math.max(-1, Math.min(1, -turn * 1.6));
    const step = vehicle.speed * delta;
    vehicle.x -= Math.sin(vehicle.yaw) * step;
    vehicle.z -= Math.cos(vehicle.yaw) * step;
    vehicle.y = this.heightAt(vehicle.x, vehicle.z, vehicle.y);
    vehicle.wheelTurn += step / 0.9;
    vehicle.grounded = true;
    vehicle.velocityY = 0;
  }

  /** Plays its part in a job. */
  private act(state: State, role: Part, player: Player, away: number, delta: number) {
    const { vehicle } = state;
    if (role.gone) return;
    vehicle.occupied = true;
    vehicle.siren = state.separator && role.prey !== undefined;
    if (role.prey) return this.hunt(state, role, player, delta);
    const goal = role.goals[role.at]!;
    const here = this.toWorld(vehicle.x, vehicle.z);
    const { x, z } = JUNCTIONS[goal]!;
    if (Math.hypot(x - here.x, z - here.z) < 13) {
      if (role.at + 1 < role.goals.length) role.at++;
      else if (role.loops) role.at = 0;
      else role.arrived = true;
    }
    const still = role.waiting || role.arrived || (role.waits !== undefined && away > role.waits);
    this.cruise(state, player, delta, still ? 0 : role.pace, role.goals[role.at]!);
  }

  /** Lies in wait for a car, goes after it and rams it. */
  private hunt(state: State, role: Part, player: Player, delta: number) {
    const { vehicle } = state;
    const prey = this.states.get(role.prey!)?.vehicle;
    if (!prey?.settled) return;
    const [dx, dz] = [prey.x - vehicle.x, prey.z - vehicle.z];
    const away = Math.hypot(dx, dz);
    if (role.waiting) {
      if (away > 60) return;
      role.waiting = false;
    }
    role.rest -= delta;
    const contact = role.rest <= 0 ? touch(vehicle, prey) : null;
    if (contact) {
      role.rest = 2.6;
      const target = this.states.get(prey.id)!;
      const { nx, nz } = contact;
      if (!prey.driven) this.shove(target, nx * 5, nz * 5, spinFrom(prey, contact, 3), 1);
      this.shove(state, nx * -4, nz * -4, 0, 1);
      this.events.onRam?.(prey, vehicle);
      return;
    }
    // Drops back after a hit, to come again.
    const pace = role.rest > 0 ? role.pace * 0.45 : role.pace;
    // Where it is going, not where it is: that is behind it by the time anyone gets there.
    const at = this.toWorld(prey.x, prey.z);
    const goal = this.states.get(prey.id)!.route?.to ?? nearestJunction(at.x, at.z);
    const loaded = hasGround(this.walk, vehicle.x, vehicle.z);
    if (away > CLOSE || !loaded || role.rest > 0)
      return this.cruise(state, player, delta, pace, goal);
    const turn = wrap(Math.atan2(-dx, -dz) - vehicle.yaw);
    const steer = Math.max(-1, Math.min(1, -turn * 2.2));
    stepVehicle(this.walk, vehicle, { ...IDLE, throttle: 1, steer }, delta);
    this.rejoin(state, goal);
  }

  /** Back to the road from wherever a chase ends. */
  private rejoin(state: State, goal: number) {
    const here = this.toWorld(state.vehicle.x, state.vehicle.z);
    const nearest = nearestJunction(here.x, here.z);
    state.route = { from: nearest, to: towards(nearest, goal), along: 0 };
    if (state.route.to === nearest) state.route.to = JUNCTIONS[nearest]!.next[0]!;
  }

  /** After the player: by road while far, straight at them once close. */
  private chase(state: State, player: Player, away: number, delta: number) {
    const { vehicle } = state;
    const world = this.toWorld(player.x, player.z);
    const goal = nearestJunction(world.x, world.z);
    if (away > CLOSE || !hasGround(this.walk, vehicle.x, vehicle.z)) {
      state.reverse = 0;
      // Quicker than any car on the way there, so the chase never thins out.
      return this.cruise(state, player, delta, away > 60 ? 28 : 23, goal);
    }
    const [dx, dz] = [player.x - vehicle.x, player.z - vehicle.z];
    const turn = wrap(Math.atan2(-dx, -dz) - vehicle.yaw);
    const room = VEHICLES[vehicle.kind].length / 2 + (player.vehicle ? 4 : 2);
    if (away < room + 2 && Math.abs(player.speed) < 3) {
      stepVehicle(this.walk, vehicle, { ...IDLE, brake: true }, delta);
      state.stuck = 0;
    } else if (state.reverse > 0) {
      state.reverse -= delta;
      stepVehicle(this.walk, vehicle, { ...IDLE, throttle: -1, steer: turn > 0 ? 1 : -1 }, delta);
    } else {
      const throttle = Math.abs(turn) > 1.2 ? 0.5 : 1;
      const steer = Math.max(-1, Math.min(1, -turn * 2.2));
      stepVehicle(this.walk, vehicle, { ...IDLE, throttle, steer }, delta);
      state.stuck = Math.abs(vehicle.speed) < 1.2 ? state.stuck + delta : 0;
      if (state.stuck > 0.9) {
        state.stuck = 0;
        state.reverse = 0.9;
      }
    }
    this.rejoin(state, goal);
  }
}
