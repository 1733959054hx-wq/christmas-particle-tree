import { nightFlight } from './nightFlight';
import { filament, starfall } from './starfall';
import { ease, lensPath, rise, summit, leave } from './score';
import { shore } from './shore';
import * as T from 'three/webgpu';
import {
  positionLocal,
  sin,
  attribute,
  color,
  exp,
  float,
  length,
  mix,
  positionWorld,
  smoothstep,
  texture,
  uniform,
  vec2,
  vec3,
  vec4,
} from 'three/tsl';
import { buildAlpinePeaks } from '../particles/alpinePeaks';
import { SNOW_SURFACE_Y } from '../particles/alpinePeaks';
import { Sprays, beads, seed, v, wire } from './geometry';
import { lakeSurface } from './ice';
import { curtains, firmament } from './aurora';
import { overscan } from './portal';

const moonDirection = v(-0.209, 0.221, -1).normalize();
const stars = [v(-0.56, 0.085, -1), v(0.236, 0.184, -1), v(0.48, 0.108, -1)].map((p) => p.normalize());
const colors = [0xff150b, 0x0aff21, 0x1c35ff];
function randomField() {
  const rng = seed(905);
  const t = new T.DataTexture(
    Uint8Array.from({ length: 512 * 512 * 4 }, () => rng() * 256),
    512,
    512
  );
  t.wrapS = t.wrapT = T.RepeatWrapping;
  t.generateMipmaps = true;
  t.minFilter = T.LinearMipmapLinearFilter;
  t.magFilter = T.LinearFilter;
  t.needsUpdate = true;
  return t;
}

