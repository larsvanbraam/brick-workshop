import { useMemo } from 'react';
import { useFrame, useThree } from '@react-three/fiber';
import {
  Color,
  Group,
  IcosahedronGeometry,
  InstancedMesh,
  Matrix4,
  MeshBasicMaterial,
  PointLight,
  Vector3,
} from 'three';
import { mixer } from '@brick-workshop/audio/mixer';
import type { Vehicle } from '@brick-workshop/vehicles/vehicle';
import { SMOKES } from './damage.ts';
import type { Damage, Place } from './damage.ts';

/** Fire and smoke: chunky puffs that swell and shrink away, and the flash of a blast. */

const MOST = 320;
const FIRE = ['#fff3b0', '#ffc936', '#ff8a1f', '#e8431c'].map((hex) => new Color(hex));
const SMOKE = ['#2b2927', '#45413d', '#5c5751'].map((hex) => new Color(hex));
const FLASH = 0.45;

interface Puff {
  at: Vector3;
  velocity: Vector3;
  size: number;
  life: number;
  span: number;
}

const any = <T,>(list: readonly T[]): T => list[Math.floor(Math.random() * list.length)]!;
const spread = (by: number) => (Math.random() - 0.5) * 2 * by;

export class Fireworks {
  readonly puffs: Puff[] = [];
  readonly colors: Color[] = [];
  version = 0;
  /** The last blast: where, and seconds of its flash left. */
  readonly flash = { at: new Vector3(), left: 0 };
  private next = 0;

  private add(color: Color, at: Vector3, velocity: Vector3, size: number, span: number) {
    const slot = this.next++ % MOST;
    this.puffs[slot] = { at, velocity, size, life: span, span };
    this.colors[slot] = color;
    this.version++;
  }

  /** A vehicle goes up. */
  explode({ x, y, z }: Place) {
    this.flash.at.set(x, y + 4, z);
    this.flash.left = FLASH;
    for (let i = 0; i < 44; i++) {
      const fire = i < 28;
      this.add(
        any(fire ? FIRE : SMOKE),
        new Vector3(x + spread(1.5), y + 1.5 + Math.random() * 2, z + spread(1.5)),
        new Vector3(
          spread(fire ? 13 : 6),
          Math.random() * (fire ? 12 : 9) + 2,
          spread(fire ? 13 : 6),
        ),
        fire ? 1.2 + Math.random() * 1.8 : 1.6 + Math.random() * 1.8,
        fire ? 0.45 + Math.random() * 0.5 : 1.2 + Math.random() * 1.4,
      );
    }
  }

  /** Smoke from a car that has seen better days; flames once it burns. */
  smoulder({ x, y, z }: Place, burning: boolean, delta: number) {
    if (Math.random() < delta * 9)
      this.add(
        any(SMOKE),
        new Vector3(x + spread(0.8), y, z + spread(0.8)),
        new Vector3(spread(0.6), 3 + Math.random() * 2, spread(0.6)),
        0.5 + Math.random() * 0.6,
        1.1 + Math.random() * 0.6,
      );
    if (burning && Math.random() < delta * 30)
      this.add(
        any(FIRE),
        new Vector3(x + spread(1.4), y - 0.4, z + spread(1.4)),
        new Vector3(spread(0.8), 3 + Math.random() * 3, spread(0.8)),
        0.5 + Math.random() * 0.7,
        0.35 + Math.random() * 0.3,
      );
  }

  step(delta: number) {
    let busy = this.flash.left > 0;
    this.flash.left = Math.max(0, this.flash.left - delta);
    for (const puff of this.puffs) {
      if (puff.life <= 0) continue;
      busy = true;
      puff.life -= delta;
      puff.at.addScaledVector(puff.velocity, delta);
      puff.velocity.multiplyScalar(Math.max(0, 1 - delta * 2.6));
      puff.velocity.y += delta * 3;
    }
    return busy;
  }
}

