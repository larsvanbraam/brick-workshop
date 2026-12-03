import { describe, expect, it } from 'vite-plus/test';
import { SoundBoard, Throttle, parsePreference } from './sfx.ts';

describe('the sound board', () => {
  it('reads only an explicit on as on', () => {
    expect(parsePreference('on')).toBe(true);
    expect(parsePreference('off')).toBe(false);
    expect(parsePreference(null)).toBe(false);
    expect(parsePreference(undefined)).toBe(false);
  });

  it('lets one sound through per gap', () => {
    const throttle = new Throttle(0.025);
    expect(throttle.allow(1)).toBe(true);
    expect(throttle.allow(1.01)).toBe(false);
    expect(throttle.allow(1.03)).toBe(true);
  });

  it('is silent and has no context without audio', () => {
    const board = new SoundBoard();
    const seen: boolean[] = [];
    board.subscribe((enabled) => seen.push(enabled));
    expect(board.enabled).toBe(false);
    expect(() => board.play('click')).not.toThrow();
    board.setEnabled(true);
    expect(() => board.play('place')).not.toThrow();
    expect(board.context).toBeNull();
    board.setEnabled(false);
    expect(seen).toEqual([true, false]);
  });
});