function frostTree(time: T.Node<'float'>, act: T.Node<'float'>, growth: T.Node<'float'>) {
  const group = new T.Group(),
    sprigs = new Sprays(),
    rng = seed(19);
  const lights: Parameters<typeof beads>[0] = [];
  const gold = new T.Color(0xffbc58).multiplyScalar(5.1);
  const white = new T.Color(0xaeedff).multiplyScalar(1.93);
  sprigs.twig(v(), v(0, 6), 0.095, new T.Color(0x548aa3));
  for (let i = 0; i < 23; i++) {
    const h = i / 23,
      y = 0.49 + h * 5.52;
    const count = 12 - Math.floor(h * 6);
    for (let k = 0; k < count; k++) {
      const az = (k * Math.PI * 2) / count + i * 2.39 + rng() * 0.22;
      const len = (0.12 + 2.16 * (1 - h) ** 0.92) * (0.73 + rng() * 0.3);
      const outward = v(Math.sin(az), 0, Math.cos(az)),
        side = v(outward.z, 0, -outward.x);
      const base = v(0, y, 0);
      const b = base.clone().addScaledVector(outward, len);
      b.y += len * (0.24 * h - 0.13 + rng() * 0.15);
      const ice = new T.Color().lerpColors(new T.Color(0x113761), new T.Color(0x95e5ff), rng() ** 2);
      sprigs.twig(base, b, 0.028 * (1 - h * 0.6), ice);
      for (let j = 0; j < 17; j++) {
        const q = (j + 1) / 18;
        const p = base.clone().lerp(b, q);
        const width = len * (0.085 + 0.19 * (1 - q)) * (0.52 + rng() * 0.7);
        const e = p
          .clone()
          .addScaledVector(outward, width * 0.77)
          .addScaledVector(side, (j % 2 ? 1 : -1) * width);
        e.y += width * (rng() * 0.8 - 0.15) + 0.05;
        sprigs.twig(p, e, width * 0.06 + 0.006, ice);
        for (let n = 1; n < 5; n++) {
          const f = p.clone().lerp(e, 0.2 * n);
          const g = f.clone().addScaledVector(outward, width * 0.36);
          g.y += 0.035 + width * rng() * 0.5;
          sprigs.twig(f, g, 0.005 + width * 0.021, ice.clone().multiplyScalar(0.5 + rng() * 1.45));
        }
        if (rng() < 0.36) lights.push([e, 0.006 + 0.018 * rng(), rng() < 0.66 ? white : gold]);
      }
    }
  }
  const bark = new T.MeshBasicNodeMaterial({ vertexColors: true });
  const y = positionLocal.y.div(6.6);
  const unfurl = smoothstep(-0.064, 0.128, growth.sub(y));
  const kick = sin(unfurl.mul(Math.PI)).mul(0.046);
  bark.positionNode = vec3(
    positionLocal.x.mul(unfurl),
    positionLocal.y.min(growth.mul(6.66)).add(kick),
    positionLocal.z.mul(unfurl)
  );
  bark.colorNode = vec3(1, 1, 1).add(vec3(1.7, 1.12, 0.32).mul(kick.mul(25)));
  const branches = sprigs.mesh(bark);
  group.add(branches);
  const path = [];
  for (let i = 0; i <= 280; i++) {
    const p = filament(i / 280);
    path.push(p);
    if (i % 2 === 0) lights.push([p, 0.019 + 0.014 * rng(), gold]);
    for (let j = 0; j < 4; j++)
      lights.push([
        p.clone().add(v(rng() - 0.5, rng() - 0.5, rng() - 0.5).multiplyScalar(0.27)),
        0.007 + rng() * 0.009,
        gold,
      ]);
  }
  const ribbon = wire(path, 0.006, new T.MeshBasicMaterial({ color: gold }));
  // Tube rings are equally spaced by arc length. The star climbs by height,
  // so using a fraction of the index count makes the thread lag at the base.
  const { path: helix, tubularSegments, radialSegments } = ribbon.geometry.parameters;
  const heights = Array.from(
    { length: tubularSegments },
    (_, i) => helix.getPointAt((i + 1) / tubularSegments).y
  );
  group.add(ribbon);
  const topper = new T.Group();
  group.add(topper);
  topper.position.y = 6.23;
  for (let i = 0; i < 8; i++) {
    const a = (i * Math.PI) / 4,
      r = i % 2 ? 0.21 : i % 4 ? 0.29 : 0.46;
    sprigRay(a, r);
  }
  function sprigRay(a: number, r: number) {
    const spike = new T.Mesh(new T.ConeGeometry(0.079, r, 5), new T.MeshBasicMaterial({ color: gold }));
    spike.position.set((-Math.sin(a) * r) / 2, (Math.cos(a) * r) / 2, 0);
    spike.rotation.z = a;
    topper.add(spike);
  }
  lights.push([v(0, 6.23), 0.108, gold.clone().multiplyScalar(3)]);
  const lamps: T.InstancedMesh<T.BufferGeometry, T.Material> = beads(lights);
  const glints = new T.MeshBasicNodeMaterial();
  lamps.geometry.setAttribute(
    'centre',
    new T.InstancedBufferAttribute(new Float32Array(lights.flatMap(([point]) => point.toArray())), 3)
  );
  const centre = attribute('centre', 'vec3');
  const reveal = smoothstep(-0.008, 0.024, growth.mul(1.026).sub(centre.y.div(6.23)));
  const glimmer = sin(time.mul(1.66).add(positionLocal.y.mul(8.12)).add(positionLocal.x.mul(11)))
    .mul(0.242)
    .add(1);
  glints.positionNode = positionLocal.sub(centre).mul(reveal).add(centre);
  glints.colorNode = vec3(1).mul(glimmer);
  lamps.material.dispose();
  lamps.material = glints;
  group.add(lamps);
  const update = starfall(group, time, act, growth);
  return {
    group,
    frame(t: number) {
      update(t);
      const u = rise(t);
      branches.visible = lamps.visible = u > 0;
      const tip = filament(u).y;
      let segments = 0;
      while (segments < tubularSegments && heights[segments] <= tip) segments++;
      ribbon.visible = segments > 0;
      ribbon.geometry.setDrawRange(0, segments * radialSegments * 6);
      topper.scale.setScalar(
        ease(summit - 0.13, summit + 0.29, t) *
          (1 + 0.27 * ease(summit + 0.17, summit + 0.61, t) * (1 - ease(summit + 0.62, summit + 1.43, t)))
      );
    },
  };
}

