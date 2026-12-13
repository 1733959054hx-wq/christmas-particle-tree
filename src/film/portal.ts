import { dolly, ease, handover } from './score';
import * as T from 'three/webgpu';
import {
  abs,
  exp,
  float,
  length,
  mix,
  pow,
  screenUV,
  sin,
  smoothstep,
  sqrt,
  texture,
  uniform,
  vec2,
  vec3,
  vec4,
} from 'three/tsl';
import { bloom } from 'three/addons/tsl/display/BloomNode.js';
import { lens } from './hearth';

// The two endpoints and every camera pose are functions of a single clock.
// Scrubbing backwards never integrates velocities with a negative frame delta.
// Extra travel past the ornament reveals the fireplace.

export const closeup = 0.68;

export const overscan = 1.16;
export { dolly };

// Keep the ornament and its ray-traced rim registered as the lens swings
// past the branches to reveal the stockings, the tree and the window.
export function globeX(aspect: number) {
  return Math.min(0.195, 0.155 + Math.abs(aspect - 1.78) * 0.046);
}
export function roomOffset(p: number, aspect: number, reading = 0, cabin = 0) {
  return (
    reading * 0.249 +
    cabin * (0.251 - globeX(aspect)) +
    (1 - reading) * 0.231 * ease(0.61, 1, p) * Math.min(1, 1.78 / aspect)
  );
}

