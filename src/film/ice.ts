import { parcelDistance } from './filmScore';
import { touch, lensPath } from './score';
import * as T from 'three/webgpu';
import type { Node } from 'three/webgpu';
import {
  abs,
  cameraPosition,
  exp,
  length,
  mix,
  positionWorld,
  reflector,
  screenUV,
  smoothstep,
  texture,
  vec2,
  vec3,
} from 'three/tsl';
import { seed } from './geometry';
import { overscan } from './portal';

// A pressure ridge splits into tributaries and scars in an area 40m across.
// Store the sharp fault, milky fringe and buried bubbles in separate channels.
function stressMap() {
  const n = 2048,
    rng = seed(8043);
  const canvas = document.createElement('canvas');
  canvas.width = canvas.height = n;
  const ctx = canvas.getContext('2d')!;
  ctx.fillStyle = '#000';
  ctx.fillRect(0, 0, n, n);
  ctx.translate(n / 2, n / 2);
  ctx.scale(n / 40, n / 40);
  ctx.globalCompositeOperation = 'lighter';
  ctx.lineJoin = 'round';
  ctx.lineCap = 'round';
  function split(x: number, z: number, angle: number, span: number, size: number, generation: number) {
    const sections = Math.ceil(span / 0.23);
    for (let j = 0; j < sections; j++) {
      const width = size * (1 - (0.9 * j) / sections) * (generation === 2 ? Math.min(1, (j + 1) / 9) : 1);
      const th = angle + (rng() - 0.5) * 0.25;
      const dx = (Math.cos(th) * span) / sections,
        dz = (Math.sin(th) * span) / sections;
      const path = new Path2D();
      path.moveTo(x, z);
      for (let l = 1; l <= 9; l++) {
        const kink = l === 9 ? 0 : (rng() - 0.5) * 0.157;
        path.lineTo(x + (l / 9) * dx - dz * kink, z + (l / 9) * dz + dx * kink);
      }
      const grain = 0.36 + 0.64 * rng();
      function scar(w: number, c: string) {
        ctx.lineWidth = w;
        ctx.strokeStyle = c;
        ctx.stroke(path);
      }
      scar(0.088 * width, 'rgba(0,255,0,.13)');
      scar(0.033 * width, 'rgba(0,255,0,.34)');
      scar(0.011 * width, 'rgba(255,155,0,' + grain + ')');
      for (let k = 0; k < width * 10; k++) {
        const a = rng(),
          scatter = 0.11 * width * rng() ** 3;
        ctx.fillStyle = 'rgba(108,220,245,.42)';
        ctx.fillRect(
          x + a * dx + scatter * (rng() - 0.5),
          z + a * dz + scatter * (rng() - 0.5),
          0.016,
          0.019
        );
      }
      x += dx;
      z += dz;
      if (rng() < 0.13) angle += (rng() - 0.5) * 0.61;
      if (generation > 0 && rng() < 0.125)
        split(
          x,
          z,
          angle + (rng() < 0.5 ? 1 : -1) * (0.53 + rng()),
          span * (0.04 + rng() * 0.27),
          width * 0.45,
          generation - 1
        );
    }
  }
  for (const sign of [-1, 1]) {
    for (let i = 0; i < 15; i++) {
      const x = sign * (1.25 + rng() * 6),
        z = 1 + rng() * 14;
      split(x, z, (sign < 0 ? Math.PI : 0) + (rng() - 0.5) * 2.3, 4 + rng() * 14, 0.9 + rng() * 2.2, 2);
    }
  }
  for (let i = 0; i < 16; i++) split(0, 0, i * 2.4, 0.86 + rng() * 4.8, 0.7 + rng() * 0.72, 2);
  for (let i = 0; i < 1100; i++) {
    const x = rng() * 36 - 18,
      z = rng() * 35 - 17;
    for (let j = 0; j < 12; j++) {
      const r = 0.006 + 0.034 * rng() ** 4;
      ctx.fillStyle = 'rgba(0,0,255,' + (0.13 + 0.6 * rng()) + ')';
      ctx.beginPath();
      ctx.arc(x + 0.55 * rng(), z + 0.42 * rng(), r, 0, Math.PI * 2);
      ctx.fill();
    }
  }
  const result = new T.CanvasTexture(canvas);
  result.flipY = false;
  result.anisotropy = 8;
  return result;
}

