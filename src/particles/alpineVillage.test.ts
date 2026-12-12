import * as THREE from 'three/webgpu';
import { describe, expect, it } from 'vitest';
import { buildAlpinePeaks } from './alpinePeaks';
import { buildSpruce } from './alpineSpruce';
import { buildChalet, cottageLayout } from './alpineChalets';
import { createArrivalForest, spruceVisibility } from './arrivalForest';
import { woodlandHeight } from './woodlandTerrain';

function checkSolid(geometry: THREE.BufferGeometry) {
  const position = geometry.getAttribute('position');
  const tint = geometry.getAttribute('alpineTint');
  expect(tint.itemSize).toBe(4);
  expect(tint.count).toBe(position.count);
  expect(position.array.every(Number.isFinite)).toBe(true);
  expect(tint.array.every(Number.isFinite)).toBe(true);
  expect(geometry.index?.array.every((i) => i < position.count)).toBe(true);
  geometry.computeBoundingBox();
  const size = geometry.boundingBox!.getSize(new THREE.Vector3());
  expect(Math.min(size.x, size.y, size.z)).toBeGreaterThan(0.1);
  expect(geometry.hasAttribute('uv')).toBe(false);
}

// Project triangle edges onto a cylinder around the clearing and sample the
// outline every degree. Binning vertices alone misses edges crossing a bin.
function skyline(mesh: THREE.BufferGeometry) {
  const { degToRad, radToDeg } = THREE.MathUtils;
  const pos = mesh.getAttribute('position');
  const index = mesh.index!.array;
  const bearing = new Float64Array(pos.count), rise = new Float64Array(pos.count);
  const heights = new Float64Array(360);
  for (let i = 0; i < pos.count; i++) {
    const x = pos.getX(i), z = pos.getZ(i);
    bearing[i] = radToDeg(Math.atan2(x, z));
    rise[i] = pos.getY(i) / Math.hypot(x, z);
  }
  for (let i = 0; i < index.length; i++) {
    const a = index[i], b = index[i % 3 === 2 ? i - 2 : i + 1];
    if (rise[a] <= 0 && rise[b] <= 0) continue;
    let start = bearing[a], end = bearing[b];
    if (end - start > 180) start += 360;
    if (start - end > 180) end += 360;
    for (let angle = Math.ceil(Math.min(start, end)); angle <= Math.max(start, end); angle++) {
      // Intersect the edge with the vertical plane at this bearing.
      const slope = start === end ? Math.max(rise[a], rise[b]) :
        (rise[a] * Math.sin(degToRad(end - angle)) + rise[b] * Math.sin(degToRad(angle - start))) /
          Math.sin(degToRad(end - start));
      const k = (angle + 360) % 360;
      heights[k] = Math.max(heights[k], Math.atan(slope));
    }
  }
  return heights;
}

