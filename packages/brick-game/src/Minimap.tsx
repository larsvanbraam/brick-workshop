import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { useFrame } from '@react-three/fiber';
import { Vector3 } from 'three';
import type { WalkProbe } from '@brick-workshop/walk/walk-view';
import { game } from './game.ts';
import type { GameMap } from './game.ts';
import { readPads } from './gamepad.ts';
import { Labels, clampView, fitView, openView, panView, wholeScale, zoomView } from './map-view.ts';
import type { MapViewState, Size } from './map-view.ts';
import { Key, useUsingPad } from './input-hint.tsx';
import { ARRIVED, Way, lengthOf } from './map-route.ts';
import { loadHidden, saveHidden } from './save.ts';
import type { Spot } from './frame.ts';

/**
 * The map of the game's world: a small one in the corner that follows the walker, north up, with
 * the landmarks near it; and the whole world with every landmark named, opened with `N`.
 *
 * The scene runs z the other way to the world, so seen from above it is the world's mirror image.
 * The map shows it as the walker sees it: world z runs down the map and world x runs to the left,
 * and a turn to the right is clockwise on the map as well (see `mapView` and `arrowAngle`).
 */

/** A pin of the game's own: a job's helper, or where to go next for it (kept on the map's edge). */
export interface MapPin {
  x: number;
  z: number;
  icon: string;
  name?: string;
  target?: boolean;
  /** Not to be reached by road: no line is drawn to it. */
  direct?: boolean;
  /** Which of the map's filters shows it (see `MapFilter`). */
  kind?: string;
}

/** Where the walker is, in world studs, and which way it looks: 0 faces world +z, down the map. */
export interface MapPosition {
  x: number;
  z: number;
  /** The camera's heading, as the walk view keeps it: 0 looks toward world +z, positive turns left. */
  yaw: number;
  /**
   * Where the camera looks in the world, as an angle from +x toward +z, taken from its real
   * direction: the yaw alone is unreliable past a quarter turn. Of the world, not the map, which
   * is the other way round in x.
   */
  heading: number;
  /** Studs across the corner map, where that is not as many as usual. */
  span?: number;
}

/** The walker's position for the map, a few times a second. */
export class MapStore {
  position: MapPosition | null = null;
  private readonly listeners = new Set<() => void>();
  private last = 0;

  subscribe(listener: () => void) {
    this.listeners.add(listener);
    return () => {
      this.listeners.delete(listener);
    };
  }

  publish(position: MapPosition) {
    const now = performance.now();
    if (now - this.last < 80) return;
    this.last = now;
    this.position = position;
    for (const listener of this.listeners) listener();
  }
}

const asIs: NonNullable<GameMap['locate']> = (x, z) => ({ x, z });
/** Reads the walker and the camera's heading each frame, inside the canvas. */
export function MapProbe({
  probe,
  store,
  buildArea,
}: {
  probe: { current: WalkProbe | null };
  store: MapStore;
  buildArea: number;
}) {
  const [direction] = useState(() => new Vector3());
  useFrame((state) => {
    const walker = probe.current?.walker;
    if (!walker) return;
    // The scene's z runs the other way to the world's.
    state.camera.getWorldDirection(direction);
    const { turn = 0, ...at } = (game().map?.locate ?? asIs)(
      walker.x + buildArea / 2,
      buildArea / 2 - walker.z,
    );
    store.publish({
      heading: Math.atan2(-direction.z, direction.x),
      ...at,
      yaw: state.camera.rotation.y + turn,
    });
  });
  return null;
}

/** The map's picture, drawn once and shared by both maps. */
let picture: HTMLCanvasElement | null = null;
/** What lies past the picture's edge: more of what is in its corner, which is sea. */
let beyond = '#3a78bd';
function mapPicture(seed: number) {
  if (picture) return picture;
  const { width, height, draw } = mapGeometry();
  picture = document.createElement('canvas');
  picture.width = width;
  picture.height = height;
  const context = picture.getContext('2d')!;
  const pixels = draw(seed) as Uint8ClampedArray<ArrayBuffer>;
  beyond = `rgb(${pixels[0]} ${pixels[1]} ${pixels[2]})`;
  context.putImageData(new ImageData(pixels, width, height), 0, 0);
  return picture;
}

