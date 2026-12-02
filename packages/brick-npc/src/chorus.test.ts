import { describe, expect, it } from 'vite-plus/test';
import { CHORUS_GAP, Chorus } from './chorus.ts';

/** Seconds at which each animal calls over `seconds`, ticking at 60 frames a second. */
function listen(chorus: Chorus, ids: string[], seconds: number, every: [number, number]) {
  const calls: { id: string; at: number }[] = [];
  for (let frame = 0; frame < seconds * 60; frame++) {
    const now = frame / 60;
    for (const id of ids) if (chorus.due(id, now, every)) calls.push({ id, at: now });
  }
  return calls;
}

describe('chorus', () => {
  it('lets each animal call now and then, at its own uneven pace', () => {
    const calls = listen(new Chorus(), ['cow'], 300, [10, 20]);
    expect(calls.length).toBeGreaterThanOrEqual(14);
    expect(calls.length).toBeLessThanOrEqual(31);
    const gaps = calls.slice(1).map((call, index) => call.at - calls[index].at);
    for (const gap of gaps) {
      expect(gap).toBeGreaterThanOrEqual(10 - 1e-9);
      expect(gap).toBeLessThanOrEqual(20 + 1 / 60);
    }
  });

  it('never calls at once: a herd takes turns', () => {
    const herd = Array.from({ length: 8 }, (_, index) => `duck${index}`);
    const calls = listen(new Chorus(), herd, 120, [3, 6]);
    expect(new Set(calls.map((call) => call.id)).size).toBe(herd.length);
    for (const [index, call] of calls.slice(1).entries())
      expect(call.at - calls[index].at).toBeGreaterThanOrEqual(CHORUS_GAP - 1e-9);
  });

  it('waits a full turn after a call it was made to give', () => {
    const chorus = new Chorus(() => 0.5);
    chorus.due('pig', 0, [10, 10]);
    chorus.called('pig', 1, [10, 10]);
    expect(chorus.due('pig', 10, [10, 10])).toBe(false);
    expect(chorus.due('pig', 11, [10, 10])).toBe(true);
  });
});
