import { memo, useEffect, useState } from 'react';
import { useFrame, useThree } from '@react-three/fiber';
import { Frustum, Group, Matrix4 } from 'three';
import type { Camera, Object3D, Vector3 } from 'three';
import type { Brick } from '@brick-workshop/engine';
import { FallbackBatch } from '@brick-workshop/render/fallback-batch';
import { LDrawBatch, LookCache, canBatchLDrawModel } from '@brick-workshop/render/ldraw-batches';
import type { BatchEntry, StudLevel } from '@brick-workshop/render/ldraw-batches';
import { burySteps } from './buried.ts';
import { CHUNK } from './chunks.ts';
import type { ShownChunks } from './FarView.tsx';
import { ENOUGH } from './frame-work.ts';
import type { FrameWork } from './frame-work.ts';
import { requestShadows } from './shadows.ts';
import { sendNow } from './warm-up.ts';
import type { WorldStore } from './world-store.ts';

/** What each chunk draws: its batches, for the crosshair to hit and the outlines to dim. */
export interface ChunkDrawing {
  native: LDrawBatch | null;
  objects: Object3D[];
}

/** Parts baked once for every chunk: the same few dozen parts and colors fill them all. */
const CHUNK_LOOKS = new LookCache({
  // Room for all that the busiest land was seen to need at the normal distance, some 120 MB. What a
  // longer distance needs besides goes in small buffers of its own.
  faces: { vertices: 1_572_864, indices: 4_194_304 },
  glass: { vertices: 16_384, indices: 32_768 },
  edges: { vertices: 655_360, indices: 1_310_720 },
  conditional: { vertices: 327_680, indices: 0 },
});

/**
 * Levels of detail by studs from the camera. A full chunk is about 85,000 triangles and 160,000
 * edge segments; without studs it is a fifth of the triangles and half the edges, and edges
 * and studs are a pixel or two across well before the world's reach.
 */
const STUDS = { low: 20, tiny: 44, none: 90, margin: 5 } as const;
const STUD_LEVELS: readonly StudLevel[] = ['full', 'low', 'tiny', 'none'];
const STUD_LINES = [STUDS.low, STUDS.tiny, STUDS.none];
/** The stud level for a distance, holding on to `was` for a margin so a chunk on the line doesn't flip. */
function studLevel(distance: number, was: StudLevel): StudLevel {
  const held = STUD_LEVELS.indexOf(was);
  let level = 0;
  STUD_LINES.forEach((line, index) => {
    // A line is crossed outwards at the line and back inwards a margin before it.
    if (distance > line - (held > index ? STUDS.margin : 0)) level = index + 1;
  });
  return STUD_LEVELS[level];
}

/** Studs a second from which the camera is in a hurry, as from a car: twice as fast as on foot. */
const HURRY = 15;
const pace = { time: -1, x: 0, z: 0, speed: 0 };
/** Whether the camera is on the move at speed, worked out once a frame however many chunks ask. */
function hurried(camera: Camera, time: number) {
  if (time !== pace.time) {
    const passed = time - pace.time;
    const { x, z } = camera.position;
    const speed = Math.hypot(x - pace.x, z - pace.z) / Math.max(passed, 1e-3);
    // A jump to somewhere else is not speed.
    if (passed < 0.5 && speed < 200) pace.speed += (speed - pace.speed) * Math.min(1, passed * 2.5);
    Object.assign(pace, { time, x, z });
  }
  return pace.speed > HURRY;
}
/**
 * The stud level for a camera in a hurry. Every step means building the chunk again and sending it to
 * the graphics card, and past a car window nobody sees the difference: so a chunk is built with its
 * plainest studs, and stays as it is until the camera slows down.
 */
const hurriedLevel = (was: StudLevel, distance: number): StudLevel =>
  was === 'none' && distance < STUDS.none - STUDS.margin ? 'tiny' : was;

/** Conditional edges go first, then every edge. */
const EDGES = { all: 14, plain: 28 } as const;

/** Studs from the camera within which a chunk can cast into the shadows (they cover about 48). */
const SHADOW_REACH = 56;

