import * as THREE from 'three/webgpu';
import { RoundedBoxGeometry } from 'three/addons/geometries/RoundedBoxGeometry.js';
import {
  abs,
  attribute,
  color,
  dot,
  exp,
  float,
  fract,
  length,
  mix,
  mx_noise_float,
  normalView,
  positionViewDirection,
  pow,
  sin,
  smoothstep,
  uniform,
  uv,
  vec2,
  vec3,
  vec4,
} from 'three/tsl';
import { GIFT_BOX_POS, type GiftUnboxFrame } from '../core/starArrival';
import { DEFAULT_GIFT_FROM, type GiftParams } from '../types';

export interface ArrivalGiftBoxSystem {
  group: THREE.Group;
  hitTargets: THREE.Object3D[];
  setHovered: (hovered: boolean) => void;
  getLightWorld: (out: THREE.Vector3) => THREE.Vector3;
  update: (
    dt: number,
    elapsed: number,
    unbox: GiftUnboxFrame | null,
    arrivalSeconds: number | null,
    gesturePull?: number
  ) => void;
  dispose: () => void;
}

/** Sweep a wide satin strip from the knot, around the folded edge and back under itself. */
function createBowLoop(): THREE.BufferGeometry {
  const curve = new THREE.CatmullRomCurve3([
    new THREE.Vector3(0, 0.035, 0),
    new THREE.Vector3(0.19, 0.18, -0.016),
    new THREE.Vector3(0.37, 0.20, -0.03),
    new THREE.Vector3(0.405, 0.085, 0),
    new THREE.Vector3(0.27, 0.015, 0.012),
    new THREE.Vector3(0, 0.022, 0),
  ]);
  const geometry = new THREE.PlaneGeometry(1, 1, 4, 30);
  const positions = geometry.attributes.position;
  for (let row = 0; row <= 30; row++) {
    const t = row / 30;
    const center = curve.getPoint(t);
    const width = 0.038 + 0.046 * Math.sin(t * Math.PI);
    for (let col = 0; col <= 4; col++) {
      const v = col / 2 - 1;
      const fold = 0.012 * (1 - v * v) + 0.042 * v * Math.sin(2 * Math.PI * t);
      positions.setXYZ(row * 5 + col, center.x, center.y + fold, center.z + width * v);
    }
  }
  geometry.computeVertexNormals();
  return geometry;
}

function createCrimsonVelvetTexture(): THREE.CanvasTexture {
  const size = 512;
  const canvas = document.createElement('canvas');
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext('2d');
  if (ctx) {
    const grad = ctx.createLinearGradient(0, 0, size, size);
    grad.addColorStop(0, '#9e0d25');
    grad.addColorStop(0.5, '#75081a');
    grad.addColorStop(1, '#480614');
    ctx.fillStyle = grad;
    ctx.fillRect(0, 0, size, size);

    ctx.fillStyle = 'rgba(255, 224, 178, 0.035)';
    for (let y = 0; y < size; y += 4) {
      ctx.fillRect(0, y, size, 1);
    }

    ctx.strokeStyle = 'rgba(244, 210, 132, 0.16)';
    ctx.lineWidth = 1.4;
    const step = 64;
    for (let i = -size; i <= size * 2; i += step) {
      ctx.beginPath();
      ctx.moveTo(i, 0);
      ctx.lineTo(i + size, size);
      ctx.stroke();

      ctx.beginPath();
      ctx.moveTo(i, size);
      ctx.lineTo(i + size, 0);
      ctx.stroke();
    }

    ctx.fillStyle = 'rgba(255, 226, 152, 0.38)';
    for (let gx = step / 2; gx < size; gx += step) {
      for (let gy = step / 2; gy < size; gy += step) {
        ctx.beginPath();
        for (let k = 0; k < 8; k++) {
          const r = k % 2 === 0 ? 5.5 : 2.0;
          const a = (k * Math.PI) / 4;
          const px = gx + Math.cos(a) * r;
          const py = gy + Math.sin(a) * r;
          if (k === 0) ctx.moveTo(px, py);
          else ctx.lineTo(px, py);
        }
        ctx.closePath();
        ctx.fill();
      }
    }
  }

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.needsUpdate = true;
  return tex;
}

function wrapCanvasText(
  ctx: CanvasRenderingContext2D,
  text: string,
  maxWidth: number,
  maxLines: number
): string[] {
  const chars = Array.from(text);
  const lines: string[] = [];
  let current = '';
  for (const ch of chars) {
    const test = current + ch;
    if (current && ctx.measureText(test).width > maxWidth) {
      lines.push(current);
      current = ch;
      if (lines.length === maxLines - 1) break;
    } else {
      current = test;
    }
  }
  const consumed = lines.join('').length;
  const rest = chars.slice(consumed).join('');
  if (rest) {
    let trimmed = rest;
    while (trimmed.length > 1 && ctx.measureText(`${trimmed}…`).width > maxWidth && lines.length >= maxLines - 1) {
      trimmed = trimmed.slice(0, -1);
    }
    lines.push(trimmed === rest ? rest : `${trimmed}…`);
  }
  return lines.slice(0, maxLines);
}

/**
 * Renders a crisp, boutique warm-ivory parchment & gold-foil holiday card texture (1024x676)
 * with pure stationery typography — zero floating UI buttons.
 */
