import * as T from 'three/webgpu';
import { batch, cloth, contact, mist, oval, paint, part } from './craft';
import { exp, positionLocal, vec3, normalView, positionViewDirection, sin, uv } from 'three/tsl';
import { beads, seed, v, wire } from './geometry';
import { ease, lensPath } from './score';
import { liftOff, parcelDistance } from './filmScore';

const yaw = lensPath(0).yaw;
const axis = v(0, 1, 0);
function local(x: number, y: number, z: number) {
  return v(x, y, z).applyAxisAngle(axis, yaw);
}
const centre = local(0, 0, parcelDistance);
const path = new T.CatmullRomCurve3([
  local(0, 0.93, parcelDistance),
  local(-0.04, 1.48, 15.84),
  local(0.13, 2.51, 15.32),
  local(1.17, 3.58, 13.64),
  local(1.28, 4.82, 10.35),
  local(-0.62, 6.01, 6.09),
  local(-5.3, 7.78, 0.7),
  v(-10.84, 7.09, -7.11),
  v(-12, 6.1, -10),
]);
export function launchPoint(act: number) {
  return path.getPoint(
    0.36 * ease(0.35, liftOff, act + liftOff) + 0.64 * Math.max(0, 1 + act / (liftOff - 0.35))
  );
}

// A curled strip of satin with a shallow concave cross-section and two braided edges.
function silk(parent: T.Group, points: T.Vector3[], width: number, m: T.Material, edge: T.Material) {
  const curve = new T.CatmullRomCurve3(points);
  const geo = new T.PlaneGeometry(1, 1, 52, 8);
  const position = geo.getAttribute('position');
  const rims: T.Vector3[][] = [[], []];
  for (let i = 0; i <= 52; i++) {
    const u = i / 52,
      c = curve.getPoint(u),
      dir = curve.getTangent(u);
    const twist = 0.73 * Math.sin(5.1 * u) + 0.25 * Math.sin(9.2 * u);
    const side = v(-dir.z * 0.64, twist, 1);
    side.addScaledVector(dir, -side.dot(dir)).normalize();
    const n = side.clone().cross(dir);
    for (let j = 0; j <= 8; j++) {
      const w = j / 4 - 1;
      const p = c
        .clone()
        .addScaledVector(side, w * width * (0.4 + 0.66 * Math.sin(Math.PI * u) ** 0.58))
        .addScaledVector(n, 0.044 * w * w + 0.012 * Math.cos(7 * w + 4 * u) * (1 - Math.sin(Math.PI * u)));
      position.setXYZ(j * 53 + i, p.x, p.y, p.z);
      if (!j || j === 8) rims[j ? 1 : 0].push(p);
    }
  }
  geo.computeVertexNormals();
  parent.add(new T.Mesh(geo, m));
  for (const rim of rims) parent.add(wire(rim, 0.004, edge));
}

// A continuous lacquer frieze wraps the curved case. The tiny firs follow the
// same skyline through the seam, including on the reflected side of the lake.
function winterFrieze() {
  const canvas = document.createElement('canvas');
  const w = (canvas.width = 2048),
    h = (canvas.height = 256);
  const ctx = canvas.getContext('2d')!;
  const rand = seed(12398);
  const sky = ctx.createLinearGradient(0, 0, 0, h);
  for (const [d, c] of [
    [0, '#071429'],
    [0.28, '#102850'],
    [0.67, '#205d71'],
    [0.88, '#164255'],
    [1, '#050e23'],
  ] as const)
    sky.addColorStop(d, c);
  ctx.fillStyle = sky;
  ctx.fillRect(0, 0, w, h);
  for (let x = 0; x < w; x++) {
    ctx.fillStyle = 'rgba(181,236,246,' + rand() * 0.04 + ')';
    ctx.fillRect(x, 0, 1, h);
  }
  for (let i = 0; i < 360; i++) {
    const x = rand() * w,
      y = 18 + rand() * 142,
      r = 0.68 + rand() ** 6 * 3.9;
    ctx.fillStyle = i % 3 ? '#f6cf8c' : '#c7f1ff';
    ctx.beginPath();
    for (let j = 0; j < 8; j++) {
      const a = (j * Math.PI) / 4,
        k = j % 2 ? r * 0.29 : r;
      ctx.lineTo(x + Math.cos(a) * k, y + Math.sin(a) * k * 1.52);
    }
    ctx.fill();
  }
  for (let plane = 0; plane < 3; plane++) {
    const hill = (x: number) =>
      163 + plane * 26 + Math.sin((x * Math.PI) / 128 + plane * 2) * 12 + Math.cos((x * Math.PI) / 256) * 14;
    ctx.fillStyle = ['#327286', '#163450', '#081b34'][plane];
    ctx.strokeStyle = ['#b9cbd6', '#bb965c', '#a78257'][plane];
    ctx.lineWidth = 1.65;
    ctx.beginPath();
    for (let x = 0; x <= w; x += 4) ctx.lineTo(x, hill(x));
    ctx.lineTo(w, h);
    ctx.lineTo(0, h);
    ctx.fill();
    ctx.stroke();
    for (let x = 0; x < w; x += 4 + rand() * 17) {
      const y = hill(x) + 5,
        high = (15 + rand() ** 2 * 54) * (0.52 + plane * 0.29);
      ctx.beginPath();
      ctx.moveTo(x, y - high);
      for (const side of [1, -1]) {
        ctx.moveTo(x, y - high);
        for (let i = 1; i <= 4; i++) {
          const l = (high * i) / 4;
          ctx.lineTo(x + side * l * 0.205, y - high + l);
          ctx.lineTo(x + side * l * 0.066, y - high + l * 0.77);
        }
        ctx.lineTo(x, y);
      }
      ctx.fill();
      if (plane === 2 && high > 38) {
        ctx.fillStyle = '#e3c38b';
        ctx.fillRect(x - 1, y - high - 1, 2.6, 2.6);
        ctx.fillStyle = '#081b34';
      }
    }
  }
  const map = new T.CanvasTexture(canvas);
  map.colorSpace = T.SRGBColorSpace;
  map.anisotropy = 8;
  return new T.MeshStandardMaterial({ map, roughness: 0.38, metalness: 0.21 });
}

