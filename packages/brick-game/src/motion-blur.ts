/** How strongly the camera's motion blurs, by the name picked in the settings. */
export const MOTION_BLUR_LEVELS = { off: 0, subtle: 0.35, strong: 0.8 } as const;
export type MotionBlurLevel = keyof typeof MOTION_BLUR_LEVELS;
export const DEFAULT_MOTION_BLUR: MotionBlurLevel = 'subtle';

export const isMotionBlurLevel = (name: unknown): name is MotionBlurLevel =>
  typeof name === 'string' && Object.hasOwn(MOTION_BLUR_LEVELS, name);