function createParchmentCardTexture(gift: GiftParams, maxAnisotropy: number): THREE.CanvasTexture {
  const W = 1024;
  const H = 676;
  const canvas = document.createElement('canvas');
  canvas.width = W;
  canvas.height = H;
  const ctx = canvas.getContext('2d');

  if (ctx) {
    // 1. Rich antique warm-ivory parchment gradient (calibrated strictly below HDR bloom threshold!)
    const bg = ctx.createRadialGradient(W * 0.62, H * 0.25, 40, W * 0.5, H * 0.5, W * 0.78);
    bg.addColorStop(0, '#ead9b8');
    bg.addColorStop(0.58, '#dcc59b');
    bg.addColorStop(1, '#c9ae80');
    ctx.fillStyle = bg;
    ctx.fillRect(0, 0, W, H);

    // Subtle cotton-linen paper fibers & warm vignette framing
    ctx.fillStyle = 'rgba(92, 62, 26, 0.045)';
    for (let y = 0; y < H; y += 5) {
      ctx.fillRect(0, y, W, 1);
    }
    for (let x = 0; x < W; x += 9) {
      ctx.fillRect(x, 0, 1, H);
    }

    // 2. Crisp embossed antique-gold foil double frame
    ctx.strokeStyle = '#9a681c';
    ctx.lineWidth = 5;
    ctx.strokeRect(26, 26, W - 52, H - 52);
    ctx.strokeStyle = 'rgba(138, 92, 26, 0.58)';
    ctx.lineWidth = 2.4;
    ctx.strokeRect(44, 44, W - 88, H - 88);

    // Delicate corner diamond accents
    ctx.fillStyle = '#966418';
    for (const [cx, cy] of [
      [W - 44, 44],
      [44, H - 44],
      [W - 44, H - 44],
    ]) {
      ctx.beginPath();
      ctx.moveTo(cx, cy - 9);
      ctx.lineTo(cx + 9, cy);
      ctx.lineTo(cx, cy + 9);
      ctx.lineTo(cx - 9, cy);
      ctx.closePath();
      ctx.fill();
    }

    // 3. High-contrast punched brass grommet eyelet in upper-left corner
    const gx = 86;
    const gy = 86;
    ctx.beginPath();
    ctx.arc(gx, gy, 28, 0, Math.PI * 2);
    ctx.fillStyle = '#9c6a1e';
    ctx.fill();
    ctx.beginPath();
    ctx.arc(gx, gy, 22, 0, Math.PI * 2);
    ctx.fillStyle = '#d9a74c';
    ctx.fill();
    ctx.beginPath();
    ctx.arc(gx, gy, 13, 0, Math.PI * 2);
    ctx.fillStyle = '#142030';
    ctx.fill();

    // 4. Embossed gold 4-point star seal at top center
    ctx.save();
    ctx.translate(W / 2, 126);
    ctx.fillStyle = '#946218';
    ctx.beginPath();
    for (let k = 0; k < 8; k++) {
      const r = k % 2 === 0 ? 30 : 9.5;
      const a = (k * Math.PI) / 4;
      const px = Math.cos(a) * r;
      const py = Math.sin(a) * r;
      if (k === 0) ctx.moveTo(px, py);
      else ctx.lineTo(px, py);
    }
    ctx.closePath();
    ctx.fill();
    ctx.restore();

    // 5. Kicker ("MERRY CHRISTMAS" / "WINTER STARLIGHT")
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillStyle = '#7c4f12';
    ctx.font = '700 30px "Georgia", "Times New Roman", serif';
    const kickerText = gift.hasCustomParams ? 'M E R R Y   C H R I S T M A S' : 'W I N T E R   S T A R L I G H T';
    ctx.fillText(kickerText, W / 2, 202);

    // Crisp gold divider line
    ctx.strokeStyle = 'rgba(138, 92, 26, 0.5)';
    ctx.lineWidth = 2.4;
    ctx.beginPath();
    ctx.moveTo(W * 0.28, 240);
    ctx.lineTo(W * 0.72, 240);
    ctx.stroke();

    // 6. Recipient Title ("致 Danny" or "雪夜圣诞树") in deep espresso ink
    const titleText = gift.hasCustomParams ? `致 ${gift.to}` : '雪夜圣诞树';
    const titleLen = Array.from(titleText).length;
    const titleSize = titleLen > 12 ? 68 : titleLen > 8 ? 88 : 116;
    ctx.fillStyle = '#1b1109';
    ctx.font = `700 ${titleSize}px "Songti SC", "STSong", "Noto Serif CJK SC", "SimSun", Georgia, serif`;
    ctx.fillText(titleText, W / 2, 344, W - 150);

    // 7. Subtitle ("来自 xxx 的一封雪夜星光祝福") in crisp dark sepia ink
    const subText = gift.hasCustomParams && gift.from && gift.from !== DEFAULT_GIFT_FROM
      ? `来自 ${gift.from} 的一封雪夜星光祝福`
      : '轻触礼盒，点亮这个雪夜';
    ctx.fillStyle = '#3b2615';
    ctx.font = '500 52px "PingFang SC", "Hiragino Sans GB", "Microsoft YaHei", sans-serif';
    const subLines = wrapCanvasText(ctx, subText, W - 160, 2);
    const baseSubY = subLines.length > 1 ? 464 : 482;
    for (let i = 0; i < subLines.length; i++) {
      ctx.fillText(subLines[i], W / 2, baseSubY + i * 58);
    }

    // 8. Delicate filigree footer flourish (no fake UI button!)
    ctx.fillStyle = '#8d5d1a';
    ctx.font = '600 28px "Georgia", serif';
    ctx.fillText('✦   ·   ✦', W / 2, 592);
  }

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.minFilter = THREE.LinearMipmapLinearFilter;
  tex.magFilter = THREE.LinearFilter;
  tex.anisotropy = Math.max(1, maxAnisotropy);
  tex.needsUpdate = true;
  return tex;
}