/** The bang, quieter from further off. */
export function boom(away: number) {
  try {
    const audio = mixer().wake();
    const output = mixer().bus('effects');
    const noise = mixer().noise();
    if (!audio || !output || !noise) return;
    const now = audio.currentTime;
    const loud = 0.7 / (1 + away / 22);
    const crack = audio.createBufferSource();
    crack.buffer = noise;
    crack.loop = true;
    const muffle = audio.createBiquadFilter();
    muffle.type = 'lowpass';
    muffle.frequency.setValueAtTime(2600, now);
    muffle.frequency.exponentialRampToValueAtTime(90, now + 0.9);
    const thump = audio.createOscillator();
    thump.frequency.setValueAtTime(110, now);
    thump.frequency.exponentialRampToValueAtTime(32, now + 0.5);
    for (const [source, level] of [
      [crack.connect(muffle), loud],
      [thump, loud * 0.9],
    ] as const) {
      const gain = audio.createGain();
      gain.gain.setValueAtTime(level, now);
      gain.gain.exponentialRampToValueAtTime(0.001, now + 1.1);
      source.connect(gain).connect(output);
    }
    for (const source of [crack, thump]) {
      source.start(now);
      source.stop(now + 1.2);
    }
  } catch {
    // No sound where the browser has none to give.
  }
}

export function Blasts({
  fireworks,
  damage,
  vehicles,
}: {
  fireworks: Fireworks;
  damage: Damage;
  vehicles: readonly Vehicle[];
}) {
  const { invalidate } = useThree();
  // Kept for as long as the page is open, and never disposed: the loading screen waits for these
  // materials to compile, and would wait in vain for one thrown away by a remount.
  const rig = useMemo(() => {
    const group = new Group();
    const puffs = new InstancedMesh(new IcosahedronGeometry(1, 1), new MeshBasicMaterial(), MOST);
    puffs.frustumCulled = false;
    puffs.count = 0;
    puffs.raycast = () => {};
    // Always in the scene, dark until something goes up: a new light would recompile everything.
    const flash = new PointLight('#ffb35c', 0, 60, 1.3);
    group.add(puffs, flash);
    return { group, puffs, flash, matrix: new Matrix4(), seen: -1 };
  }, []);
  useFrame(({ camera }, frameTime) => {
    const delta = Math.min(frameTime, 0.05);
    for (const vehicle of vehicles) {
      if (!vehicle.settled || damage.level(vehicle.id) < SMOKES) continue;
      // From under the bonnet.
      const at = {
        x: vehicle.x - Math.sin(vehicle.yaw) * 3.4,
        y: vehicle.y + 3.2,
        z: vehicle.z - Math.cos(vehicle.yaw) * 3.4,
      };
      fireworks.smoulder(at, damage.burning(vehicle.id), delta);
    }
    const busy = fireworks.step(delta);
    rig.flash.intensity = (fireworks.flash.left / FLASH) ** 2 * 900;
    rig.flash.position.copy(fireworks.flash.at);
    if (!busy && !rig.puffs.count) return;
    if (rig.seen !== fireworks.version) {
      rig.seen = fireworks.version;
      fireworks.colors.forEach((color, index) => rig.puffs.setColorAt(index, color));
      if (rig.puffs.instanceColor) rig.puffs.instanceColor.needsUpdate = true;
    }
    fireworks.puffs.forEach((puff, index) => {
      // Swells fast, then dwindles.
      const age = 1 - Math.max(0, puff.life) / puff.span;
      const full = puff.size * Math.min(1, 0.35 + age * 4) * Math.min(1, (1 - age) * 1.8);
      // Out of the way of the camera, or one puff would fill the screen.
      const size = full * Math.max(0, Math.min(1, (camera.position.distanceTo(puff.at) - 5) / 7));
      rig.matrix.makeScale(size, size, size).setPosition(puff.at);
      rig.puffs.setMatrixAt(index, rig.matrix);
    });
    rig.puffs.count = busy ? fireworks.puffs.length : 0;
    rig.puffs.instanceMatrix.needsUpdate = true;
    invalidate();
  });
  return <primitive object={rig.group} />;
}
