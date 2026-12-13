import * as T from 'three/webgpu';
import { RoundedBoxGeometry } from 'three/addons/geometries/RoundedBoxGeometry.js';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { v, seed, wire } from './geometry';

export type Surface = T.Material;
export const paint = (color: number, roughness = 0.73, metalness = 0) =>
  new T.MeshStandardMaterial({ color, roughness, metalness });
export const brass = paint(0xd39b50, 0.3, 0.59);
export const shine = (r: number, g: number, b: number) =>
  new T.MeshBasicMaterial({ color: new T.Color(r, g, b) });
export const amber = shine(6, 2.7, 0.57);
export const wick = shine(9, 4, 1.28);

function surfaceGrain(kind: string) {
  const n = 512,
    rng = seed(786);
  const lattice = Float32Array.from({ length: n * n }, () => rng() - 0.5);
  function field(x: number, y: number, m: number) {
    const i = Math.floor(x),
      j = Math.floor(y);
    const at = (p: number, q: number) => lattice[(p & (m - 1)) + n * (q & (m - 1))];
    return T.MathUtils.lerp(
      T.MathUtils.lerp(at(i, j), at(i + 1, j), x - i),
      T.MathUtils.lerp(at(i, j + 1), at(i + 1, j + 1), x - i),
      y - j
    );
  }
  const bytes = new Uint8Array(4 * n * n);
  for (let i = 0; i < n * n; i++) {
    const x = i % n,
      y = Math.floor(i / n),
      u = x / n,
      f = y / n;
    const a = field(u * 8, f * 8, 8),
      b = field(u * 32, f * 32, 32),
      c = field(u * 128, f * 128, 128);
    const wave = f + 0.026 * a + 0.006 * b;
    const needle = Math.cos(2 * Math.PI * wave * 41);
    const fine = Math.sin(Math.PI * y * 0.5 + 1.4 * Math.cos(Math.PI * x * 0.25));
    const val =
      kind === 'timber'
        ? 173 + 61 * a + 30 * b + 31 * c + 24 * needle - 59 * Math.max(0, needle) ** 6 + 36 * lattice[i]
        : kind === 'stone'
          ? 179 + 110 * a + 79 * b + 72 * c + 83 * lattice[i] - 45 * Math.max(0, b + c - 0.34)
          : 212 + 18 * fine + 43 * lattice[i] + 23 * a + 19 * Math.sin(119.38 * u + 2.6 * Math.cos(76 * f));
    const grey = Math.min(255, Math.max(0, val));
    bytes.set([grey, grey, grey, 255], 4 * i);
  }
  const tex = new T.DataTexture(bytes, n, n);
  tex.wrapS = tex.wrapT = T.RepeatWrapping;
  tex.magFilter = T.LinearFilter;
  tex.minFilter = T.LinearMipmapLinearFilter;
  tex.generateMipmaps = true;
  tex.anisotropy = 4;
  tex.needsUpdate = true;
  return tex;
}
const wood = surfaceGrain('timber'),
  stone = surfaceGrain('stone'),
  fabric = surfaceGrain('weave');
function grainMaterial(map: T.Texture, color: number, roughness: number, depth: number) {
  return new T.MeshStandardMaterial({ map, bumpMap: map, bumpScale: depth, color, roughness });
}
export const oak = (color: number) => grainMaterial(wood, color, 0.5, 0.072);
export const slate = (color: number) => grainMaterial(stone, color, 0.83, 0.233);
export const cloth = (color: number) => grainMaterial(fabric, color, 0.92, 0.064);

const unit = new T.SphereGeometry(1, 16, 12),
  cube = new T.BoxGeometry();