/** The game's map: the box it covers, its picture's size in pixels and the way to draw it. */
function mapGeometry() {
  const { bounds, step, draw, landmarks } = game().map!;
  return {
    bounds,
    step,
    draw,
    landmarks,
    width: (bounds.x1 - bounds.x0) / step,
    height: (bounds.z1 - bounds.z0) / step,
  };
}

/** Which way the walker's arrow points on the map, clockwise from its right, for a yaw. */
export function arrowAngle(yaw: number) {
  // Facing world (−sin yaw, cos yaw), with world x running to the left.
  return Math.atan2(Math.cos(yaw), Math.sin(yaw));
}

/** World studs to canvas pixels, with `left` and `top` the world's x and z in the map's corner. */
export function mapView(left: number, top: number, scale: number) {
  return {
    toX: (x: number) => (left - x) * scale,
    toY: (z: number) => (z - top) * scale,
  };
}

/** The walker's arrow, pointing the way it looks. */
function drawArrow(
  context: CanvasRenderingContext2D,
  x: number,
  y: number,
  yaw: number,
  size: number,
) {
  context.save();
  context.translate(x, y);
  context.rotate(arrowAngle(yaw));
  context.beginPath();
  context.moveTo(size, 0);
  context.lineTo(-size * 0.7, size * 0.65);
  context.lineTo(-size * 0.35, 0);
  context.lineTo(-size * 0.7, -size * 0.65);
  context.closePath();
  context.fillStyle = '#ffd23f';
  context.strokeStyle = '#3a2a00';
  context.lineWidth = Math.max(1.5, size * 0.18);
  context.lineJoin = 'round';
  context.fill();
  context.stroke();
  context.restore();
}

/** The way along the roads to where the player is going. */
function drawWay(
  context: CanvasRenderingContext2D,
  line: readonly Spot[],
  to: { toX: (x: number) => number; toY: (z: number) => number },
  width: number,
) {
  context.save();
  context.lineJoin = context.lineCap = 'round';
  for (const [color, wide] of [
    ['rgb(30 10 60 / 0.75)', width + 3],
    [game().map?.way ?? '#c14dff', width],
  ] as const) {
    context.beginPath();
    line.forEach(({ x, z }, i) => context[i ? 'lineTo' : 'moveTo'](to.toX(x), to.toY(z)));
    context.strokeStyle = color;
    context.lineWidth = wide;
    context.stroke();
  }
  context.restore();
}

const labelFont = (size: number) => `600 ${Math.round(size * 0.62)}px system-ui, sans-serif`;

function drawPin(
  context: CanvasRenderingContext2D,
  x: number,
  y: number,
  icon: string,
  size: number,
  label?: string,
  ring?: string,
) {
  if (ring) {
    context.beginPath();
    context.arc(x, y, size * 1.05, 0, Math.PI * 2);
    context.fillStyle = ring;
    context.fill();
  }
  context.beginPath();
  context.arc(x, y, size * 0.75, 0, Math.PI * 2);
  context.fillStyle = 'rgb(255 255 255 / 0.92)';
  context.strokeStyle = 'rgb(0 0 0 / 0.35)';
  context.lineWidth = 1.5;
  context.fill();
  context.stroke();
  context.font = `${size}px system-ui, "Apple Color Emoji", "Segoe UI Emoji", sans-serif`;
  context.textAlign = 'center';
  context.textBaseline = 'middle';
  context.fillText(icon, x, y + size * 0.05);
  if (!label) return;
  context.font = labelFont(size);
  context.lineWidth = 3.5;
  context.strokeStyle = 'rgb(20 20 20 / 0.75)';
  context.fillStyle = '#ffffff';
  context.strokeText(label, x, y + size * 1.35);
  context.fillText(label, x, y + size * 1.35);
}

