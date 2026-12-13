import * as T from 'three/webgpu';
import {
  normalView,
  positionViewDirection,
  abs,
  color,
  exp,
  float,
  fract,
  length,
  mix,
  positionLocal,
  sin,
  smoothstep,
  texture,
  uv,
  vec2,
  vec3,
} from 'three/tsl';
import { v } from './geometry';

export function firmament(noise: T.DataTexture, moonDirection: T.Vector3) {
  const d = positionLocal.normalize();
  const h = d.y.max(0);
  const low = mix(color(0x916d88), color(0x182b52), smoothstep(0.026, 0.157, h));
  const night = mix(low, color(0x020923), smoothstep(0.05, 0.37, h));
  const dome = d.xz.div(h.add(0.65));
  function stars(s: number, size: number) {
    const grid = dome.mul(s);
    const data = texture(noise, grid.floor().add(0.5).div(512)).level(float(0));
    const uv = fract(grid).sub(0.5).sub(data.xy.sub(0.5).mul(0.72));
    const rr = uv.dot(uv);
    return exp(rr.mul(-size))
      .add(exp(rr.mul(-size * 0.08)).mul(0.055))
      .mul(smoothstep(0.83, 1, data.z))
      .mul(data.w.mul(data.w));
  }
  const grain = (s: number) => texture(noise, dome.mul(s)).x.sub(0.5);
  const stream = grain(0.009)
    .mul(0.45)
    .add(grain(0.021).mul(0.31))
    .add(grain(0.067).mul(0.16))
    .add(grain(0.22).mul(0.08));
  const lane = d.x.mul(0.49).add(0.31).sub(h).add(stream.mul(0.188));
  const clouds = exp(abs(lane).mul(-14))
    .mul(stream.add(0.29))
    .mul(smoothstep(0.12, 0.26, h));
  const dust = exp(abs(lane.add(grain(0.065).mul(0.047))).mul(-62))
    .mul(0.67)
    .oneMinus();
  const sky = night.add(vec3(0.129, 0.126, 0.265).mul(clouds).mul(dust));
  const pointLight = stars(208, 107).mul(0.73).add(stars(57, 536).mul(1.6)).add(stars(30, 690).mul(2.56));
  const milkyWay = sky.add(
    vec3(0.85, 0.92, 1).mul(pointLight.mul(smoothstep(0.05, 0.16, h)).mul(clouds.mul(4).add(0.53)))
  );
  const radius = length(d.sub(vec3(moonDirection)));
  const disc = smoothstep(0.0184, 0.0194, radius).oneMinus();
  const dark = moonDirection
    .clone()
    .add(v(0.0073, 0.0065, 0))
    .normalize();
  const terminator = smoothstep(0.0179, 0.0188, length(d.sub(vec3(dark))));
  const moon = disc.mul(terminator.mul(3.25).add(0.024));
  const halo = exp(radius.mul(-52))
    .mul(0.26)
    .add(exp(radius.mul(-10)).mul(0.079));
  return {
    disc,
    sky: milkyWay
      .mul(disc.mul(0.92).oneMinus())
      .add(vec3(0.53, 0.67, 1).mul(halo))
      .add(vec3(1, 0.89, 0.72).mul(moon)),
  };
}

