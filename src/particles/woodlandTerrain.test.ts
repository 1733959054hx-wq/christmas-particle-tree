import { describe, expect, it } from 'vitest';
import { evaluateStarArrival, STAR_FOREST_EXIT_SEC } from '../core/starArrival';
import { woodlandHeight } from './woodlandTerrain';

describe('woodland snowbanks', () => {
  it('keeps the low chase camera and its sightline to the star above the snow', () => {
    for (let time = 0; time <= STAR_FOREST_EXIT_SEC; time += 0.025) {
      const { eye, hero } = evaluateStarArrival(time);
      for (let step = 0; step <= 8; step++) {
        const t = step / 8;
        const x = eye.x + (hero.x - eye.x) * t;
        const y = eye.y + (hero.y - eye.y) * t;
        const z = eye.z + (hero.z - eye.z) * t;
        expect(y - woodlandHeight(x, z)).toBeGreaterThan(0.5);
      }
    }
  });
});
