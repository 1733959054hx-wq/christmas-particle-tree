import * as T from 'three/webgpu';
import { createSantaModelLibrary } from '../particles/santaModels';
import { v, beads } from './geometry';
import { stardust } from './stardust';
import { stride } from './gallop';
import { mist } from './craft';
import { takeoff, leave, ease } from './score';

// Keep the joints and local axes of the original models. Instancing at the
// leaves allows both lake passes to draw the nine articulated rigs together.
function articulatedBatch(group: T.Group) {
  const buckets = new Map<string, T.Mesh[]>();
  group.traverse((mesh) => {
    if (!(mesh instanceof T.Mesh)) return;
    const key = mesh.geometry.uuid + mesh.material.uuid;
    if (!buckets.has(key)) buckets.set(key, []);
    buckets.get(key)!.push(mesh);
  });
  const sets: { batch: T.InstancedMesh; sources: T.Mesh[] }[] = [];
  for (const sources of buckets.values()) {
    if (sources.length < 4) continue;
    const batch = new T.InstancedMesh(sources[0].geometry, sources[0].material, sources.length);
    batch.instanceMatrix.setUsage(T.DynamicDrawUsage);
    batch.frustumCulled = false;
    group.add(batch);
    for (const item of sources) item.visible = false;
    sets.push({ batch, sources });
  }
  return () => {
    group.updateMatrixWorld(true);
    for (const { batch, sources } of sets) {
      sources.forEach((m, i) => batch.setMatrixAt(i, m.matrixWorld));
      batch.instanceMatrix.needsUpdate = true;
    }
  };
}

function thread(parent: T.Group, count: number, width: number, power: number) {
  const geom = new T.PlaneGeometry(1, 1, count, 1);
  const pos = geom.getAttribute('position');
  const mesh = new T.Mesh(
    geom,
    new T.MeshBasicMaterial({ color: new T.Color(power, 0.59 * power, 0.17 * power), side: T.DoubleSide })
  );
  mesh.frustumCulled = false;
  parent.add(mesh);
  return (getPoint: (f: number) => T.Vector3) => {
    for (let k = 0; k <= count; k++) {
      const u = k / count;
      const p = getPoint(u),
        r = width;
      pos.setXYZ(k, p.x, p.y + r, p.z);
      pos.setXYZ(k + count + 1, p.x, p.y - r, p.z);
    }
    pos.needsUpdate = true;
  };
}

const arc = (x: number) =>
  v(
    x,
    4.18 + 3.87 * Math.exp(-((x / 13) ** 2)) - 0.38 * Math.sin(0.33 * x),
    -1.25 - 0.006 * x * x + 1.55 * Math.sin(x * 0.17)
  );
