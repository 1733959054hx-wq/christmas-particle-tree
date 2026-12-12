import { describe, expect, it } from 'vitest';
import { parseAppUrlConfig, sanitizeGiftText } from '../types';
import { buildFormedTreeBuffers, buildTreeGeometryBuffers, PARTICLE_ROLE } from './treeGeometry';
import { ZODIAC_MAP, ZODIAC_OPTIONS } from './zodiacData';

describe('treeGeometry — 7-tier tree and legacy layouts', () => {
  const count = 4000;
  const geo = buildTreeGeometryBuffers(count, 20261225);

  it.each([20_000, 56_000])('preserves every tree particle and shimmer phase at %i particles', (size) => {
    const reference = buildTreeGeometryBuffers(size);
    const tree = buildFormedTreeBuffers(size);
    for (const key of ['formed', 'color', 'initialPosition'] as const) {
      expect(tree[key].every((value, i) => value === reference[key][i])).toBe(true);
    }
    expect(tree.initialVelocity.every((value, i) =>
      value === (i % 4 === 3 ? reference.scatter[i] : 0)
    )).toBe(true);
    expect(tree).not.toHaveProperty('scatter');
    expect(tree).not.toHaveProperty('heart');
  });

  it('packs all attribute buffers strictly as vec4 (count * 4) with finite numbers', () => {
    expect(geo.formed.length).toBe(count * 4);
    expect(geo.scatter.length).toBe(count * 4);
    expect(geo.heart.length).toBe(count * 4);
    expect(geo.color.length).toBe(count * 4);
    expect(geo.initialPosition.length).toBe(count * 4);

    for (const arr of [geo.formed, geo.scatter, geo.heart, geo.color, geo.initialPosition]) {
      for (let i = 0; i < arr.length; i++) {
        expect(Number.isFinite(arr[i])).toBe(true);
      }
    }
  });

  it('reserves ~2% particles for star topper and partitions all 5 roles completely', () => {
    const totalRoles =
      geo.roleCounts[PARTICLE_ROLE.PINE] +
      geo.roleCounts[PARTICLE_ROLE.RIBBON] +
      geo.roleCounts[PARTICLE_ROLE.ORNAMENT] +
      geo.roleCounts[PARTICLE_ROLE.GROUND_RING] +
      geo.roleCounts[PARTICLE_ROLE.STAR_TOPPER];

    expect(totalRoles).toBe(count);
    const starRatio = geo.roleCounts[PARTICLE_ROLE.STAR_TOPPER] / count;
    expect(starRatio).toBeCloseTo(0.02, 2);
  });

  it('uses area-uniform cone sampling so pine particles do not clump at the apex', () => {
    let lowerQuarterCount = 0;
    let upperQuarterCount = 0;
    let minY = Infinity;
    let maxY = -Infinity;

    for (let i = 0; i < count; i++) {
      const i4 = i * 4;
      if (geo.formed[i4 + 3] !== PARTICLE_ROLE.PINE) continue;
      const y = geo.formed[i4 + 1];
      if (y < minY) minY = y;
      if (y > maxY) maxY = y;
    }

    const span = maxY - minY;
    for (let i = 0; i < count; i++) {
      const i4 = i * 4;
      if (geo.formed[i4 + 3] !== PARTICLE_ROLE.PINE) continue;
      const hNorm = (geo.formed[i4 + 1] - minY) / span;
      if (hNorm < 0.25) lowerQuarterCount += 1;
      if (hNorm > 0.75) upperQuarterCount += 1;
    }

    // Cone surface area of bottom 25% is 7x larger than top 25%
    expect(lowerQuarterCount).toBeGreaterThan(upperQuarterCount * 3);
  });

  it('keeps pine foliage strictly LDR while pushing ribbon/ornaments/star to HDR', () => {
    let maxPineHdr = 0;
    let minStarHdr = Infinity;
    let minRibbonHdr = Infinity;

    for (let i = 0; i < count; i++) {
      const i4 = i * 4;
      const role = geo.formed[i4 + 3];
      const hdr = geo.color[i4 + 3];
      if (role === PARTICLE_ROLE.PINE) maxPineHdr = Math.max(maxPineHdr, hdr);
      if (role === PARTICLE_ROLE.RIBBON) minRibbonHdr = Math.min(minRibbonHdr, hdr);
      if (role === PARTICLE_ROLE.STAR_TOPPER) minStarHdr = Math.min(minStarHdr, hdr);
    }

    expect(maxPineHdr).toBeLessThanOrEqual(0.6);
    expect(minRibbonHdr).toBeGreaterThan(1.1);
    expect(minStarHdr).toBeGreaterThanOrEqual(2.0);
  });

  it('vertically centers the 3D parametric heart and normalizes pulsePhase to [0, 1]', () => {
    let sumY = 0;
    let minPhase = Infinity;
    let maxPhase = -Infinity;
    let minZ = Infinity;
    let maxZ = -Infinity;

    for (let i = 0; i < count; i++) {
      const i4 = i * 4;
      sumY += geo.heart[i4 + 1];
      minZ = Math.min(minZ, geo.heart[i4 + 2]);
      maxZ = Math.max(maxZ, geo.heart[i4 + 2]);
      minPhase = Math.min(minPhase, geo.heart[i4 + 3]);
      maxPhase = Math.max(maxPhase, geo.heart[i4 + 3]);
    }

    const meanY = sumY / count;
    expect(meanY).toBeCloseTo(0.15, 2);
    expect(maxZ - minZ).toBeGreaterThan(1.5); // genuinely 3D volumetric
    expect(minPhase).toBeGreaterThanOrEqual(0);
    expect(maxPhase).toBeLessThanOrEqual(1);
  });
});

describe('types — URL gift parameter sanitization and truncation', () => {
  it('truncates long ?to and ?msg values safely and strips control newlines', () => {
    const longTo = 'A'.repeat(40);
    const longMsg = '祝你圣诞快乐！'.repeat(30);
    const cfg = parseAppUrlConfig(
      `?to=${encodeURIComponent(longTo)}&msg=${encodeURIComponent(longMsg)}&webgl&debug`
    );

    expect(cfg.forceWebGL).toBe(true);
    expect(cfg.debug).toBe(true);
    expect(cfg.gift.hasCustomParams).toBe(true);
    expect(Array.from(cfg.gift.to).length).toBe(14);
    expect(Array.from(cfg.gift.msg).length).toBe(72);
    expect(sanitizeGiftText('  hello\nworld  ', 20)).toBe('hello world');
  });
});

describe('zodiacData — 12 astronomical constellations integrity', () => {
  it('defines all 12 zodiac signs with valid star indices and finite constellation buffers', () => {
    expect(ZODIAC_OPTIONS.length).toBe(12);
    for (const opt of ZODIAC_OPTIONS) {
      const def = ZODIAC_MAP[opt.id];
      expect(def.stars.length).toBeGreaterThanOrEqual(6);
      expect(def.edges.length).toBeGreaterThanOrEqual(5);
      for (const [a, b] of def.edges) {
        expect(a).toBeGreaterThanOrEqual(0);
        expect(a).toBeLessThan(def.stars.length);
        expect(b).toBeGreaterThanOrEqual(0);
        expect(b).toBeLessThan(def.stars.length);
      }
      const sample = buildTreeGeometryBuffers(600, 12345, opt.id);
      expect(sample.scatter.length).toBe(600 * 4);
      expect(Number.isFinite(sample.scatter[0])).toBe(true);
    }
  });
});
