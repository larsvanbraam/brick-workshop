import { useEffect, useRef } from 'react';
import { useFrame, useThree } from '@react-three/fiber';

type CaptureRequest = { resolve: (blob: Blob | null) => void; handled: boolean };
const CAPTURE_EVENT = 'scene-capture';

/**
 * A PNG of the scene on `canvas`. The cinematic stage trims its resolution while it is being
 * looked at, so the scene renders a few frames at full quality for the still, then trims again.
 */
export function captureScene(canvas: HTMLCanvasElement): Promise<Blob | null> {
  return new Promise((resolve) => {
    const request: CaptureRequest = { resolve, handled: false };
    canvas.dispatchEvent(new CustomEvent(CAPTURE_EVENT, { detail: request }));
    // Without a scene to draw a fresh frame there is nothing to read.
    if (!request.handled) resolve(null);
  });
}

export function StillCapture({ onFull }: { onFull: (full: boolean) => void }) {
  const { gl, invalidate, advance } = useThree();
  useEffect(() => {
    const element = gl.domElement;
    const capture = (event: Event) => {
      const request = (event as CustomEvent<CaptureRequest>).detail;
      request.handled = true;
      onFull(true);
      // A few frames: the resize, the effect passes catching up, and one clean frame to read.
      // The drawing buffer is not kept between frames, so the last one is drawn here and read
      // in the same task: toBlob copies the canvas as it is when called.
      let left = 4;
      const step = () => {
        invalidate();
        if (--left > 0) requestAnimationFrame(step);
        else
          requestAnimationFrame(() => {
            advance(performance.now(), true);
            element.toBlob((blob) => {
              onFull(false);
              request.resolve(blob);
            }, 'image/png');
          });
      };
      requestAnimationFrame(step);
    };
    element.addEventListener(CAPTURE_EVENT, capture);
    return () => element.removeEventListener(CAPTURE_EVENT, capture);
  }, [gl, invalidate, advance, onFull]);
  return null;
}

export function SceneReady({ onReady }: { onReady: () => void }) {
  const frame = useRef<number | undefined>(undefined);
  useFrame(() => {
    if (frame.current === undefined) frame.current = requestAnimationFrame(onReady);
  });
  useEffect(
    () => () => {
      if (frame.current !== undefined) cancelAnimationFrame(frame.current);
      frame.current = undefined;
    },
    [],
  );
  return null;
}
