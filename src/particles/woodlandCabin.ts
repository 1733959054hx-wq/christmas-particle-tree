import * as THREE from 'three/webgpu';
import { attribute, color, exp, float, length, sin, smoothstep, uniform, uv, vec2, vec4 } from 'three/tsl';
import { woodlandHeight } from './woodlandTerrain';

export interface VillageFootprint {
  x: number;
  z: number;
  radius: number;
}

interface CottageSpec {
  x: number;
  z: number;
  yaw: number;
  scale: number;
  style: 'chalet' | 'log';
  hasSmoke: boolean;
  hasPorch?: boolean;
  hasFence?: boolean;
  hasMiniTree?: boolean;
}

/**
 * 11 Alpine Christmas cottages flanking both sides of the curving snow village plaza & lane
 * (strictly clear of the central snow plaza, GIFT_BOX_POS (-11.9, -40.5), WAIT_EYE, and the
 * 5.2s S-curve star chase corridor!).
 */
const VILLAGE_COTTAGES: readonly CottageSpec[] = [
  // Left Village Row (west of the plaza & S-curve lane)
  { x: -16.2, z: -5.4, yaw: 0.56, scale: 1.28, style: 'chalet', hasSmoke: true, hasFence: true, hasMiniTree: true },
  { x: -19.4, z: -13.8, yaw: 0.48, scale: 1.12, style: 'chalet', hasSmoke: false },
  { x: -20.8, z: -22.8, yaw: 0.42, scale: 1.02, style: 'log', hasSmoke: true },
  { x: -21.2, z: -32.4, yaw: 0.34, scale: 0.92, style: 'chalet', hasSmoke: false },
  { x: -5.2, z: -42.2, yaw: 0.14, scale: 0.82, style: 'chalet', hasSmoke: true },
  { x: -26.5, z: -26.4, yaw: 0.52, scale: 0.84, style: 'chalet', hasSmoke: false },

  // Right Village Row (mirroring the reference image's cozy foreground log cabin + half-timbered chalets!)
  { x: 16.0, z: -5.2, yaw: -0.58, scale: 1.32, style: 'log', hasSmoke: true, hasPorch: true, hasFence: true, hasMiniTree: true },
  { x: 17.4, z: -14.6, yaw: -0.48, scale: 1.16, style: 'chalet', hasSmoke: true },
  { x: 14.6, z: -24.4, yaw: -0.38, scale: 0.98, style: 'log', hasSmoke: false },
  { x: 9.8, z: -33.8, yaw: -0.26, scale: 0.86, style: 'chalet', hasSmoke: false },
  { x: 4.4, z: -43.4, yaw: -0.14, scale: 0.78, style: 'log', hasSmoke: true },
  { x: 23.4, z: -24.8, yaw: -0.5, scale: 0.82, style: 'chalet', hasSmoke: false },
];

/** 8 vintage cast-iron warm streetlamps lining the curving snow village plaza & street */
export const VILLAGE_LAMP_POSITIONS: ReadonlyArray<{ x: number; z: number }> = [
  { x: -12.4, z: -2.8 },
  { x: -13.6, z: -11.4 },
  { x: -15.6, z: -20.8 },
  { x: -17.2, z: -31.2 },
  { x: 12.2, z: -3.2 },
  { x: 12.4, z: -12.8 },
  { x: 10.2, z: -22.8 },
  { x: 6.4, z: -32.6 },
];

export const VILLAGE_FOOTPRINTS: readonly VillageFootprint[] = [
  ...VILLAGE_COTTAGES.map((c) => ({ x: c.x, z: c.z, radius: 3.4 * c.scale })),
  ...VILLAGE_LAMP_POSITIONS.map((l) => ({ x: l.x, z: l.z, radius: 1.8 })),
];

