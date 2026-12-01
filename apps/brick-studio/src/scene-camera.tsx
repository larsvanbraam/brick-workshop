import { useEffect, useMemo, useRef } from 'react';
import type { RefObject } from 'react';
import { useFrame, useThree } from '@react-three/fiber';
import { CameraControls, CameraControlsImpl } from '@react-three/drei';
import { Box3, PerspectiveCamera, Vector3 } from 'three';
import {
  getCinematicFrame,
  getMaxZoomDistance,
  getSceneFrame,
} from '@brick-workshop/render/scene-frame';
import { isTyping } from './app-support';

const { ACTION } = CameraControlsImpl;

export type PointerDevice = 'mouse' | 'trackpad';

/**
 * Infers the scrolling device from one wheel event, or null when it cannot tell. Only trackpads
 * (and touch mice) scroll sideways without Shift; wheels scroll by line in Firefox and by
 * 120-unit notches in the legacy wheelDelta elsewhere, where trackpads report three times their
 * pixel delta.
 */
function scrollDevice(event: WheelEvent): PointerDevice | null {
  if (event.deltaMode !== 0) return 'mouse';
  if (event.deltaX !== 0 && !event.shiftKey) return 'trackpad';
  const legacy = (event as WheelEvent & { wheelDeltaY?: number }).wheelDeltaY;
  if (legacy && legacy % 120 === 0 && legacy !== -3 * event.deltaY) return 'mouse';
  return null;
}

const IS_MAC = typeof navigator !== 'undefined' && /Mac|iPhone|iPad/.test(navigator.userAgent);
/**
 * Pinch zoom relative to finger travel. camera-controls scales wheel deltas down tenfold on
 * macOS and thirtyfold elsewhere, so the factor restores roughly 1.5x the pinch distance.
 */
const PINCH_SPEED = IS_MAC ? 6 : 18;

/**
 * Camera navigation: drag to orbit, right/middle-drag or Space-drag to pan, wheel and pinch zoom
 * toward the cursor, trackpad two-finger scroll orbits (Shift pans), F frames the model and views
 * animate into place. The camera only moves on its own when the view or board changes.
 */
