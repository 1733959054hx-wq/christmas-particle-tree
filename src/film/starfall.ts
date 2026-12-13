import * as T from 'three/webgpu';
import { attribute, cos, exp, float, instanceIndex, positionLocal, sin, smoothstep, vec3 } from 'three/tsl';
import { launchPoint } from './keepsake';
import { liftOff } from './filmScore';
import { v, seed, beads } from './geometry';
import { mist } from './craft';
import { ease, rise, touch, summit, clamp01 } from './score';

// The tip of the wet gold thread and the rising star share one helix.
export function filament(u: number) {
  const radius = (1 - u) * 2.27 + 0.116,
    a = u * 29.6;
  return v(Math.sin(a) * radius, 0.26 + 5.96 * u, Math.cos(a) * radius);
}
const route = new T.CatmullRomCurve3([
  v(-12, 6.1, -10),
  v(-8.4, 4.98, -5),
  v(-3.2, 2.44, 0.4),
  v(0.64, 1.32, 1.73),
  v(0, 0.073, 0),
]);
function path(t: number) {
  if (t < 0) return launchPoint(t);
  if (t < touch) return route.getPointAt(clamp01(t / touch));
  const q = rise(t),
    k = ease(touch, touch + 0.56, t);
  const pos = filament(q);
  return pos.multiplyScalar(k * (1 - ease(0.96, 1, q))).setY(0.073 + 0.187 * k + 5.97 * q);
}

// Instanced grains follow curved paths in 3D. The same geometry is rendered by
// the virtual lake camera, with no transparent source texture or screen-space trail.
function motes(clock: T.Node<'float'>, act: T.Node<'float'>, growth: T.Node<'float'>) {
  const rng = seed(236),
    count = 4380;
  const geometry = new T.InstancedBufferGeometry();
  geometry.setAttribute('position', new T.OctahedronGeometry(1).getAttribute('position'));
  geometry.instanceCount = count;
  const seeds = new Float32Array(count * 4);
  for (let i = 0; i < count; i++) seeds.set([rng(), rng(), rng(), rng()], 4 * i);
  geometry.setAttribute('sparkSeed', new T.InstancedBufferAttribute(seeds, 4));
  const random = attribute('sparkSeed', 'vec4');
  const u = random.x;
  const phase = random.w.mul(6.283);
  const h = u.mul(5.99).add(0.135);
  const born = smoothstep(-0.21, 0.105, growth.mul(1.105).sub(u));
  const sunlight = act.sub(summit);
  const breath = smoothstep(-0.68, 0.39, sunlight).mul(smoothstep(0.43, 1.37, sunlight).oneMinus());
  const blast = smoothstep(0.32, 1.56, sunlight).mul(smoothstep(1.66, 4.45, sunlight).oneMinus());
  const angle = phase
    .mul(0.33)
    .add(random.y.mul(3).floor().mul(2.094))
    .add(u.mul(16))
    .add(clock.mul(0.095))
    .add(born.mul(1.74))
    .add(blast.mul(0.386));
  const scatter = random.z.mul(random.z);
  const r = u
    .oneMinus()
    .mul(2.13)
    .add(0.087)
    .mul(random.y.mul(0.45).add(0.77))
    .mul(breath.mul(-0.58).add(1))
    .add(scatter.mul(0.86))
    .add(born.oneMinus().mul(1.23))
    .add(blast.mul(random.y.add(0.5)).mul(1.78));
  const height = h.add(sin(phase.add(clock.mul(0.8))).mul(0.14)).add(blast.mul(random.z.sub(0.5)).mul(2.82));
  const twinkle = sin(clock.mul(random.z.mul(2).add(1)).add(phase.mul(9)))
    .mul(0.38)
    .add(0.63);
  const wake = smoothstep(2.97, 3.9, act)
    .mul(born)
    .mul(smoothstep(13, 16, act).mul(-0.72).add(1));
  const size = random.z
    .mul(0.011)
    .add(0.003)
    .mul(twinkle)
    .mul(wake)
    .mul(blast.mul(0.23).add(1))
    .mul(sin(u.mul(3.142)).mul(0.83).add(0.38));
  const mat = new T.MeshBasicNodeMaterial();
  mat.positionNode = positionLocal.mul(size).add(vec3(sin(angle).mul(r), height, cos(angle).mul(r)));
  mat.colorNode = vec3(1.72, 1.93, 2.3)
    .add(vec3(1.98, -0.65, -1.89).mul(random.y))
    .mul(twinkle.add(blast).add(breath).mul(0.92).add(0.44));
  const swarm = new T.Mesh(geometry, mat);
  swarm.frustumCulled = false;
  return swarm;
}