/** High-DPI procedural Bavarian half-timbered chalet facade with warm glowing windows & Christmas wreath */
function createChaletFacadeTexture(): THREE.CanvasTexture {
  const canvas = document.createElement('canvas');
  canvas.width = 512;
  canvas.height = 512;
  const ctx = canvas.getContext('2d')!;

  // Warm moonlit cream plaster wall
  const wallGrad = ctx.createLinearGradient(0, 0, 0, 512);
  wallGrad.addColorStop(0, '#c6b79f');
  wallGrad.addColorStop(1, '#9c8c77');
  ctx.fillStyle = wallGrad;
  ctx.fillRect(0, 0, 512, 512);

  // Subtle plaster stone base plinth
  ctx.fillStyle = '#4e5561';
  ctx.fillRect(0, 462, 512, 50);

  // Crisp dark oak Tudor half-timber beams
  ctx.fillStyle = '#2d2018';
  for (const y of [0, 232, 448]) ctx.fillRect(0, y, 512, 22);
  for (const x of [0, 166, 326, 490]) ctx.fillRect(x, 0, 22, 464);

  // Diagonal timber braces
  ctx.strokeStyle = '#2d2018';
  ctx.lineWidth = 16;
  for (const [x1, y1, x2, y2] of [
    [20, 232, 166, 20],
    [492, 232, 346, 20],
    [20, 448, 166, 254],
    [492, 448, 346, 254],
  ]) {
    ctx.beginPath();
    ctx.moveTo(x1, y1);
    ctx.lineTo(x2, y2);
    ctx.stroke();
  }

  // Helper to paint a warm glowing mullioned Alpine window with snow-dusted sill
  const drawWindow = (wx: number, wy: number, ww: number, wh: number) => {
    ctx.fillStyle = '#261a12';
    ctx.fillRect(wx - 8, wy - 8, ww + 16, wh + 16);
    const glow = ctx.createRadialGradient(
      wx + ww * 0.5,
      wy + wh * 0.55,
      6,
      wx + ww * 0.5,
      wy + wh * 0.5,
      ww * 0.72
    );
    glow.addColorStop(0, '#fff2c2');
    glow.addColorStop(0.5, '#ffca6b');
    glow.addColorStop(1, '#d98332');
    ctx.fillStyle = glow;
    ctx.fillRect(wx, wy, ww, wh);
    // Mullions
    ctx.fillStyle = '#3b2618';
    ctx.fillRect(wx + ww * 0.5 - 4, wy, 8, wh);
    ctx.fillRect(wx, wy + wh * 0.5 - 4, ww, 8);
    // Snow sill
    ctx.fillStyle = '#c8ddf0';
    ctx.fillRect(wx - 12, wy + wh + 4, ww + 24, 12);
  };

  drawWindow(44, 62, 92, 118);
  drawWindow(208, 62, 96, 118);
  drawWindow(376, 62, 92, 118);
  drawWindow(44, 286, 92, 116);
  drawWindow(376, 286, 92, 116);

  // Cozy arched timber front door + festive green wreath with red bow
  ctx.fillStyle = '#3d271a';
  ctx.fillRect(204, 278, 104, 184);
  ctx.strokeStyle = '#24160e';
  ctx.lineWidth = 8;
  ctx.strokeRect(204, 278, 104, 184);
  // Warm window pane in upper door
  drawWindow(228, 300, 56, 56);
  // Christmas wreath
  ctx.strokeStyle = '#1f5e39';
  ctx.lineWidth = 11;
  ctx.beginPath();
  ctx.arc(256, 392, 19, 0, Math.PI * 2);
  ctx.stroke();
  ctx.fillStyle = '#d62839';
  ctx.beginPath();
  ctx.arc(256, 374, 7, 0, Math.PI * 2);
  ctx.fill();

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = 4;
  return tex;
}