// Heights are angles above the lake, not screen coordinates. A ribbon can
// turn back on itself and overlap another fold in both camera views.
export function curtains(noise: T.DataTexture, time: T.Node<'float'>, brightness: T.Node<'float'>) {
  const group = new T.Group();
  const bands = [
    [
      [-1.6, 0.39],
      [-0.87, 0.25],
      [-0.68, 0.24],
      [-0.496, 0.302],
      [-0.262, 0.495],
      [0.014, 0.38],
      [0.245, 0.212],
      [0.365, 0.193],
      [0.49, 0.231],
      [0.56, 0.256],
      [0.652, 0.228],
      [0.8, 0.195],
      [0.97, 0.34],
      [1.54, 0.245],
    ],
    [
      [-1.6, 0.31],
      [-0.87, 0.155],
      [-0.68, 0.174],
      [-0.61, 0.218],
      [-0.518, 0.302],
      [-0.38, 0.408],
      [-0.023, 0.475],
      [0.277, 0.29],
      [0.446, 0.275],
      [0.84, 0.43],
      [1.46, 0.29],
    ],
    [
      [-1.4, 0.43],
      [-0.75, 0.368],
      [-0.59, 0.36],
      [-0.37, 0.48],
      [0.03, 0.49],
      [0.304, 0.283],
      [0.579, 0.164],
      [0.78, 0.286],
      [1.5, 0.3],
    ],
    [
      [1.2, 0.48],
      [1.77, 0.18],
      [2, 0.27],
      [2.66, 0.4],
      [2.98, 0.21],
      [3.37, 0.245],
      [3.592, 0.34],
      [4.12, 0.171],
      [4.37, 0.22],
      [5.03, 0.5],
    ],
  ];
  bands.forEach((knots, i) => {
    const curve = new T.CatmullRomCurve3(knots.map(([a, h]) => v(a, h, 0)));
    const geo = new T.PlaneGeometry(1, 1, 520, 1);
    const pos = geo.attributes.position;
    for (let j = 0; j <= 520; j++) {
      const t = j / 520,
        pt = curve.getPoint(t);
      const radius = 273 + i * 9 + 24 * Math.cos(t * 14 + 0.6 * i);
      const az = pt.x;
      const h = pt.y + 0.007 * Math.sin(81 * t + i) + 0.003 * Math.cos(187 * t);
      for (let k = 0; k < 2; k++) {
        const altitude = k === 0 ? 0.56 : 0;
        pos.setXYZ(
          j + k * 521,
          radius * (Math.sin(az) + altitude * (Math.sin(az) * 0.68 - 0.072)),
          radius * (h + altitude - 0.092),
          -radius * Math.cos(az)
        );
      }
    }
    geo.computeVertexNormals();
    const mat = new T.MeshBasicNodeMaterial({
      side: T.DoubleSide,
      transparent: true,
      depthWrite: false,
      blending: T.AdditiveBlending,
    });
    const s = uv().x,
      a = uv().y;
    const shift = s.add(time.mul(i % 2 ? 0.0017 : -0.0013));
    const n = (freq: number, drift: number) =>
      texture(noise, vec2(shift.mul(freq).add(a.mul(drift)), 0.117 + i * 0.16)).x;
    const y = a
      .sub(0.145)
      .add(sin(time.mul(0.47).add(s.mul(67))).mul(0.023))
      .add(n(0.097, 0.006).sub(0.5).mul(0.042));
    const wind = sin(s.mul(47).add(time.mul(0.41)))
      .mul(0.345)
      .add(0.68);
    const comb = n(3.72, 0.039).mul(0.39).add(n(0.827, 0.018).mul(0.36)).add(n(0.26, 0.009).mul(0.61));
    const silk = comb
      .mul(wind)
      .mul(exp(y.abs().mul(-7.4)))
      .mul(smoothstep(-0.102, 0.043, y));
    const edge = exp(abs(y).mul(-48)).mul(comb.mul(0.37).add(0.12));
    const shade = mix(vec3(0.037, 0.98, 0.56), vec3(0.006, 0.24, 0.52), smoothstep(0.006, 0.23, y));
    const violet = mix(shade, vec3(0.33, 0.047, 0.55), smoothstep(0.162, 0.461, y));
    const tint = i === 1 ? vec3(0.24, 0.146, 0.68) : violet;
    const alpha = smoothstep(0.001, 0.125, a)
      .mul(smoothstep(0.002, 0.162, s))
      .mul(smoothstep(0.84, 0.998, s).oneMinus())
      .mul(smoothstep(0.6, 1, a).oneMinus());
    const fade = smoothstep(0.005, 0.39, abs(normalView.dot(positionViewDirection)));
    mat.colorNode = tint
      .mul(fade)
      .mul(brightness)
      .mul(silk.add(edge).mul(alpha).mul([0.78, 0.56, 0.34, 0.65][i]));
    const panel = new T.Mesh(geo, mat);
    panel.renderOrder = -4;
    group.add(panel);
  });
  return group;
}
