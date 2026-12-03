import { NO_CONTROLS } from '../game/game.ts';
import type { Controls } from '../game/game.ts';

const MOUSE_SPEED = 0.0024;
const STICK_LOOK = { yaw: 2.6, pitch: 1.8 };
const DEAD_ZONE = 0.18;

function shape(value: number | undefined) {
  const v = value ?? 0;
  if (Math.abs(v) < DEAD_ZONE) return 0;
  return (Math.sign(v) * (Math.abs(v) - DEAD_ZONE)) / (1 - DEAD_ZONE);
}

/**
 * Keyboard, mouse (with pointer lock) and a standard gamepad, read once a frame into the game's
 * `Controls`. Presses (place, grab, recall, cycle) are counted between frames so a quick click
 * is never lost.
 */
export class Input {
  private keys = new Set<string>();
  private look = { yaw: 0, pitch: 0 };
  private presses = { place: 0, grab: 0, recall: 0, cycle: 0, jump: 0 };
  private padButtons: boolean[] = [];
  private element: HTMLElement | null = null;
  enabled = true;

  attach(element: HTMLElement) {
    this.element = element;
    window.addEventListener('keydown', this.keyDown);
    window.addEventListener('keyup', this.keyUp);
    window.addEventListener('blur', this.blur);
    element.addEventListener('mousedown', this.mouseDown);
    element.addEventListener('contextmenu', this.preventMenu);
    element.addEventListener('wheel', this.wheel, { passive: false });
    document.addEventListener('mousemove', this.mouseMove);
  }

  detach() {
    window.removeEventListener('keydown', this.keyDown);
    window.removeEventListener('keyup', this.keyUp);
    window.removeEventListener('blur', this.blur);
    this.element?.removeEventListener('mousedown', this.mouseDown);
    this.element?.removeEventListener('contextmenu', this.preventMenu);
    this.element?.removeEventListener('wheel', this.wheel);
    document.removeEventListener('mousemove', this.mouseMove);
    this.element = null;
  }

  get locked() {
    return !!this.element && document.pointerLockElement === this.element;
  }

  lock() {
    if (!this.element || this.locked) return;
    try {
      const result = this.element.requestPointerLock() as unknown as Promise<void> | undefined;
      result?.catch?.(() => {});
    } catch {
      // Some browsers refuse outside a click; the next click tries again.
    }
  }

  read(dt: number): Controls {
    if (!this.enabled) {
      this.look.yaw = this.look.pitch = 0;
      this.presses = { place: 0, grab: 0, recall: 0, cycle: 0, jump: 0 };
      return NO_CONTROLS;
    }
    const key = (...codes: string[]) => codes.some((code) => this.keys.has(code));
    let forward = (key('KeyW', 'ArrowUp') ? 1 : 0) - (key('KeyS', 'ArrowDown') ? 1 : 0);
    let strafe = (key('KeyD', 'ArrowRight') ? 1 : 0) - (key('KeyA', 'ArrowLeft') ? 1 : 0);
    let run = key('ShiftLeft', 'ShiftRight');
    // A jump takes a fresh press: held, it would hop straight back off every new floor.
    let jump = this.presses.jump > 0;
    let yaw = this.look.yaw;
    let pitch = this.look.pitch;

    const pad = navigator.getGamepads?.().find((entry) => entry && entry.mapping === 'standard');
    if (pad) {
      const lx = shape(pad.axes[0]);
      const ly = shape(pad.axes[1]);
      if (lx || ly) {
        forward = -ly;
        strafe = lx;
      }
      yaw += shape(pad.axes[2]) * STICK_LOOK.yaw * dt;
      pitch += shape(pad.axes[3]) * STICK_LOOK.pitch * dt;
      const down = (index: number) => !!pad.buttons[index]?.pressed;
      const edge = (index: number) => down(index) && !this.padButtons[index];
      if (edge(0)) jump = true;
      if (down(10)) run = true;
      if (edge(7)) this.presses.place++;
      if (edge(6)) this.presses.grab++;
      if (edge(3)) this.presses.recall++;
      if (edge(5)) this.presses.cycle++;
      if (edge(4)) this.presses.cycle--;
      this.padButtons = pad.buttons.map((button) => button.pressed);
    }

    const controls: Controls = {
      forward,
      strafe,
      run,
      jump,
      place: this.presses.place > 0,
      grab: this.presses.grab > 0,
      recall: this.presses.recall > 0,
      cycle: this.presses.cycle,
      yaw,
      pitch,
    };
    this.look.yaw = this.look.pitch = 0;
    this.presses.place = this.presses.grab = this.presses.recall = this.presses.cycle = 0;
    this.presses.jump = 0;
    return controls;
  }

  private keyDown = (event: KeyboardEvent) => {
    if (event.target instanceof HTMLInputElement) return;
    if (event.code === 'Space' || event.code.startsWith('Arrow')) event.preventDefault();
    if (event.repeat) return;
    this.keys.add(event.code);
    if (event.code === 'Space') this.presses.jump++;
    if (event.code === 'KeyR') this.presses.recall++;
    if (event.code === 'KeyE') this.presses.cycle++;
    if (event.code === 'KeyQ') this.presses.cycle--;
    if (event.code === 'KeyF') this.presses.grab++;
    const digit = /^Digit([1-3])$/.exec(event.code);
    if (digit) this.slotKey = Number(digit[1]) - 1;
  };

  /** A hotbar slot picked with 1–3 since last asked, or -1. */
  slotKey = -1;

  private keyUp = (event: KeyboardEvent) => {
    this.keys.delete(event.code);
  };

  private blur = () => {
    this.keys.clear();
  };

  private mouseDown = (event: MouseEvent) => {
    if (!this.locked) {
      // Only a click on the game's own canvas captures the mouse: a click on a menu over it
      // must reach the menu. (While captured, every click lands on the host element.)
      if (this.enabled && event.target instanceof HTMLCanvasElement) this.lock();
      return;
    }
    if (event.button === 0) this.presses.place++;
    if (event.button === 2) this.presses.grab++;
  };

  private preventMenu = (event: Event) => event.preventDefault();

  private wheel = (event: WheelEvent) => {
    event.preventDefault();
    if (Math.abs(event.deltaY) < 4) return;
    this.presses.cycle += Math.sign(event.deltaY);
  };

  private mouseMove = (event: MouseEvent) => {
    if (!this.locked) return;
    this.look.yaw += event.movementX * MOUSE_SPEED;
    this.look.pitch += event.movementY * MOUSE_SPEED;
  };
}
