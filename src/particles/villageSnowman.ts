import * as THREE from 'three/webgpu';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';

type Point = [number, number, number];

// Local +Z is the face. Merge the cut coal, twigs and knitted pieces with
// the snowballs so the whole figure can share one draw and one shadow.
export function buildSnowman(lowSpec: boolean) {
  const pieces: THREE.BufferGeometry[] = [];
  const snow = 0xf2f7ff, coal = 0x1a1724, twig = 0x5e342b;
  const red = 0xde2032, wine = 0x9a1326, cream = 0xffeed2;
  const sides = lowSpec ? 16 : 26;
  function add(g: THREE.BufferGeometry, hex: number, isSnow = false) {
    const c = new THREE.Color(hex);
    const pos = g.getAttribute('position');
    const tints = new Float32Array(pos.count * 4);
    for (let i = 0; i < pos.count; i++) {
      const y = pos.getY(i);
      const shade = isSnow ? 1 - 0.37 * Math.exp(-(((y - 1.25) / 0.18) ** 2))
        - 0.24 * Math.exp(-(((y - 1.83) / 0.09) ** 2)) : 1;
      tints.set([c.r * shade, c.g * shade, c.b * shade, isSnow ? 1 : 0], i * 4);
    }
    g.deleteAttribute('uv');
    g.setAttribute('alpineTint', new THREE.BufferAttribute(tints, 4));
    pieces.push(g);
  }
  function ball(center: Point, size: Point, hex: number, tilt = 0) {
    const n = size[0] > 0.29 ? sides : 10;
    const geo = new THREE.SphereGeometry(1, n, Math.ceil(n * 0.7));
    geo.scale(...size).rotateZ(tilt).translate(...center);
    add(geo, hex, hex === snow);
  }
  function rod(a: Point, b: Point, start: number, end: number, hex: number) {
    const from = new THREE.Vector3(...a), to = new THREE.Vector3(...b);
    const axis = to.clone().sub(from);
    const g = new THREE.CylinderGeometry(end, start, axis.length(), 9);
    g.applyQuaternion(new THREE.Quaternion().setFromUnitVectors(new THREE.Vector3(0, 1, 0), axis.normalize()));
    const mid = from.lerp(to, 0.5);
    add(g.translate(mid.x, mid.y, mid.z), hex);
  }

  ball([0, 0.44, 0], [0.676, 0.598, 0.64], snow);
  ball([0, 1, 0], [0.51, 0.464, 0.49], snow);
  ball([-0.015, 1.62, 0.015], [0.438, 0.408, 0.42], snow);
  for (const [y, z] of [[1.084, 0.486], [0.868, 0.478], [0.63, 0.609]]) {
    ball([0, y, z], [0.056, 0.056, 0.038], coal);
  }
  // The eyes catch a tiny highlight from the lamp. Curve the smile along the cheek.
  for (const side of [-1, 1]) {
    const x = side * 0.164 - 0.015;
    ball([x, 1.699, 0.4], [0.051, 0.063, 0.043], coal);
    ball([x + 0.006, 1.718, 0.441], [0.013, 0.013, 0.011], cream);
    ball([side * 0.246 - 0.015, 1.582, 0.353], [0.066, 0.037, 0.026], 0xff9985);
  }
  for (let i = -2; i <= 2; i++) {
    ball([0.071 * i - 0.015, 1.472 + 0.013 * i * i, 0.406 - 0.003 * i * i], [0.022, 0.022, 0.022], coal);
  }
  rod([-0.015, 1.61, 0.381], [-0.074, 1.582, 0.721], 0.083, 0.009, 0xff721e);

  // A slouching bobble hat with a folded brim and contrasting knit stripes.
  const hat = (r: number, top: number, y: number, h: number, hex: number) => {
    const g = new THREE.CylinderGeometry(top, r, h, sides);
    g.translate(0, y, 0).rotateZ(-0.155).translate(-0.005, 1.849, 0);
    add(g, hex);
  };
  hat(0.437, 0.417, 0, 0.148, wine);
  hat(0.418, 0.41, 0.049, 0.032, cream);
  hat(0.397, 0.293, 0.158, 0.217, red);
  hat(0.373, 0.353, 0.126, 0.037, cream);
  ball([0.043, 2.068, 0], [0.309, 0.159, 0.3], red, -0.14);
  ball([0.149, 2.258, 0.017], [0.133, 0.131, 0.132], cream);

  // A scarf wrapped around the neck. The tail follows the belly and ends in tassels.
  ball([0, 1.321, 0], [0.468, 0.142, 0.456], wine, -0.07);
  ball([0, 1.374, 0], [0.47, 0.101, 0.455], red, 0.038);
  const tail = (x: number, y: number, z: number, h: number, hex: number) => {
    const g = new THREE.BoxGeometry(0.199, h, 0.084);
    add(g.rotateX(-0.16).rotateZ(0.137).translate(x, y, z), hex);
  };
  tail(0.286, 1.044, 0.406, 0.558, red);
  tail(0.262, 0.856, 0.44, 0.048, cream);
  tail(0.254, 0.792, 0.452, 0.019, cream);
  for (let i = 0; i < 5; i++) {
    const x = 0.164 + i * 0.041;
    rod([x, 0.78, 0.45], [x - 0.01, 0.68 + (i % 2) * 0.026, 0.48], 0.014, 0.012, wine);
  }
  for (const side of [-1, 1]) {
    const y = side < 0 ? 1.59 : 1.19;
    const elbow: Point = [side * 0.731, y - 0.22, 0.015];
    const wrist: Point = [side * 0.913, y, 0.104];
    rod([side * 0.37, 1.055, 0], elbow, 0.05, 0.039, twig);
    rod(elbow, wrist, 0.041, 0.032, twig);
    ball([side * 0.959, y + 0.085, 0.127], [0.117, 0.175, 0.112], red, -0.46 * side);
    ball([side * 0.842, y + 0.083, 0.174], [0.057, 0.086, 0.059], red, 0.47 * side);
    ball([side * 0.886, y - 0.044, 0.099], [0.129, 0.055, 0.118], cream, -0.46 * side);
  }
  const result = mergeGeometries(pieces);
  for (const g of pieces) g.dispose();
  return result;
}