const noseAt = (time: number) => (time - takeoff) * 8.43 - 28;
export function nightFlight(scene: T.Scene) {
  const root = new T.Group(),
    rig = new T.Group();
  scene.add(root);
  root.add(rig);
  const library = createSantaModelLibrary();
  const sled = library.createSleigh();
  const deer = Array.from({ length: 9 }, (_, i) => library.createReindeer(i === 0, i % 2 === 1));
  rig.add(sled.group, ...deer.map((item) => item.group));

  const scrolls: Parameters<typeof beads>[0] = [];
  for (const z of [-0.662, 0.662]) {
    const gold = new T.Color(3.71, 1.71, 0.31);
    for (let j = 0; j < 37; j++) {
      const u = j / 36;
      scrolls.push([v(-1.106 + 2.21 * u, 0.28 - 0.53 * Math.sin(u * Math.PI), z), 0.021, gold]);
    }
    for (let j = -2; j <= 2; j++) {
      const a = j * 0.45;
      scrolls.push([v(a, 0.037 + Math.abs(a) * 0.176, z), j ? 0.037 : 0.065, gold]);
    }
  }
  sled.group.add(beads(scrolls));
  mist(sled.group, 0, 0.15, 0.641, 3.7, 2.33, 0.281);
  mist(sled.group, -0.9, -0.76, 0.66, 3.5, 0.44, 0.46);
  const key = new T.DirectionalLight(0xffcf8f, 3.15),
    rim = new T.DirectionalLight(0x96d6ff, 3.91);
  key.position.set(2, 7, 3);
  rim.position.set(-3, 4, -5);
  // The landscape is unlit. Keep the light set stable for the two cameras
  // even while the sleigh is offstage so that takeoff needs no new light graph.
  const fill = new T.HemisphereLight(0xffecdf, 0x87afff, 1.44);
  // The same lights also illuminate the gift at the beginning. Move the
  // key behind the team only while it crosses the aurora.
  const lantern = new T.PointLight(0xffaf5d, 0, 4.7);
  scene.add(key, rim, fill, lantern);
  const reins = [thread(root, 65, 0.01, 1.39), thread(root, 65, 0.009, 1.05)];
  mist(deer[0].group, ...deer[0].noseLocal.toArray(), 0.59, 0.59, 0.97, 0xff1712);
  mist(sled.group, ...sled.trailAnchorLocal.toArray(), 2.14, 1.14, 0.89, 0xffb527);
  const flare = mist(root, 0, 0, 0, 4.23, 1.69, 0.76, 0xffb74e);
  const lead = new T.Mesh(
    new T.IcosahedronGeometry(0.092, 2),
    new T.MeshBasicMaterial({ color: new T.Color(6, 3.7, 0.89) })
  );
  root.add(lead);
  const oldKey = key.position.clone();
  const bellGeometry = new T.SphereGeometry(0.032, 8, 6);
  const flanks = [-1, 1] as const;
  for (const d of deer) {
    for (const side of flanks) {
      const bell = new T.Mesh(bellGeometry, lead.material);
      bell.position.set(0.397, 0.158, side * 0.157);
      d.group.add(bell);
    }
  }
  const pack = articulatedBatch(rig);
  const beacon = new T.CatmullRomCurve3([
    v(0, 6.23),
    v(-0.87, 6.98, -0.38),
    v(-4.58, 6.79, -1.16),
    v(-11.65, 5.04, -3.12),
    arc(-21),
  ]);
  const size = 0.891;
  function place(t: number, g: T.Group, lag: number, side: number, bob: number, pitch: number) {
    const x = noseAt(t) - lag * size;
    g.position.copy(arc(x));
    g.position.z += side * 0.427;
    g.position.y += bob - side * 0.286;
    const dir = arc(x + 0.1)
      .sub(arc(x - 0.1))
      .normalize();
    g.rotation.set(0, -Math.atan2(dir.z, dir.x), Math.asin(dir.y) + pitch, 'YXZ');
    g.scale.setScalar(size * (side < 0 ? 0.93 : 1));
  }

  function placeSled(t: number, body: T.Group) {
    place(t, body, 13.04, 0, 0.033 * Math.cos(4.1 * t), -0.035);
  }
  const emitter = new T.Group();
  const trail = stardust(root, (time, isBeacon) => {
    if (isBeacon) return beacon.getPointAt(ease(takeoff - 1.14, takeoff + 0.78, time));
    placeSled(time, emitter);
    emitter.updateMatrix();
    return sled.trailAnchorLocal.clone().applyMatrix4(emitter.matrix);
  });
  function flight(t: number, calibration: boolean) {
    root.visible = !calibration && t >= takeoff - 1.14 && t < leave;
    lantern.intensity = root.visible ? 4.8 : 0;
    if (!root.visible) {
      key.position.copy(oldKey);
      key.intensity = 3.15;
      rim.intensity = 3.91;
      fill.intensity = 1.44;
      return;
    }
    key.position.set(-4.2, 2.65, 1.6);
    key.intensity = 1.88;
    rim.intensity = 5.87;
    fill.intensity = 0.94;
    const lamp = ease(takeoff - 1.14, takeoff + 0.78, t);
    lead.visible = flare.visible = lamp < 1;
    lead.position.copy(beacon.getPointAt(lamp));
    flare.position.copy(lead.position);
    lead.scale.setScalar(ease(0, 0.14, lamp) * (1 - ease(0.84, 1, lamp)));
    deer.forEach((d, i) => {
      const row = Math.ceil(i * 0.5),
        side = !i ? 0 : i % 2 ? -1 : 1;
      const cycle = (t - takeoff) * (1.09 + ((i % 3) - 1) * 0.016) - row * 0.115 + side * 0.061;
      const phase = cycle * Math.PI * 2;
      const suspension = 0.116 * Math.cos(phase) - 0.026 * Math.sin(phase * 2);
      const pitch = -0.079 * Math.sin(phase) - 0.021 * Math.cos(2 * phase);
      place(t, d.group, row * 2.36 + side * 0.494, side, suspension, pitch);
      d.head.rotation.z = -0.054 - 0.54 * pitch + 0.058 * Math.cos(phase - 0.75);
      d.tail.rotation.z = 0.88 + 0.22 * Math.sin(phase - 1.32);
      for (const [id, leg] of Object.entries(d.legs)) {
        const rear = id[0] === 'b';
        const leadSide = (id[1] === 'l') !== (row % 2 === 0);
        const offset = (leadSide ? 1 : -1) * (rear ? 0.058 : 0.068);
        const [hip, knee, hock, ankle] = stride(cycle + offset, rear);
        leg.hip.rotation.z = hip;
        leg.knee.rotation.z = knee;
        leg.hock.rotation.z = hock;
        leg.ankle.rotation.z = ankle;
      }
    });
    placeSled(t, sled.group);
    lantern.position.copy(sled.group.position).add(v(1.32, -0.28, 1.1));
    sled.wavingArm.rotation.z = 0.37 * Math.sin(5.17 * t);
    sled.wavingArm.rotation.x = 0.156 * Math.cos(5.17 * t);
    pack();
    const grip = sled.handAnchorLocal.clone().applyMatrix4(sled.group.matrixWorld);
    for (let j = 0; j < 2; j++) {
      const pts = [
        grip,
        ...[7 + j, 5 + j, 3 + j, 1 + j, 0].map((i) =>
          deer[i].collarLocal.clone().applyMatrix4(deer[i].group.matrixWorld)
        ),
      ];
      reins[j]((u) => {
        const a = Math.min(4, Math.floor(u * 5)),
          v = u * 5 - a;
        const p = pts[a].clone().lerp(pts[a + 1], v);
        p.y -= (0.091 + 0.024 * Math.sin(t * 6.82 + a * 0.9)) * Math.sin(v * Math.PI);
        return p;
      });
    }
    trail(t);
  }
  return {
    flight,
    dispose: () => {
      bellGeometry.dispose();
      library.dispose();
    },
  };
}