/** The compass hides once the goal is this close, in studs, and with no job on it only points at a helper this near. */
const COMPASS_STOP = 14;
const COMPASS_RANGE = 90;

/**
 * A gold arrow that circles the corner map and points the way the job in hand sends the walker,
 * as seen from where the walker looks (up is straight ahead), whatever way the map is turned.
 * With no job on it points at the nearest helper with a job, within range. It hides once the
 * goal is close.
 */
function Compass({ store, pins }: { store: MapStore; pins?: readonly MapPin[] }) {
  const ring = useRef<HTMLDivElement>(null);
  useEffect(() => {
    const update = () => {
      const element = ring.current;
      const position = store.position;
      if (!element || !position) return;
      // With a job on, the arrow leads to where it sends the walker; otherwise to the nearest
      // helper with a job to give, if one is within range.
      const all = pins ?? [];
      const goals = all.some((each) => each.target)
        ? all.filter((each) => each.target)
        : all.filter(
            (each) => Math.hypot(each.x - position.x, each.z - position.z) <= COMPASS_RANGE,
          );
      let nearest: { dx: number; dz: number; studs: number } | null = null;
      for (const each of goals) {
        const studs = Math.hypot(each.x - position.x, each.z - position.z);
        if (!nearest || studs < nearest.studs)
          nearest = { dx: each.x - position.x, dz: each.z - position.z, studs };
      }
      if (!nearest || nearest.studs < COMPASS_STOP) {
        element.style.opacity = '0';
        return;
      }
      // Up is the way the walker looks. The scene is the world mirrored in z, so a turn to the
      // right on screen is a turn counterclockwise on the map: the arrow turns by the angle from
      // the goal back to the heading, and a goal to the right points right.
      const bearing = Math.atan2(nearest.dz, nearest.dx);
      element.style.opacity = '1';
      element.style.transform = `rotate(${((position.heading - bearing) * 180) / Math.PI}deg)`;
    };
    update();
    return store.subscribe(update);
  }, [store, pins]);
  return (
    <div className="minimap-compass" aria-hidden>
      <div className="minimap-compass-ring" ref={ring}>
        <svg viewBox="0 0 24 24" className="minimap-compass-arrow">
          <path
            d="M12 1.5 L22 21 L12 15.5 L2 21 Z"
            fill="#ffd23f"
            stroke="#3a2a00"
            strokeWidth="2"
            strokeLinejoin="round"
          />
        </svg>
      </div>
    </div>
  );
}

/** Studs across the corner map. */
const NEAR = 220;
/** The corner map's size in CSS pixels. */
const CORNER = 188;

/** Pixels a second the open map glides at under a held key or a stick. */
const GLIDE = 520;
const MAP_KEYS: ReadonlySet<string> = new Set([
  'ArrowRight',
  'ArrowLeft',
  'ArrowUp',
  'ArrowDown',
  'KeyW',
  'KeyA',
  'KeyS',
  'KeyD',
  'Equal',
  'Minus',
  'NumpadAdd',
  'NumpadSubtract',
]);