export function CameraRig({
  view,
  revision,
  height,
  buildArea,
  bounds,
  controls,
  trackpad,
  shortcuts,
  onDevice,
  cinematic,
  turntable,
  walking,
}: {
  controls: RefObject<CameraControls | null>;
  cinematic: boolean;
  /** The walker drives the camera: navigation stands aside and the view refits afterwards. */
  walking: boolean;
  turntable: boolean;
  trackpad: boolean;
  shortcuts: boolean;
  onDevice?: (device: PointerDevice) => void;
  view: 'perspective' | 'top' | 'front';
  revision: number;
  height: number;
  buildArea: number;
  bounds: Box3 | null;
}) {
  const { camera, size, gl, invalidate } = useThree();
  const first = useRef(true);
  const latest = useRef({
    height,
    aspect: size.width / size.height,
    bounds,
    trackpad,
    shortcuts,
    onDevice,
  });
  useEffect(() => {
    latest.current = {
      height,
      aspect: size.width / size.height,
      bounds,
      trackpad,
      shortcuts,
      onDevice,
    };
  });
  useEffect(() => {
    const rig = controls.current;
    if (!rig || !(camera instanceof PerspectiveCamera)) return;
    const { height, aspect } = latest.current;
    const frame = getSceneFrame(height, view, aspect, camera.fov, buildArea);
    void rig.setLookAt(...frame.position, ...frame.target, !first.current);
    first.current = false;
  }, [view, revision, buildArea, camera, controls]);
  useEffect(() => {
    // Refits when the stage opens and once the viewport has grown to fill the window.
    const rig = controls.current;
    const { bounds } = latest.current;
    if (!cinematic || walking || !rig || !bounds || !(camera instanceof PerspectiveCamera)) return;
    const frame = getCinematicFrame(bounds, size.width / size.height, camera.fov);
    void rig.setLookAt(...frame.position, ...frame.target, true);
  }, [cinematic, walking, size.width, size.height, camera, controls]);
  useEffect(() => {
    if (turntable) invalidate();
  }, [turntable, invalidate]);
  useFrame((_, delta) => {
    if (!turntable || walking) return;
    void controls.current?.rotate(delta * 0.15, 0, false);
    invalidate();
  });
  const maxDistance = useMemo(() => {
    if (!(camera instanceof PerspectiveCamera)) return buildArea * 6;
    return getMaxZoomDistance(buildArea, height, size.width / size.height, camera.fov);
  }, [buildArea, height, size.width, size.height, camera]);
  useEffect(() => {
    // The far plane has to clear the farthest the camera may go, or the build is clipped away.
    if (!(camera instanceof PerspectiveCamera)) return;
    camera.far = Math.max(500, maxDistance + buildArea * 2 + height);
    camera.updateProjectionMatrix();
    invalidate();
  }, [camera, maxDistance, buildArea, height, invalidate]);
  useEffect(() => {
    // The pivot stays over the board, so the build cannot drift out of reach.
    const margin = buildArea * 0.25;
    const rig = controls.current;
    rig?.setBoundary(
      new Box3(
        new Vector3(-buildArea / 2 - margin, 0, -buildArea / 2 - margin),
        new Vector3(buildArea / 2 + margin, Math.max(height, 8) + margin, buildArea / 2 + margin),
      ),
    );
  }, [buildArea, height, controls]);
  useEffect(() => {
    const element = gl.domElement;
    const pan = (enabled: boolean) => {
      const rig = controls.current;
      if (!rig) return;
      rig.mouseButtons.left = enabled ? ACTION.TRUCK : ACTION.ROTATE;
      element.style.cursor = enabled ? 'grab' : '';
    };
    const keydown = (event: KeyboardEvent) => {
      if (
        !latest.current.shortcuts ||
        isTyping(event.target) ||
        event.metaKey ||
        event.ctrlKey ||
        event.altKey
      )
        return;
      if (event.code === 'Space') {
        event.preventDefault();
        pan(true);
      } else if (event.key.toLowerCase() === 'f' && !event.repeat) {
        const { bounds } = latest.current;
        if (bounds)
          void controls.current?.fitToBox(bounds, true, {
            paddingTop: 1,
            paddingBottom: 1,
            paddingLeft: 1,
            paddingRight: 1,
          });
      }
    };
    const keyup = (event: KeyboardEvent) => {
      if (event.code === 'Space') pan(false);
    };
    const blur = () => pan(false);
    // Pinches are replayed as plain wheel steps: camera-controls would otherwise treat them as a
    // slow lens zoom, while a dolly toward the cursor matches the mouse wheel.
    const replayed = new WeakSet<Event>();
    const zoom = (deltaY: number, clientX: number, clientY: number) => {
      const replay = new WheelEvent('wheel', {
        deltaY: deltaY * PINCH_SPEED,
        clientX,
        clientY,
        bubbles: true,
        cancelable: true,
      });
      replayed.add(replay);
      element.dispatchEvent(replay);
    };
    // Runs on the canvas, before camera-controls' handler on its container.
    const wheel = (event: WheelEvent) => {
      const rig = controls.current;
      if (!rig || replayed.has(event)) return;
      if (event.ctrlKey) {
        // macOS and Windows precision touchpads report a pinch as a Ctrl+wheel.
        event.preventDefault();
        event.stopPropagation();
        zoom(event.deltaY * (event.deltaMode === 1 ? 33 : 1), event.clientX, event.clientY);
        return;
      }
      const device = scrollDevice(event);
      if (device) latest.current.onDevice?.(device);
      if (!(latest.current.trackpad || device === 'trackpad') || device === 'mouse') return;
      event.preventDefault();
      event.stopPropagation();
      // Two fingers move the model like a drag would: orbit, or pan with Shift or Space.
      const unit = (2 * Math.PI) / element.clientHeight;
      if (event.shiftKey || rig.mouseButtons.left === ACTION.TRUCK) {
        const scale = (rig.distance * 1.4) / element.clientHeight;
        void rig.truck(event.deltaX * scale, event.deltaY * scale, false);
      } else void rig.rotate(event.deltaX * unit * 0.9, event.deltaY * unit * 0.9, false);
      invalidate();
    };
    // Safari reports pinches as gesture events with a running scale instead.
    let scale = 1;
    const gesturestart = (event: Event) => {
      event.preventDefault();
      scale = 1;
      latest.current.onDevice?.('trackpad');
    };
    const gesturechange = (event: Event) => {
      event.preventDefault();
      const gesture = event as Event & {
        scale: number;
        clientX: number;
        clientY: number;
      };
      zoom(-100 * Math.log(gesture.scale / scale), gesture.clientX, gesture.clientY);
      scale = gesture.scale;
    };
    window.addEventListener('keydown', keydown);
    window.addEventListener('keyup', keyup);
    window.addEventListener('blur', blur);
    element.addEventListener('wheel', wheel, { passive: false });
    element.addEventListener('gesturestart', gesturestart);
    element.addEventListener('gesturechange', gesturechange);
    return () => {
      window.removeEventListener('keydown', keydown);
      window.removeEventListener('keyup', keyup);
      window.removeEventListener('blur', blur);
      element.removeEventListener('wheel', wheel);
      element.removeEventListener('gesturestart', gesturestart);
      element.removeEventListener('gesturechange', gesturechange);
    };
  }, [gl, controls, invalidate]);
  return (
    <CameraControls
      ref={controls}
      makeDefault
      enabled={!walking}
      minDistance={2}
      maxDistance={maxDistance}
      maxPolarAngle={Math.PI / 2 - 0.03}
      smoothTime={0.18}
      draggingSmoothTime={0.06}
      dollyToCursor
      // Lower zooms gentler per wheel step; 1 is the library default. Pinch speed is PINCH_SPEED.
      dollySpeed={0.5}
      azimuthRotateSpeed={0.9}
      polarRotateSpeed={0.9}
      boundaryFriction={0.2}
      mouseButtons={{
        left: ACTION.ROTATE,
        middle: ACTION.TRUCK,
        right: ACTION.TRUCK,
        wheel: ACTION.DOLLY,
      }}
      touches={{
        one: ACTION.TOUCH_ROTATE,
        two: ACTION.TOUCH_DOLLY_TRUCK,
        three: ACTION.TOUCH_TRUCK,
      }}
    />
  );
}
