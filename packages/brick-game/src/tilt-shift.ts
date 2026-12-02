/** Which tilt-shift the picture gets, by the name picked in the settings. */
export const TILT_SHIFT_MODES = ['off', 'band', 'depth'] as const;
export type TiltShiftSetting = (typeof TILT_SHIFT_MODES)[number];
export const DEFAULT_TILT_SHIFT: TiltShiftSetting = 'depth';

export const isTiltShiftSetting = (name: unknown): name is TiltShiftSetting =>
  typeof name === 'string' && (TILT_SHIFT_MODES as readonly string[]).includes(name);