export function Minimap({
  seed,
  store,
  open,
  onClose,
  pins,
}: {
  seed: number;
  store: MapStore;
  open: boolean;
  onClose: () => void;
  /** The game's own pins, over the landmarks. */
  pins?: readonly MapPin[];
}) {
  const corner = useRef<HTMLCanvasElement>(null);
  const full = useRef<HTMLCanvasElement>(null);
  const distance = useRef<HTMLSpanElement>(null);
  /** What the open map shows, and drawing it again after a change. */
  const view = useRef<MapViewState | null>(null);
  const redraw = useRef(() => {});
  /** Studs across the corner map now, on their way to as many as there should be. */
  const span = useRef(NEAR);
  const [way] = useState(() => new Way((from, to) => game().map?.route?.(from, to) ?? null));
  /** Where the player has put a marker of their own, which comes before anything else. */
  const [marker, setMarker] = useState<Spot | null>(null);
  const [hidden, setHidden] = useState<ReadonlySet<string>>(() => {
    const saved = loadHidden();
    const { filters = [] } = game().map!;
    return new Set(
      Array.isArray(saved)
        ? saved.filter((id) => filters.some((each) => each.id === id))
        : filters.filter(({ off }) => off).map(({ id }) => id),
    );
  });
  const filter = (id: string) => {
    const next = new Set(hidden);
    if (!next.delete(id)) next.add(id);
    setHidden(next);
    saveHidden([...next]);
  };
  const pad = useUsingPad();
  const goals = useMemo<readonly MapPin[]>(
    () => [
      ...(marker ? [{ ...marker, icon: '📌', name: 'Your marker', target: true }] : []),
      ...(pins ?? []),
    ],
    [marker, pins],
  );
  // Got there: the marker has done its work.
  useEffect(() => {
    if (!marker) return;
    return store.subscribe(() => {
      const at = store.position;
      if (at && Math.hypot(at.x - marker.x, at.z - marker.z) < ARRIVED) setMarker(null);
    });
  }, [marker, store]);
  // The picture takes a moment to draw, so it waits for the first quiet moment.
  const [ready, setReady] = useState(false);
  useEffect(() => {
    const timer = setTimeout(() => {
      mapPicture(seed);
      setReady(true);
    }, 50);
    return () => clearTimeout(timer);
  }, [seed]);

  useEffect(() => {
    if (!ready) return;
    const draw = () => {
      const position = store.position;
      const canvas = open ? full.current : corner.current;
      if (!canvas || !position) return;
      const ratio = window.devicePixelRatio || 1;
      const width = canvas.clientWidth;
      const height = canvas.clientHeight;
      if (canvas.width !== Math.round(width * ratio)) canvas.width = Math.round(width * ratio);
      if (canvas.height !== Math.round(height * ratio)) canvas.height = Math.round(height * ratio);
      const context = canvas.getContext('2d')!;
      context.setTransform(ratio, 0, 0, ratio, 0, 0);
      context.clearRect(0, 0, width, height);
      context.imageSmoothingEnabled = false;
      const image = mapPicture(seed);
      const geometry = mapGeometry();
      const { bounds, step } = geometry;
      // World studs to canvas pixels: the open map's view, or the walker's surroundings.
      const size = { width, height };
      if (open)
        view.current = clampView(view.current ?? openView(position, bounds, size), bounds, size);
      const wide = position.span ?? NEAR;
      span.current += (wide - span.current) * 0.25;
      if (Math.abs(wide - span.current) < 1) span.current = wide;
      const shown = (open && view.current) || { ...position, scale: width / span.current };
      const { scale } = shown;
      const left = shown.x + width / scale / 2;
      const top = shown.z - height / scale / 2;
      const { toX, toY } = mapView(left, top, scale);
      context.fillStyle = beyond;
      context.fillRect(0, 0, width, height);
      // The picture runs along world x, so it goes on the other way round.
      context.save();
      context.translate(toX(bounds.x0), toY(bounds.z0));
      context.scale(-1, 1);
      context.drawImage(image, 0, 0, geometry.width * step * scale, geometry.height * step * scale);
      context.restore();
      const target = goals.find((each) => each.target);
      const line = way.update(position, target && !target.direct ? target : null);
      if (line) drawWay(context, line, { toX, toY }, open ? 5 : 4);
      if (distance.current)
        distance.current.textContent =
          line && (!game().quiet || (target === goals[0] && marker))
            ? `${Math.round(lengthOf(line) / 10) * 10} studs`
            : '';
      const pin = open ? 24 : 15;
      const labels = new Labels();
      const near = open && scale > wholeScale(bounds, size) * 1.6;
      const all: MapPin[] = [...goals, ...geometry.landmarks].filter(
        ({ kind, target: wanted }: MapPin) => wanted || !kind || !hidden.has(kind),
      );
      // Where to go first, so that nothing hides it or takes the room of its name.
      all.sort((a, b) => Number(b.target ?? false) - Number(a.target ?? false));
      const drawn: (() => void)[] = [];
      for (const each of all) {
        let x = toX(each.x);
        let y = toY(each.z);
        if (each.target && !open) {
          // Kept inside the round corner map, so the way to go always shows.
          const middle = width / 2;
          const room = middle - pin;
          const away = Math.hypot(x - middle, y - middle);
          if (away > room) {
            x = middle + ((x - middle) / away) * room;
            y = middle + ((y - middle) / away) * room;
          }
        } else if (each.target) {
          x = Math.max(pin, Math.min(width - pin, x));
          y = Math.max(pin, Math.min(height - pin, y));
        } else if (x < -pin || y < -pin || x > width + pin || y > height + pin) continue;
        let label: string | undefined;
        // Further out than usual, the corner map has no room for all of them either.
        if (!open && span.current > NEAR * 1.5 && !labels.claim(x, y, pin * 1.4, pin * 1.4))
          continue;
        if (open) {
          // Two pins on one spot are one too many until there is room to tell them apart.
          const free = labels.claim(x, y, pin * (near ? 0.9 : 1.2), pin * (near ? 0.9 : 1.2));
          if (!free && !each.target) continue;
          context.font = labelFont(pin);
          const name = each.name;
          if (
            name &&
            labels.claim(x, y + pin * 1.35, context.measureText(name).width + 6, pin * 0.7)
          )
            label = name;
        }
        const ring = each.target ? '#3ee06a' : undefined;
        drawn.push(() => drawPin(context, x, y, each.icon, pin, label, ring));
      }
      // The first go on top.
      for (const draw of drawn.reverse()) draw();
      drawArrow(context, toX(position.x), toY(position.z), position.yaw, open ? 14 : 10);
    };
    redraw.current = draw;
    draw();
    return store.subscribe(draw);
  }, [ready, open, seed, store, goals, hidden, way, marker]);

  const move = useCallback((change: (view: MapViewState, size: Size) => MapViewState) => {
    const canvas = full.current;
    if (!canvas || !view.current) return;
    view.current = change(view.current, {
      width: canvas.clientWidth,
      height: canvas.clientHeight,
    });
    redraw.current();
  }, []);
  /** Closer or further, round a point of the map or its middle. */
  const zoom = useCallback(
    (factor: number, at?: { x: number; y: number }) =>
      move((now, size) =>
        zoomView(
          now,
          factor,
          at ?? { x: size.width / 2, y: size.height / 2 },
          mapGeometry().bounds,
          size,
        ),
      ),
    [move],
  );
  const pan = useCallback(
    (dx: number, dy: number) =>
      move((now, size) => panView(now, dx, dy, mapGeometry().bounds, size)),
    [move],
  );
  /** Back to the walker, or out to all of it. */
  const reset = useCallback(
    (whole: boolean) =>
      move((now, size) => {
        const { bounds } = mapGeometry();
        if (whole) return fitView({ ...now, scale: 0 }, bounds, size);
        return store.position ? openView(store.position, bounds, size) : now;
      }),
    [move, store],
  );

  /** Puts the marker at a point of the map, on whatever pin is there; on the marker itself, takes it off. */
  const mark = useCallback(
    (at: { x: number; y: number }) => {
      const canvas = full.current;
      const now = view.current;
      if (!canvas || !now) return;
      const spot = {
        x: now.x - (at.x - canvas.clientWidth / 2) / now.scale,
        z: now.z + (at.y - canvas.clientHeight / 2) / now.scale,
      };
      const near = ({ x, z }: Spot) => Math.hypot(x - spot.x, z - spot.z) * now.scale;
      const { landmarks } = mapGeometry();
      setMarker((was) => {
        if (was && near(was) < 20) return null;
        const all = [...(pins ?? []), ...landmarks].filter(
          ({ kind }: MapPin) => !kind || !hidden.has(kind),
        );
        const pick = all.reduce<Spot | null>(
          (best, each) => (near(each) < (best ? near(best) : 20) ? each : best),
          null,
        );
        return pick ? { x: pick.x, z: pick.z } : spot;
      });
    },
    [pins, hidden],
  );
  const markRef = useRef(mark);
  useEffect(() => {
    markRef.current = mark;
  });

  // The wheel, a drag and two fingers, on the open map. The mouse is let go of for it, and taken
  // back when it closes.
  useEffect(() => {
    if (!open) return;
    const canvas = full.current;
    if (!canvas) return;
    const locked = document.pointerLockElement;
    if (locked) document.exitPointerLock();
    const fingers = new Map<number, { x: number; y: number }>();
    /** Where a press began, as long as it may still be a click. */
    let press: { x: number; y: number } | null = null;
    const spot = (event: { clientX: number; clientY: number }) => {
      const box = canvas.getBoundingClientRect();
      return { x: event.clientX - box.left, y: event.clientY - box.top };
    };
    const wheel = (event: WheelEvent) => {
      event.preventDefault();
      // A notch of a wheel and a slide of two fingers alike.
      const by = Math.max(-120, Math.min(120, event.deltaY * (event.deltaMode ? 30 : 1)));
      zoom(Math.exp(-by * (event.ctrlKey ? 0.012 : 0.0028)), spot(event));
    };
    const down = (event: PointerEvent) => {
      canvas.setPointerCapture(event.pointerId);
      fingers.set(event.pointerId, spot(event));
      press = fingers.size === 1 && event.button === 0 ? spot(event) : null;
    };
    const drag = (event: PointerEvent) => {
      const was = fingers.get(event.pointerId);
      if (!was) return;
      const now = spot(event);
      if (press && Math.hypot(now.x - press.x, now.y - press.y) > 6) press = null;
      const other = [...fingers].find(([id]) => id !== event.pointerId)?.[1];
      fingers.set(event.pointerId, now);
      if (!other) return pan(now.x - was.x, now.y - was.y);
      const apart = (at: { x: number; y: number }) => Math.hypot(at.x - other.x, at.y - other.y);
      pan((now.x - was.x) / 2, (now.y - was.y) / 2);
      zoom(apart(now) / Math.max(1, apart(was)), {
        x: (now.x + other.x) / 2,
        y: (now.y + other.y) / 2,
      });
    };
    const up = (event: PointerEvent) => {
      fingers.delete(event.pointerId);
      if (press && event.type === 'pointerup') markRef.current(press);
      press = null;
    };
    canvas.addEventListener('wheel', wheel, { passive: false });
    canvas.addEventListener('pointerdown', down);
    canvas.addEventListener('pointermove', drag);
    canvas.addEventListener('pointerup', up);
    canvas.addEventListener('pointercancel', up);
    return () => {
      canvas.removeEventListener('wheel', wheel);
      canvas.removeEventListener('pointerdown', down);
      canvas.removeEventListener('pointermove', drag);
      canvas.removeEventListener('pointerup', up);
      canvas.removeEventListener('pointercancel', up);
      view.current = null;
      if (locked?.isConnected) Promise.resolve(locked.requestPointerLock()).catch(() => {});
    };
  }, [open, zoom, pan]);

  // Held keys, and a controller's sticks and triggers, glide.
  useEffect(() => {
    if (!open) return;
    const held = new Set<string>();
    const keydown = (event: KeyboardEvent) => {
      if (event.metaKey || event.ctrlKey || event.altKey) return;
      if (event.code === 'Digit0') return reset(true);
      if (event.code === 'Space') return reset(false);
      if (MAP_KEYS.has(event.code)) {
        event.preventDefault();
        held.add(event.code);
      }
    };
    const keyup = (event: KeyboardEvent) => void held.delete(event.code);
    let last = performance.now();
    let marked = true;
    let frame = requestAnimationFrame(function tick(now) {
      frame = requestAnimationFrame(tick);
      const seconds = Math.min(0.1, (now - last) / 1000);
      last = now;
      const on = (...codes: string[]) => (codes.some((code) => held.has(code)) ? 1 : 0);
      const pads = navigator.getGamepads?.() ?? [];
      const buttons = readPads(pads)?.down;
      const stick = (axis: number) => {
        const push = Math.max(...pads.map((pad) => pad?.axes[axis] ?? 0), 0);
        const pull = Math.min(...pads.map((pad) => pad?.axes[axis] ?? 0), 0);
        const most = push > -pull ? push : pull;
        return Math.abs(most) > 0.2 ? most : 0;
      };
      // A marks the middle of the map, where the cross is.
      const a = buttons?.has('a') ?? false;
      const canvas = full.current;
      if (a && !marked && canvas)
        markRef.current({ x: canvas.clientWidth / 2, y: canvas.clientHeight / 2 });
      marked = a;
      const right = on('ArrowRight', 'KeyD') - on('ArrowLeft', 'KeyA') + stick(0) + stick(2);
      const below = on('ArrowDown', 'KeyS') - on('ArrowUp', 'KeyW') + stick(1) + stick(3);
      const closer =
        on('Equal', 'NumpadAdd') -
        on('Minus', 'NumpadSubtract') +
        (buttons?.has('rt') || buttons?.has('rb') ? 1 : 0) -
        (buttons?.has('lt') || buttons?.has('lb') ? 1 : 0);
      if (right || below) pan(-right * GLIDE * seconds, -below * GLIDE * seconds);
      if (closer) zoom(Math.exp(closer * 1.8 * seconds));
    });
    window.addEventListener('keydown', keydown);
    window.addEventListener('keyup', keyup);
    return () => {
      cancelAnimationFrame(frame);
      window.removeEventListener('keydown', keydown);
      window.removeEventListener('keyup', keyup);
    };
  }, [open, pan, zoom, reset]);

  useEffect(() => {
    if (!open) return;
    const close = (event: KeyboardEvent) => {
      if (event.code === 'Escape') {
        event.preventDefault();
        event.stopImmediatePropagation();
        onClose();
      }
    };
    window.addEventListener('keydown', close, { capture: true });
    return () => window.removeEventListener('keydown', close, { capture: true });
  }, [open, onClose]);

  return (
    <>
      {!open && !game().quiet && <Compass store={store} pins={goals} />}
      {!open && <span ref={distance} className="minimap-distance" aria-hidden />}
      <canvas
        ref={corner}
        className="minimap"
        style={{ width: CORNER, height: CORNER, visibility: open ? 'hidden' : 'visible' }}
        aria-label="Map of the area round you"
        role="img"
      />
      {open && (
        <div className="world-map" role="dialog" aria-label="Map" onClick={onClose}>
          <div className="world-map-panel" onClick={(event) => event.stopPropagation()}>
            <h2>{game().title}</h2>
            <div className="world-map-frame">
              <canvas ref={full} className="world-map-canvas" />
              {pad && <i className="world-map-cross" aria-hidden />}
              <div className="world-map-tools">
                <button type="button" aria-label="Closer" onClick={() => zoom(1.5)}>
                  +
                </button>
                <button type="button" aria-label="Further" onClick={() => zoom(1 / 1.5)}>
                  −
                </button>
                <button type="button" aria-label="To where I am" onClick={() => reset(false)}>
                  ◎
                </button>
                <button type="button" aria-label="The whole map" onClick={() => reset(true)}>
                  ⤢
                </button>
              </div>
            </div>
            {(game().map!.filters ?? []).length > 0 && (
              <div className="world-map-filters" role="group" aria-label="What the map shows">
                {game().map!.filters!.map(({ id, name, icon }) => (
                  <button
                    key={id}
                    type="button"
                    aria-pressed={!hidden.has(id)}
                    onClick={() => filter(id)}
                  >
                    <span aria-hidden>{icon}</span> {name}
                  </button>
                ))}
              </div>
            )}
            <p>
              <Key k="Click" pad="A" /> marker · <Key k="Wheel" pad="LT RT" /> zoom ·{' '}
              <Key k="Drag" pad="Stick" /> move · <Key k="N" pad="D-pad ↓" /> or{' '}
              <Key k="Esc" pad="B" /> close
            </p>
          </div>
        </div>
      )}
    </>
  );
}