export function createPortal(renderer: T.WebGPURenderer) {
  const hdr = { type: T.HalfFloatType, colorSpace: T.LinearSRGBColorSpace };
  const lake = new T.RenderTarget(1, 1, { ...hdr, samples: 4 });
  const room = new T.RenderTarget(1, 1, {
    ...hdr,
    samples: 4,
    depthTexture: new T.DepthTexture(1, 1),
    generateMipmaps: true,
    minFilter: T.LinearMipmapLinearFilter,
  });
  // In r187 WebGLBackend.finishRender generates mipmaps *before* resolving
  // MSAA, leaving the previous camera pose in the out-of-focus samples.
  const backend = renderer.backend;
  const manualMips = 'isWebGLBackend' in backend && backend.isWebGLBackend;
  if (manualMips) room.texture.mipmapsAutoUpdate = false;
  const film = new T.RenderTarget(1, 1, { ...hdr, depthBuffer: false });
  const d = uniform(1),
    bend = uniform(0),
    scale = uniform(1),
    visible = uniform(0),
    focus = uniform(0);
  const aspect = uniform(1),
    pixel = uniform(0.001),
    drift = uniform(0),
    time = uniform(0);
  const uv = screenUV;
  const slide = uniform(0),
    read = uniform(0),
    fireside = uniform(0);
  const centered = uv.sub(0.5).add(vec2(slide, 0));
  const view = vec2(centered.x.mul(aspect), centered.y).mul(2 / lens);
  const ray = vec3(view, -1).normalize();
  // Solve |(0,0,d) + k*ray|^2=1 at the near root. q is a unit disk
  // in the film plane, so the projected silhouette stays round on resize.
  const q = view.mul(sqrt(d.mul(d).sub(1)));
  const r = length(q);
  const depth = sqrt(float(1).sub(q.dot(q)).max(0));
  const k = d.negate().mul(ray.z).sub(depth.mul(ray.z.negate()));
  const n = ray
    .mul(k)
    .add(vec3(0, 0, d))
    .normalize();
  const grazing = float(1).sub(n.dot(ray).negate().clamp());
  const fresnel = pow(grazing, 3.65);
  // Monotone radial map through the rim. The extra field around the capture
  // prevents clamped texel streaks as the silhouette sweeps the corners.
  const distortion = r.clamp().pow2().mul(bend);
  const delta = centered.mul(scale).mul(distortion.mul(0.075).add(1)).div(overscan);
  const split = delta.mul(distortion.mul(0.004));
  const st = delta.add(0.5);
  const interior = vec3(
    texture(lake.texture, st.sub(split)).r,
    texture(lake.texture, st).g,
    texture(lake.texture, st.add(split)).b
  );
  // Broad softbox glints and a divided window on the outer wall.
  const x = n.x.add(drift),
    y = n.y;
  const windowX = x.add(0.642).add(y.add(0.428).mul(0.19)).add(y.add(0.428).pow2().mul(0.45));
  const windowY = y.add(0.428).sub(windowX.mul(0.48)).sub(windowX.pow2().mul(0.71));
  const panes = smoothstep(0.003, 0.014, windowX.abs())
    .mul(smoothstep(0.004, 0.015, windowY.abs()))
    .mul(smoothstep(0.102, 0.127, windowX.abs()).oneMinus())
    .mul(smoothstep(0.176, 0.221, windowY.abs()).oneMinus())
    .mul(exp(windowY.mul(-4)));
  const flank = exp(abs(x.sub(0.765).add(y.mul(y).mul(0.48))).mul(-39)).mul(exp(abs(y.add(0.345)).mul(-5.3)));
  const hot = exp(length(vec2(x.sub(0.62), y.add(0.537))).mul(-37));
  const foot = exp(abs(y.sub(0.835).add(x.mul(x).mul(0.5))).mul(-54)).mul(exp(abs(x.add(0.24)).mul(-3)));
  const edge = exp(abs(r.sub(0.988)).mul(-186));
  const sheen = sin(x.mul(4).sub(y.mul(3.7)))
    .mul(0.5)
    .add(0.5);
  const key = exp(x.sub(0.62).abs().mul(-1.97)).add(exp(y.add(0.65).abs().mul(-4)).mul(0.45));
  const rim = vec3(1, 0.54, 0.21)
    .mul(
      flank
        .mul(1.52)
        .add(foot.mul(0.71))
        .add(fresnel.mul(0.08).add(fresnel.mul(key).mul(0.48)))
    )
    .add(vec3(0.79, 0.913, 1).mul(panes.mul(0.164).add(edge.mul(sheen).mul(0.51))))
    .add(vec3(1, 0.88, 0.58).mul(hot.mul(7.8)));
  const pulse = sin(st.x.mul(306).add(st.y.mul(152)).add(time.mul(3.2)));
  const sparkle = pulse
    .mul(0.17)
    .mul(smoothstep(0.88, 2.3, interior.r))
    .mul(bend);
  const glass = interior.mul(fresnel.mul(bend).mul(0.5).oneMinus().add(sparkle)).add(rim.mul(bend));
  // Only the opaque room enters the depth filter. Its lens never scatters
  // across the transparent shell, ice, sky or miniature tree.
  const z = texture(room.depthTexture!, uv).x;
  const distance = float(0.08 * 60).div(float(60).sub(z.mul(60 - 0.08)));
  const coc = distance.sub(d).abs().div(distance).mul(2.8).clamp(0, 1).mul(focus);
  // Keep the defocus radius in frame units at 4K. A fixed texel radius
  // made the view through the window twice as sharp on high-DPI screens.
  const blurLod = uniform(1.7);
  // Open the aperture for the letter shot, protecting near needles and cut glass.
  const side = smoothstep(0.317, 0.59, uv.x).mul(read);
  const lod = coc.mul(blurLod.add(side.mul(3.91)));
  const radius = coc.mul(vec2(float(1).div(aspect), 1)).mul(side.mul(0.028).add(3.56 / 1080));
  let roomRgb = texture(room.texture, uv).level(lod).rgb;
  for (let i = 1; i <= 12; i++) {
    const scale = Math.sqrt(i / 12);
    const dir = vec2(Math.cos(2.4 * i) * scale, Math.sin(2.4 * i) * scale);
    roomRgb = roomRgb.add(texture(room.texture, uv.add(radius.mul(dir))).level(lod).rgb);
  }
  // Short-range contact darkening at the feet of props, before glass and bloom.
  let occlusion: T.Node<'float'> = float(0);
  for (let i = 0; i < 10; i++) {
    const radius = ((i % 3) + 1) * 0.0043;
    const offset = vec2(Math.cos(2.4 * i) * radius, Math.sin(2.4 * i) * radius).div(vec2(aspect, 1));
    const depth = texture(room.depthTexture!, uv.add(offset)).x;
    const gap = distance.sub(float(4.8).div(float(60).sub(depth.mul(59.92))));
    occlusion = occlusion.add(smoothstep(0.042, 0.26, gap).mul(smoothstep(0.38, 1.6, gap).oneMinus()));
  }
  // Avoid drawing sharp depth discontinuities back onto defocused silhouettes.
  const contact = occlusion.mul(smoothstep(0.22, 0.73, coc).oneMinus());
  roomRgb = roomRgb.div(13).mul(exp(contact.mul(-0.094)));
  const wing = mix(smoothstep(0.331, 0.572, uv.x), smoothstep(0.412, 0.555, uv.x), fireside).mul(read);
  // Shoulder roll-off on the window and coals in the reading field.
  const paper = vec3(0.008, 0.006, 0.012).add(roomRgb.mul(0.244).div(roomRgb.mul(3.64).add(1)));
  roomRgb = mix(roomRgb, paper, wing);
  const coverage = smoothstep(float(1).sub(pixel), float(1).add(pixel), r).mul(visible);
  const composite = new T.NodeMaterial();
  composite.fragmentNode = vec4(
    mix(
      mix(
        glass.mul(float(1).sub(wing.mul(visible.oneMinus()).mul(0.76))),
        roomRgb,
        fresnel.mul(bend).mul(key.mul(-0.36).add(0.65))
      ),
      roomRgb,
      coverage
    ),
    1
  );
  const quad = new T.QuadMesh(composite);
  const pipeline = new T.RenderPipeline(renderer);
  const original = texture(film.texture, screenUV);
  const glow = bloom(original, 0.21, 0.25, 1.12);
  const vignette = float(1).sub(smoothstep(0.055, 0.52, uv.sub(0.5).dot(uv.sub(0.5))).mul(0.31));
  pipeline.outputNode = vec4(original.rgb.add(glow.rgb).mul(vignette), 1);

  return {
    lake,
    room,
    film,
    resize(w: number, h: number) {
      aspect.value = w / h;
      // Only the room's multisampled HDR + mip/depth buffers need a
      // separate budget. Keep the lens, glass, lake, text and output sharp.
      const factor = Math.min(1, Math.sqrt(2650000 / (w * h)));
      room.setSize(Math.round(w * factor), Math.round(h * factor));
      blurLod.value = Math.max(0.65, 1.7 + Math.log2(room.height / 1080));
      lake.setSize(Math.round(w * overscan), Math.round(h * overscan));
      film.setSize(w, h);
    },
    compose(p: number, clock: number, light: boolean, defocus: boolean, reading = 0, cabin = 0) {
      if (manualMips && p > handover) {
        if (!('generateMipmaps' in backend) || typeof backend.generateMipmaps !== 'function')
          throw new Error('WebGL backend cannot resolve room mipmaps');
        backend.generateMipmaps(room.texture);
      }
      read.value = reading;
      fireside.value = cabin;
      d.value = dolly(p, p > handover ? reading : 0, cabin);
      slide.value = p > handover ? roomOffset(p, aspect.value, reading, cabin) : 0;
      bend.value = ease(handover, 0.62, p);
      const zoom = (1.016 * Math.sqrt(d.value ** 2 - 1)) / lens;
      const smoothMax = (1 + zoom + Math.hypot(1 - zoom, 0.12)) * 0.5;
      scale.value = 1 + (smoothMax - 1) * ease(handover, 0.52, p);
      visible.value = Number(p > handover);
      focus.value =
        Number(defocus) * (1 - (1 - reading + cabin) * (0.748 + cabin * 0.127) * ease(0.742, 1, p));
      drift.value = Math.sin(clock * 0.64) * 0.008;
      time.value = clock;
      pixel.value = (1.4 * Math.sqrt(d.value ** 2 - 1)) / lens / film.height;
      glow.strength.value = light ? 0.21 : 0;
      renderer.setRenderTarget(film);
      quad.render(renderer);
      renderer.setRenderTarget(null);
      pipeline.render();
    },
    dispose() {
      for (const rt of [lake, room, film]) rt.dispose();
      composite.dispose();
      pipeline.dispose();
      glow.dispose();
    },
  };
}
