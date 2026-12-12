import { describe, expect, it } from 'vitest';
import { generateForestLayout } from './forestCrowns';
import { createHeroSpruceBoughGeometry, createLayeredSpruceGeometry } from './pineBoughGeometry';
import { VILLAGE_FOOTPRINTS } from './woodlandCabin';

describe('3D layered fine-needle snow spruces & village-aware forest layout', () => {
  it.each([
    [0, false],
    [1, false],
    [2, false],
    [0, true],
  ] as const)('builds finite layered 3D spruce geometry with UVs and normals (variant %i, lowDetail %s)', (variant, lowDetail) => {
    const geo = createLayeredSpruceGeometry(variant, lowDetail);
    const pos = geo.getAttribute('position');
    const norm = geo.getAttribute('normal');
    const uv = geo.getAttribute('uv');

    expect(pos.count).toBeGreaterThan(100);
    expect(norm.count).toBe(pos.count);
    expect(uv.count).toBe(pos.count);

    let minY = Infinity;
    let maxY = -Infinity;
    for (let i = 0; i < pos.count; i++) {
      const y = pos.getY(i);
      expect(Number.isFinite(pos.getX(i)) && Number.isFinite(y) && Number.isFinite(pos.getZ(i))).toBe(true);
      if (y < minY) minY = y;
      if (y > maxY) maxY = y;
    }
    expect(minY).toBeGreaterThanOrEqual(-0.2);
    expect(maxY).toBeLessThanOrEqual(1.05);
    geo.dispose();
  });

  it('builds a finite 3D hero spruce bough geometry', () => {
    const geo = createHeroSpruceBoughGeometry();
    expect(geo.getAttribute('position').count).toBeGreaterThan(10);
    geo.dispose();
  });

  it('keeps all village cottages and the central snow plaza clear while populating all 4 quadrants', () => {
    const isClear = (x: number, z: number, radius: number) => Math.hypot(x, z) >= 18.5 + radius * 0.5;
    const spruces = generateForestLayout({ lowSpec: false, isClear });

    expect(spruces.length).toBeGreaterThan(180);

    const quadrants = [0, 0, 0, 0];
    for (const p of spruces) {
      expect(Math.hypot(p.x, p.z)).toBeGreaterThanOrEqual(18.5);
      for (const fp of VILLAGE_FOOTPRINTS) {
        expect(Math.hypot(p.x - fp.x, p.z - fp.z)).toBeGreaterThanOrEqual(fp.radius);
      }
      const q = (p.x >= 0 ? 1 : 0) + (p.z >= 0 ? 2 : 0);
      quadrants[q]++;
    }
    for (const count of quadrants) {
      expect(count).toBeGreaterThan(30);
    }
  });
});