/** High-DPI procedural rustic horizontal cedar log-cabin facade with warm glowing windows */
function createLogCabinFacadeTexture(): THREE.CanvasTexture {
  const canvas = document.createElement('canvas');
  canvas.width = 512;
  canvas.height = 512;
  const ctx = canvas.getContext('2d')!;

  ctx.fillStyle = '#473022';
  ctx.fillRect(0, 0, 512, 512);

  // Horizontal rounded cedar logs
  const logH = 32;
  for (let y = 0; y < 512; y += logH) {
    const grad = ctx.createLinearGradient(0, y, 0, y + logH);
    grad.addColorStop(0, '#78543a');
    grad.addColorStop(0.45, '#5a3c28');
    grad.addColorStop(0.9, '#332015');
    grad.addColorStop(1, '#22150d');
    ctx.fillStyle = grad;
    ctx.fillRect(0, y, 512, logH);
  }

  const drawWindow = (wx: number, wy: number, ww: number, wh: number) => {
    ctx.fillStyle = '#291a10';
    ctx.fillRect(wx - 10, wy - 10, ww + 20, wh + 20);
    const glow = ctx.createRadialGradient(
      wx + ww * 0.5,
      wy + wh * 0.5,
      6,
      wx + ww * 0.5,
      wy + wh * 0.5,
      ww * 0.72
    );
    glow.addColorStop(0, '#fff2c4');
    glow.addColorStop(0.52, '#ffcb6e');
    glow.addColorStop(1, '#d88230');
    ctx.fillStyle = glow;
    ctx.fillRect(wx, wy, ww, wh);
    ctx.fillStyle = '#3d2718';
    ctx.fillRect(wx + ww * 0.5 - 4, wy, 8, wh);
    ctx.fillRect(wx, wy + wh * 0.5 - 4, ww, 8);
    ctx.fillStyle = '#c8ddf0';
    ctx.fillRect(wx - 12, wy + wh + 6, ww + 24, 12);
  };

  drawWindow(48, 250, 108, 124);
  drawWindow(356, 250, 108, 124);
  drawWindow(198, 66, 116, 114);

  // Rustic wooden front door + festive wreath
  ctx.fillStyle = '#422a1b';
  ctx.fillRect(202, 246, 108, 266);
  ctx.strokeStyle = '#25160d';
  ctx.lineWidth = 8;
  ctx.strokeRect(202, 246, 108, 266);
  ctx.strokeStyle = '#1f5e39';
  ctx.lineWidth = 12;
  ctx.beginPath();
  ctx.arc(256, 336, 22, 0, Math.PI * 2);
  ctx.stroke();
  ctx.fillStyle = '#d62839';
  ctx.beginPath();
  ctx.arc(256, 315, 7.5, 0, Math.PI * 2);
  ctx.fill();

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = 4;
  return tex;
}

/**
 * Pure 3D Procedural Alpine Christmas Snow Village matching the user's reference images:
 * - 12 Bavarian half-timbered chalets & rustic log cabins with high-DPI procedural facades
 * - Thick overhanging snow-blanket roofs, stone chimneys & animated curling smoke plumes
 * - Warm golden fairy-light eave garlands (single GPU Sprite draw call!)
 * - 8 vintage cast-iron warm streetlamps with glowing halos & warm snow ground light pools
 * - Cozy foreground fences & miniature warm-lit yard Christmas trees
 */
