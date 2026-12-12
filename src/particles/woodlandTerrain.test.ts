import { describe, expect, it } from 'vitest';
import { evaluateStarArrival, STAR_FOREST_EXIT_SEC } from '../core/starArrival';
import { createSnowLighting, createWoodlandTerrain, woodlandHeight } from './woodlandTerrain';

describe('woodland snowbanks', () => {
  it('sculpts banks into the same snow mesh without raising the central stage', () => {
    const terrain = createWoodlandTerrain(createSnowLighting().map);
    const pos = terrain.mesh.geometry.getAttribute('position');
    let centralOffset = 0,
      snowBank = 0;
    for (let i = 0; i < pos.count; i++) {
      const x = pos.getX(i),
        z = pos.getZ(i),
        diff = pos.getY(i) - woodlandHeight(x, z);
      if (Math.hypot(x, z) < 7.5) centralOffset = Math.max(centralOffset, Math.abs(diff));
      if (Math.abs(x - 11.9) < 1 && Math.abs(z + 2.2) < 1) snowBank = Math.max(snowBank, diff);
    }
    expect(centralOffset).toBeLessThan(0.0001);
    expect(snowBank).toBeGreaterThan(0.22);
    expect(terrain.mesh.geometry.getAttribute('normal').array.every(Number.isFinite)).toBe(true);
    terrain.dispose();
  });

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
