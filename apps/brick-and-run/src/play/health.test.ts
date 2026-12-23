import { describe, expect, it } from 'vite-plus/test';
import { ARMOR, FELT, PUNCH, RESTS, blastHurt, knocked, mend, shielded, whole } from './health.ts';

describe('health', () => {
  it('stands a fair few punches, and not one more', () => {
    let health = whole();
    let punches = 0;
    while (health.left > 0) {
      health = knocked(health, PUNCH);
      punches++;
    }
    expect(punches).toBe(12);
  });

  it('comes back with rest, but not during a fight', () => {
    const hit = knocked(whole(), 0.5);
    expect(mend(hit, RESTS - 1).left).toBe(0.5);
    let health = hit;
    for (let t = 0; t < 30; t += 0.1) health = mend(health, 0.1);
    expect(health.left).toBe(1);
  });

  it('is spared for as long as the armor holds, and no longer', () => {
    let [armor, health, punches] = [ARMOR, whole(), 0];
    while (armor > 0) {
      const hit = shielded(armor, PUNCH);
      expect(hit.broke).toBe(hit.armor === 0);
      ({ armor } = hit);
      if (hit.through) health = knocked(health, hit.through);
      punches++;
    }
    expect(punches).toBe(12);
    expect(health.left).toBeGreaterThan(0.9);
    // A blast right beside somebody gets through what it breaks.
    expect(shielded(0.4, 1)).toEqual({ armor: 0, through: 0.6, broke: true });
    expect(shielded(0, 0.3)).toEqual({ armor: 0, through: 0.3, broke: false });
  });

  it('feels a blast by how near it is', () => {
    expect(blastHurt(1)).toBeGreaterThan(1);
    expect(blastHurt(8)).toBeLessThan(0.7);
    expect(blastHurt(FELT + 1)).toBe(0);
  });
});
