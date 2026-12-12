import * as THREE from 'three/webgpu';

export type WrapPatternId =
  | 'crimson-dots'
  | 'emerald-tartan'
  | 'sapphire-snow'
  | 'ivory-stripe'
  | 'rose-stars'
  | 'champagne-lattice';

export interface CoutureGiftSpec {
  shape: 'box' | 'hatbox';
  w: number;
  h: number;
  d: number;
  pattern: WrapPatternId;
  ribbonColor: number;
  trimColor?: number;
  withTag?: boolean;
  hanging?: boolean;
}

export interface GiftCraftLibrary {
  getPatternTexture: (id: WrapPatternId) => THREE.CanvasTexture;
  getCandyCaneTexture: () => THREE.CanvasTexture;
  buildCoutureGift: (spec: CoutureGiftSpec) => THREE.Group;
  buildCandyCane: (scale?: number) => THREE.Group;
  buildGoldenBell: (scale?: number) => THREE.Group;
  dispose: () => void;
}

function drawFourPointStar(
  ctx: CanvasRenderingContext2D,
  cx: number,
  cy: number,
  outerR: number,
  innerR: number
): void {
  ctx.beginPath();
  for (let i = 0; i < 8; i++) {
    const r = i % 2 === 0 ? outerR : innerR;
    const a = (i * Math.PI) / 4;
    const x = cx + Math.cos(a) * r;
    const y = cy + Math.sin(a) * r;
    if (i === 0) ctx.moveTo(x, y);
    else ctx.lineTo(x, y);
  }
  ctx.closePath();
  ctx.fill();
}

function drawSnowflake(ctx: CanvasRenderingContext2D, cx: number, cy: number, r: number): void {
  ctx.save();
  ctx.translate(cx, cy);
  for (let i = 0; i < 6; i++) {
    ctx.rotate(Math.PI / 3);
    ctx.beginPath();
    ctx.moveTo(0, 0);
    ctx.lineTo(0, -r);
    ctx.moveTo(0, -r * 0.55);
    ctx.lineTo(r * 0.25, -r * 0.78);
    ctx.moveTo(0, -r * 0.55);
    ctx.lineTo(-r * 0.25, -r * 0.78);
    ctx.stroke();
  }
  ctx.restore();
}