export function starfall(
  group: T.Group,
  clock: T.Node<'float'>,
  act: T.Node<'float'>,
  growth: T.Node<'float'>
) {
  const star = new T.Group(),
    bloom = new T.Group();
  const gold = new T.MeshBasicMaterial({ color: new T.Color(5, 2.62, 0.81) });
  for (let i = 0; i < 8; i++) {
    const a = (i * Math.PI) / 4,
      h = i % 2 ? 0.161 : i % 4 ? 0.271 : 0.348;
    const cone = new T.Mesh(new T.ConeGeometry(0.094, h, 6), gold);
    cone.rotation.z = a;
    cone.position.set((-Math.sin(a) * h) / 2, (Math.cos(a) * h) / 2, 0);
    star.add(cone);
  }
  star.add(new T.Mesh(new T.IcosahedronGeometry(0.118, 2), gold));
  mist(star, 0, 0, 0, 1.84, 1.84, 0.95, 0xffba63);
  mist(star, 0, 0, 0, 3.71, 0.139, 0.76, 0xffd287);
  mist(bloom, 0, 0, 0, 4.9, 4.9, 0.68, 0xffcb87);
  mist(bloom, 0, 0, 0, 7.49, 0.124, 0.51, 0xffdb9a);
  bloom.position.set(0, 6.23, 0);
  const swarm = motes(clock, act, growth);
  group.add(star, bloom, swarm);
  const rng = seed(17);
  const sparks = Array.from({ length: 430 }, () => ({
    age: rng() ** 1.34,
    drift: v(rng() - 0.5, rng() - 0.5, rng() - 0.5),
  }));
  const trail = beads(
    sparks.map((_, i) => [v(), 0.01, i % 4 ? new T.Color(4, 1.84, 0.46) : new T.Color(3.14, 3.11, 2.72)]),
    0
  );
  const matrix = new T.Matrix4();
  trail.frustumCulled = false;
  group.add(trail);
  const shards: T.InstancedMesh<T.BufferGeometry, T.Material> = beads(
    Array.from({ length: 355 }, () => [v(0, 0.11, 0), 0.006 + rng() * 0.017, new T.Color(3.57, 1.67, 0.49)]),
    0
  );
  const material = new T.MeshBasicNodeMaterial();
  const a = float(instanceIndex).mul(2.39996);
  const lifetime = act
    .sub(touch)
    .sub(sin(a.mul(0.73)).mul(0.14).add(0.14))
    .max(0);
  const range = lifetime.mul(a.mul(0.47).cos().mul(0.75).add(1.6));
  const lift = lifetime
    .mul(
      sin(a.mul(11))
        .mul(0.91)
        .add(sin(a.mul(0.759)).mul(0.64))
        .add(1.49)
    )
    .sub(lifetime.mul(lifetime).mul(1.94));
  material.positionNode = positionLocal.add(vec3(sin(a).mul(range), lift, cos(a).mul(range)));
  material.colorNode = vec3(1, 1, 1).mul(exp(lifetime.mul(-0.8)));
  shards.material.dispose();
  shards.material = material;
  shards.frustumCulled = false;
  group.add(shards);
  return (t: number) => {
    const y = t - summit;
    star.visible = t < summit + 0.16 && t > 0.36 - liftOff;
    star.position.copy(path(t));
    star.rotation.z = t * 2.47;
    star.rotation.y = Math.sin(t * 4) * 0.5;
    star.scale.setScalar(
      (0.94 + 0.24 * Math.cos(t * 4.2)) *
        (1 - ease(-0.1, 0.16, y)) *
        ease(0.36, 0.8, t + liftOff) *
        (0.65 + 0.35 * ease(-1.52, 0, t))
    );
    bloom.visible = y > -0.26 && y < 2.68;
    bloom.scale.setScalar(
      (ease(-0.26, 0.19, y) * 0.58 + ease(0.43, 0.78, y) * 1.16) * (1 - ease(0.84, 2.68, y))
    );
    swarm.visible = t >= 2.97;
    shards.visible = t >= touch && t < touch + 1.61;
    trail.visible = t < summit + 0.91;
    if (!trail.visible) return;
    sparks.forEach(({ age, drift }, i) => {
      const from = t - age * 1.04;
      const r =
        (1 - age) *
        (0.009 + (0.019 * ((i * 7) % 23)) / 23) *
        ease(0.43 - liftOff, 0.93 - liftOff, from) *
        (1 - ease(summit, summit + 0.11, from));
      const p = path(from).addScaledVector(drift, age * 0.534);
      p.y -= age * age * 0.23;
      trail.setMatrixAt(i, matrix.makeScale(r, r, r).setPosition(p));
    });
    trail.instanceMatrix.needsUpdate = true;
  };
}