// Broad silk glints with thin cool highlights at the folds. Both cameras
// evaluate their own reflected light direction, even inside the ice pass.
function moonSilk() {
  const mat = new T.MeshStandardNodeMaterial({
    color: 0xd7a25f,
    roughness: 0.34,
    metalness: 0.6,
    side: T.DoubleSide,
  });
  const ray = positionViewDirection.negate().reflect(normalView);
  const fold = ray.x.add(ray.y.mul(0.36));
  const moon = exp(fold.add(0.56).abs().mul(-6.1)).mul(1.29);
  const sun = exp(fold.sub(0.33).abs().mul(-8.4)).mul(1.5);
  const rib = sin(uv().y.mul(172)).mul(0.035).add(0.965);
  mat.emissiveNode = vec3(0.61, 0.68, 0.78)
    .mul(moon)
    .add(vec3(1, 0.66, 0.29).mul(sun))
    .mul(rib);
  return mat;
}

export function keepsake(scene: T.Scene) {
  const root = new T.Group(),
    parcel = new T.Group(),
    lid = new T.Group(),
    base = new T.Group();
  root.position.copy(centre);
  root.rotation.y = yaw;
  parcel.rotation.y = -0.11;
  root.add(parcel);
  parcel.add(base, lid);
  scene.add(root);
  const velvet = cloth(0x11294c),
    lining = cloth(0x551528);
  const foil = paint(0xebb765, 0.25, 0.46);
  foil.emissive.setHex(0x462913);
  const satin = moonSilk(),
    braid = paint(0xffdfa3, 0.38, 0.22);
  const turn = (g: T.Group, m: T.Material, points: number[][]) =>
    part(
      g,
      new T.LatheGeometry(
        points.map(([r, y]) => new T.Vector2(r, y)),
        128
      ),
      m,
      0,
      0,
      0
    );
  function hoop(g: T.Group, y: number, r: number, thick: number, m: T.Material = foil) {
    const ring = part(g, new T.TorusGeometry(r, thick, 10, 144), m, 0, y, 0);
    ring.rotation.x = -Math.PI / 2;
  }
  turn(base, velvet, [
    [0, 0.012],
    [0.91, 0.012],
    [0.974, 0.023],
    [0.99, 0.055],
    [0.99, 0.916],
    [0.978, 0.942],
    [0.92, 0.942],
  ]);
  part(base, new T.CylinderGeometry(0.995, 0.995, 0.803, 144, 1, true, Math.PI), winterFrieze(), 0, 0.477, 0);
  turn(base, lining, [
    [0.92, 0.942],
    [0.905, 0.918],
    [0.905, 0.67],
    [0, 0.67],
  ]);
  for (const [y, r, b] of [
    [0.048, 0.982, 0.017],
    [0.085, 0.995, 0.009],
    [0.119, 0.995, 0.004],
    [0.842, 0.995, 0.005],
    [0.879, 0.995, 0.014],
    [0.94, 0.952, 0.027],
  ])
    hoop(base, y, r, b);
  const core = new T.MeshBasicNodeMaterial();
  const distance = positionLocal.xz.dot(positionLocal.xz);
  core.colorNode = vec3(0.19, 0.029, 0.016).add(vec3(4.1, 1.49, 0.29).mul(exp(distance.mul(-9))));
  part(base, new T.CylinderGeometry(0.905, 0.905, 0.014, 96), core, 0, 0.7, 0);
  turn(lid, velvet, [
    [0, -0.121],
    [1, -0.121],
    [1.04, -0.115],
    [1.054, -0.087],
    [1.054, 0.069],
    [1.038, 0.114],
    [0.994, 0.139],
    [0.92, 0.148],
    [0, 0.148],
  ]);
  for (const [y, r, b] of [
    [-0.107, 1.039, 0.019],
    [-0.069, 1.055, 0.005],
    [0.068, 1.055, 0.006],
    [0.117, 1.027, 0.016],
    [0.148, 0.88, 0.008],
  ])
    hoop(lid, y, r, b);
  // A gilt lining catches the first light as the lid turns over.
  part(lid, new T.CylinderGeometry(0.965, 0.965, 0.005, 96), lining, 0, -0.123, 0);
  for (const radius of [0.864, 0.9, 0.384]) hoop(lid, -0.127, radius, 0.008);
  for (let i = 0; i < 16; i++) {
    const a = (i * Math.PI) / 8,
      r = i % 2 ? 0.27 : 0.386;
    const spoke = part(lid, new T.OctahedronGeometry(1), foil, r * Math.sin(a), -0.132, r * Math.cos(a));
    spoke.scale.set(i % 2 ? 0.022 : 0.053, 0.012, r * 0.96);
    spoke.rotation.y = a;
  }
  const seam = new T.MeshBasicMaterial({ color: 0xffcd87 });
  hoop(base, 0.932, 0.991, 0.008, seam);
  for (let i = 0; i < 56; i++) {
    const a = (i * Math.PI) / 28;
    const tile = oval(
      lid,
      foil,
      1.054 * Math.sin(a),
      0,
      1.054 * Math.cos(a),
      0.013,
      i % 2 ? 0.014 : 0.044,
      0.012
    );
    tile.rotation.y = a;
    if (!(i % 2))
      oval(lid, foil, 1.054 * Math.sin(a), 0, 1.054 * Math.cos(a), 0.032, 0.01, 0.012).rotation.y = a;
  }

  // Two folded loops, a smaller return loop, and loose tails over the lip.
  for (const s of [-1, 1]) {
    const lean = s > 0 ? 0.063 : 0;
    silk(
      lid,
      [
        v(0, 0.258, 0),
        v(s * 0.37, 0.53, 0.015),
        v(s * 0.68, 0.61 + lean, -0.033),
        v(s * 0.797, 0.427 + lean, 0.037),
        v(s * 0.6, 0.276, 0.153),
        v(s * 0.27, 0.23, 0.112),
        v(0, 0.267, 0.023),
      ],
      0.191,
      satin,
      braid
    );
    silk(
      lid,
      [
        v(0, 0.25, -0.06),
        v(s * 0.22, 0.49, -0.26),
        v(s * 0.499, 0.514, -0.39),
        v(s * 0.55, 0.336, -0.334),
        v(s * 0.28, 0.24, -0.263),
        v(0, 0.25, -0.105),
      ],
      0.127,
      satin,
      braid
    );
    silk(
      lid,
      [
        v(0, 0.28, 0.114),
        v(0.29 * s, 0.372, 0.37),
        v(0.51 * s, 0.228, 0.567),
        v(0.766 * s, 0.177, 0.708),
        v(0.849 * s, 0.079, 0.772),
        v(0.94 * s, -0.14 - lean, 0.815),
        v(1.028 * s, -0.21 - lean, 0.748),
      ],
      0.155,
      satin,
      foil
    );
  }
  for (let i = 0; i < 4; i++) {
    const band = new T.Group();
    band.rotation.y = (i * Math.PI) / 2;
    base.add(band);
    for (const [radius, y, height, mat] of [
      [1.001, 0.474, 0.91, foil],
      [1.005, 0.474, 0.91, velvet],
    ] as const)
      part(
        band,
        new T.CylinderGeometry(
          radius,
          radius,
          height,
          16,
          1,
          true,
          mat === foil ? -0.093 : -0.078,
          mat === foil ? 0.186 : 0.156
        ),
        mat,
        0,
        y,
        0
      );
    const cross = part(
      lid,
      new T.CylinderGeometry(1.058, 1.058, 0.211, 16, 1, true, -0.09, 0.18),
      foil,
      0,
      0,
      0
    );
    cross.rotation.y = band.rotation.y;
    const strip = part(lid, new T.PlaneGeometry(0.194, 1.02), satin, 0, 0.156, 0);
    strip.position.set(0.51 * Math.sin(band.rotation.y), 0.156, 0.51 * Math.cos(band.rotation.y));
    strip.rotation.set(-Math.PI / 2, band.rotation.y, 0, 'YXZ');
  }
  oval(lid, satin, 0, 0.312, 0.112, 0.158, 0.142, 0.189);
  // A faceted compass clasp foreshadows the star released from the box.
  const jewel = paint(0x064662, 0.18, 0.37);
  oval(base, foil, 0, 0.53, 1.014, 0.198, 0.198, 0.034);
  oval(base, jewel, 0, 0.53, 1.032, 0.174, 0.174, 0.039);
  part(base, new T.TorusGeometry(0.162, 0.006, 8, 72), braid, 0, 0.53, 1.053);
  for (let i = 0; i < 8; i++) {
    const ray = part(base, new T.OctahedronGeometry(1), i % 2 ? foil : braid, 0, 0.53, 1.073);
    const a = (i * Math.PI) / 4,
      length = i % 2 ? 0.095 : 0.183;
    ray.scale.set(0.031, length * 0.52, 0.018);
    ray.position.x = length * 0.52 * Math.sin(a);
    ray.position.y += length * 0.52 * Math.cos(a);
    ray.rotation.z = -a;
  }
  oval(base, seam, 0, 0.53, 1.103, 0.032);
  batch(lid);
  batch(base);
  contact(root, 0, 0.009, 0, 3.19, 3.19, 0.87);
  const glow = mist(root, 0, 1.15, 0.04, 3.4, 3.31, 0, 0xffb24b);
  const flare = mist(root, 0, 0.94, 1.08, 3.6, 0.218, 0, 0xffd898);
  const gleam = mist(parcel, 0, 0.53, 1.126, 0.72, 0.72, 0.43, 0xffd18d);
  const rng = seed(1724),
    mat = new T.Matrix4();
  const flecks = Array.from({ length: 280 }, () => [rng(), rng() * Math.PI * 2, rng(), rng()]);
  const gold = beads(
    flecks.map((_, i) => [v(), 0.01, new T.Color(i % 4 ? 4 : 2.2, 1.91, 0.64)]),
    0
  );
  gold.frustumCulled = false;
  root.add(gold);
  return (camera: T.PerspectiveCamera, t: number, clock: number) => {
    root.visible = t < 2.58;
    if (t >= liftOff) return;
    const move = ease(0.89, 3.07, t);
    const float = 0.02 * Math.sin(clock * 1.12) * (1 - ease(0.1, 1, t));
    const altitude = 1.47 + 0.2 * float + 1.97 * ease(0.69, 1.8, t) - 2.41 * ease(1.83, liftOff, t);
    const z = 21.48 + float - 6.98 * move - 0.36 * ease(0, 0.85, t) * (1 - move);
    camera.position.copy(local(0, altitude, z));
    const tilt =
      -0.111 + 0.328 * ease(0.62, 1.81, t) - (0.217 - Math.atan2(0.8, 14.5)) * ease(1.91, liftOff, t);
    camera.lookAt(local(0, altitude + Math.tan(tilt) * 4, z - 4));
    camera.updateMatrixWorld();
    const f = ease(0.21, 1.27, t);
    lid.position.set(
      1.89 * f,
      1.067 - 0.064 * ease(0, 0.18, t) + f * 0.246 + 1.03 * Math.sin(Math.PI * f),
      -0.45 * f
    );
    lid.rotation.set(-f * 0.53, 0.33 * f, -f * 1.21);
    const light = ease(0.15, 0.47, t) * (1 - ease(0.64, 1.61, t));
    const pulse = 0.5 + 0.5 * Math.sin(clock * 1.96);
    seam.color.setRGB(2.1 + 1.6 * pulse + 6 * light, 1.1 + 0.65 * pulse + 2.8 * light, 0.36 + 0.75 * light);
    gleam.material.opacity = 0.21 + 0.34 * pulse + light;
    glow.material.opacity = light * 1.52;
    flare.material.opacity = 0.055 + 0.041 * Math.sin(clock * 2) + light;
    const wake = ease(0.22, 0.54, t);
    flecks.forEach(([u, a, w, q], i) => {
      const k = Math.max(0, t - 0.22 - 0.48 * u);
      const burst = i < 178;
      const r = burst ? k * (0.48 + 2 * w) : 1.07 + w * 0.91;
      const y = burst
        ? 1 + k * (1.65 + q * 2.57) - 2.27 * k * k
        : 0.04 + 1.93 * q + 0.118 * Math.sin(clock + a * 6);
      const alpha = burst ? wake * (1 - ease(0.54, 1.39, k)) : 1 - ease(0.43, 1.27, t);
      const size =
        (burst ? 0.019 : 0.008) * (0.31 + 0.68 * w) * alpha * (0.66 + 0.34 * Math.sin(a + clock * 3.4));
      mat
        .makeScale(size, size, size)
        .setPosition(Math.sin(a + 0.17 * clock) * r, y, Math.cos(a + 0.17 * clock) * r);
      gold.setMatrixAt(i, mat);
    });
    gold.instanceMatrix.needsUpdate = true;
  };
}
