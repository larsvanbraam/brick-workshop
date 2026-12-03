/**
 * How the page outside the canvas reaches the desk: where each thing on it shows on the page (for
 * the tags that name them), and pointing at or picking one as the pointer would. The scene fills
 * these in.
 */
export class DeskRemote {
  /** Each hotspot's middle on the page, in CSS pixels; null while it is behind the camera. */
  readonly anchors = new Map<string, { x: number; y: number } | null>();
  hover: (id: string | null) => void = () => {};
  pick: (id: string) => void = () => {};
}

/** How the last pointer came down: a finger gets a look before a tap does anything. */
export let lastPointer: string = 'mouse';
if (typeof window !== 'undefined')
  window.addEventListener(
    'pointerdown',
    (event) => {
      lastPointer = event.pointerType;
    },
    { capture: true, passive: true },
  );
