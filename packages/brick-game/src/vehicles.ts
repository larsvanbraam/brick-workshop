import { PLATE_HEIGHT } from '@brick-workshop/engine';
import { parkTrain } from '@brick-workshop/vehicles/rail';
import type { RailPath } from '@brick-workshop/vehicles/rail';
import { VEHICLES, parkVehicle } from '@brick-workshop/vehicles/vehicle';
import type { Vehicle, VehicleKind } from '@brick-workshop/vehicles/vehicle';
import type { Heading, VehicleSpawn } from './game.ts';
import { isParkedVehicle } from './save.ts';
import type { ParkedVehicle, SaveGame } from './save.ts';

/**
 * The game's vehicles, between the world's studs and the scene's units: the scene centres a frame
 * of `frame` studs on its origin and runs z the other way (see `worldZ`).
 */

/** The walker's yaw for a compass heading: yaw 0 looks toward world +z, south. */
const YAW: Record<Heading, number> = {
  south: 0,
  west: Math.PI / 2,
  north: Math.PI,
  east: -Math.PI / 2,
};

/** The thickness of a track section in plates: the wheels stand on its rails, not on the ground. */
const TRACK_HEIGHT = 3;

/** Rails in world studs as the scene sees them: centred, with z the other way round. */
function railsInScene(path: RailPath, frame: number): RailPath {
  return {
    length: path.length,
    closed: path.closed,
    pointAt(distance) {
      const point = path.pointAt(distance);
      return {
        x: point.x - frame / 2,
        y: point.y + TRACK_HEIGHT,
        z: frame / 2 - point.z,
        angle: -point.angle,
      };
    },
  };
}

const LAYER = 3 * PLATE_HEIGHT;
/** The height a vehicle is parked at, or NaN for on top of whatever is there. */
const heightOf = ({ layer }: VehicleSpawn) => (layer === undefined ? Number.NaN : layer * LAYER);

/** The vehicles at their spots, or where a save game left them. */
export function createVehicles(
  spawns: readonly VehicleSpawn[],
  frame: number,
  save: SaveGame | null,
  pace?: number,
): Vehicle[] {
  const saved = new Map<string, ParkedVehicle>();
  for (const entry of save?.vehicles ?? []) if (isParkedVehicle(entry)) saved.set(entry.id, entry);
  return spawns.map((spawn) => {
    if (spawn.rail) {
      // A train always starts where its rails put it.
      const train = parkVehicle(spawn.id, spawn.kind, 0, 0, 0);
      train.rail = {
        path: railsInScene(spawn.rail.path, frame),
        spec: spawn.rail.spec,
        train: parkTrain(spawn.rail.distance),
      };
      return train;
    }
    const left = saved.get(spawn.id);
    const x = (left?.x ?? spawn.x) - frame / 2;
    const z = frame / 2 - (left?.z ?? spawn.z);
    const vehicle = parkVehicle(
      spawn.id,
      spawn.kind,
      x,
      z,
      left?.yaw ?? YAW[spawn.heading],
      left?.y ?? heightOf(spawn),
    );
    if (pace !== undefined) vehicle.pace = pace;
    if (spawn.paint !== undefined) vehicle.paint = spawn.paint;
    if (spawn.beacon) vehicle.beacon = true;
    if (spawn.occupant) vehicle.occupant = spawn.occupant;
    return vehicle;
  });
}

/**
 * Puts every vehicle back at its spot, for one that got stuck or was left far away. Each waits,
 * hidden, for the ground there to load, as at the start.
 */
export function returnVehicles(
  vehicles: readonly Vehicle[],
  spawns: readonly VehicleSpawn[],
  frame: number,
) {
  for (const vehicle of vehicles) {
    const spawn = spawns.find((entry) => entry.id === vehicle.id);
    if (!spawn) continue;
    if (spawn.rail && vehicle.rail) {
      Object.assign(vehicle.rail.train, parkTrain(spawn.rail.distance));
      continue;
    }
    const x = spawn.x - frame / 2;
    const z = frame / 2 - spawn.z;
    Object.assign(
      vehicle,
      parkVehicle(spawn.id, spawn.kind, x, z, YAW[spawn.heading], heightOf(spawn)),
    );
  }
}

/** Where each vehicle stands now, for a save game. */
export function parkedVehicles(vehicles: readonly Vehicle[], frame: number): ParkedVehicle[] {
  return (
    vehicles
      // One that drives itself starts afresh, unless the player is in it.
      .filter(
        (vehicle) => vehicle.settled && !vehicle.rail && (!vehicle.transient || vehicle.driven),
      )
      .map((vehicle) => ({
        id: vehicle.id,
        x: vehicle.x + frame / 2,
        z: frame / 2 - vehicle.z,
        y: vehicle.y,
        yaw: vehicle.yaw,
      }))
  );
}

const VERBS = {
  ride: ['ride', 'riding'],
  drive: ['drive', 'driving'],
  fly: ['fly', 'flying'],
} as const;

/**
 * What the player can do with a vehicle, "drive the car", or with `doing` what they are doing,
 * "driving the car".
 */
export function vehicleAction(kind: VehicleKind, doing = false) {
  const spec = VEHICLES[kind];
  const verb =
    spec.track === 0
      ? 'ride'
      : spec.handling === 'ground' || spec.handling === 'rail'
        ? 'drive'
        : 'fly';
  return `${VERBS[verb][doing ? 1 : 0]} the ${spec.name}`;
}