function generatePatternTexture(id: WrapPatternId): THREE.CanvasTexture {
  const size = 256;
  const canvas = document.createElement('canvas');
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext('2d')!;

  if (id === 'crimson-dots') {
    const grad = ctx.createLinearGradient(0, 0, size, size);
    grad.addColorStop(0, '#9e172c');
    grad.addColorStop(1, '#730d1d');
    ctx.fillStyle = grad;
    ctx.fillRect(0, 0, size, size);

    ctx.fillStyle = '#f6d483';
    for (let row = 0; row < 6; row++) {
      for (let col = 0; col < 6; col++) {
        const x = (col + (row % 2 === 0 ? 0.25 : 0.75)) * (size / 6);
        const y = (row + 0.5) * (size / 6);
        if ((row + col) % 2 === 0) {
          ctx.beginPath();
          ctx.arc(x, y, 4.2, 0, Math.PI * 2);
          ctx.fill();
        } else {
          drawFourPointStar(ctx, x, y, 7.2, 2.2);
        }
      }
    }
  } else if (id === 'emerald-tartan') {
    ctx.fillStyle = '#0e523a';
    ctx.fillRect(0, 0, size, size);

    // Subtle deep forest plaid bands
    ctx.fillStyle = 'rgba(6, 38, 26, 0.55)';
    for (let i = 0; i < size; i += 64) {
      ctx.fillRect(i, 0, 24, size);
      ctx.fillRect(0, i, size, 24);
    }
    // Delicate crimson & champagne-gold heritage pinstripes
    ctx.strokeStyle = 'rgba(210, 48, 64, 0.65)';
    ctx.lineWidth = 3;
    for (let i = 12; i < size; i += 64) {
      ctx.beginPath();
      ctx.moveTo(i, 0);
      ctx.lineTo(i, size);
      ctx.moveTo(0, i);
      ctx.lineTo(size, i);
      ctx.stroke();
    }
    ctx.strokeStyle = 'rgba(246, 214, 134, 0.85)';
    ctx.lineWidth = 1.6;
    for (let i = 44; i < size; i += 64) {
      ctx.beginPath();
      ctx.moveTo(i, 0);
      ctx.lineTo(i, size);
      ctx.moveTo(0, i);
      ctx.lineTo(size, i);
      ctx.stroke();
    }
  } else if (id === 'sapphire-snow') {
    const grad = ctx.createLinearGradient(0, 0, 0, size);
    grad.addColorStop(0, '#183b72');
    grad.addColorStop(1, '#0e244c');
    ctx.fillStyle = grad;
    ctx.fillRect(0, 0, size, size);

    ctx.strokeStyle = 'rgba(245, 224, 172, 0.78)';
    ctx.lineWidth = 1.8;
    const step = 64;
    for (let y = 32; y < size; y += step) {
      for (let x = 32; x < size; x += step) {
        const shift = ((y / step) % 2) * 32;
        drawSnowflake(ctx, (x + shift) % size, y, 16);
      }
    }
    ctx.fillStyle = 'rgba(255, 242, 210, 0.65)';
    for (let i = 0; i < 28; i++) {
      const px = ((i * 53) % size);
      const py = ((i * 97) % size);
      ctx.beginPath();
      ctx.arc(px, py, 1.8, 0, Math.PI * 2);
      ctx.fill();
    }
  } else if (id === 'ivory-stripe') {
    ctx.fillStyle = '#efe6d5';
    ctx.fillRect(0, 0, size, size);

    // Diagonal satin champagne stripes
    ctx.strokeStyle = '#d8b060';
    ctx.lineWidth = 8;
    for (let i = -size; i < size * 2; i += 32) {
      ctx.beginPath();
      ctx.moveTo(i, 0);
      ctx.lineTo(i + size, size);
      ctx.stroke();
    }
    ctx.strokeStyle = 'rgba(182, 42, 58, 0.35)';
    ctx.lineWidth = 2;
    for (let i = -size + 16; i < size * 2; i += 32) {
      ctx.beginPath();
      ctx.moveTo(i, 0);
      ctx.lineTo(i + size, size);
      ctx.stroke();
    }
  } else if (id === 'rose-stars') {
    const grad = ctx.createLinearGradient(0, 0, size, size);
    grad.addColorStop(0, '#b24864');
    grad.addColorStop(1, '#842b44');
    ctx.fillStyle = grad;
    ctx.fillRect(0, 0, size, size);

    // Subtle diamond lattice
    ctx.strokeStyle = 'rgba(252, 222, 160, 0.35)';
    ctx.lineWidth = 1.4;
    for (let i = -size; i < size * 2; i += 42) {
      ctx.beginPath();
      ctx.moveTo(i, 0);
      ctx.lineTo(i + size, size);
      ctx.moveTo(i + size, 0);
      ctx.lineTo(i, size);
      ctx.stroke();
    }
    ctx.fillStyle = '#ffe5a8';
    for (let y = 21; y < size; y += 42) {
      for (let x = 21; x < size; x += 42) {
        drawFourPointStar(ctx, x, y, 6.2, 2.0);
      }
    }
  } else {
    // champagne-lattice
    const grad = ctx.createLinearGradient(0, 0, size, size);
    grad.addColorStop(0, '#dfb562');
    grad.addColorStop(1, '#b68534');
    ctx.fillStyle = grad;
    ctx.fillRect(0, 0, size, size);

    ctx.strokeStyle = 'rgba(255, 246, 220, 0.55)';
    ctx.lineWidth = 2;
    for (let i = -size; i < size * 2; i += 36) {
      ctx.beginPath();
      ctx.moveTo(i, 0);
      ctx.lineTo(i + size, size);
      ctx.moveTo(i + size, 0);
      ctx.lineTo(i, size);
      ctx.stroke();
    }
    ctx.fillStyle = '#fff3d4';
    for (let y = 18; y < size; y += 36) {
      for (let x = 18; x < size; x += 36) {
        ctx.beginPath();
        ctx.arc(x, y, 2.4, 0, Math.PI * 2);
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

function generateCandyCaneTexture(): THREE.CanvasTexture {
  const canvas = document.createElement('canvas');
  canvas.width = 128;
  canvas.height = 128;
  const ctx = canvas.getContext('2d')!;
  ctx.fillStyle = '#f8f5ef';
  ctx.fillRect(0, 0, 128, 128);

  ctx.fillStyle = '#d11d34';
  for (let i = -128; i < 256; i += 32) {
    ctx.beginPath();
    ctx.moveTo(i, 0);
    ctx.lineTo(i + 15, 0);
    ctx.lineTo(i + 15 + 128, 128);
    ctx.lineTo(i + 128, 128);
    ctx.closePath();
    ctx.fill();
  }
  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.repeat.set(1, 4);
  tex.needsUpdate = true;
  return tex;
}

export function createGiftCraftLibrary(): GiftCraftLibrary {
  const patternCache = new Map<WrapPatternId, THREE.CanvasTexture>();
  const disposables: Array<{ dispose: () => void }> = [];
  let candyTex: THREE.CanvasTexture | null = null;

  const getPatternTexture = (id: WrapPatternId): THREE.CanvasTexture => {
    let tex = patternCache.get(id);
    if (!tex) {
      tex = generatePatternTexture(id);
      patternCache.set(id, tex);
      disposables.push(tex);
    }
    return tex;
  };

  const getCandyCaneTexture = (): THREE.CanvasTexture => {
    if (!candyTex) {
      candyTex = generateCandyCaneTexture();
      disposables.push(candyTex);
    }
    return candyTex;
  };

  // Shared gold foil material for delicate trims, hanging cords & gift tags
  const goldTrimMat = new THREE.MeshStandardNodeMaterial({
    color: 0xf7d88a,
    roughness: 0.22,
    metalness: 0.88,
    emissive: new THREE.Color(0xdca84a).multiplyScalar(0.16),
  });
  const tagCardMat = new THREE.MeshStandardNodeMaterial({
    color: 0xfbf3e0,
    roughness: 0.42,
    metalness: 0.12,
    emissive: new THREE.Color(0xfff1cc).multiplyScalar(0.1),
  });
  disposables.push(goldTrimMat, tagCardMat);

  const ribbonMatCache = new Map<number, THREE.MeshStandardNodeMaterial>();
  const getRibbonMat = (colorHex: number): THREE.MeshStandardNodeMaterial => {
    let mat = ribbonMatCache.get(colorHex);
    if (!mat) {
      mat = new THREE.MeshStandardNodeMaterial({
        color: colorHex,
        roughness: 0.24,
        metalness: 0.68,
        emissive: new THREE.Color(colorHex).multiplyScalar(0.18),
      });
      ribbonMatCache.set(colorHex, mat);
      disposables.push(mat);
    }
    return mat;
  };

  const wrapMatCache = new Map<WrapPatternId, THREE.MeshStandardNodeMaterial>();
  const getWrapMat = (pattern: WrapPatternId): THREE.MeshStandardNodeMaterial => {
    let mat = wrapMatCache.get(pattern);
    if (!mat) {
      const tex = getPatternTexture(pattern);
      mat = new THREE.MeshStandardNodeMaterial({
        map: tex,
        roughness: 0.38,
        metalness: 0.14,
        emissive: new THREE.Color(0x3a2c1e).multiplyScalar(0.18),
      });
      wrapMatCache.set(pattern, mat);
      disposables.push(mat);
    }
    return mat;
  };

  // Shared sculpted 4-loop couture bow + cascading curved ribbon tails (unit size ~1, scaled per gift)
  const buildCoutureBow = (ribbonMat: THREE.MeshStandardNodeMaterial, scale: number, withTails: boolean): THREE.Group => {
    const bow = new THREE.Group();

    const loopGeo = new THREE.TorusGeometry(0.14 * scale, 0.036 * scale, 10, 22);
    loopGeo.scale(1.25, 0.72, 0.62);
    disposables.push(loopGeo);

    // 4 layered satin loops arranged like a luxury hand-tied gift bow
    const loopConfigs: ReadonlyArray<[number, number, number, number, number]> = [
      [-0.14 * scale, 0.09 * scale, 0.01, 0.18, 0.42],
      [0.14 * scale, 0.09 * scale, -0.01, -0.18, -0.42],
      [0.01, 0.11 * scale, -0.13 * scale, 0.42, Math.PI * 0.5],
      [-0.01, 0.11 * scale, 0.13 * scale, -0.42, Math.PI * 0.5],
    ];
    for (const [lx, ly, lz, rotX, rotY] of loopConfigs) {
      const loop = new THREE.Mesh(loopGeo, ribbonMat);
      loop.position.set(lx, ly, lz);
      loop.rotation.set(rotX, rotY, 0.25);
      bow.add(loop);
    }

    const knotGeo = new THREE.SphereGeometry(0.055 * scale, 12, 12);
    const knot = new THREE.Mesh(knotGeo, ribbonMat);
    knot.position.y = 0.06 * scale;
    bow.add(knot);
    disposables.push(knotGeo);

    // Two gracefully curving cascading ribbon tails draping over the top of the gift
    if (withTails) {
      for (const side of [-1, 1]) {
        const tailCurve = new THREE.CatmullRomCurve3([
          new THREE.Vector3(0, 0.05 * scale, 0),
          new THREE.Vector3(side * 0.16 * scale, 0.06 * scale, 0.12 * scale),
          new THREE.Vector3(side * 0.28 * scale, -0.02 * scale, 0.22 * scale),
          new THREE.Vector3(side * 0.34 * scale, -0.1 * scale, 0.26 * scale),
        ]);
        const tailGeo = new THREE.TubeGeometry(tailCurve, 12, 0.022 * scale, 6, false);
        const tailMesh = new THREE.Mesh(tailGeo, ribbonMat);
        bow.add(tailMesh);
        disposables.push(tailGeo);
      }
    }

    return bow;
  };

  const buildCoutureGift = (spec: CoutureGiftSpec): THREE.Group => {
    const pkg = new THREE.Group();
    const wrapMat = getWrapMat(spec.pattern);
    const ribbonMat = getRibbonMat(spec.ribbonColor);
    const minSpan = Math.min(spec.w, spec.d);

    if (spec.shape === 'hatbox') {
      // Parisian round hatbox gift
      const radius = minSpan * 0.5;
      const bodyH = spec.h * 0.8;
      const lidH = spec.h * 0.24;

      const bodyGeo = new THREE.CylinderGeometry(radius, radius, bodyH, 28);
      const body = new THREE.Mesh(bodyGeo, wrapMat);
      body.position.y = bodyH * 0.5;
      pkg.add(body);

      const lidGeo = new THREE.CylinderGeometry(radius * 1.07, radius * 1.07, lidH, 28);
      const lid = new THREE.Mesh(lidGeo, wrapMat);
      lid.position.y = spec.h - lidH * 0.48;
      pkg.add(lid);

      // Gold foil piping collar along the bottom rim of the lid
      const trimGeo = new THREE.TorusGeometry(radius * 1.075, minSpan * 0.016, 8, 28);
      trimGeo.rotateX(Math.PI / 2);
      const trim = new THREE.Mesh(trimGeo, goldTrimMat);
      trim.position.y = spec.h - lidH * 0.92;
      pkg.add(trim);

      // Waist satin ribbon band + vertical cross strap
      const waistGeo = new THREE.CylinderGeometry(radius * 1.015, radius * 1.015, spec.h * 0.16, 28, 1, true);
      const waist = new THREE.Mesh(waistGeo, ribbonMat);
      waist.position.y = bodyH * 0.5;
      pkg.add(waist);

      const strapW = minSpan * 0.13;
      const strapGeo = new THREE.BoxGeometry(radius * 2.17, spec.h * 1.02, strapW);
      const strap = new THREE.Mesh(strapGeo, ribbonMat);
      strap.position.y = spec.h * 0.51;
      pkg.add(strap);

      const strap2Geo = new THREE.BoxGeometry(strapW, spec.h * 1.02, radius * 2.17);
      const strap2 = new THREE.Mesh(strap2Geo, ribbonMat);
      strap2.position.y = spec.h * 0.51;
      pkg.add(strap2);

      disposables.push(bodyGeo, lidGeo, trimGeo, waistGeo, strapGeo, strap2Geo);
    } else {
      // Sculpted couture box with recessed lid gap, gold-foil piping & crisp ribbon wrap
      const bodyH = spec.h * 0.8;
      const lidH = spec.h * 0.23;

      const bodyGeo = new THREE.BoxGeometry(spec.w, bodyH, spec.d);
      const body = new THREE.Mesh(bodyGeo, wrapMat);
      body.position.y = bodyH * 0.5;
      pkg.add(body);

      const lidGeo = new THREE.BoxGeometry(spec.w * 1.065, lidH, spec.d * 1.065);
      const lid = new THREE.Mesh(lidGeo, wrapMat);
      lid.position.y = spec.h - lidH * 0.45;
      pkg.add(lid);

      // Delicate champagne-gold foil piping line right beneath the overhanging lid
      const trimGeo = new THREE.BoxGeometry(spec.w * 1.08, spec.h * 0.032, spec.d * 1.08);
      const trim = new THREE.Mesh(trimGeo, goldTrimMat);
      trim.position.y = spec.h - lidH * 0.92;
      pkg.add(trim);

      // Crossed satin ribbons
      const bandW = minSpan * 0.14;
      const ribXGeo = new THREE.BoxGeometry(spec.w * 1.09, spec.h * 1.02, bandW);
      const ribX = new THREE.Mesh(ribXGeo, ribbonMat);
      ribX.position.y = spec.h * 0.51;
      pkg.add(ribX);

      const ribZGeo = new THREE.BoxGeometry(bandW, spec.h * 1.02, spec.d * 1.09);
      const ribZ = new THREE.Mesh(ribZGeo, ribbonMat);
      ribZ.position.y = spec.h * 0.51;
      pkg.add(ribZ);

      disposables.push(bodyGeo, lidGeo, trimGeo, ribXGeo, ribZGeo);
    }

    // Multi-loop sculpted couture bow + draped tails
    const bow = buildCoutureBow(ribbonMat, minSpan * 0.92, !spec.hanging);
    bow.position.y = spec.h * 1.01;
    pkg.add(bow);

    // Optional delicate ivory/gold gift tag tucked beside the bow
    if (spec.withTag) {
      const tagGeo = new THREE.BoxGeometry(minSpan * 0.22, minSpan * 0.015, minSpan * 0.13);
      const tag = new THREE.Mesh(tagGeo, tagCardMat);
      tag.position.set(minSpan * 0.2, spec.h * 1.03, minSpan * 0.18);
      tag.rotation.set(0.08, 0.52, -0.06);
      pkg.add(tag);
      disposables.push(tagGeo);
    }

    // Delicate golden hanging loop for tree-mounted miniature gifts
    if (spec.hanging) {
      const hookGeo = new THREE.TorusGeometry(minSpan * 0.18, minSpan * 0.018, 6, 16);
      const hook = new THREE.Mesh(hookGeo, goldTrimMat);
      hook.position.y = spec.h + minSpan * 0.24;
      pkg.add(hook);
      disposables.push(hookGeo);
    }

    return pkg;
  };

  // Shared Candy Cane mesh builder
  const caneCurve = new THREE.CatmullRomCurve3([
    new THREE.Vector3(0, -0.34, 0),
    new THREE.Vector3(0, 0.12, 0),
    new THREE.Vector3(0.03, 0.26, 0),
    new THREE.Vector3(0.12, 0.31, 0),
    new THREE.Vector3(0.2, 0.25, 0),
    new THREE.Vector3(0.21, 0.14, 0),
  ]);
  const caneGeo = new THREE.TubeGeometry(caneCurve, 28, 0.042, 10, false);
  const caneMat = new THREE.MeshStandardNodeMaterial({
    map: getCandyCaneTexture(),
    roughness: 0.22,
    metalness: 0.08,
    emissive: new THREE.Color(0x552222).multiplyScalar(0.18),
  });
  disposables.push(caneGeo, caneMat);

  const buildCandyCane = (scale = 1): THREE.Group => {
    const g = new THREE.Group();
    const mesh = new THREE.Mesh(caneGeo, caneMat);
    mesh.scale.setScalar(scale);
    g.add(mesh);
    return g;
  };

  // Shared Sculpted Golden Christmas Bell builder (LatheGeometry profile)
  const bellProfile = [
    new THREE.Vector2(0.0, 0.22),
    new THREE.Vector2(0.06, 0.21),
    new THREE.Vector2(0.095, 0.14),
    new THREE.Vector2(0.125, 0.04),
    new THREE.Vector2(0.175, -0.08),
    new THREE.Vector2(0.19, -0.11),
    new THREE.Vector2(0.155, -0.11),
  ];
  const bellGeo = new THREE.LatheGeometry(bellProfile, 18);
  const clapperGeo = new THREE.SphereGeometry(0.042, 10, 10);
  const bellMat = new THREE.MeshStandardNodeMaterial({
    color: 0xf7cf74,
    roughness: 0.15,
    metalness: 0.9,
    emissive: new THREE.Color(0xc98f2e).multiplyScalar(0.34),
  });
  const bellRibbonMat = getRibbonMat(0xc81e38);
  const bellBowGeo = new THREE.TorusGeometry(0.055, 0.016, 8, 16);
  disposables.push(bellGeo, clapperGeo, bellMat, bellBowGeo);

  const buildGoldenBell = (scale = 1): THREE.Group => {
    const g = new THREE.Group();
    const body = new THREE.Mesh(bellGeo, bellMat);
    const clapper = new THREE.Mesh(clapperGeo, bellMat);
    clapper.position.y = -0.11;

    const bowL = new THREE.Mesh(bellBowGeo, bellRibbonMat);
    bowL.position.set(-0.045, 0.23, 0);
    bowL.rotation.z = 0.45;
    const bowR = new THREE.Mesh(bellBowGeo, bellRibbonMat);
    bowR.position.set(0.045, 0.23, 0);
    bowR.rotation.z = -0.45;

    g.add(body, clapper, bowL, bowR);
    g.scale.setScalar(scale);
    return g;
  };

  const dispose = (): void => {
    for (const d of disposables) d.dispose();
    patternCache.clear();
    ribbonMatCache.clear();
    wrapMatCache.clear();
  };

  return {
    getPatternTexture,
    getCandyCaneTexture,
    buildCoutureGift,
    buildCandyCane,
    buildGoldenBell,
    dispose,
  };
}
