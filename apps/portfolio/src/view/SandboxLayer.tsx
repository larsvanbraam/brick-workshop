import { useEffect, useMemo, useRef } from 'react';
import { useFrame, useThree } from '@react-three/fiber';
import {
  BoxGeometry,
  BufferGeometry,
  CylinderGeometry,
  Group,
  Mesh,
  MeshStandardMaterial,
  Raycaster,
  Vector2,
  Vector3,
} from 'three';
import type { Camera, Group as ThreeGroup } from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { PLATE_HEIGHT, footprint } from '@brick-workshop/engine';
import type { Brick, Rotation } from '@brick-workshop/engine';
import { LDrawBatch } from '@brick-workshop/render/ldraw-batches';
import type { LookCache } from '@brick-workshop/render/ldraw-batches';
import { BOARD, sceneBox } from '../desk/scene-units.ts';
import { SANDBOX_COLORS, SANDBOX_HOME, SANDBOX_PIECES } from '../desk/sandbox.ts';
import type { Sandbox, Verdict } from '../desk/sandbox.ts';
import { sound } from '../audio/sfx.ts';

/** What the visitor holds and what the engine thinks of where it is, for the panel. */
export interface SandboxState {
  piece: number;
  color: number;
  rotation: Rotation;
  /** Where it would go, and the engine's verdict; `removing` when shift points at their piece. */
  target: { brick: Brick; verdict: Verdict; removing: boolean } | null;
  /** The last thing that happened: a piece placed, refused or taken off. */
  last: { verdict: Verdict; action: 'place' | 'remove'; at: number } | null;
  count: number;
}

/** A tiny store, so the panel can follow the pointer without re-rendering the scene. */
export class SandboxControls {
  state: SandboxState = {
    piece: 0,
    color: 0,
    rotation: 0,
    target: null,
    last: null,
    count: 0,
  };
  private listeners = new Set<() => void>();

  readonly sandbox: Sandbox;

  constructor(sandbox: Sandbox) {
    this.sandbox = sandbox;
    this.state.count = sandbox.placed.length;
  }

  subscribe(listener: () => void) {
    this.listeners.add(listener);
    return () => void this.listeners.delete(listener);
  }

  set(change: Partial<SandboxState>) {
    this.state = { ...this.state, ...change };
    for (const listener of this.listeners) listener();
    // The last answer shows for a moment, then the panel goes back to following the pointer.
    const last = change.last;
    if (last)
      setTimeout(() => {
        if (this.state.last === last) this.set({ last: null });
      }, LAST_SHOWN_MS);
  }

  turn() {
    this.set({ rotation: ((this.state.rotation + 90) % 360) as Rotation });
  }

  recolor(step = 1) {
    const count = SANDBOX_COLORS.length;
    this.set({ color: (this.state.color + step + count) % count });
  }

  pick(piece: number) {
    if (piece >= 0 && piece < SANDBOX_PIECES.length) this.set({ piece });
  }

  /** Takes the visitor's last piece off. */
  undo() {
    const last = this.sandbox.placed.at(-1);
    if (!last) return;
    const verdict = this.sandbox.remove(last.id);
    sound.play(verdict.ok ? 'click' : 'reject', { detune: -5 });
    this.set({
      last: { verdict, action: 'remove', at: performance.now() },
      count: this.sandbox.placed.length,
    });
  }

  clear() {
    this.sandbox.clear();
    sound.play('open');
    this.set({ last: null, count: 0 });
  }
}

/** How long the panel shows what the last click did. */
const LAST_SHOWN_MS = 2500;
const GHOST_OK = '#7dff9a';
const GHOST_NO = '#ff4d4d';
const GHOST_REMOVE = '#ffffff';
const STUD_RADIUS = 0.3;
const STUD_HEIGHT = 0.18;

/** A see-through stand-in for a piece: its block and its studs, in scene units. */
function ghostGeometry(width: number, depth: number, height: number) {
  const parts: BufferGeometry[] = [];
  const body = new BoxGeometry(width - 0.04, height - 0.02, depth - 0.04);
  body.translate(0, height / 2, 0);
  parts.push(body);
  for (let x = 0; x < Math.floor(width); x++)
    for (let z = 0; z < Math.floor(depth); z++) {
      const stud = new CylinderGeometry(STUD_RADIUS, STUD_RADIUS, STUD_HEIGHT, 16);
      stud.translate(x + 0.5 - width / 2, height + STUD_HEIGHT / 2, z + 0.5 - depth / 2);
      parts.push(stud);
    }
  const merged = mergeGeometries(parts.map((part) => part.toNonIndexed()));
  for (const part of parts) part.dispose();
  return merged;
}

/** How a newly placed piece drops in: from a few plates up, in this long. */
const DROP = { seconds: 0.16, plates: 4 };

/**
 * The visitor's bricks and the ghost of the one they hold. Pointing walks a ray over the desk's
 * stud heights (the engine's grid, not the meshes), so it lands on whole studs; a click asks the
 * engine to place the piece.
 */