export function part(
  parent: T.Object3D,
  geometry: T.BufferGeometry,
  mat: Surface,
  x: number,
  y: number,
  z: number
) {
  const mesh = new T.Mesh(geometry, mat);
  mesh.position.set(x, y, z);
  parent.add(mesh);
  return mesh;
}
export function box(
  parent: T.Object3D,
  mat: Surface,
  x: number,
  y: number,
  z: number,
  w: number,
  h: number,
  d: number,
  bevel = 0
) {
  if (bevel > 0) return part(parent, new RoundedBoxGeometry(w, h, d, 2, bevel), mat, x, y, z);
  const m = part(parent, cube, mat, x, y, z);
  m.scale.set(w, h, d);
  return m;
}
export function oval(
  parent: T.Object3D,
  mat: Surface,
  x: number,
  y: number,
  z: number,
  r: number,
  h = r,
  b = r
) {
  const m = part(parent, unit, mat, x, y, z);
  m.scale.set(r, h, b);
  return m;
}
export function rod(
  parent: T.Object3D,
  mat: Surface,
  x: number,
  y: number,
  z: number,
  rad: number,
  h: number,
  r2 = rad
) {
  return part(parent, new T.CylinderGeometry(r2, rad, h, 24), mat, x, y, z);
}
const radial = (dark = false) => {
  const canvas = document.createElement('canvas');
  canvas.width = canvas.height = 128;
  const ctx = canvas.getContext('2d')!;
  const gradient = ctx.createRadialGradient(64, 64, 0, 64, 64, 64);
  const stops = dark ? [1, 0.92, 0.73, 0.49, 0.23, 0.065, 0] : [1, 0.51, 0.205, 0.088, 0.036, 0.011, 0];
  stops.forEach((a, i) => gradient.addColorStop(i / 6, 'rgba(255,255,255,' + a + ')'));
  ctx.fillStyle = gradient;
  ctx.fillRect(0, 0, 128, 128);
  return new T.CanvasTexture(canvas);
};
const glowMap = radial(),
  contactMap = radial(true);
export function mist(
  parent: T.Object3D,
  x: number,
  y: number,
  z: number,
  w: number,
  h: number,
  strength: number,
  color = 0xff871c
) {
  const sprite = new T.Sprite(
    new T.SpriteMaterial({
      map: glowMap,
      color,
      transparent: true,
      depthWrite: false,
      opacity: strength,
      blending: T.AdditiveBlending,
    })
  );
  sprite.position.set(x, y, z);
  sprite.scale.set(w, h, 1);
  sprite.renderOrder = 5;
  parent.add(sprite);
  return sprite;
}
export function contact(
  parent: T.Object3D,
  x: number,
  y: number,
  z: number,
  w: number,
  h: number,
  opacity = 0.94
) {
  const mat = new T.MeshBasicMaterial({
    map: contactMap,
    color: 0x0e0202,
    depthWrite: false,
    transparent: true,
    opacity,
  });
  const g = part(parent, new T.PlaneGeometry(w, h), mat, x, y, z);
  g.rotation.x = -Math.PI * 0.5;
  return g;
}

export function bow(parent: T.Object3D, x: number, y: number, z: number, size: number, mat: Surface) {
  const root = new T.Group();
  root.position.set(x, y, z);
  root.scale.setScalar(size);
  parent.add(root);
  for (const sign of [-1, 1]) {
    const path = [
      v(),
      v(0.48 * sign, 0.27, 0),
      v(0.72 * sign, 0.31, -0.03),
      v(0.77 * sign, 0.1, 0.12),
      v(0.64 * sign, 0.03, 0.22),
      v(0.34 * sign, 0.035, 0.18),
      v(),
    ];
    root.add(wire(path, 0.122, mat));
    const tail = box(root, mat, 0.29 * sign, -0.38, -0.035, 0.277, 0.923, 0.064, 0.03);
    tail.rotation.z = 0.56 * sign;
  }
  oval(root, mat, 0, 0, 0.153, 0.22, 0.19, 0.16);
  return root;
}
// Merge static detail by material. Keep depth-sorted glass, glows and moving parts separate.
export function batch(root: T.Group) {
  root.updateWorldMatrix(true, true);
  const inverse = root.matrixWorld.clone().invert();
  const buckets = new Map<T.Material, T.Mesh[]>();
  root.traverse((m) => {
    if (
      !(m instanceof T.Mesh) ||
      m instanceof T.InstancedMesh ||
      m.material.transparent ||
      m.material.isNodeMaterial ||
      m.geometry.getAttribute('color')
    )
      return;
    if (!buckets.has(m.material)) buckets.set(m.material, []);
    buckets.get(m.material)!.push(m);
  });
  for (const [mat, meshes] of buckets) {
    if (meshes.length < 3) continue;
    if (meshes.every((m) => m.geometry === meshes[0].geometry)) {
      const instances = new T.InstancedMesh(meshes[0].geometry, mat, meshes.length);
      meshes.forEach((m, i) => {
        instances.setMatrixAt(i, inverse.clone().multiply(m.matrixWorld));
        m.removeFromParent();
      });
      root.add(instances);
      continue;
    }
    const parts = meshes.map((m) => {
      const g = m.geometry.index ? m.geometry.toNonIndexed() : m.geometry.clone();
      g.applyMatrix4(inverse.clone().multiply(m.matrixWorld));
      m.removeFromParent();
      return g;
    });
    const result = mergeGeometries(parts);
    if (!result) throw Error('Unable to merge room details');
    root.add(new T.Mesh(result, mat));
    for (const g of parts) g.dispose();
  }
}
