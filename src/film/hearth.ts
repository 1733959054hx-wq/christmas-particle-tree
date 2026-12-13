import { roomBounce } from './bounce';
import * as T from 'three/webgpu';
import { texture, uniform, positionLocal, sin, vec3 } from 'three/tsl';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import { KTX2Loader } from 'three/addons/loaders/KTX2Loader.js';
import { MeshoptDecoder } from 'three/addons/libs/meshopt_decoder.module.js';
import { Sprays, beads, seed, v, wire } from './geometry';
import { brass, mist, batch, box, shine, rod, paint, part } from './craft';
import { cabin } from './cabin';

export const lens = 1 / Math.tan(T.MathUtils.degToRad(18));
async function loadCrown(renderer: T.WebGPURenderer) {
  const loader = new KTX2Loader().detectSupport(renderer);
  try {
    const [model, lights] = await Promise.all([
      new GLTFLoader().setMeshoptDecoder(MeshoptDecoder).loadAsync('./scenes/crown.glb'),
      Promise.all(['window', 'fire', 'tree'].map((s) => loader.loadAsync('./scenes/' + s + '.ktx2'))),
    ]);
    const [windowLight, fire, tree] = lights.map((map) => {
      map.colorSpace = T.NoColorSpace;
      const rgb = texture(map).rgb;
      return rgb.mul(rgb).mul(4);
    });
    const flame = uniform(1),
      lamps = uniform(1);
    const mat = new T.MeshStandardNodeMaterial({ color: 0xffbe67, roughness: 0.245, metalness: 0.8 });
    mat.emissiveNode = windowLight.mul(0.28).add(fire.mul(flame)).add(tree.mul(lamps)).mul(0.68);
    model.scene.traverse((child) => {
      if (child instanceof T.Mesh) child.material = mat;
    });
    model.scene.position.y = 0.976;
    return { cap: model.scene, flame, lamps };
  } finally {
    loader.dispose();
  }
}

function ornamentMaterial(rgb: number, probe: T.CubeTexture, filigree: boolean) {
  const canvas = document.createElement('canvas');
  canvas.width = 512;
  canvas.height = 256;
  const c = canvas.getContext('2d')!;
  c.fillStyle = '#' + rgb.toString(16).padStart(6, '0');
  c.fillRect(0, 0, 512, 256);
  const random = seed(rgb);
  for (let i = 0; i < 18600; i++) {
    c.fillStyle = i % 3 === 0 ? 'rgba(255,204,143,.19)' : 'rgba(28,1,4,.26)';
    c.fillRect(random() * 512, random() * 256, 1, 1);
  }
  if (filigree) {
    c.strokeStyle = '#ffe5a2';
    c.lineWidth = 1.5;
    for (let i = 0; i < 12; i++) {
      c.save();
      c.translate(((i + 0.5) * 512) / 12, 128);
      for (let j = 0; j < 6; j++) {
        c.rotate(Math.PI / 3);
        c.beginPath();
        c.moveTo(0, 0);
        c.lineTo(0, 14);
        c.moveTo(-4, 9);
        c.lineTo(0, 6);
        c.lineTo(4, 9);
        c.stroke();
      }
      c.restore();
    }
    for (const y of [105, 110, 146, 151]) {
      c.beginPath();
      c.moveTo(0, y);
      c.lineTo(512, y);
      c.stroke();
    }
  }
  const map = new T.CanvasTexture(canvas);
  map.colorSpace = T.SRGBColorSpace;
  return new T.MeshStandardMaterial({
    map,
    roughness: filigree ? 0.31 : 0.205,
    metalness: 0.66,
    envMap: probe,
    envMapIntensity: 1.75,
  });
}