export function createLake() {
  const scene = new T.Scene(),
    camera = new T.PerspectiveCamera(46, 1, 0.08, 520);
  camera.zoom = 1 / overscan;
  const time = uniform(0),
    test = uniform(0);
  const act = uniform(leave),
    growth = uniform(1),
    curtain = uniform(1);
  const noise = randomField();
  // The background sphere has no camera translation. World direction survives the oblique reflection pass.
  const d = positionLocal.normalize();
  const { disc, sky } = firmament(noise, moonDirection);
  const silk = curtains(noise, time, curtain);
  scene.add(silk);
  let calibration = vec3(0.005, 0.009, 0.018).add(vec3(0.45).mul(disc));
  stars.forEach((dir, i) => {
    calibration = calibration.add(
      color(colors[i]).mul(float(1).sub(smoothstep(0.004, 0.005, length(d.sub(vec3(dir))))))
    );
  });
  scene.backgroundNode = vec4(mix(sky, calibration, test), 1);
  const summit = new T.MeshBasicNodeMaterial();
  const rock = attribute('alpineTint', 'vec4');
  const slopeUv = positionWorld.xz.add(positionWorld.y.mul(vec2(0.43, 1.68)));
  const grit = texture(noise, slopeUv.mul(0.002))
    .x.mul(0.57)
    .add(texture(noise, slopeUv.mul(0.012)).x.mul(0.41));
  const snow = rock.w.add(grit.mul(0.95)).sub(0.48);
  summit.colorNode = rock.rgb
    .mul(vec3(0.34, 0.49, 0.79))
    .mul(smoothstep(0.5, 1, snow).mul(1.06).add(0.38))
    .add(vec3(0.003, 0.009, 0.028))
    .add(vec3(0.05, 0.088, 0.123).mul(exp(positionWorld.y.max(0).mul(-0.245))));
  const ridge = new T.Mesh(buildAlpinePeaks(false), summit);
  ridge.scale.y = 0.65;
  ridge.position.y = -SNOW_SURFACE_Y * ridge.scale.y;
  const flight = nightFlight(scene);
  const tree = frostTree(time, act, growth);
  const shoreLine = shore();
  scene.add(ridge, tree.group, shoreLine);
  const post = new T.Mesh(new T.BoxGeometry(0.15, 5, 0.15), new T.MeshBasicMaterial({ color: 0xfcd06e }));
  post.position.set(-1, 0.38, 0);
  const sub = new T.Mesh(new T.BoxGeometry(1, 1, 1), new T.MeshBasicMaterial({ color: 0xff00ff }));
  sub.position.set(1, -1, 0);
  scene.add(post, sub);
  const { plane, mirror } = lakeSurface(noise, test, act);
  scene.add(plane);
  function frame(
    aspect: number,
    t: number,
    orbit: number,
    pitch: number,
    offset: number,
    check: boolean,
    clock: number,
    seconds = leave,
    beat = 0
  ) {
    test.value = Number(check);
    time.value = clock;
    act.value = seconds;
    growth.value = rise(seconds);
    curtain.value =
      0.161 +
      beat * 0.123 * (1 - ease(22, leave, seconds)) +
      0.839 * ease(3.86, 10.74, seconds) +
      0.36 * ease(9.29, 9.93, seconds) * (1 - ease(10.11, 12.28, seconds));
    tree.frame(seconds);
    flight.flight(seconds, check);
    shoreLine.visible = silk.visible = tree.group.visible = ridge.visible = !check;
    post.visible = sub.visible = check;
    camera.aspect = aspect;
    camera.setViewOffset(10000 * aspect, 10000, 10000 * aspect * offset, 0, 10000 * aspect, 10000);
    const pose = lensPath(seconds);
    const z = pose.distance + t * 0.74;
    camera.position.set(Math.sin(orbit + pose.yaw) * z, pose.height + pitch, Math.cos(orbit + pose.yaw) * z);
    camera.lookAt(0, pose.aim, 0);
    camera.updateMatrixWorld();
  }
  function markers() {
    return [...stars, moonDirection].map((p) =>
      [1, -1].map((sign) => {
        const q = v(p.x, p.y * sign, p.z)
          .multiplyScalar(100)
          .add(camera.position)
          .project(camera);
        return [(1 + q.x * overscan) / 2, (1 - q.y * overscan) / 2];
      })
    );
  }
  return { scene, camera, frame, markers, mirror, dispose: flight.dispose };
}
