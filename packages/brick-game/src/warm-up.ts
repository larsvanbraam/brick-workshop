import { HalfFloatType, WebGLRenderTarget } from 'three';
import type { Camera, Light, Object3D, Scene, WebGLRenderer } from 'three';

/**
 * Has something drawn the next time round whether it is in view or not, so that what it takes to the
 * GPU goes there as it arrives: left to itself it goes when it first comes into view, and turning
 * round then sends everything behind the camera at once.
 */
export function sendNow(mesh: Object3D) {
  if (!mesh.frustumCulled) return;
  mesh.frustumCulled = false;
  const after = mesh.onAfterRender;
  mesh.onAfterRender = (...drawn) => {
    mesh.frustumCulled = true;
    mesh.onAfterRender = after;
    after.apply(mesh, drawn);
  };
}

/**
 * Makes the shaders of all that is in the scene, hidden or not, while the loading screen is up. A shader
 * is made the first time something is drawn with it, and holds the game up for as long, a quarter to
 * three quarters of a second: a shark's fin, a tunnel's mouth, the first window in a world.
 *
 * They are made side by side first, for `patience` ms at the most, and for a picture like the one the
 * effects work from: for the screen itself they would be other shaders. Then all of it is drawn once,
 * very small, as only that has the graphics card finish them.
 */
export async function warmUp(gl: WebGLRenderer, scene: Scene, camera: Camera, patience: number) {
  const picture = new WebGLRenderTarget(16, 16, { type: HalfFloatType });
  const before = gl.getRenderTarget();
  gl.setRenderTarget(picture);
  const made = gl.compileAsync(scene, camera);
  gl.setRenderTarget(before);
  // Not for ever: when a material is replaced while its shader compiles, three never gets round to
  // saying that it is done.
  await Promise.race([made, new Promise((resolve) => setTimeout(resolve, patience))]).catch(
    () => {},
  );
  const back = showAll(scene);
  try {
    gl.shadowMap.needsUpdate = true;
    gl.setRenderTarget(picture);
    gl.render(scene, camera);
  } finally {
    gl.setRenderTarget(before);
    back();
    // The shadows drawn just now are of what is hidden too.
    gl.shadowMap.needsUpdate = true;
    picture.dispose();
  }
}

/**
 * Shows everything in the scene, wherever it is, and gives a way back. Lamps stay as they are: how
 * many are on is part of every shader.
 */
function showAll(scene: Scene) {
  const were: [Object3D, visible: boolean, frustumCulled: boolean][] = [];
  const visit = (object: Object3D, seen: boolean) => {
    were.push([object, object.visible, object.frustumCulled]);
    const shown = seen && object.visible;
    object.visible = (object as Light).isLight ? shown : true;
    object.frustumCulled = false;
    for (const child of object.children) visit(child, shown);
  };
  visit(scene, true);
  return () => {
    for (const [object, visible, frustumCulled] of were)
      Object.assign(object, { visible, frustumCulled });
  };
}
