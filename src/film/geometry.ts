import * as T from 'three/webgpu';

export const v = (x = 0, y = 0, z = 0) => new T.Vector3(x, y, z);
export function seed(n: number) {
  return () => (n = (Math.imul(n, 1664525) + 1013904223) >>> 0) / 4294967296;
}
export function ball(parent: T.Object3D, p: T.Vector3, r: number, mat: T.Material) {
  const sphere = new T.Mesh(new T.SphereGeometry(r, 32, 20), mat);
  sphere.position.copy(p);
  parent.add(sphere);
  return sphere;
}
// Solid tapered twigs and needles, one buffer for the whole spray.
export class Sprays {
  xyz: number[] = [];
  tint: number[] = [];
  indices: number[] = [];
  twig(a: T.Vector3, b: T.Vector3, r: number, c: T.Color, tip = 0.12) {
    const axis = b.clone().sub(a).normalize();
    const side = axis
      .clone()
      .cross(Math.abs(axis.y) > 0.9 ? v(0, 0, 1) : v(0, 1, 0))
      .normalize()
      .multiplyScalar(r);
    const n = this.xyz.length / 3;
    for (let i = 0; i < 4; i++) {
      const j = n + 2 * i,
        k = n + 2 * ((i + 1) % 4);
      this.indices.push(j, k, j + 1, k, k + 1, j + 1);
      const p = side.clone().applyAxisAngle(axis, Math.PI * 0.5 * i);
      this.xyz.push(...a.clone().add(p).toArray(), ...b.clone().addScaledVector(p, tip).toArray());
      this.tint.push(c.r * 0.56, c.g * 0.56, c.b * 0.56, c.r, c.g, c.b);
    }
  }
  mesh(material: T.Material) {
    const g = new T.BufferGeometry();
    g.setAttribute('position', new T.Float32BufferAttribute(this.xyz, 3));
    g.setAttribute('color', new T.Float32BufferAttribute(this.tint, 3));
    g.setIndex(this.indices);
    g.computeVertexNormals();
    return new T.Mesh(g, material);
  }
}
export function beads(items: [T.Vector3, number, T.Color][], detail = 1) {
  const mesh = new T.InstancedMesh(
    new T.IcosahedronGeometry(1, detail),
    new T.MeshBasicMaterial(),
    items.length
  );
  const mat = new T.Matrix4();
  items.forEach(([p, r, c], i) => {
    mesh.setMatrixAt(i, mat.makeScale(r, r, r).setPosition(p));
    mesh.setColorAt(i, c);
  });
  return mesh;
}
export function wire(path: T.Vector3[], r: number, m: T.Material) {
  return new T.Mesh(
    new T.TubeGeometry(new T.CatmullRomCurve3(path), Math.min(256, path.length * 5), r, 8),
    m
  );
}