/** The camera's view as a frustum, worked out once a frame however many chunks ask. */
const sharedFrustum = { time: -1, frustum: new Frustum(), matrix: new Matrix4() };
function viewFrustum(camera: Camera, time: number) {
  if (sharedFrustum.time !== time) {
    sharedFrustum.time = time;
    sharedFrustum.matrix.multiplyMatrices(camera.projectionMatrix, camera.matrixWorldInverse);
    sharedFrustum.frustum.setFromProjectionMatrix(sharedFrustum.matrix);
  }
  return sharedFrustum.frustum;
}

/** The height the ground mostly stays under, in scene units: above it, height adds distance. */
export const GROUND_TOP = 12;
/** The canvas camera's height before anything moves it (see `camera` on the Canvas). */
const DEFAULT_CAMERA_HEIGHT = 30;

/**
 * How far the camera is from the nearest point of a chunk, in studs: along the ground, plus how
 * high it flies above the land, so everything shrinks to a few pixels from up in the air.
 */
function chunkDistance(chunk: string, buildArea: number, camera: Vector3) {
  const [cx, cz] = chunk.split(',').map(Number);
  const half = buildArea / 2;
  const x0 = cx * CHUNK - half;
  const z1 = half - cz * CHUNK;
  const dx = Math.max(x0 - camera.x, 0, camera.x - (x0 + CHUNK));
  const dz = Math.max(z1 - CHUNK - camera.z, 0, camera.z - z1);
  return Math.hypot(dx, dz, Math.max(camera.y - GROUND_TOP, 0));
}

type Models = Record<string, Group>;

/** What the drawings of all chunks work with. */
interface Surroundings {
  camera: Camera;
  buildArea: number;
  /** Where the walk starts, in scene units, for chunks that arrive before the camera is placed. */
  focus: Vector3;
  shown: ShownChunks;
  work: FrameWork;
  invalidate: () => void;
}

/**
 * Bytes of new parts for the GPU in a millisecond, about: making them is quick next to sending them.
 * By the millisecond, as a chunk has to be there in time whatever the display: hills at a car's pace
 * take some nine million a second.
 */
const PACE = 14_000;

/** The most pieces an edit changes at once, in the frame it is made; more take their turn. */
const AT_ONCE = 200;

/**
 * One chunk's pieces: those with an LDraw model in a batch of their own, the rest from simple
 * shapes. A change to the chunk redraws only this chunk.
 */
class ChunkDraw implements ChunkDrawing {
  readonly object = new Group();
  readonly native = new LDrawBatch(undefined, {
    fadeEdges: true,
    solidGround: true,
    plainGlass: true,
    cullEach: false,
    cache: CHUNK_LOOKS,
  });
  readonly objects: Object3D[];
  private readonly simple = new FallbackBatch();
  private readonly chunk: string;
  private readonly around: Surroundings;
  private pieces: readonly Brick[] = [];
  private models: Models = {};
  private lost: ReadonlySet<string> = new Set();
  /** Whether it was ever built, or had to wait for its parts. */
  private asked = false;
  /** The loaded parts among the chunk's own: a part's model never changes once it is there. */
  private loaded = '';
  private level: StudLevel;
  /** Counts the builds asked for: a newer one calls the last one off. */
  private builds = 0;
  /** Whether one is waiting for its turn or under way. */
  private building = false;

  constructor(chunk: string, around: Surroundings) {
    this.chunk = chunk;
    this.around = around;
    this.objects = [this.native.object, this.simple.object];
    this.object.add(...this.objects);
    // A chunk never moves: its pieces have their places in it.
    for (const object of [this.object, ...this.objects]) object.matrixAutoUpdate = false;
    // A new chunk stays hidden while it is built a slice a frame, its far look standing in, and
    // shows whole in the frame the far look goes: no hole, and no chunk filling in piece by piece.
    this.object.visible = false;
    // The first chunks arrive before the walker has moved the camera off r3f's default, so they
    // judge from where the walk starts: judging from the default would build every chunk wrongly
    // and rebuild it a moment later.
    const { camera, focus } = around;
    const here = camera.position.y === DEFAULT_CAMERA_HEIGHT ? focus : camera.position;
    this.level =
      pace.speed > HURRY ? 'tiny' : studLevel(chunkDistance(chunk, around.buildArea, here), 'full');
  }