export function lakeSurface(noise: T.DataTexture, test: Node<'float'>, act: Node<'float'>) {
  const ice = new T.MeshBasicNodeMaterial();
  const mirror = reflector({ resolutionScale: overscan, bounces: true });
  const fault = stressMap(),
    p = positionWorld.xz;
  const depth = length(cameraPosition.sub(positionWorld));
  const near = smoothstep(6, 21, depth).oneMinus();
  const st = p.mul(vec2(0.015, 0.017));
  const grains = texture(noise, st);
  const eddy = texture(noise, st.mul(0.092));
  const swirls = texture(noise, st.mul(0.023).add(eddy.xy.mul(0.003)));
  const granular = texture(noise, p.mul(0.13));
  const eye = cameraPosition.sub(positionWorld).normalize();
  const uv = p.div(40).add(0.5);
  const top = texture(fault, uv);
  const below = texture(fault, uv.sub(eye.xz.mul(0.0023)).add(grains.xy.sub(0.5).mul(0.00042)));
  const slush = smoothstep(
    0.59,
    0.87,
    swirls.x.mul(0.55).add(eddy.x.mul(0.31)).add(grains.z.mul(0.14)).add(granular.x.mul(0.07))
  );
  const fringe = smoothstep(0.13, 0.56, abs(eye.x)).mul(near);
  const frost = slush.mul(fringe.mul(0.53).add(0.12)).add(top.g.mul(0.52));
  const aberration = grains.xy
    .add(eddy.xy)
    .sub(1)
    .mul(vec2(0.00072, 0.0018))
    .add(granular.xy.sub(0.5).mul(frost.mul(0.016)));
  mirror.uvNode = screenUV.flipX().add(aberration.mul(test.oneMinus()));
  const radius = length(p);
  const halo = exp(radius.mul(-0.74));
  const base = mirror.rgb
    .mul(vec3(0.42, 0.57, 0.7))
    .mul(near.mul(0.49).oneMinus())
    .mul(frost.mul(0.64).oneMinus())
    .add(vec3(0.002, 0.012, 0.032).mul(eddy.z.add(grains.x)));
  const scatter = below.r.mul(0.168).add(below.b.mul(0.22)).add(top.r.mul(0.411)).add(frost.mul(0.222));
  const aureole = exp(abs(radius.sub(0.93).add(eddy.x.sub(0.5).mul(0.14))).mul(-22)).mul(
    swirls.z.mul(0.57).add(0.18)
  );
  const age = act.sub(touch);
  const awake = smoothstep(0, 0.42, age);
  const wave = radius.sub(age.mul(5.68));
  const wake = exp(wave.abs().mul(-4.6))
    .mul(0.35)
    .add(exp(wave.add(0.57).abs().mul(-10)).mul(0.137));
  const caught = exp(wave.abs().mul(-0.66)).mul(top.r.mul(2.64).add(below.r.mul(1.24)));
  const shock = wake
    .add(caught)
    .mul(smoothstep(0, 0.143, age))
    .mul(smoothstep(1.05, 3.88, age).oneMinus());
  // The star under the lid sends warm light into the cloudy layer below the
  // ice. Compress the nearby reflection into the same layer as the fissures.
  const yaw = lensPath(0).yaw;
  const fromBox = length(p.sub(vec2(Math.sin(yaw), Math.cos(yaw)).mul(parcelDistance)));
  const opening = smoothstep(-2.18, -0.95, act).oneMinus();
  const falloff = exp(fromBox.sub(1).max(0).mul(-1.72)).mul(opening);
  const gleam = smoothstep(-2.99, -2.57, act).mul(0.42).add(0.074);
  const bounce = falloff.mul(gleam).mul(eddy.z.mul(0.64).add(0.4).add(top.r.mul(3)));
  const rgb = base
    .mul(falloff.mul(0.71).oneMinus())
    .add(vec3(1, 0.48, 0.14).mul(bounce))

    .add(vec3(0.19, 0.57, 0.82).mul(scatter).mul(near.add(0.52)))
    .add(vec3(1, 0.73, 0.32).mul(shock))
    .add(vec3(0.531, 0.32, 0.081).mul(aureole).mul(awake))
    .add(vec3(0.042, 0.19, 0.28).mul(halo).mul(awake))
    .add(
      vec3(0.34, 0.25, 0.13)
        .mul(exp(radius.mul(-2.2)))
        .mul(awake)
    );
  ice.colorNode = mix(rgb, mirror.rgb, test);
  const plane = new T.Mesh(new T.PlaneGeometry(740, 740), ice);
  plane.rotation.x = -Math.PI / 2;
  plane.add(mirror.target);
  return { plane, mirror };
}
