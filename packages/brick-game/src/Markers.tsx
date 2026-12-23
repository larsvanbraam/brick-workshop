import { useEffect, useMemo } from 'react';
import { useFrame, useThree } from '@react-three/fiber';
import { Vector3 } from 'three';

/**
 * Signs over whatever a job is about: who or what it is and how far, held on the screen's edge with an
 * arrow when it is out of view. Plain elements moved about each frame, so React has no part in it.
 */

export interface Mark {
  x: number;
  y: number;
  z: number;
  label: string;
  tone: 'goal' | 'friend' | 'foe';
}

const MOST = 8;
/** How much of the screen, from the middle out, a sign may move about in. */
const EDGE = { x: 0.86, y: 0.72 } as const;
/** The corner the map is in, in pixels: signs keep out from under it. */
const CORNER = { wide: 275, high: 265 } as const;

export function Markers({ marks }: { marks: () => readonly Mark[] }) {
  const { gl, camera, size } = useThree();
  const signs = useMemo(
    () =>
      Array.from({ length: MOST }, () => {
        const root = document.createElement('div');
        const [label, away, arrow] = ['b', 'span', 'i'].map((tag) => document.createElement(tag));
        root.className = 'mark';
        root.hidden = true;
        root.append(label!, away!, arrow!);
        return { root, label: label!, away: away!, arrow: arrow!, text: '', studs: -1 };
      }),
    [],
  );
  useEffect(() => {
    const layer = document.createElement('div');
    layer.className = 'marks';
    layer.setAttribute('aria-hidden', 'true');
    layer.append(...signs.map(({ root }) => root));
    gl.domElement.parentElement?.append(layer);
    return () => layer.remove();
  }, [gl, signs]);
  const at = useMemo(() => new Vector3(), []);
  // After the camera has been put where it goes this frame.
  useFrame(() => {
    const wanted = marks();
    signs.forEach((sign, i) => {
      const mark = wanted[i];
      if (sign.root.hidden !== !mark) sign.root.hidden = !mark;
      if (!mark) return;
      at.set(mark.x, mark.y, mark.z);
      const studs = Math.round(at.distanceTo(camera.position) / 5) * 5;
      at.applyMatrix4(camera.matrixWorldInverse);
      const behind = at.z > 0;
      at.applyMatrix4(camera.projectionMatrix);
      let [x, y] = behind ? [-at.x, -at.y] : [at.x, at.y];
      // Behind the camera it belongs on the edge, however near the middle it comes out.
      const out = Math.max(Math.abs(x) / EDGE.x, Math.abs(y) / EDGE.y, 1e-6);
      const off = behind || out > 1;
      if (off) [x, y] = [x / out, y / out];
      const px = ((x + 1) / 2) * size.width;
      let py = ((1 - y) / 2) * size.height;
      if (px > size.width - CORNER.wide) py = Math.min(py, size.height - CORNER.high);
      sign.root.style.transform = `translate(${px.toFixed(1)}px, ${py.toFixed(1)}px)`;
      sign.arrow.style.transform = off
        ? `rotate(${Math.atan2(-y * size.height, x * size.width) - Math.PI / 2}rad)`
        : 'none';
      const name = `mark ${mark.tone}${off ? ' off' : ''}`;
      if (sign.root.className !== name) sign.root.className = name;
      if (sign.text !== mark.label) sign.label.textContent = sign.text = mark.label;
      if (sign.studs !== studs) {
        sign.studs = studs;
        sign.away.textContent = `${studs} studs`;
      }
    });
  });
  return null;
}