describe('solid alpine village', () => {
  it('keeps the left spruce at the old cutoff and fades it against the shifted stage', () => {
    const root = new THREE.Vector3(-10.8, -4.4, 6.85);
    const visible = (angle: number, shift = 4.4) => {
      const a = THREE.MathUtils.degToRad(angle);
      const eye = new THREE.Vector3(27.9 * Math.sin(a), 1.05, 27.9 * Math.cos(a));
      const stage = new THREE.Vector3(-shift * Math.cos(a), 0, shift * Math.sin(a));
      return spruceVisibility(eye, stage, root, 5.89, 6.8);
    };
    expect(visible(-17)).toBe(1);
    expect(visible(-19)).toBe(1);
    expect(visible(-35, 0)).toBe(1);
    expect(visible(-35)).toBe(0);
    expect(visible(-90)).toBe(1);
    let previous = 1;
    for (let angle = -19; angle >= -35; angle -= 0.25) {
      const current = visible(angle);
      expect(current).toBeLessThanOrEqual(previous);
      expect(previous - current).toBeLessThan(0.06);
      previous = current;
    }
  });

  it('preserves low or distant trees that clear the line of sight', () => {
    const eye = new THREE.Vector3(0, 1, 22);
    const stage = new THREE.Vector3();
    const root = new THREE.Vector3(0, -4.5, 12);
    expect(spruceVisibility(eye, stage, root, 2, 2)).toBe(1);
    expect(spruceVisibility(eye, stage, root, 6, 6)).toBe(0);
    eye.y = 8;
    expect(spruceVisibility(eye, stage, root, 6, 6)).toBe(1);
    root.z = -12;
    expect(spruceVisibility(eye, stage, root, 12, 8)).toBe(1);
  });

  it.each([true, false])('keeps separate snowy summits at different depths (low spec %s)', (lowSpec) => {
    const mesh = buildAlpinePeaks(lowSpec);
    checkSolid(mesh);
    const position = mesh.getAttribute('position');
    // Follow connected triangles, so one ring with varying radii cannot pass.
    const parent = Int32Array.from({ length: position.count }, (_, i) => i);
    const root = (i: number) => {
      while (parent[i] !== i) i = parent[i] = parent[parent[i]];
      return i;
    };
    const faces = mesh.index!.array;
    for (let i = 0; i < faces.length; i += 3) {
      const a = root(faces[i]);
      parent[root(faces[i + 1])] = a;
      parent[root(faces[i + 2])] = a;
    }
    const summits = new Map<number, number>();
    for (let i = 0; i < position.count; i++) {
      const key = root(i);
      const top = summits.get(key);
      if (top === undefined || position.getY(i) > position.getY(top)) summits.set(key, i);
    }
    const ranges = [...summits.values()].map((i) => Math.hypot(position.getX(i), position.getZ(i)));
    expect(ranges.filter((d) => d < 145).length).toBeGreaterThan(6);
    expect(ranges.filter((d) => d > 160).length).toBeGreaterThan(6);
    expect(mesh.getAttribute('alpineTint').array.some((v, i) => i % 4 === 2 && v > 0.16)).toBe(true);
    mesh.dispose();
  });

  it('retains the same mountain skyline with the smaller mobile mesh', () => {
    const desktop = buildAlpinePeaks(false), mobile = buildAlpinePeaks(true);
    const full = skyline(desktop), lite = skyline(mobile);
    expect(mobile.index!.array).toBeInstanceOf(Uint16Array);
    expect(mobile.index!.count).toBeLessThan(desktop.index!.count / 2);
    expect(Math.min(...lite)).toBeGreaterThan(0);
    const differences = full.map((h, i) => Math.abs(lite[i] - h));
    expect(Math.max(...differences)).toBeLessThan(THREE.MathUtils.degToRad(1));
    mobile.dispose();
    desktop.dispose();
  });

  it.each(['near', 'grove', 'ridge'] as const)('uses volumetric branches at %s distance', (detail) => {
    const shapes = new Set<number>();
    for (let i = 0; i < 4; i++) {
      const geo = buildSpruce(i, detail);
      checkSolid(geo);
      expect(geo.getAttribute('normal').array.every(Number.isFinite)).toBe(true);
      const bounds = geo.boundingBox!;
      expect(bounds.min.y).toBeLessThan(0);
      expect(bounds.max.y).toBeCloseTo(1, 1);
      shapes.add(bounds.max.x);
      geo.dispose();
    }
    expect(shapes.size).toBe(4);
  });

  it('keeps all eight roof styles outside the orbit, with real window panes and flues', () => {
    for (let style = 0; style < 8; style++) {
      const lights: number[] = [];
      const site = cottageLayout({ x: 25, z: -14, style, size: 14.4 });
      const { geometry, chimney } = buildChalet(site, lights, false);
      checkSolid(geometry);
      const cabin = geometry.getAttribute('cabinLocal');
      expect(cabin.count).toBe(geometry.getAttribute('position').count);
      expect(cabin.array.every(Number.isFinite)).toBe(true);
      const materials = geometry.getAttribute('alpineTint');
      expect(materials.array.some((v, i) => i % 4 === 3 && v < 0)).toBe(true);
      expect(materials.array.some((v, i) => i % 4 === 3 && v > 0)).toBe(true);
      const pos = geometry.getAttribute('position');
      for (let i = 0; i < pos.count; i++) {
        if (Math.hypot(pos.getX(i), pos.getZ(i)) < 28.5) throw Error('Building intrudes into orbit');
      }
      expect(chimney[1]).toBeCloseTo(geometry.boundingBox!.max.y, 3);
      expect(lights.length % 4).toBe(0);
      expect(lights.some((v, i) => i % 4 === 3 && v < 0)).toBe(true);
      geometry.dispose();
    }
  });

  it('reduces close branch detail on mobile, preserving the tree height', () => {
    const full = buildSpruce(0, 'near'),
      phone = buildSpruce(0, 'near', true);
    expect(phone.index!.count).toBeLessThan(full.index!.count);
    full.computeBoundingBox();
    phone.computeBoundingBox();
    expect(phone.boundingBox!.max.y).toBeCloseTo(full.boundingBox!.max.y, 2);
    full.dispose();
    phone.dispose();
  });

  it('switches both camera modes without an image loader or rebillboarding the houses', () => {
    const forest = createArrivalForest('moonlit-clearing', true);
    const homes = forest.group.children.filter((c) => c.name.startsWith('Chalet '));
    expect(homes).toHaveLength(20);
    const woods = forest.group.getObjectByName('Cinema valley forest')!;
    const mountain = forest.group.getObjectByName('Alpine ridgeline')!;
    const snowman = forest.group.getObjectByName('Village snowman') as THREE.Mesh;
    checkSolid(snowman.geometry);
    const { x, y, z } = snowman.position;
    expect(y).toBeCloseTo(woodlandHeight(x, z));
    expect(snowman.geometry.boundingBox!.min.y).toBeLessThan(0);
    expect(snowman.geometry.boundingBox!.max.y).toBeLessThan(3);
    expect(x).toBeGreaterThan(7);
    expect(woods.visible).toBe(false);
    forest.setTheme('woodland-cabin');
    expect(woods.visible).toBe(true);
    expect(forest.group.getObjectByName('Village snowman')).toBe(snowman);
    expect(mountain.scale.y).toBeLessThan(1);
    expect(homes.every((h) => h.visible && h.parent === forest.group)).toBe(true);
    forest.setTheme('moonlit-clearing');
    expect(mountain.scale.y).toBe(1);
    forest.dispose();
  });

  it('emits staggered rising smoke from individual chimney mouths', () => {
    const forest = createArrivalForest('woodland-cabin', true);
    const smoke = forest.group.getObjectByName('Chimney smoke') as THREE.Sprite;
    const source = smoke.geometry.getAttribute('smokeSource');
    const seeds = smoke.geometry.getAttribute('puffSeed');
    expect(source.count).toBe(smoke.count);
    expect(seeds.count).toBe(source.count);
    const sources = new Map<number, Set<number>>();
    for (let i = 0; i < source.count; i++) {
      const x = source.getX(i);
      const phases = sources.get(x) ?? new Set<number>();
      phases.add(seeds.getX(i));
      sources.set(x, phases);
      expect(seeds.getY(i)).toBeGreaterThan(0);
      expect(source.getY(i)).toBeGreaterThan(woodlandHeight(x, source.getZ(i)) + 4);
    }
    expect(sources.size).toBe(8);
    expect([...sources.values()].every((phases) => phases.size >= 10)).toBe(true);
    forest.dispose();
  });
});