export function createChristmasVillage(lowSpec: boolean) {
  const group = new THREE.Group();
  group.name = '3D Alpine Christmas Snow Village';

  const uTime = uniform(0);
  const disposables: Array<{ dispose: () => void }> = [];

  const chaletTex = createChaletFacadeTexture();
  const logTex = createLogCabinFacadeTexture();
  disposables.push(chaletTex, logTex);

  const chaletMat = new THREE.MeshBasicMaterial({ map: chaletTex });
  const logMat = new THREE.MeshBasicMaterial({ map: logTex });
  const snowBrightMat = new THREE.MeshBasicMaterial({ color: 0xa6c1db });
  const snowShadowMat = new THREE.MeshBasicMaterial({ color: 0x7290ae });
  const timberDarkMat = new THREE.MeshBasicMaterial({ color: 0x261c16 });
  const stoneMat = new THREE.MeshBasicMaterial({ color: 0x3b4858 });
  const fenceWoodMat = new THREE.MeshBasicMaterial({ color: 0x4b3628 });
  const ironMat = new THREE.MeshBasicMaterial({ color: 0x161f2b });
  const lanternBulbMat = new THREE.MeshBasicMaterial({ color: 0xffe49c });
  const ribbonRedMat = new THREE.MeshBasicMaterial({ color: 0xc92638 });
  const miniPineMat = new THREE.MeshBasicMaterial({ color: 0x173c33 });
  disposables.push(
    chaletMat,
    logMat,
    snowBrightMat,
    snowShadowMat,
    timberDarkMat,
    stoneMat,
    fenceWoodMat,
    ironMat,
    lanternBulbMat,
    ribbonRedMat,
    miniPineMat
  );

  const bodyGeo = new THREE.BoxGeometry(3.8, 2.35, 3.0);
  const roofUnderGeo = new THREE.BoxGeometry(2.85, 0.16, 3.56);
  const roofSnowGeo = new THREE.BoxGeometry(2.94, 0.24, 3.62);
  const ridgeSnowGeo = new THREE.CylinderGeometry(0.16, 0.16, 3.62, 7);
  ridgeSnowGeo.rotateX(Math.PI / 2);
  const chimneyGeo = new THREE.BoxGeometry(0.46, 1.05, 0.46);
  const chimneySnowGeo = new THREE.BoxGeometry(0.58, 0.16, 0.58);
  const gableShape = new THREE.Shape();
  gableShape.moveTo(-1.92, 0);
  gableShape.lineTo(0, 1.38);
  gableShape.lineTo(1.92, 0);
  gableShape.closePath();
  const gableGeo = new THREE.ShapeGeometry(gableShape);
  const porchPostGeo = new THREE.BoxGeometry(0.13, 1.68, 0.13);
  const porchRoofGeo = new THREE.BoxGeometry(1.75, 0.16, 0.95);
  const fencePostGeo = new THREE.BoxGeometry(0.09, 0.62, 0.09);
  const fenceRailGeo = new THREE.BoxGeometry(1.6, 0.08, 0.06);
  const miniTreeGeo = new THREE.ConeGeometry(0.52, 1.45, 7);
  disposables.push(
    bodyGeo,
    roofUnderGeo,
    roofSnowGeo,
    ridgeSnowGeo,
    chimneyGeo,
    chimneySnowGeo,
    gableGeo,
    porchPostGeo,
    porchRoofGeo,
    fencePostGeo,
    fenceRailGeo,
    miniTreeGeo
  );

  // Collect all warm fairy-light eave bulbs & soft glow halos into single GPU Sprite draw calls!
  const fairyLights: number[] = [];
  const glowHalos: number[] = [];
  const chimneyTops: Array<{ x: number; y: number; z: number; scale: number }> = [];
  const worldPt = new THREE.Vector3();

  for (const spec of VILLAGE_COTTAGES) {
    const cottage = new THREE.Group();
    const groundY = woodlandHeight(spec.x, spec.z);
    cottage.position.set(spec.x, groundY - 0.15, spec.z);
    cottage.rotation.y = spec.yaw;
    cottage.scale.setScalar(spec.scale);

    const wallMat = spec.style === 'chalet' ? chaletMat : logMat;
    const body = new THREE.Mesh(bodyGeo, wallMat);
    body.position.y = 1.18;
    cottage.add(body);

    // Front & back gables
    for (const gz of [1.51, -1.51]) {
      const gable = new THREE.Mesh(gableGeo, wallMat);
      gable.position.set(0, 2.34, gz);
      if (gz < 0) gable.rotation.y = Math.PI;
      cottage.add(gable);
    }

    // Thick overhanging snow-blanketed gable roof
    for (const side of [-1, 1]) {
      const under = new THREE.Mesh(roofUnderGeo, timberDarkMat);
      under.position.set(side * 1.08, 2.98, 0);
      under.rotation.z = -side * 0.58;
      cottage.add(under);

      const snowSlab = new THREE.Mesh(roofSnowGeo, side === -1 ? snowBrightMat : snowShadowMat);
      snowSlab.position.set(side * 1.08, 3.14, 0);
      snowSlab.rotation.z = -side * 0.58;
      cottage.add(snowSlab);
    }
    const ridge = new THREE.Mesh(ridgeSnowGeo, snowBrightMat);
    ridge.position.set(0, 3.74, 0);
    cottage.add(ridge);

    // Stone chimney + snow cap
    const chimney = new THREE.Mesh(chimneyGeo, stoneMat);
    chimney.position.set(-0.85, 3.55, -0.45);
    cottage.add(chimney);
    const chimneyCap = new THREE.Mesh(chimneySnowGeo, snowBrightMat);
    chimneyCap.position.set(-0.85, 4.12, -0.45);
    cottage.add(chimneyCap);

    // Optional covered snow-dusted front porch (foreground hero log cabin!)
    if (spec.hasPorch) {
      for (const px of [-0.72, 0.72]) {
        const post = new THREE.Mesh(porchPostGeo, timberDarkMat);
        post.position.set(px, 0.84, 2.1);
        cottage.add(post);
      }
      const pRoof = new THREE.Mesh(porchRoofGeo, snowBrightMat);
      pRoof.position.set(0, 1.78, 1.9);
      pRoof.rotation.x = 0.22;
      cottage.add(pRoof);
    }

    // Optional rustic low wooden fence beside foreground cottages
    if (spec.hasFence) {
      const side = spec.x < 0 ? 1 : -1;
      for (let f = 0; f < 3; f++) {
        const post = new THREE.Mesh(fencePostGeo, fenceWoodMat);
        post.position.set(side * (2.2 + f * 0.65), 0.31, 1.45);
        cottage.add(post);
      }
      const rail = new THREE.Mesh(fenceRailGeo, fenceWoodMat);
      rail.position.set(side * 2.85, 0.44, 1.45);
      cottage.add(rail);
    }

    // Optional miniature warm-lit festive spruce beside front door (just like reference image!)
    if (spec.hasMiniTree) {
      const side = spec.x < 0 ? 1.55 : -1.55;
      const mini = new THREE.Mesh(miniTreeGeo, miniPineMat);
      mini.position.set(side, 0.72, 2.05);
      cottage.add(mini);
      cottage.updateMatrixWorld(true);
      for (let b = 0; b < 8; b++) {
        const bh = 0.25 + (b / 8) * 1.1;
        const br = 0.45 * (1 - bh / 1.55);
        const ba = b * 2.1;
        worldPt.set(side + Math.cos(ba) * br, bh, 2.05 + Math.sin(ba) * br).applyMatrix4(cottage.matrixWorld);
        fairyLights.push(worldPt.x, worldPt.y, worldPt.z, 0.14);
      }
    }

    group.add(cottage);
    cottage.updateMatrixWorld(true);

    // Record chimney top for curling smoke plumes
    if (spec.hasSmoke) {
      worldPt.set(-0.85, 4.24, -0.45).applyMatrix4(cottage.matrixWorld);
      chimneyTops.push({ x: worldPt.x, y: worldPt.y, z: worldPt.z, scale: spec.scale });
    }

    // Trace warm golden fairy-light beads along front gable eaves!
    const bulbsPerSide = lowSpec ? 6 : 9;
    for (const side of [-1, 1]) {
      for (let i = 0; i <= bulbsPerSide; i++) {
        const u = i / bulbsPerSide;
        const lx = side * u * 2.18;
        const ly = 3.66 - u * 1.44;
        const lz = 1.76;
        worldPt.set(lx, ly, lz).applyMatrix4(cottage.matrixWorld);
        fairyLights.push(worldPt.x, worldPt.y, worldPt.z, (0.14 + (i % 2) * 0.04) * spec.scale);
      }
    }
    // Horizontal eave lights along front wall
    const horizBulbs = lowSpec ? 6 : 10;
    for (let i = 0; i <= horizBulbs; i++) {
      const lx = -1.9 + (i / horizBulbs) * 3.8;
      worldPt.set(lx, 2.24, 1.58).applyMatrix4(cottage.matrixWorld);
      fairyLights.push(worldPt.x, worldPt.y, worldPt.z, 0.13 * spec.scale);
    }

    // Soft warm amber window glow halo spilling onto the snowy yard
    worldPt.set(0, 1.35, 1.9).applyMatrix4(cottage.matrixWorld);
    glowHalos.push(worldPt.x, worldPt.y, worldPt.z, 3.6 * spec.scale);
  }

  // =========================================================================
  // 8 Vintage Cast-Iron Warm Streetlamps + Snow Ground Light Pools
  // =========================================================================
  const lampPostGeo = new THREE.CylinderGeometry(0.055, 0.11, 3.2, 7);
  const lampHeadGeo = new THREE.CylinderGeometry(0.24, 0.14, 0.42, 6);
  const lampCapGeo = new THREE.ConeGeometry(0.32, 0.24, 6);
  const lampBowGeo = new THREE.BoxGeometry(0.22, 0.12, 0.16);
  const poolGeo = new THREE.PlaneGeometry(5.6, 5.6);
  poolGeo.rotateX(-Math.PI / 2);
  const poolMat = new THREE.MeshBasicNodeMaterial({
    transparent: true,
    depthWrite: false,
    blending: THREE.AdditiveBlending,
  });
  {
    const cUv = uv().sub(vec2(0.5, 0.5)).mul(2.0);
    const r = length(cUv);
    const pool = exp(r.mul(r).mul(-3.2)).mul(float(1.0).sub(smoothstep(0.65, 1.0, r)));
    poolMat.colorNode = vec4(color(0xffbe68).mul(0.55), pool.mul(0.32));
  }
  disposables.push(lampPostGeo, lampHeadGeo, lampCapGeo, lampBowGeo, poolGeo, poolMat);

  for (const lamp of VILLAGE_LAMP_POSITIONS) {
    const gy = woodlandHeight(lamp.x, lamp.z);
    const lampGroup = new THREE.Group();
    lampGroup.position.set(lamp.x, gy, lamp.z);

    const post = new THREE.Mesh(lampPostGeo, ironMat);
    post.position.y = 1.6;
    lampGroup.add(post);

    const bulb = new THREE.Mesh(lampHeadGeo, lanternBulbMat);
    bulb.position.y = 3.38;
    lampGroup.add(bulb);

    const cap = new THREE.Mesh(lampCapGeo, ironMat);
    cap.position.y = 3.7;
    lampGroup.add(cap);

    const bow = new THREE.Mesh(lampBowGeo, ribbonRedMat);
    bow.position.set(0, 2.75, 0.06);
    lampGroup.add(bow);

    const pool = new THREE.Mesh(poolGeo, poolMat);
    pool.position.y = 0.05;
    pool.renderOrder = -0.8;
    lampGroup.add(pool);

    group.add(lampGroup);

    // Warm streetlamp lantern halo
    glowHalos.push(lamp.x, gy + 3.38, lamp.z, 2.9);
  }

  // =========================================================================
  // Single-Draw-Call Warm Fairy-Light Eave Garlands (SpriteNodeMaterial)
  // =========================================================================
  const fairyMat = new THREE.SpriteNodeMaterial({
    transparent: true,
    depthWrite: false,
    blending: THREE.AdditiveBlending,
  });
  {
    const aLight = attribute('aLight', 'vec4');
    fairyMat.positionNode = aLight.xyz;
    fairyMat.scaleNode = aLight.w;
    const cUv = uv().sub(vec2(0.5, 0.5)).mul(2.0);
    const r = length(cUv);
    const core = exp(r.mul(r).mul(-12.0));
    const halo = exp(r.mul(r).mul(-3.8)).mul(0.55);
    const twinkle = sin(uTime.mul(2.4).add(aLight.x.mul(3.1)).add(aLight.z.mul(2.3)))
      .mul(0.18)
      .add(0.82);
    const mask = core.add(halo).mul(float(1.0).sub(smoothstep(0.65, 1.0, r)));
    fairyMat.colorNode = vec4(color(0xffe19c).mul(1.25).mul(twinkle), mask.mul(0.92));
  }
  const fairySprite = new THREE.Sprite(fairyMat);
  fairySprite.geometry = fairySprite.geometry.clone();
  fairySprite.geometry.setAttribute('aLight', new THREE.InstancedBufferAttribute(new Float32Array(fairyLights), 4));
  fairySprite.count = fairyLights.length / 4;
  fairySprite.frustumCulled = false;
  fairySprite.renderOrder = 0.4;
  group.add(fairySprite);
  disposables.push(fairyMat, fairySprite.geometry);

  // =========================================================================
  // Single-Draw-Call Soft Warm Window & Streetlamp Glow Halos
  // =========================================================================
  const haloMat = new THREE.SpriteNodeMaterial({
    transparent: true,
    depthWrite: false,
    blending: THREE.AdditiveBlending,
  });
  {
    const aGlow = attribute('aGlow', 'vec4');
    haloMat.positionNode = aGlow.xyz;
    haloMat.scaleNode = aGlow.w;
    const cUv = uv().sub(vec2(0.5, 0.5)).mul(2.0);
    const r = length(cUv);
    const soft = exp(r.mul(r).mul(-3.8)).mul(float(1.0).sub(smoothstep(0.65, 1.0, r)));
    haloMat.colorNode = vec4(color(0xffba62).mul(0.68), soft.mul(0.32));
  }
  const haloSprite = new THREE.Sprite(haloMat);
  haloSprite.geometry = haloSprite.geometry.clone();
  haloSprite.geometry.setAttribute('aGlow', new THREE.InstancedBufferAttribute(new Float32Array(glowHalos), 4));
  haloSprite.count = glowHalos.length / 4;
  haloSprite.frustumCulled = false;
  haloSprite.renderOrder = 0.3;
  group.add(haloSprite);
  disposables.push(haloMat, haloSprite.geometry);

  // =========================================================================
  // Animated Curling Chimney Smoke Plumes
  // =========================================================================
  const PUFFS_PER_CHIMNEY = lowSpec ? 6 : 9;
  const smokeMat = new THREE.SpriteNodeMaterial({
    transparent: true,
    depthWrite: false,
  });
  {
    const cUv = uv().sub(vec2(0.5, 0.5)).mul(2.0);
    const r = length(cUv);
    const puff = exp(r.mul(r).mul(-3.2)).mul(float(1.0).sub(smoothstep(0.62, 1.0, r)));
    smokeMat.colorNode = vec4(color(0xa9c3dd), puff.mul(0.18));
  }
  disposables.push(smokeMat);

  const smokeEntries: Array<{
    sprite: THREE.Sprite;
    origin: { x: number; y: number; z: number; scale: number };
    offset: number;
  }> = [];
  for (let c = 0; c < chimneyTops.length; c++) {
    const origin = chimneyTops[c];
    for (let i = 0; i < PUFFS_PER_CHIMNEY; i++) {
      const sprite = new THREE.Sprite(smokeMat);
      group.add(sprite);
      smokeEntries.push({ sprite, origin, offset: (i + c * 0.37) / PUFFS_PER_CHIMNEY });
    }
  }

  const update = (elapsed: number): void => {
    uTime.value = elapsed;
    for (let i = 0; i < smokeEntries.length; i++) {
      const e = smokeEntries[i];
      const phase = ((elapsed * 0.22 + e.offset) % 1 + 1) % 1;
      const sway = Math.sin(elapsed * 1.1 + i * 0.8) * (0.14 + phase * 0.45);
      const rise = phase * 4.6 * e.origin.scale;
      const driftX = phase * 1.15 + sway;
      const scale = (0.28 + phase * 1.15) * e.origin.scale;
      e.sprite.position.set(
        e.origin.x + driftX,
        e.origin.y + rise,
        e.origin.z + Math.cos(elapsed * 0.75 + i) * 0.14 * phase
      );
      e.sprite.scale.set(scale, scale * 0.9, 1);
    }
  };

  return {
    group,
    update,
    dispose() {
      group.removeFromParent();
      for (const e of smokeEntries) e.sprite.geometry.dispose();
      for (const d of disposables) d.dispose();
    },
  };
}

/** Legacy alias preserved for backward compatibility */
export const createWoodlandCabin = () => createChristmasVillage(false);