export function SandboxLayer({
  controls,
  models,
  cache,
  active,
}: {
  controls: SandboxControls;
  models: Record<string, ThreeGroup>;
  cache: LookCache;
  active: boolean;
}) {
  const { sandbox } = controls;
  const [batch] = useMemo(() => [new LDrawBatch(undefined, { cullEach: false, cache })], [cache]);
  const shadows = useThree((state) => state.gl.shadowMap);
  const camera = useThree((state) => state.camera);
  const canvas = useThree((state) => state.gl.domElement);

  // The visitor's pieces, redrawn when they change; the newest drops in.
  const drawn = useRef(-1);
  const dropping = useRef<{ id: string; at: number } | null>(null);
  const draw = (now: number) => {
    const drop = dropping.current;
    if (drop && Number.isNaN(drop.at)) drop.at = now;
    const t = drop ? Math.min(1, (now - drop.at) / DROP.seconds) : 1;
    const lift = DROP.plates * (1 - t) ** 2;
    batch.update(
      sandbox.placed
        .filter((brick) => models[brick.partId])
        .map((brick) => ({
          brick:
            drop && brick.id === drop.id && lift > 0.01 ? { ...brick, y: brick.y + lift } : brick,
          model: models[brick.partId],
        })),
      BOARD,
    );
    batch.object.traverse((child) => {
      child.castShadow = true;
      child.receiveShadow = true;
    });
    if (drop && t >= 1) {
      dropping.current = null;
      sound.play('place');
    }
    shadows.needsUpdate = true;
  };
  // Emptied when let go of, so drawn again if taken back (strict mode does both on mount).
  useEffect(
    () => () => {
      batch.dispose();
      drawn.current = -1;
    },
    [batch],
  );

  // The ghost: one mesh, its geometry swapped as the piece or its turn changes.
  const ghost = useMemo(() => {
    const material = new MeshStandardMaterial({
      color: GHOST_OK,
      transparent: true,
      opacity: 0.5,
      depthWrite: false,
      emissive: GHOST_OK,
      emissiveIntensity: 0.35,
      roughness: 0.4,
    });
    const mesh = new Mesh(new BufferGeometry(), material);
    mesh.renderOrder = 10;
    const group = new Group();
    group.add(mesh);
    return { mesh, material, group, key: '' };
  }, []);
  useEffect(
    () => () => {
      ghost.mesh.geometry.dispose();
      ghost.material.dispose();
    },
    [ghost],
  );

  // Pointer state: where the ray last landed, and whether shift is held.
  const pointer = useRef({ x: 0, y: 0, inside: false, shift: false, moved: true });
  /** Where the pointer was when the ghost was last aimed: a tap somewhere new aims before it places. */
  const aimedAt = useRef({ x: Number.NaN, y: Number.NaN });
  useEffect(() => {
    if (!active) return;
    const move = (event: PointerEvent) => {
      const rect = canvas.getBoundingClientRect();
      pointer.current = {
        x: ((event.clientX - rect.left) / rect.width) * 2 - 1,
        y: -((event.clientY - rect.top) / rect.height) * 2 + 1,
        inside: true,
        shift: event.shiftKey,
        moved: true,
      };
    };
    const leave = () => {
      pointer.current = { ...pointer.current, inside: false, moved: true };
    };
    const key = (event: KeyboardEvent) => {
      if (event.key !== 'Shift') return;
      pointer.current = { ...pointer.current, shift: event.type === 'keydown', moved: true };
    };
    const click = (event: MouseEvent) => {
      const target = controls.state.target;
      if (!target || event.button !== 0) return;
      const { x, y } = pointer.current;
      if (Math.hypot(x - aimedAt.current.x, y - aimedAt.current.y) > 0.01) return;
      const now = performance.now();
      if (target.removing) {
        const verdict = sandbox.remove(target.brick.id);
        sound.play(verdict.ok ? 'click' : 'reject', { detune: -4 });
        controls.set({
          last: { verdict, action: 'remove', at: now },
          count: sandbox.placed.length,
        });
      } else {
        const verdict = sandbox.place(target.brick);
        if (verdict.ok) dropping.current = { id: target.brick.id, at: Number.NaN };
        else sound.play('reject');
        controls.set({ last: { verdict, action: 'place', at: now }, count: sandbox.placed.length });
      }
      pointer.current.moved = true;
    };
    canvas.addEventListener('pointermove', move);
    canvas.addEventListener('pointerdown', move);
    canvas.addEventListener('pointerleave', leave);
    canvas.addEventListener('click', click);
    window.addEventListener('keydown', key);
    window.addEventListener('keyup', key);
    return () => {
      canvas.removeEventListener('pointermove', move);
      canvas.removeEventListener('pointerdown', move);
      canvas.removeEventListener('pointerleave', leave);
      canvas.removeEventListener('click', click);
      window.removeEventListener('keydown', key);
      window.removeEventListener('keyup', key);
    };
  }, [active, canvas, controls, sandbox]);

  // Re-aim when what is held changes, too.
  useEffect(
    () =>
      controls.subscribe(() => {
        pointer.current.moved = true;
      }),
    [controls],
  );

  const raycaster = useMemo(() => new Raycaster(), []);
  const point = useMemo(() => new Vector3(), []);
  const aimed = useRef('');
  useFrame(({ clock }) => {
    if (sandbox.version !== drawn.current || dropping.current) {
      drawn.current = sandbox.version;
      draw(clock.elapsedTime);
    }
    if (!active) {
      ghost.group.visible = false;
      if (controls.state.target) controls.set({ target: null });
      return;
    }
    // The camera eases in, so the ray is cast every frame; the verdict only when the cell changes.
    const { piece, color, rotation } = controls.state;
    const held = SANDBOX_PIECES[piece];
    aimedAt.current = { x: pointer.current.x, y: pointer.current.y };
    const hit = pointer.current.inside
      ? aim(raycaster, camera, pointer.current, sandbox, point)
      : { cell: SANDBOX_HOME, top: null };
    if (!hit) {
      ghost.group.visible = false;
      if (controls.state.target) controls.set({ target: null });
      aimed.current = '';
      return;
    }
    const removable =
      pointer.current.shift && hit.top ? sandbox.visitorAt(hit.top.x, hit.top.z) : undefined;
    const key = `${hit.cell.x},${hit.cell.z},${piece},${color},${rotation},${removable?.id}:${sandbox.version}`;
    if (key !== aimed.current) {
      aimed.current = key;
      const brick =
        removable ??
        sandbox.ghost(held.partId, SANDBOX_COLORS[color].code, hit.cell.x, hit.cell.z, rotation);
      const verdict = removable ? { ok: true } : sandbox.check(brick);
      controls.set({ target: { brick, verdict, removing: !!removable } });
      const size = footprint(brick);
      const geometryKey = `${size.width}x${size.depth}x${size.height}`;
      if (geometryKey !== ghost.key) {
        ghost.mesh.geometry.dispose();
        ghost.mesh.geometry = ghostGeometry(size.width, size.depth, size.height * PLATE_HEIGHT);
        ghost.key = geometryKey;
      }
      const box = sceneBox({
        x: [brick.x, brick.x + size.width],
        y: [brick.y, brick.y + size.height],
        z: [brick.z, brick.z + size.depth],
      });
      ghost.group.position.set((box.min.x + box.max.x) / 2, box.min.y, (box.min.z + box.max.z) / 2);
      const tint = removable ? GHOST_REMOVE : verdict.ok ? SANDBOX_COLORS[color].hex : GHOST_NO;
      ghost.material.color.set(tint);
      ghost.material.emissive.set(removable ? GHOST_REMOVE : verdict.ok ? GHOST_OK : GHOST_NO);
      ghost.material.opacity = removable ? 0.3 : verdict.ok ? 0.55 : 0.45;
    }
    ghost.group.visible = true;
    // A slow pulse says it is held, not placed.
    ghost.material.emissiveIntensity = 0.25 + 0.15 * Math.sin(clock.elapsedTime * 6);
  });

  return (
    <>
      <primitive object={batch.object} dispose={null} />
      <primitive object={ghost.group} dispose={null} />
    </>
  );
}

