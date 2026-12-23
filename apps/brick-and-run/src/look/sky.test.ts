import { describe, expect, it } from 'vite-plus/test';
import { eveningPace } from './sky.ts';

describe('the evening', () => {
  it('lasts, without making the whole day much longer', () => {
    let [day, evening] = [0, 0];
    for (let time = 0; time < 1; time += 0.001) {
      const takes = 0.001 / eveningPace(time);
      day += takes;
      if (time >= 0.68 && time < 0.77) evening += takes;
    }
    expect(evening).toBeGreaterThan(0.2);
    expect(day).toBeGreaterThan(0.9);
    expect(day).toBeLessThan(1.1);
  });
});