function fir(group: T.Group, probe: T.CubeTexture, clock: T.Node<'float'>) {
  const blownGlass = new T.SphereGeometry(1, 64, 48);
  const pine = new Sprays(),
    rng = seed(415);
  const ornaments = [
    ornamentMaterial(0xbd101e, probe, true),
    ornamentMaterial(0xb10912, probe, false),
    ornamentMaterial(0xe69b45, probe, false),
    ornamentMaterial(0xf1d895, probe, true),
  ];
  const wood = new T.Color(0x522a18),
    palette = [0x165638, 0x326935, 0x255135, 0x416a3e, 0x5e803d].map((c) => new T.Color(c));
  const lights: Parameters<typeof beads>[0] = [];
  function bulb(p: T.Vector3, s: number) {
    lights.push([p, s, new T.Color(3.2, 1.36, 0.32)]);
    if (p.z > -2.4 && rng() < 0.52) mist(group, p.x, p.y, p.z + 0.033, s * 17, s * 17, 0.39);
  }
  function leaf(a: T.Vector3, b: T.Vector3, detail: number) {
    pine.twig(a, b, 0.017, wood);
    const axis = b.clone().sub(a).normalize();
    const side = v(-axis.y, axis.x, 0).normalize();
    const c = palette[Math.floor(rng() * palette.length)];
    for (let j = 0; j < detail; j++) {
      const u = j / detail,
        base = a.clone().lerp(b, u);
      const len = (0.122 + 0.155 * rng()) * (1 - 0.47 * u);
      const end = base
        .clone()
        .addScaledVector(side.clone().applyAxisAngle(axis, 2.4 * j + rng() * 0.42), len);
      end.addScaledVector(axis, len * 0.69);
      end.y -= 0.027;
      pine.twig(base, end, detail > 42 ? 0.008 : 0.014, c, 0.18);
    }
  }
  function ornament(anchor: T.Vector3, r: number, type: number, lead: number) {
    if (Math.abs(anchor.x) < 0.44 && anchor.y > 1.12 && anchor.y < 2.24) return;
    const p = anchor.clone().sub(v(0, r + lead + 0.05, 0));
    part(group, blownGlass, ornaments[type], p.x, p.y, p.z).scale.setScalar(r);
    rod(group, brass, p.x, p.y + r, p.z, r * 0.205, 0.101, r * 0.191);
    const tie = anchor.clone().add(v(0.019, 0.038, 0));
    group.add(
      wire(
        [
          tie,
          anchor.clone().add(v(-0.045, 0.01, 0.024)),
          anchor.clone().sub(v(0.045, lead * 0.61, -0.023)),
          p.clone().add(v(0, r + 0.051, 0)),
        ],
        0.007,
        brass
      )
    );
  }
  const hooks: T.Vector3[][] = [];
  const axis = v(-0.6, 0, -2.5);
  pine.twig(v(axis.x, -4.16, axis.z), v(axis.x, 4.32, axis.z), 0.198, wood);
  for (let j = 0; j < 19; j++) {
    const q = j / 19,
      y = -2.67 + q * 6.89;
    const count = 16 - Math.round(10 * q);
    const tier: T.Vector3[] = [];
    if (j % 3 === 1 && j < 16) hooks.push(tier);
    for (let i = 0; i < count; i++) {
      const a = (i * Math.PI * 2) / count + j * 2.38 + rng() * 0.154;
      const outward = v(Math.sin(a), 0, Math.cos(a)),
        side = v(outward.z, 0, -outward.x);
      const len = (3.2 * (1 - q) ** 0.83 + 0.125) * (0.77 + rng() * 0.27);
      const start = v(axis.x, y, axis.z);
      const tip = start.clone().addScaledVector(outward, len);
      tip.y += len * (-0.17 + q * 0.18 + rng() * 0.11);
      if (tip.z > -1.91 && y < -1.95) tip.y = Math.max(-2.06, tip.y);
      if (Math.cos(a) > 0.08) tier.push(tip.clone().addScaledVector(outward, 0.19));
      const elbow = start.clone().lerp(tip, 0.62);
      elbow.y -= len * 0.076;
      if (tip.z > -1.91 && y < -1.95) elbow.y = Math.max(-2.24, elbow.y);
      pine.twig(start, elbow, 0.064, wood, 0.54);
      pine.twig(elbow, tip, 0.035, wood);
      for (let k = 0; k < 16; k++) {
        const t = 0.18 + 0.051 * k;
        const p = t < 0.62 ? start.clone().lerp(elbow, t / 0.62) : elbow.clone().lerp(tip, (t - 0.62) / 0.38);
        const b = p
          .clone()
          .addScaledVector(outward, 0.27 + rng() * 0.204)
          .addScaledVector(side, (k % 2 ? 1 : -1) * (0.32 + rng() * 0.31) * (1.14 - t * 0.57));
        b.y += 0.21 * (rng() - 0.349) + 0.116 * t;
        leaf(p, b, p.z > -1.61 ? 62 : 25);
        if (k > 6 && rng() < 0.16 && b.z > -2.9) bulb(b, 0.029 + rng() * 0.025);
      }
      if (tip.z > -2.65 && Math.hypot(tip.x, tip.y) > 1.54 && rng() < 0.41 && tip.y > -1.8 && q < 0.887)
        ornament(tip, 0.14 + rng() * 0.151, Math.floor(rng() * 4), 0.094 + rng() * 0.19);
    }
  }
  const branch = v(0.117, 1.679, 0.035);
  pine.twig(v(-0.62, 1.56, -2.5), branch, 0.061, wood, 0.46);
  for (let j = 0; j < 24; j++) {
    const root = branch.clone().add(v(0, 0, -j / 16));
    leaf(root, root.clone().add(v((j % 2 ? 1 : -1) * (0.35 + rng() * 0.42), rng() * 0.27 - 0.16, 0.37)), 64);
  }
  for (const [x, y, z, r, type] of [
    [-1.69, 0.29, -0.17, 0.36, 0],
    [1.45, -0.67, -0.58, 0.31, 1],
    [-0.81, -1.54, 0.25, 0.285, 2],
    [-1.61, 1.59, -0.48, 0.25, 2],
    [1.31, 1.11, -0.95, 0.223, 0],
  ]) {
    const hook = v(x, y + r + 0.27, z),
      base = v(axis.x, hook.y + 0.18, axis.z);
    pine.twig(base, hook, 0.044, wood, 0.24);
    for (let i = 0; i < 14; i++) {
      const p = base.clone().lerp(hook, 0.14 + i * 0.065);
      leaf(p, p.clone().add(v((i % 2 ? 1 : -1) * 0.33, rng() * 0.15, 0.31)), 52);
    }
    ornament(hook, r, type, 0.22);
  }
  // Scalloped chains follow the tips of each tier.
  const pearls: Parameters<typeof beads>[0] = [];

  for (const tier of hooks) {
    tier.sort((a, b) => a.x - b.x);
    for (let j = 1; j < tier.length; j++) {
      const a = tier[j - 1],
        b = tier[j];
      const count = Math.ceil(a.distanceTo(b) * 18);
      for (let k = 0; k < count; k++) {
        const u = k / count;
        const p = a.clone().lerp(b, u);
        p.y -= Math.min(0.401, count * 0.016) * 4 * u * (1 - u);
        p.z += Math.sin(u * Math.PI) * 0.16;
        const bright = k === count - 1;
        pearls.push([
          p,
          bright ? 0.035 : 0.021,
          bright ? new T.Color(3, 1.47, 0.32) : new T.Color(0.721, 0.356, 0.071),
        ]);
        if (bright) mist(group, p.x, p.y, p.z, 0.56, 0.56, 0.31);
      }
    }
  }
  group.add(beads(pearls));
  const mat = new T.MeshStandardMaterial({ vertexColors: true, roughness: 0.62 });
  // Cache the short falloff of the micro-lamps on the actual needles.
  // A twig contains four pairs of vertices. Sample it once, not once per frame.
  for (let i = 0; i < pine.xyz.length; i += 24) {
    let warmth = 0;
    for (const [p, r] of lights) {
      const dx = p.x - pine.xyz[i],
        dy = p.y - pine.xyz[i + 1],
        dz = p.z - pine.xyz[i + 2];
      const d2 = dx * dx + dy * dy + dz * dz;
      if (d2 < 0.281) warmth += (r * (0.281 - d2)) / (0.012 + d2);
    }
    if (warmth <= 0) continue;
    for (let k = i; k < i + 24; k += 3) {
      pine.tint[k] += 0.423 * warmth;
      pine.tint[k + 1] += 0.128 * warmth;
      pine.tint[k + 2] += 0.016 * warmth;
    }
  }
  const bulbs: T.InstancedMesh<T.BufferGeometry, T.Material> = beads(lights, 1);
  const silk = new T.MeshBasicNodeMaterial();
  silk.colorNode = vec3(1).mul(
    sin(clock.mul(1.78).add(positionLocal.x.mul(4.83)).add(positionLocal.y.mul(2.3)))
      .mul(0.225)
      .add(1)
  );
  bulbs.material.dispose();
  bulbs.material = silk;
  group.add(pine.mesh(mat), bulbs);
  const star = new T.Shape();
  for (let i = 0; i < 10; i++) {
    const a = (i * Math.PI) / 5,
      r = i % 2 ? 0.223 : 0.529;
    if (i === 0) star.moveTo(0, r);
    else star.lineTo(Math.sin(a) * r, Math.cos(a) * r);
  }
  star.closePath();
  const medallion = new T.Group();
  part(
    medallion,
    new T.ExtrudeGeometry(star, { depth: 0.084, bevelThickness: 0.017, bevelSize: 0.021, bevelSegments: 3 }),
    brass,
    0,
    0,
    -0.085
  );
  const corners = star.getPoints();
  const triangles: number[] = [];
  const tints: number[] = [];
  for (let i = 0; i < 10; i++) {
    triangles.push(
      0,
      0,
      0.239,
      corners[i].x,
      corners[i].y,
      0.024,
      corners[(i + 1) % 10].x,
      corners[(i + 1) % 10].y,
      0.024
    );
    const lit = i % 2 ? new T.Color(2.81, 1.24, 0.17) : new T.Color(0.72, 0.215, 0.016);
    tints.push(4.27, 2.1, 0.96, ...lit.toArray(), ...lit.toArray());
  }
  const glow = new T.BufferGeometry();
  glow.setAttribute('position', new T.Float32BufferAttribute(triangles, 3));
  glow.setAttribute('color', new T.Float32BufferAttribute(tints, 3));
  medallion.add(new T.Mesh(glow, new T.MeshBasicMaterial({ vertexColors: true, side: T.DoubleSide })));
  const starMesh = medallion;
  starMesh.position.set(axis.x, 4.51, axis.z);
  group.add(starMesh);
  mist(group, axis.x, 4.51, axis.z + 0.31, 2.4, 2.4, 0.76);
}
export async function createHearth(renderer: T.WebGPURenderer) {
  const scene = new T.Scene(),
    camera = new T.PerspectiveCamera(36, 1, 0.08, 60);
  scene.background = new T.Color(0x271315);
  const [{ cap, flame, lamps }, atlas] = await Promise.all([
    loadCrown(renderer),
    new T.TextureLoader().loadAsync('./scenes/cabin-light.png'),
  ]);
  const bounceLight = roomBounce(atlas, flame, lamps);
  const room = new T.Group();
  const clock = uniform(0);
  const hearth = cabin(room, clock);
  const key = new T.PointLight(0xffe1ab, 16, 8);
  key.position.set(-2.1, 2.33, 2.46);
  const fill = new T.PointLight(0xffbc65, 13, 8);
  fill.position.set(0.92, -2.5, 2.27);
  const rim = new T.DirectionalLight(0xbad8ff, 0.86);
  rim.position.set(3, 4, -4);
  scene.add(room, key, fill, rim, new T.HemisphereLight(0xffe4c4, 0xb65f42, 0.58));
  batch(room);
  bounceLight(room);
  const env = new T.CubeRenderTarget(256, { type: T.HalfFloatType });
  const probe = new T.CubeCamera(0.1, 44, env);
  probe.position.set(-0.4, 0.45, 0.85);
  const bounce = new T.Group();
  // Studio lights behind the lens are captured only in curved ornaments.
  const soft = shine(1.74, 1.149, 0.71);
  for (const x of [-5.2, -4.14, 3.85]) box(bounce, soft, x, 2.49, 5, 0.91, 3.9, 0.01);
  scene.add(bounce);
  probe.update(renderer, scene);
  scene.remove(bounce);
  const tree = new T.Group();
  scene.add(tree);
  fir(tree, env.texture, clock);
  const kicker = new T.SpotLight(0xffc387, 114, 23, Math.PI * 0.36, 0.8);
  kicker.position.set(4.7, 3.42, 3.45);
  kicker.target.position.set(-0.46, -1.32, -2.45);
  kicker.castShadow = true;
  kicker.shadow.mapSize.set(2048, 2048);
  kicker.shadow.normalBias = 0.018;
  kicker.shadow.bias = -0.00024;
  kicker.shadow.radius = 3;
  scene.add(kicker, kicker.target);
  const metal = paint(0xffbb5c, 0.23, 0.52);
  const loop = new T.Mesh(new T.TorusGeometry(0.088, 0.012, 12, 64), metal);
  loop.position.y = 1.22;
  loop.rotation.y = 0.42;
  tree.add(
    cap,
    loop,
    wire([v(0.025, 1.298, 0), v(0.012, 1.4, 0), v(0.117, 1.679, 0.035), v(0.108, 1.713, 0.016)], 0.007, metal)
  );
  for (const [y, r] of [
    [0.989, 0.204],
    [1.112, 0.184],
    [1.14, 0.092],
  ]) {
    const edge = new T.Mesh(new T.TorusGeometry(r, 0.006, 10, 128), metal);
    edge.rotation.x = Math.PI / 2;
    edge.position.y = y;
    tree.add(edge);
  }
  batch(tree);
  for (const group of [room, tree])
    group.traverse((mesh) => {
      if (mesh instanceof T.Mesh && mesh.material.isMeshStandardMaterial) {
        mesh.receiveShadow = true;
        mesh.castShadow = group === tree || mesh.material.roughness > 0.52;
      }
    });
  bounceLight(tree);
  kicker.shadow.autoUpdate = false;
  kicker.shadow.needsUpdate = true;
  return {
    scene,
    camera,
    dispose() {
      env.dispose();
      atlas.dispose();
      kicker.shadow.dispose();
    },
    frame(aspect: number, d: number, t: number, shift: number, beat = 0, cabin = 0) {
      clock.value = t;
      const yaw = cabin * T.MathUtils.clamp(-0.38 + (aspect - 1.78) * 0.44, -0.65, -0.12);
      camera.position.set(d * Math.sin(yaw), 0, d * Math.cos(yaw));
      camera.rotation.y = yaw;
      camera.setViewOffset(10000 * aspect, 10000, shift * 10000 * aspect, 0, 10000 * aspect, 10000);
      flame.value = 0.85 + 0.135 * Math.sin(6 * t) + 0.065 * Math.sin(14.6 * t);
      lamps.value = 0.75 + 0.14 * Math.sin(1.56 * t) + 0.14 * beat;
      hearth.intensity = 31 * flame.value;
    },
  };
}