  /**
   * Draws these pieces, with the models there are by now. A chunk that is not on show yet waits for
   * those still on their way, its far look standing in: building it from simple shapes first and then
   * again took dozens of buffers and shaders that nothing else needs. `lost` are the parts that will
   * not come.
   */
  set(pieces: readonly Brick[], models: Models, lost: ReadonlySet<string>) {
    const edited = this.pieces !== pieces;
    if (!edited && this.models === models && this.lost === lost) return;
    this.pieces = pieces;
    this.models = models;
    this.lost = lost;
    // The library hands over a new set of models whenever any part loads; the chunk is redrawn
    // only when one of the parts its own pieces use has come in, not on every load elsewhere.
    const used = new Set<string>();
    for (const brick of pieces) if (models[brick.partId]) used.add(brick.partId);
    if (!this.object.visible)
      for (const { partId } of pieces) if (!(partId in models) && !lost.has(partId)) return;
    const loaded = [...used].sort().join(',');
    const same = loaded === this.loaded && this.asked;
    this.loaded = loaded;
    this.asked = true;
    if (!edited && same) return;
    if (this.building || !this.object.visible || !same || !this.editAtOnce()) this.build();
  }

  /**
   * An edit touches a piece or two and shows in the same frame. Only an edit is worth doing in one
   * go: another stud level, or part models that have just loaded, are parts in a look no chunk has
   * yet, and making those took a tenth of a second at once, however few the pieces.
   */
  private editAtOnce() {
    const { buildArea } = this.around;
    const split = this.split();
    let step = split.next();
    while (!step.done) step = split.next();
    const { batched, fallback } = step.value;
    if (this.native.likelyChanges(batched, buildArea) >= AT_ONCE) return false;
    this.native.update(batched, buildArea);
    this.simple.update(fallback, buildArea);
    this.redraw();
    return true;
  }

  /** Has the chunk built when its turn comes, a slice a frame. */
  private build() {
    this.building = true;
    this.around.work.add(this.buildSteps(++this.builds));
  }

  private *buildSteps(build: number): Generator<typeof ENOUGH | void, void> {
    const { buildArea, shown, work } = this.around;
    // Called off before its turn came.
    if (build !== this.builds) return;
    const { batched, fallback } = yield* this.split();
    if (build !== this.builds) return;
    this.native.setStudLevel(this.level);
    const steps = this.native.updateSteps(batched, buildArea);
    while (!steps.next().done) {
      yield CHUNK_LOOKS.unsent > PACE * work.frameTime ? ENOUGH : undefined;
      if (build !== this.builds) return;
    }
    this.building = false;
    this.simple.update(fallback, buildArea);
    if (!this.object.visible)
      for (const mesh of [...this.native.meshes, ...this.native.lines]) sendNow(mesh);
    this.object.visible = true;
    shown.add(this.chunk);
    this.redraw();
  }

  /**
   * The pieces by how they are drawn. Those buried in the ground are never seen, so they are left
   * out of the drawing (and the shadows) but still cover the studs of the pieces round them. They
   * stay in the world for walking and breaking, and an edit that uncovers one draws it.
   */
  private *split(): Generator<void, { batched: BatchEntry[]; fallback: Brick[] }> {
    const { pieces, models } = this;
    const buried = yield* burySteps(pieces);
    const batched: BatchEntry[] = [];
    const fallback: Brick[] = [];
    for (const brick of pieces) {
      const model = models[brick.partId];
      const hidden = buried.has(brick);
      if (model && batchable(model)) batched.push({ brick, model, hidden });
      else if (!hidden) fallback.push(brick);
    }
    return { batched, fallback };
  }