/** How far a ray walks over the desk, and in what steps, in scene units. */
const REACH = 160;
const STEP = 0.04;

/**
 * Walks the pointer's ray over the grid's column heights. Landing on a column's top aims at that
 * cell; running into its side aims at the cell the ray came from, in front of it. `top` is the
 * column it landed on, for taking a piece off.
 */
function aim(
  raycaster: Raycaster,
  camera: Camera,
  at: { x: number; y: number },
  sandbox: Sandbox,
  point: Vector3,
) {
  raycaster.setFromCamera(new Vector2(at.x, at.y), camera);
  const { origin, direction } = raycaster.ray;
  let previous: { x: number; z: number } | null = null;
  for (let t = 0; t < REACH; t += STEP) {
    point.copy(direction).multiplyScalar(t).add(origin);
    const gx = point.x + BOARD / 2;
    const gz = BOARD / 2 - point.z;
    const gy = point.y / PLATE_HEIGHT;
    const x = Math.floor(gx);
    const z = Math.floor(gz);
    if (gy < 0) return previous ? { cell: previous, top: null } : null;
    if (x < 0 || z < 0 || x >= BOARD || z >= BOARD) {
      previous = null;
      continue;
    }
    const top = sandbox.topAt(x, z);
    if (gy <= top) {
      const fromAbove = !previous || (previous.x === x && previous.z === z);
      if (fromAbove) return { cell: { x, z }, top: { x, z } };
      return { cell: { x: previous!.x, z: previous!.z }, top: null };
    }
    previous = { x, z };
  }
  return null;
}