export function createArrivalGiftBox(
  gift: GiftParams,
  maxAnisotropy = 4
): ArrivalGiftBoxSystem {
  const group = new THREE.Group();
  group.position.set(GIFT_BOX_POS.x, GIFT_BOX_POS.y, GIFT_BOX_POS.z);
  group.rotation.y = 0.26;

  const disposables: Array<{ dispose: () => void }> = [];
  const uFade = uniform(1.0);
  const uBoxFade = uniform(1.0);
  const uLidFade = uniform(1.0);
  const uRibbonFade = uniform(1.0);
  const uCardFade = uniform(1.0);
  const uCordFade = uniform(1.0);
  const uShockwave = uniform(0.0);
  const uDustBurst = uniform(0.0);
  const uDustActive = uniform(1.0);
  const uTime = uniform(0.0);
  const uSeamGlow = uniform(0.7);
  const uBeam = uniform(0.0);

  const velvetTex = createCrimsonVelvetTexture();
  disposables.push(velvetTex);

  const velvetMat = new THREE.MeshStandardNodeMaterial({
    map: velvetTex,
    roughness: 0.87,
    color: 0xdfc8c8,
    metalness: 0.08,
    transparent: true,
    depthWrite: true,
  });
  const vNdotV = abs(dot(normalView, positionViewDirection)).clamp(0.0, 1.0);
  const vFresnel = pow(float(1.0).sub(vNdotV), float(2.4));
  velvetMat.emissiveNode = color(0x4d0a16).mul(0.55).add(color(0xffbd83).mul(vFresnel).mul(0.07));
  velvetMat.opacityNode = uBoxFade;

  const lidVelvetMat = new THREE.MeshStandardNodeMaterial({
    color: 0x8d0c21,
    roughness: 0.84,
    metalness: 0.08,
    transparent: true,
    depthWrite: true,
  });
  lidVelvetMat.emissiveNode = color(0x4d0a16).mul(0.55).add(color(0xffbd83).mul(vFresnel).mul(0.07));
  lidVelvetMat.opacityNode = uLidFade;

  const interiorMat = new THREE.MeshStandardNodeMaterial({
    color: 0x3b0711,
    roughness: 0.85,
    metalness: 0.0,
    transparent: true,
    depthWrite: true,
  });
  interiorMat.emissiveNode = color(0xffc974).mul(uSeamGlow.mul(0.45).add(uBeam.mul(0.85)));
  interiorMat.opacityNode = uBoxFade;

  const goldRibbonMat = new THREE.MeshStandardNodeMaterial({
    color: 0xe9af59,
    side: THREE.DoubleSide,
    roughness: 0.27,
    metalness: 0.68,
    transparent: true,
    depthWrite: true,
  });
  const rNdotV = abs(dot(normalView, positionViewDirection)).clamp(0.0, 1.0);
  const rFresnel = pow(float(1.0).sub(rNdotV), float(2.0));
  goldRibbonMat.emissiveNode = color(0xc9963e).mul(0.14).add(color(0xfff1c4).mul(rFresnel).mul(0.38));
  goldRibbonMat.opacityNode = uRibbonFade;

  const lidTrimMat = new THREE.MeshStandardNodeMaterial({
    color: 0xf4cf7e,
    roughness: 0.24,
    metalness: 0.68,
    transparent: true,
    depthWrite: true,
  });
  lidTrimMat.emissiveNode = color(0xc9963e).mul(0.14).add(color(0xfff1c4).mul(rFresnel).mul(0.38));
  lidTrimMat.opacityNode = uLidFade;

  disposables.push(velvetMat, lidVelvetMat, interiorMat, goldRibbonMat, lidTrimMat);

  // Squash-and-stretch root for playful Pixar breathing & pop anticipation
  const bounceRoot = new THREE.Group();
  group.add(bounceRoot);

  const W = 1.14;
  const H = 0.84;
  const D = 1.14;
  const wallT = 0.065;

  // 1. Hollow Box Base with Bottom-Hinged Petal Walls + Radiant Magic Floor Cushion
  const frontBackGeo = new THREE.BoxGeometry(W, H, wallT);
  const leftRightGeo = new THREE.BoxGeometry(wallT, H, D - wallT * 2);
  const bottomGeo = new THREE.BoxGeometry(W - wallT * 2, wallT, D - wallT * 2);
  disposables.push(frontBackGeo, leftRightGeo, bottomGeo);

  const frontPivot = new THREE.Group();
  frontPivot.position.set(0, 0, D / 2 - wallT / 2);
  const wallFront = new THREE.Mesh(frontBackGeo, velvetMat);
  wallFront.position.set(0, H / 2, 0);
  frontPivot.add(wallFront);

  const backPivot = new THREE.Group();
  backPivot.position.set(0, 0, -D / 2 + wallT / 2);
  const wallBack = new THREE.Mesh(frontBackGeo, velvetMat);
  wallBack.position.set(0, H / 2, 0);
  backPivot.add(wallBack);

  const leftPivot = new THREE.Group();
  leftPivot.position.set(-W / 2 + wallT / 2, 0, 0);
  const wallLeft = new THREE.Mesh(leftRightGeo, velvetMat);
  wallLeft.position.set(0, H / 2, 0);
  leftPivot.add(wallLeft);

  const rightPivot = new THREE.Group();
  rightPivot.position.set(W / 2 - wallT / 2, 0, 0);
  const wallRight = new THREE.Mesh(leftRightGeo, velvetMat);
  wallRight.position.set(0, H / 2, 0);
  rightPivot.add(wallRight);

  const floorBase = new THREE.Mesh(bottomGeo, interiorMat);
  floorBase.position.set(0, wallT / 2, 0);

  const innerGlowGeo = new THREE.PlaneGeometry(W - wallT * 2.2, D - wallT * 2.2);
  innerGlowGeo.rotateX(-Math.PI / 2);
  const innerGlowMat = new THREE.MeshBasicNodeMaterial({
    transparent: true,
    depthWrite: false,
    blending: THREE.AdditiveBlending,
  });
  const igUv = uv().sub(0.5).mul(2.0);
  const igR = igUv.dot(igUv);
  const igMask = exp(igR.mul(-1.8));
  innerGlowMat.colorNode = vec4(
    vec3(1.0, 0.86, 0.52).mul(uSeamGlow.mul(0.8).add(uBeam.mul(2.1))),
    igMask.mul(uBoxFade)
  );
  const innerGlowMesh = new THREE.Mesh(innerGlowGeo, innerGlowMat);
  innerGlowMesh.position.set(0, 0.14, 0);
  disposables.push(innerGlowGeo, innerGlowMat);

  const ribbonV1Geo = new RoundedBoxGeometry(0.17, H + 0.008, D + 0.022, 2, 0.01);
  const ribbonV2Geo = new RoundedBoxGeometry(W + 0.022, H + 0.008, 0.17, 2, 0.01);
  disposables.push(ribbonV1Geo, ribbonV2Geo);
  const ribbonBase1 = new THREE.Mesh(ribbonV1Geo, goldRibbonMat);
  ribbonBase1.position.set(0, H / 2, 0);
  const ribbonBase2 = new THREE.Mesh(ribbonV2Geo, goldRibbonMat);
  ribbonBase2.position.set(0, H / 2, 0);

  const seamGeo = new THREE.BoxGeometry(W + 0.06, 0.048, D + 0.06);
  const seamMat = new THREE.MeshBasicNodeMaterial({
    transparent: true,
    depthWrite: false,
    blending: THREE.AdditiveBlending,
  });
  seamMat.colorNode = vec4(vec3(1.0, 0.84, 0.44).mul(1.55).mul(uSeamGlow), uSeamGlow.mul(0.85).mul(uFade));
  const seamMesh = new THREE.Mesh(seamGeo, seamMat);
  seamMesh.position.set(0, H - 0.01, 0);
  disposables.push(seamGeo, seamMat);

  bounceRoot.add(
    frontPivot,
    backPivot,
    leftPivot,
    rightPivot,
    floorBase,
    innerGlowMesh,
    ribbonBase1,
    ribbonBase2,
    seamMesh
  );

  // 2. Hinged Lid Group
  const lidW = W + 0.09;
  const lidH = 0.22;
  const lidD = D + 0.09;
  const lidPivot = new THREE.Group();
  lidPivot.position.set(0, H - 0.02, -lidD / 2);
  bounceRoot.add(lidPivot);

  const lidBody = new THREE.Group();
  lidBody.position.set(0, 0, lidD / 2);
  lidPivot.add(lidBody);

  const lidGeo = new RoundedBoxGeometry(lidW, lidH, lidD, 3, 0.022);
  const lidTrimGeo = new RoundedBoxGeometry(lidW + 0.016, 0.032, lidD + 0.016, 2, 0.01);
  const lidRib1Geo = new RoundedBoxGeometry(0.175, lidH + 0.014, lidD + 0.018, 2, 0.012);
  const lidRib2Geo = new RoundedBoxGeometry(lidW + 0.018, lidH + 0.014, 0.175, 2, 0.012);
  disposables.push(lidGeo, lidTrimGeo, lidRib1Geo, lidRib2Geo);

  const lidMesh = new THREE.Mesh(lidGeo, lidVelvetMat);
  lidMesh.position.y = lidH / 2;
  const lidTrim = new THREE.Mesh(lidTrimGeo, lidTrimMat);
  lidTrim.position.y = 0.02;
  const lidRib1 = new THREE.Mesh(lidRib1Geo, goldRibbonMat);
  lidRib1.position.y = lidH / 2;
  const lidRib2 = new THREE.Mesh(lidRib2Geo, goldRibbonMat);
  lidRib2.position.y = lidH / 2;

  const bowGroup = new THREE.Group();
  bowGroup.position.set(0, lidH + 0.01, 0);

  const loopGeo = createBowLoop();
  const knotGeo = new THREE.SphereGeometry(0.088, 14, 12);
  const tailGeo = new THREE.BoxGeometry(0.11, 0.016, 0.42);
  disposables.push(loopGeo, knotGeo, tailGeo);

  for (let i = 0; i < 6; i++) {
    const loop = new THREE.Mesh(loopGeo, goldRibbonMat);
    const outer = i % 2 === 0;
    loop.scale.set(outer ? 1.12 : 0.89, outer ? 0.94 : 1.25, 1);
    loop.rotation.y = (i * Math.PI) / 3 + 0.16;
    bowGroup.add(loop);
  }
  const knot = new THREE.Mesh(knotGeo, goldRibbonMat);
  knot.scale.set(1.15, 0.85, 1.15);
  knot.position.y = 0.06;
  bowGroup.add(knot);

  for (const side of [-1, 1]) {
    const tail = new THREE.Mesh(tailGeo, goldRibbonMat);
    tail.position.set(side * 0.18, 0.018, 0.28);
    tail.rotation.y = side * 0.46;
    tail.rotation.x = 0.06;
    bowGroup.add(tail);
  }

  lidBody.add(lidMesh, lidTrim, lidRib1, lidRib2, bowGroup);

  // =========================================================================
  // 3. Physically Grounded 3D Warm-Ivory Parchment Card Resting in the Snow
  //    + Real Gravity-Drooping 3D Gold Silk Cord from the Bow Down to the Card!
  // =========================================================================
  const cardW = 1.32;
  const cardH = cardW * 676 / 1024;
  const cardY = cardH * Math.cos(0.22) * 0.5;
  const cardT = 0.026;
  const cardTex = createParchmentCardTexture(gift, maxAnisotropy);
  disposables.push(cardTex);

  // Strictly LDR unlit parchment shader (luminance <= 0.82 < 0.94 bloom threshold -> zero whiteout, print-crisp text!)
  const cardFrontMat = new THREE.MeshBasicNodeMaterial({
    map: cardTex,
    color: 0xf9f2e0,
    transparent: true,
    depthWrite: true,
  });
  cardFrontMat.opacityNode = uCardFade;

  const cardEdgeMat = new THREE.MeshStandardNodeMaterial({
    color: 0xc29546,
    roughness: 0.42,
    metalness: 0.55,
    transparent: true,
    depthWrite: true,
  });
  cardEdgeMat.opacityNode = uCardFade;

  const cardBackMat = new THREE.MeshStandardNodeMaterial({
    color: 0xcab48c,
    roughness: 0.85,
    metalness: 0.02,
    transparent: true,
    depthWrite: true,
  });
  cardBackMat.opacityNode = uCardFade;
  disposables.push(cardFrontMat, cardEdgeMat, cardBackMat);

  // BoxGeometry material order: [+x, -x, +y, -y, +z (front), -z (back)]
  const cardGeo = new THREE.BoxGeometry(cardW, cardH, cardT);
  const cardMesh = new THREE.Mesh(cardGeo, [
    cardEdgeMat,
    cardEdgeMat,
    cardEdgeMat,
    cardEdgeMat,
    cardFrontMat,
    cardBackMat,
  ]);
  // Firmly planted in the snow with clean visual separation to the right of the crimson velvet box!
  cardMesh.position.set(1.44, cardY, 0.48);
  cardMesh.rotation.order = 'YXZ';
  cardMesh.rotation.y = -0.22;
  cardMesh.rotation.x = -0.22;
  cardMesh.updateMatrix();
  group.add(cardMesh);
  disposables.push(cardGeo);

  // Compute exact 3D position of the punched brass grommet eyelet on the resting card
  const eyeletLocalOnCard = new THREE.Vector3(
    (86 / 1024 - 0.5) * cardW,
    (0.5 - 86 / 676) * cardH,
    cardT * 0.55
  );
  const eyeletInGroup = eyeletLocalOnCard.applyMatrix4(cardMesh.matrix);

  // Real 3D gravity-drooping golden silk cord curving cleanly in open air from bow -> snow gap -> card eyelet!
  const cordCurve = new THREE.CatmullRomCurve3([
    new THREE.Vector3(0.24, H + lidH + 0.08, 0.24), // tied cleanly to front-right of 3D golden bow
    new THREE.Vector3(0.62, H + lidH * 0.42, 0.50), // arcs gently over front-right corner of lid
    new THREE.Vector3(0.75, 0.45, 0.57), // natural gravity catenary drooping visibly between box & card
    eyeletInGroup.clone(), // threaded directly into the card's upper-left brass grommet!
  ]);
  const cordGeo = new THREE.TubeGeometry(cordCurve, 32, 0.009, 8, false);
  const cordMat = new THREE.MeshStandardNodeMaterial({
    color: 0xe6b858,
    roughness: 0.3,
    metalness: 0.65,
    transparent: true,
    depthWrite: true,
  });
  cordMat.emissiveNode = color(0xb8822a).mul(0.32);
  cordMat.opacityNode = uFade.mul(uCordFade);
  const cordMesh = new THREE.Mesh(cordGeo, cordMat);
  group.add(cordMesh);
  disposables.push(cordGeo, cordMat);

  // 4. Volumetric Golden Starlight Pillar (erupts from inside when lid pops open!)
  const beamGeo = new THREE.CylinderGeometry(1.55, 0.38, 3.6, 28, 1, true);
  beamGeo.translate(0, 1.8, 0);
  const beamMat = new THREE.MeshBasicNodeMaterial({
    transparent: true,
    depthWrite: false,
    side: THREE.DoubleSide,
    blending: THREE.AdditiveBlending,
  });
  const bUv = uv();
  const bVertical = smoothstep(0.0, 0.14, bUv.y).mul(pow(float(1.0).sub(bUv.y), float(1.75)));
  const bNdotV = abs(dot(normalView, positionViewDirection)).clamp(0.0, 1.0);
  const bSoftEdge = pow(bNdotV, float(1.45));
  const bRays = mx_noise_float(vec2(bUv.x.mul(14.0), bUv.y.mul(2.4).sub(uTime.mul(1.6))))
    .mul(0.35)
    .add(0.75);
  const bAlpha = bVertical.mul(bSoftEdge).mul(bRays).mul(uBeam).mul(0.78).mul(uFade);
  beamMat.colorNode = vec4(vec3(1.0, 0.89, 0.56).mul(1.45).mul(uBeam), bAlpha);

  const beamMesh = new THREE.Mesh(beamGeo, beamMat);
  beamMesh.position.set(0, 0.55, 0);
  beamMesh.visible = false;
  beamMesh.renderOrder = 2;
  bounceRoot.add(beamMesh);
  disposables.push(beamGeo, beamMat);

  // 5. Generous Invisible Raycast Hit Target for the Gift Box (cardMesh itself is also a hit target!)
  const boxHitGeo = new THREE.BoxGeometry(1.55, 1.38, 1.55);
  const boxHitMat = new THREE.MeshBasicMaterial({ visible: false });
  const boxHitTarget = new THREE.Mesh(boxHitGeo, boxHitMat);
  boxHitTarget.position.set(0, 0.66, 0);
  bounceRoot.add(boxHitTarget);
  disposables.push(boxHitGeo, boxHitMat);

  const lightAnchor = new THREE.Object3D();
  lightAnchor.position.set(0, 0.72, 0);
  bounceRoot.add(lightAnchor);

  // Dedicated warm jewel spotlight so the crimson velvet box & golden bow gleam in the 15% dark night
  const boxKeyLight = new THREE.PointLight(0xffe8c2, 3.6, 7.5, 1.35);
  boxKeyLight.position.set(-0.78, 1.88, 1.58);
  group.add(boxKeyLight);

  // 6. Soft Snow Contact Shadows under the Gift Box & Resting Parchment Card (grounds them physically in snow!)
  const shadowGeo = new THREE.PlaneGeometry(3.8, 2.4);
  shadowGeo.rotateX(-Math.PI / 2);
  const shadowMat = new THREE.MeshBasicNodeMaterial({
    transparent: true,
    depthWrite: false,
  });
  {
    const sUv = uv();
    // Elliptical shadow directly under the red velvet gift box (left-center)
    const boxDelta = sUv.sub(vec2(0.36, 0.5)).mul(vec2(3.6, 2.8));
    const boxR = boxDelta.dot(boxDelta).sqrt();
    const boxShadow = float(1.0).sub(smoothstep(0.43, 1.0, boxR)).mul(0.86);
    // Elongated soft shadow under the snow-resting parchment card (right side)
    const cardDelta = sUv.sub(vec2(0.76, 0.28)).mul(vec2(4.0, 8.0));
    const cardR = cardDelta.dot(cardDelta).sqrt();
    const cardShadow = float(1.0).sub(smoothstep(0.25, 1.0, cardR)).mul(0.75);
    const totalShadow = boxShadow.max(cardShadow.mul(uCardFade)).mul(uBoxFade);
    shadowMat.colorNode = vec4(color(0x07152b), totalShadow);
  }
  const snowShadow = new THREE.Mesh(shadowGeo, shadowMat);
  snowShadow.position.set(0.45, 0.012, 0.05);
  snowShadow.renderOrder = -0.3;
  group.add(snowShadow);
  disposables.push(shadowGeo, shadowMat);

  // 7. Expanding Golden Snow Shockwave Ring (ripples across snow at lid pop!)
  const shockGeo = new THREE.PlaneGeometry(1, 1);
  shockGeo.rotateX(-Math.PI / 2);
  const shockMat = new THREE.MeshBasicNodeMaterial({
    transparent: true,
    depthWrite: false,
    blending: THREE.AdditiveBlending,
  });
  {
    const sr = length(uv().sub(0.5).mul(2.0));
    const ringBand = exp(sr.sub(0.76).pow(2).mul(-48.0)).mul(float(1.0).sub(smoothstep(0.88, 1.0, sr)));
    const sFade = smoothstep(0.0, 0.14, uShockwave).mul(float(1.0).sub(smoothstep(0.28, 1.0, uShockwave)));
    shockMat.colorNode = vec4(vec3(1.0, 0.88, 0.54).mul(1.55), ringBand.mul(sFade).mul(0.85));
  }
  const shockRingMesh = new THREE.Mesh(shockGeo, shockMat);
  shockRingMesh.position.set(0, 0.045, 0);
  shockRingMesh.visible = false;
  shockRingMesh.renderOrder = 0.25;
  group.add(shockRingMesh);
  disposables.push(shockGeo, shockMat);

  // 8. Seam Breathing Stardust + Box Dissolution Ascending Stardust Fountain (120 GPU sprites)
  const DUST_COUNT = 120;
  const dustSeedData = new Float32Array(DUST_COUNT * 4);
  for (let i = 0; i < DUST_COUNT; i++) {
    const o = i * 4;
    const ang = (i / DUST_COUNT) * Math.PI * 2 + (i % 7) * 0.43;
    const rad = 0.25 + ((i * 37) % 100) / 100 * 0.62;
    dustSeedData[o] = Math.cos(ang) * rad;
    dustSeedData[o + 1] = Math.sin(ang) * rad;
    dustSeedData[o + 2] = ((i * 53) % 100) / 100; // phase
    dustSeedData[o + 3] = i < 40 ? 1.0 : 0.0; // 1 = active in waiting seam, 0 = dissolution fountain only
  }
  const dAttr = attribute('boxDust', 'vec4');
  const dCycle = fract(uTime.mul(float(0.32).add(uDustBurst.mul(0.65))).add(dAttr.z));
  const dSwirl = dCycle.mul(4.5).add(dAttr.z.mul(6.2831));
  const dSpread = float(1.0).add(uDustBurst.mul(1.35)).add(dCycle.mul(0.65));
  const dHeight = mix(float(0.82), float(0.18), uDustBurst).add(dCycle.mul(mix(float(1.15), float(3.4), uDustBurst)));
  const dLocalPos = vec3(
    dAttr.x.mul(dSpread).add(sin(dSwirl).mul(0.16)),
    dHeight,
    dAttr.y.mul(dSpread).add(sin(dSwirl.add(1.57)).mul(0.16))
  );
  const dMat = new THREE.SpriteNodeMaterial({
    transparent: true,
    depthWrite: false,
    blending: THREE.AdditiveBlending,
  });
  dMat.positionNode = dLocalPos;
  dMat.scaleNode = float(0.085)
    .add(dAttr.z.mul(0.065))
    .mul(float(1.0).add(uDustBurst.mul(0.55)))
    .mul(float(1.0).sub(dCycle.mul(0.45)));
  const dR = length(uv().sub(0.5).mul(2.0));
  const ray = uv().sub(0.5).abs();
  const glint = exp(ray.x.min(ray.y).mul(-43)).mul(exp(dR.mul(-2.8)));
  const dMask = exp(dR.mul(dR).mul(-15)).add(glint).mul(float(1).sub(smoothstep(0.62, 1, dR)));
  const dEnv = smoothstep(0.0, 0.14, dCycle).mul(float(1.0).sub(smoothstep(0.55, 1.0, dCycle)));
  const dAllow = mix(dAttr.w, float(1.0), smoothstep(0.05, 0.35, uDustBurst));
  const dAlpha = dMask.mul(dEnv).mul(dAllow).mul(uDustActive).mul(mix(float(0.52), float(0.95), uDustBurst));
  dMat.colorNode = vec4(vec3(1.0, 0.89, 0.56).mul(1.35), dAlpha);
  const dustSprite = new THREE.Sprite(dMat);
  dustSprite.geometry = dustSprite.geometry.clone();
  dustSprite.geometry.setAttribute('boxDust', new THREE.InstancedBufferAttribute(dustSeedData, 4));
  dustSprite.count = DUST_COUNT;
  dustSprite.frustumCulled = false;
  dustSprite.renderOrder = 1.2;
  group.add(dustSprite);
  disposables.push(dMat, dustSprite.geometry);

  let hovered = false;
  let hoverSmooth = 0;
  let pullSmooth = 0;

  const update = (
    dt: number,
    elapsed: number,
    unbox: GiftUnboxFrame | null,
    arrivalSeconds: number | null,
    gesturePull = 0
  ): void => {
    const safeDt = Math.max(0.0001, Math.min(dt, 0.05));
    uTime.value = elapsed;
    hoverSmooth += ((hovered ? 1 : 0) - hoverSmooth) * (1 - Math.exp(-9 * safeDt));
    const targetPull = unbox?.state === 'waiting' ? Math.max(0, Math.min(1, gesturePull)) : 0;
    pullSmooth += (targetPull - pullSmooth) * (1 - Math.exp(-12 * safeDt));

    const fadeVal =
      unbox && unbox.state !== 'done'
        ? 1
        : arrivalSeconds === null
          ? 0
          : 1 - THREE.MathUtils.smoothstep(arrivalSeconds, 0.0, 0.65);
    uFade.value = fadeVal;
    group.visible = fadeVal > 0.005;
    if (!group.visible) {
      boxKeyLight.intensity = 0;
      return;
    }

    if (unbox && unbox.state === 'waiting') {
      const breath = Math.sin(elapsed * 2.4) * 0.5 + 0.5;
      // Playful "star knocking inside" wiggle every ~3.0s
      const wiggleCycle = elapsed % 3.0;
      const wiggleEnv = wiggleCycle < 0.52 ? Math.sin((wiggleCycle / 0.52) * Math.PI) : 0;
      const idleWiggle = Math.sin(wiggleCycle * 28) * wiggleEnv * (0.048 + hoverSmooth * 0.028);
      const pullShiver = Math.sin(elapsed * 34) * pullSmooth * 0.048;

      bounceRoot.rotation.z = idleWiggle + pullShiver;
      bounceRoot.rotation.x = Math.sin(elapsed * 1.9) * 0.012 - hoverSmooth * 0.028 - pullSmooth * 0.04;
      const sy = 1 + breath * 0.016 + hoverSmooth * 0.032 + pullSmooth * 0.075;
      const sxz = 1 / Math.sqrt(sy);
      bounceRoot.scale.set(sxz, sy, sxz);
      bounceRoot.position.y = hoverSmooth * 0.035 + pullSmooth * 0.05;

      // Reset unseal transforms
      frontPivot.rotation.set(0, 0, 0);
      backPivot.rotation.set(0, 0, 0);
      leftPivot.rotation.set(0, 0, 0);
      rightPivot.rotation.set(0, 0, 0);
      bowGroup.position.set(0, lidH + 0.01, 0);
      bowGroup.rotation.set(0, 0, 0);
      bowGroup.scale.setScalar(1);
      ribbonBase1.scale.setScalar(1);
      ribbonBase2.scale.setScalar(1);
      lidRib1.scale.setScalar(1);
      lidRib2.scale.setScalar(1);
      cardMesh.position.set(1.44, cardY, 0.48);
      cardMesh.rotation.set(-0.22, -0.22, 0);

      const lidLift = 0.022 * breath + Math.abs(idleWiggle) * 0.85 + hoverSmooth * 0.14 + pullSmooth * 0.62;
      lidPivot.position.set(0, H - 0.02, -lidD / 2);
      lidPivot.rotation.set(-lidLift, 0, 0);
      uBoxFade.value = 1;
      uLidFade.value = 1;
      uRibbonFade.value = 1;
      uCardFade.value = 1;
      uSeamGlow.value = 0.42 + breath * 0.35 + hoverSmooth * 0.55 + pullSmooth * 1.15;
      uBeam.value = Math.max(0, (pullSmooth - 0.18) * 0.68);
      beamMesh.visible = uBeam.value > 0.01;
      seamMesh.visible = true;
      uCordFade.value = Math.max(0, 1 - pullSmooth * 0.85);
      cordMesh.visible = uCordFade.value > 0.02;
      uShockwave.value = 0;
      shockRingMesh.visible = false;
      uDustBurst.value = pullSmooth * 0.45;
      uDustActive.value = 1;
      boxKeyLight.intensity = 2.25 + hoverSmooth * 0.8 + pullSmooth * 1.4;
    } else {
      const ribbonUnwrap = unbox ? unbox.ribbonUnwrap : 1;
      const lidOpen = unbox ? unbox.lidOpen : 1;
      const lidFlight = unbox ? unbox.lidFlight : 1;
      const wallBloom = unbox ? unbox.wallBloom : 1;
      const boxDissolve = unbox ? unbox.boxDissolve : 1;
      const cardFade = unbox ? unbox.cardFade : 1;
      const shockwave = unbox ? unbox.shockwave : 0;
      const bounce = unbox ? unbox.boxBounce : 0;
      const beam = unbox ? unbox.beamIntensity : 0;

      bounceRoot.rotation.set(0, 0, 0);
      bounceRoot.position.y = Math.max(0, bounce * 0.25);
      const sy = 1 + bounce;
      const sxz = 1 / Math.sqrt(Math.max(0.75, sy));
      bounceRoot.scale.set(sxz, sy, sxz);

      // 1. Magic ribbon & bow unwrap upward into starlight
      bowGroup.position.set(0, lidH + 0.01 + ribbonUnwrap * 0.95, 0);
      bowGroup.rotation.set(0, ribbonUnwrap * 2.6, 0);
      bowGroup.scale.setScalar(1 + ribbonUnwrap * 0.45);
      const ribScale = 1 + ribbonUnwrap * 0.14;
      ribbonBase1.scale.setScalar(ribScale);
      ribbonBase2.scale.setScalar(ribScale);
      lidRib1.scale.setScalar(ribScale);
      lidRib2.scale.setScalar(ribScale);
      const ribAlpha = (1 - THREE.MathUtils.smoothstep(ribbonUnwrap, 0.25, 1.0)) * fadeVal;
      uRibbonFade.value = ribAlpha;
      bowGroup.visible = ribAlpha > 0.01;
      ribbonBase1.visible = ribAlpha > 0.01;
      ribbonBase2.visible = ribAlpha > 0.01;
      lidRib1.visible = ribAlpha > 0.01;
      lidRib2.visible = ribAlpha > 0.01;

      // 2. Detaching lid spin-flight
      lidPivot.position.set(
        0,
        H - 0.02 + Math.sin(lidFlight * Math.PI * 0.78) * 2.2,
        -lidD / 2 - lidFlight * 1.9
      );
      lidPivot.rotation.set(-lidOpen * 1.35 - lidFlight * 1.85, 0, lidFlight * 0.45);
      const lidAlpha = (1 - THREE.MathUtils.smoothstep(lidFlight, 0.45, 1.0)) * fadeVal;
      uLidFade.value = lidAlpha;
      lidPivot.visible = lidAlpha > 0.01;

      // 3. Crimson velvet walls bloom outward like petals & dissolve into rising stardust
      frontPivot.rotation.x = wallBloom * 0.98;
      backPivot.rotation.x = -wallBloom * 0.98;
      leftPivot.rotation.z = wallBloom * 0.98;
      rightPivot.rotation.z = -wallBloom * 0.98;
      const boxAlpha = (1 - boxDissolve) * fadeVal;
      uBoxFade.value = boxAlpha;
      snowShadow.visible = boxAlpha > 0.01;

      // 4. Parchment card lifts softly on star breeze & fades
      cardMesh.position.set(1.44, cardY + cardFade * 0.55, 0.48);
      cardMesh.rotation.set(-0.22 - cardFade * 0.35, -0.22, cardFade * 0.18);
      const cardAlpha = (1 - cardFade) * fadeVal;
      uCardFade.value = cardAlpha;
      cardMesh.visible = cardAlpha > 0.01;
      uCordFade.value = Math.max(0, 1 - ribbonUnwrap * 2.8);
      cordMesh.visible = uCordFade.value > 0.02;

      // 5. Seam glow, volumetric beam, snow shockwave & ascending stardust fountain
      uSeamGlow.value = Math.max(0, 1 - lidOpen * 1.6);
      seamMesh.visible = uSeamGlow.value > 0.02 && boxAlpha > 0.02;
      uBeam.value = beam;
      beamMesh.visible = beam > 0.01;
      uShockwave.value = shockwave;
      shockRingMesh.visible = shockwave > 0.005 && shockwave < 0.995;
      shockRingMesh.scale.setScalar(0.7 + shockwave * 7.8);
      uDustBurst.value = Math.min(1, ribbonUnwrap * 0.5 + boxDissolve * 0.9);
      uDustActive.value = fadeVal;
      boxKeyLight.intensity = (2.25 + beam * 2.2) * boxAlpha;
    }
  };

  const dispose = (): void => {
    group.removeFromParent();
    for (const d of disposables) d.dispose();
  };

  return {
    group,
    hitTargets: [boxHitTarget, cardMesh],
    setHovered(next: boolean) {
      hovered = next;
    },
    getLightWorld(out: THREE.Vector3) {
      group.updateWorldMatrix(true, true);
      return lightAnchor.getWorldPosition(out);
    },
    update,
    dispose,
  };
}