  private redraw() {
    const { buildArea, camera, invalidate } = this.around;
    // A chunk past the reach of the shadows changes nothing in them: asking for them would
    // draw every caster again, a frame of twice the work, for each chunk that arrives.
    if (chunkDistance(this.chunk, buildArea, camera.position) < SHADOW_REACH) requestShadows();
    invalidate();
  }

  /**
   * Distance levels of detail: a chunk away from the camera loses its studs (rebuilt, so only
   * when it crosses the line) and then its edges (a visibility switch every frame).
   */
  frame(frustum: Frustum, hurry: boolean) {
    const { native, around } = this;
    native.cullPartially(frustum);
    const distance = chunkDistance(this.chunk, around.buildArea, around.camera.position);
    native.setEdges(distance < EDGES.all ? 'all' : distance < EDGES.plain ? 'plain' : 'none');
    const level = hurry ? hurriedLevel(this.level, distance) : studLevel(distance, this.level);
    if (level === this.level) return;
    this.level = level;
    if (this.asked) this.build();
  }

  dispose() {
    this.builds++;
    this.native.dispose();
    this.simple.dispose();
  }
}

/**
 * Every loaded chunk. They come and go all the time while the walker is on the move, so they are put
 * in and taken out by hand, like the far ones: React going through the whole scene for each cost
 * more than a frame has to spare.
 */
export const ChunkLayer = memo(function ChunkLayer({
  store,
  models,
  lost,
  buildArea,
  drawings,
  shown,
  focus,
  work,
}: {
  store: WorldStore<readonly Brick[]>;
  models: Models;
  /** Parts there is no model of, which are drawn as simple shapes. */
  lost: ReadonlySet<string>;
  buildArea: number;
  /** Filled with what each chunk draws. */
  drawings: Map<string, ChunkDrawing>;
  /** Filled with the chunks that are drawn in full. */
  shown: ShownChunks;
  focus: Vector3;
  work: FrameWork;
}) {
  const camera = useThree((state) => state.camera);
  const invalidate = useThree((state) => state.invalidate);
  const [group] = useState(() => new Group());
  const [draws] = useState(() => new Map<string, ChunkDraw>());
  const [latest] = useState(() => ({ models, lost }));
  useEffect(() => {
    const around = { camera, buildArea, focus, shown, work, invalidate };
    const drop = (key: string, draw: ChunkDraw) => {
      draws.delete(key);
      drawings.delete(key);
      shown.delete(key);
      group.remove(draw.object);
      draw.dispose();
    };
    const update = () => {
      const chunks = store.all;
      for (const [key, draw] of draws) if (!chunks.has(key)) drop(key, draw);
      for (const [key, pieces] of chunks) {
        let draw = draws.get(key);
        if (!draw) {
          draw = new ChunkDraw(key, around);
          draws.set(key, draw);
          drawings.set(key, draw);
          group.add(draw.object);
        }
        draw.set(pieces, latest.models, latest.lost);
      }
      invalidate();
    };
    update();
    const stop = store.subscribe(update);
    return () => {
      stop();
      for (const [key, draw] of draws) drop(key, draw);
    };
  }, [store, camera, buildArea, focus, shown, work, invalidate, draws, drawings, group, latest]);
  useEffect(() => {
    Object.assign(latest, { models, lost });
    for (const [key, draw] of draws) {
      const pieces = store.all.get(key);
      if (pieces) draw.set(pieces, models, lost);
    }
  }, [models, lost, latest, draws, store]);
  useFrame((state) => {
    const { elapsedTime } = state.clock;
    const frustum = viewFrustum(state.camera, elapsedTime);
    const hurry = hurried(state.camera, elapsedTime);
    for (const draw of draws.values()) draw.frame(frustum, hurry);
    CHUNK_LOOKS.send(state.gl);
  });
  return <primitive object={group} matrixAutoUpdate={false} dispose={null} />;
});

/** Whether a part's model can go in a batch, remembered per model. */
const batchableModels = new WeakMap<Group, boolean>();
function batchable(model: Group) {
  let ok = batchableModels.get(model);
  if (ok === undefined) batchableModels.set(model, (ok = canBatchLDrawModel(model)));
  return ok;
}
