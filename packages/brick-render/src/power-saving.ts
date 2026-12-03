import { useSyncExternalStore } from 'react';

/**
 * Whether the device should be spared: running on a low battery, or its CPU under serious
 * pressure (busy or hot). No browser says whether the system's own low power mode is on, so this
 * reads what Chrome and Edge do expose (the Battery Status and Compute Pressure APIs); elsewhere
 * it stays false and the apps' frame-rate checks are all there is. A game that sees it starts at
 * a smaller pixel budget instead of finding it after seconds of slow frames, and goes back up
 * when the charger is plugged in.
 */
export function usePowerSaving(): boolean {
  return useSyncExternalStore(subscribe, isPowerSaving, () => false);
}

/** The most pixels a canvas draws while saving power: about a 1280×800 screen at 1x. */
export const POWER_SAVING_MAX_PIXELS = 1_000_000;
/** On battery at or below this charge, the device is spared. */
const LOW_BATTERY = 0.3;

/** The slice of the Battery Status API read here; only Chromium browsers have it. */
interface BatteryLike extends EventTarget {
  charging: boolean;
  level: number;
}
/** The slice of the Compute Pressure API read here; only Chromium browsers have it. */
interface PressureObserverLike {
  observe(source: 'cpu'): Promise<void>;
}
type PressureObserverConstructor = new (
  callback: (records: readonly { state: string }[]) => void,
) => PressureObserverLike;

const state = { battery: false, pressure: false };
const listeners = new Set<() => void>();
let started = false;

const isPowerSaving = () => state.battery || state.pressure;

function update(key: keyof typeof state, value: boolean) {
  if (state[key] === value) return;
  state[key] = value;
  for (const listener of listeners) listener();
}

function subscribe(listener: () => void) {
  listeners.add(listener);
  if (!started) {
    started = true;
    watchBattery();
    watchPressure();
  }
  return () => listeners.delete(listener);
}

function watchBattery() {
  const getBattery = (navigator as { getBattery?: () => Promise<BatteryLike> }).getBattery;
  if (typeof getBattery !== 'function') return;
  getBattery
    .call(navigator)
    .then((battery) => {
      const read = () => update('battery', !battery.charging && battery.level <= LOW_BATTERY);
      read();
      battery.addEventListener('chargingchange', read);
      battery.addEventListener('levelchange', read);
    })
    .catch(() => {});
}

function watchPressure() {
  const Observer = (globalThis as { PressureObserver?: PressureObserverConstructor })
    .PressureObserver;
  if (typeof Observer !== 'function') return;
  try {
    const observer = new Observer((records) => {
      const last = records[records.length - 1];
      if (last) update('pressure', last.state === 'serious' || last.state === 'critical');
    });
    // A page without permission (an iframe, a policy) is refused; it simply isn't watched.
    observer.observe('cpu').catch(() => {});
  } catch {
    // An older shape of the API: leave it unwatched.
  }
}
