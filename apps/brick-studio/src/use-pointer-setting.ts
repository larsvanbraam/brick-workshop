import { useState } from 'react';
import { readSetting, writeSetting } from './app-support';
import type { PointerDevice } from './Scene';

const SCROLL_KEY = 'brick-workshop-scroll-v1';
const DEVICE_KEY = 'brick-workshop-device-v1';

/**
 * What two-finger scrolling does: zoom (a mouse wheel) or orbit (a trackpad). Chosen in the
 * layers popover, or on Auto, learned from the first scrolls and remembered for the next visit.
 */
export function usePointerSetting(setMessage: (message: string) => void) {
  const [scrollSetting, setScrollSetting] = useState<'auto' | PointerDevice>(() =>
    readSetting(SCROLL_KEY, ['auto', 'mouse', 'trackpad'] as const, 'auto'),
  );
  const [detectedDevice, setDetectedDevice] = useState<PointerDevice>(() =>
    readSetting(DEVICE_KEY, ['mouse', 'trackpad'] as const, 'mouse'),
  );
  return {
    scrollSetting,
    trackpad:
      scrollSetting === 'trackpad' || (scrollSetting === 'auto' && detectedDevice === 'trackpad'),
    chooseScrollSetting(value: 'auto' | PointerDevice) {
      setScrollSetting(value);
      writeSetting(SCROLL_KEY, value);
    },
    detectDevice(device: PointerDevice) {
      if (scrollSetting !== 'auto' || device === detectedDevice) return;
      setDetectedDevice(device);
      writeSetting(DEVICE_KEY, device);
      if (device === 'trackpad')
        setMessage('Trackpad detected: scroll to orbit, ⇧ scroll to pan, pinch to zoom.');
    },
  };
}
