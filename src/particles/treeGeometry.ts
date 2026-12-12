import { DEFAULT_ZODIAC_ID, getZodiacDefinition, type ZodiacId } from './zodiacData';

export const PARTICLE_ROLE = {
  PINE: 0,
  RIBBON: 1,
  ORNAMENT: 2,
  GROUND_RING: 3,
  STAR_TOPPER: 4,
} as const;

export type ParticleRole = (typeof PARTICLE_ROLE)[keyof typeof PARTICLE_ROLE];

export interface TreeGeometryBuffers {
  count: number;
  /** vec4(x, y, z, role) */
  formed: Float32Array;
  /** vec4(x, y, z, seed) */
  scatter: Float32Array;
  /** vec4(x, y, z, pulsePhase): [0..1] for heart body, [1.0..2.0] for tilted fairy halo & sparks */
  heart: Float32Array;
  /** vec4(r, g, b, hdrGain) in linear space */
  color: Float32Array;
  /** vec4(x, y, z, sizeScale) initial render positions */
  initialPosition: Float32Array;
  /** Counts per layer for verification & telemetry */
  roleCounts: Record<ParticleRole, number>;
}

/** Deterministic PRNG (Mulberry32) */
export function createSeededRandom(seed = 20261225): () => number {
  let state = seed >>> 0;
  return () => {
    state = (state + 0x6d2b79f5) >>> 0;
    let t = Math.imul(state ^ (state >>> 15), 1 | state);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

// The original generator interleaved tree, constellation and heart sampling on
// one random stream. Consume the same draws so every branch and glint stays put.
export function buildFormedTreeBuffers(count: number, seed = 20261225) {
  const safeCount = Math.max(50, Math.floor(count));
  const rand = createSeededRandom(seed);
  const stars = getZodiacDefinition(DEFAULT_ZODIAC_ID).stars;
  const bodyCount = Math.round(safeCount * 0.84);
  return sampleTree(safeCount, rand, (i) => {
    const pick = rand();
    const cluster = pick < 0.36;
    const positionDraws = cluster ? 3 : 4;
    for (let n = 0; n < positionDraws; n++) rand();
    const phase = rand();
    const heartDraws = i < bodyCount ? 4 : 3;
    for (let n = 0; n < heartDraws; n++) rand();
    if (cluster) return stars[i % stars.length].warm ? 0.93 + phase * 0.07 : 0.68 + phase * 0.22;
    return pick < 0.66 ? 0.4 + phase * 0.22 : phase * 0.32;
  });
}

function sampleTree(safeCount: number, rand: () => number, samplePhase: (i: number) => number) {
  const formed = new Float32Array(safeCount * 4);
  const initialVelocity = new Float32Array(safeCount * 4);
  const color = new Float32Array(safeCount * 4);
  const initialPosition = new Float32Array(safeCount * 4);

  const starCount = Math.max(20, Math.round(safeCount * 0.02));
  const ringAndGiftsCount = Math.round(safeCount * 0.1);
  const ornamentCount = Math.round(safeCount * 0.12);
  const ribbonAndTrailsCount = Math.round(safeCount * 0.15);
  const pineCount = safeCount - starCount - ringAndGiftsCount - ornamentCount - ribbonAndTrailsCount;

  const roleCounts: Record<ParticleRole, number> = {
    [PARTICLE_ROLE.PINE]: 0,
    [PARTICLE_ROLE.RIBBON]: 0,
    [PARTICLE_ROLE.ORNAMENT]: 0,
    [PARTICLE_ROLE.GROUND_RING]: 0,
    [PARTICLE_ROLE.STAR_TOPPER]: 0,
  };

  const treeHeight = 9.5;
  const baseY = -4.55;
  const maxRadius = 3.8;
  const boughTiers = 7;

  // Helper: computes scalloped 7-tier drooping pine envelope radius at height hNorm [0..1] and polar angle
  const sampleTreeEnvelope = (hNorm: number, angle: number): { radius: number; droop: number } => {
    const baseCone = Math.pow(1 - hNorm, 0.94) * maxRadius;
    const tierPos = hNorm * boughTiers;
    const tierFrac = tierPos - Math.floor(tierPos); // 0 at tier hem -> 1 at top of tier
    // Full scalloped umbrella flare at the bottom of each bough tier
    const tierFlare = 0.66 + 0.42 * Math.pow(1 - tierFrac, 0.72);
    // Natural star-like bough lobes around circumference
    const lobeCount = 7 + (Math.floor(tierPos) % 2);
    const boughLobe = 0.88 + 0.16 * Math.cos(angle * lobeCount + Math.floor(tierPos) * 0.95);
    const radius = baseCone * tierFlare * boughLobe;
    const droop = -0.32 * Math.pow(1 - tierFrac, 1.3) * (1 - hNorm * 0.45);
    return { radius, droop };
  };

  for (let i = 0; i < safeCount; i++) {
    const i4 = i * 4;
    let role: ParticleRole;
    if (i < pineCount) {
      role = PARTICLE_ROLE.PINE;
    } else if (i < pineCount + ribbonAndTrailsCount) {
      role = PARTICLE_ROLE.RIBBON;
    } else if (i < pineCount + ribbonAndTrailsCount + ornamentCount) {
      role = PARTICLE_ROLE.ORNAMENT;
    } else if (i < pineCount + ribbonAndTrailsCount + ornamentCount + ringAndGiftsCount) {
      role = PARTICLE_ROLE.GROUND_RING;
    } else {
      role = PARTICLE_ROLE.STAR_TOPPER;
    }
    roleCounts[role] += 1;

    let fx = 0;
    let fy = 0;
    let fz = 0;
    let r = 0.05;
    let g = 0.35;
    let b = 0.2;
    let hdrGain = 0.48;
    let sizeScale = 1.0;

    if (role === PARTICLE_ROLE.PINE) {
      // Area-uniform height sampling prevents apex clumping while crafting 7 lush scalloped bough tiers
      const hNorm = 1 - Math.sqrt(1 - rand() * 0.996);
      const angle = rand() * Math.PI * 2;
      const env = sampleTreeEnvelope(hNorm, angle);

      // Concentrate foliage near lush feathery outer needles with soft depth inside
      const radialFill = 0.26 + 0.74 * Math.pow(rand(), 0.38);
      const radius = env.radius * radialFill;

      fx = Math.cos(angle) * radius;
      fy = baseY + hNorm * treeHeight + env.droop * radialFill + (rand() - 0.5) * 0.14;
      fz = Math.sin(angle) * radius;

      // Rich velvety deep-forest emerald interior -> subtle frost tips (pop dramatically on deep velvet sky!)
      const edgeMix = Math.min(1, radialFill * 0.86 + hNorm * 0.22);
      const frostTip = radialFill > 0.93 && rand() > 0.78 ? 1 : 0;
      if (frostTip) {
        r = 0.42;
        g = 0.58;
        b = 0.64;
        hdrGain = 0.48 + rand() * 0.08;
      } else {
        const tint = rand();
        r = 0.012 + edgeMix * 0.036 + tint * 0.018;
        g = 0.22 + edgeMix * 0.36 + tint * 0.07;
        b = 0.1 + edgeMix * 0.14 + tint * 0.04;
        hdrGain = 0.4 + edgeMix * 0.16;
      }
      sizeScale = 0.74 + rand() * 0.62;
    } else if (role === PARTICLE_ROLE.RIBBON) {
      // Split between draped champagne-gold tree garlands (65%) & twin ascending magical fairy light-trails (35%)
      const localIdx = i - pineCount;
      const isFairyTrail = localIdx > ribbonAndTrailsCount * 0.65;

      if (!isFairyTrail) {
        // Dual draped warm-gold & peach-gold ribbons weaving along the 7 tiers
        const strand = localIdx % 2;
        const hNorm = 0.04 + rand() * 0.91;
        const turns = 5.2;
        const theta = hNorm * Math.PI * 2 * turns + strand * Math.PI + (rand() - 0.5) * 0.14;
        const env = sampleTreeEnvelope(hNorm, theta);
        const garlandR = env.radius * 1.03 + 0.08;
        const sag = -Math.abs(Math.sin(theta * 2.5)) * 0.14;

        fx = Math.cos(theta) * garlandR;
        fy = baseY + hNorm * treeHeight + env.droop + sag + (rand() - 0.5) * 0.18;
        fz = Math.sin(theta) * garlandR;

        if (strand === 0) {
          r = 1.0;
          g = 0.8;
          b = 0.42;
        } else {
          r = 1.0;
          g = 0.68;
          b = 0.46;
        }
        hdrGain = 1.24 + rand() * 0.38;
        sizeScale = 0.86 + rand() * 0.54;
      } else {
        // Two ethereal ascending fairy light-trails orbiting just outside the tree silhouette
        const spiritStrand = localIdx % 2;
        const hNorm = rand();
        const turns = 2.6;
        const theta = hNorm * Math.PI * 2 * turns + spiritStrand * Math.PI + (rand() - 0.5) * 0.24;
        const trailRadius = (1 - hNorm * 0.82) * (maxRadius + 0.85) + 0.32;
        const radialSpread = (rand() - 0.5) * 0.28;

        fx = Math.cos(theta) * (trailRadius + radialSpread);
        fy = baseY + 0.3 + hNorm * (treeHeight + 0.25) + (rand() - 0.5) * 0.22;
        fz = Math.sin(theta) * (trailRadius + radialSpread);

        // Luminous warm peach-gold & starlight-cream fairy dust
        r = 1.0;
        g = spiritStrand === 0 ? 0.86 : 0.78;
        b = spiritStrand === 0 ? 0.54 : 0.66;
        hdrGain = 1.32 + rand() * 0.42;
        sizeScale = 0.78 + rand() * 0.72;
      }
    } else if (role === PARTICLE_ROLE.ORNAMENT) {
      // Warm fairytale string lights & jewel ornaments perched on outer bough tips
      const hNorm = 1 - Math.sqrt(1 - rand() * 0.96);
      const angle = rand() * Math.PI * 2;
      const env = sampleTreeEnvelope(hNorm, angle);
      const outerR = env.radius * (0.9 + rand() * 0.16);

      fx = Math.cos(angle) * outerR;
      fy = baseY + hNorm * treeHeight + env.droop + (rand() - 0.5) * 0.16;
      fz = Math.sin(angle) * outerR;

      const palettePick = rand();
      if (palettePick < 0.36) {
        // Warm honey-amber fairy bulb
        r = 1.0;
        g = 0.74;
        b = 0.26;
        hdrGain = 1.48 + rand() * 0.44;
      } else if (palettePick < 0.64) {
        // Warm peach-champagne glow
        r = 1.0;
        g = 0.84;
        b = 0.62;
        hdrGain = 1.42 + rand() * 0.36;
      } else if (palettePick < 0.86) {
        // Cozy ruby-crimson bauble
        r = 1.0;
        g = 0.22;
        b = 0.28;
        hdrGain = 1.44 + rand() * 0.42;
      } else {
        // Creamy warm-white candle bulb
        r = 1.0;
        g = 0.95;
        b = 0.84;
        hdrGain = 1.5 + rand() * 0.35;
      }
      sizeScale = 1.24 + rand() * 0.86;
    } else if (role === PARTICLE_ROLE.GROUND_RING) {
      // Loose snow sparkles among the ground gifts.
      const angle = rand() * Math.PI * 2;
      const ringR = Math.sqrt(rand()) * (4.4 + rand() * 0.95);
      const driftWave = Math.sin(angle * 3.0 + ringR) * 0.06;
      fx = Math.cos(angle) * ringR;
      fy = baseY - 0.26 + driftWave + (rand() - 0.5) * 0.07;
      fz = Math.sin(angle) * ringR;

      if (rand() < 0.52) {
        r = 0.94;
        g = 0.82;
        b = 0.58;
        hdrGain = 0.48 + rand() * 0.28;
      } else {
        r = 0.64;
        g = 0.8;
        b = 0.98;
        hdrGain = 0.42 + rand() * 0.26;
      }
      sizeScale = 0.58 + rand() * 0.58;
    } else {
      // A few warm motes rise from the upper branches around the star.
      const apexY = baseY + treeHeight + 0.52;
      const phi = rand() * Math.PI * 2;
      const u = rand() * 2 - 1;
      const s = Math.sqrt(Math.max(0, 1 - u * u));
      const orbitR = 0.30 + Math.pow(rand(), 0.75) * 0.58;

      fx = Math.cos(phi) * s * orbitR;
      fy = apexY - 0.23 + u * orbitR * 0.77;
      fz = Math.sin(phi) * s * orbitR;

      r = 1.0;
      g = 0.87;
      b = 0.67;
      hdrGain = 2.0 + rand() * 0.35;
      sizeScale = 0.42 + rand() * 0.38;
    }

    formed[i4] = fx;
    formed[i4 + 1] = fy;
    formed[i4 + 2] = fz;
    formed[i4 + 3] = role;

    initialPosition[i4] = fx;
    initialPosition[i4 + 1] = fy;
    initialPosition[i4 + 2] = fz;
    initialPosition[i4 + 3] = sizeScale;

    color[i4] = r;
    color[i4 + 1] = g;
    color[i4 + 2] = b;
    color[i4 + 3] = hdrGain;
    initialVelocity[i4 + 3] = samplePhase(i);
  }
  return { count: safeCount, formed, color, initialPosition, initialVelocity, roleCounts };
}

/** Full legacy layouts for callers that still need morph targets. */
export function buildTreeGeometryBuffers(
  count: number,
  seed = 20261225,
  zodiacId: ZodiacId = DEFAULT_ZODIAC_ID
): TreeGeometryBuffers {
  const safeCount = Math.max(50, Math.floor(count));
  const rand = createSeededRandom(seed);
  const zodiac = getZodiacDefinition(zodiacId);

  const scatter = new Float32Array(safeCount * 4);
  const heart = new Float32Array(safeCount * 4);
  // Heart sub-layer budgets (all centered around y = 0.15)
  const heartBodyCount = Math.round(safeCount * 0.84);
  const heartHaloCount = Math.round(safeCount * 0.11);

  let heartBodyYSum = 0;

  const { formed, color, initialPosition, roleCounts } = sampleTree(safeCount, rand, (i) => {
    const i4 = i * 4;

    // =================================================================
    // SCATTER: Clean, Unmistakable 3D Zodiac Constellation Star-Map (Scorpio default!)
    //   - 36% particles: crisp luminous star clusters at the zodiac's astronomical star nodes
    //   - 30% particles: delicate woven stardust filaments tracing the exact constellation lines
    //   - 34% particles: clean, low-contrast background Milky Way band behind the constellation
    // scatterSeed encoding:
    //   [0.00..0.34] = soft background Milky Way dust (dim & uncluttered)
    //   [0.36..0.64] = glowing sapphire-silver constellation line filaments
    //   [0.66..0.90] = bright crystal-white major zodiac star clusters
    //   [0.92..1.00] = warm ruby-amber giant stars (e.g. Antares in Scorpio!)
    // =================================================================
    const scatterPick = rand();
    let sx: number;
    let sy: number;
    let sz: number;
    let scatterSeed: number;

    if (scatterPick < 0.36) {
      // Crisp bright astronomical star clusters at exact zodiac star coordinates
      const star = zodiac.stars[i % zodiac.stars.length];
      const u = rand() * 2 - 1;
      const phi = rand() * Math.PI * 2;
      // Tight radial concentration so each major star reads cleanly as a brilliant jewel
      const clusterR = Math.pow(rand(), 2.2) * (0.34 * star.mag);
      const s = Math.sqrt(Math.max(0, 1 - u * u));
      sx = star.x + clusterR * s * Math.cos(phi);
      sy = star.y + clusterR * u;
      sz = star.z + clusterR * s * Math.sin(phi);
      scatterSeed = star.warm ? 0.93 + rand() * 0.07 : 0.68 + rand() * 0.22;
    } else if (scatterPick < 0.66) {
      // Delicate woven stardust filaments directly along each astronomical constellation edge
      const edge = zodiac.edges[i % zodiac.edges.length];
      const starA = zodiac.stars[edge[0]];
      const starB = zodiac.stars[edge[1]];
      const tEdge = rand();
      const perpAngle = rand() * Math.PI * 2;
      const perpSpread = Math.pow(rand(), 1.8) * 0.14;
      sx = starA.x + (starB.x - starA.x) * tEdge + Math.cos(perpAngle) * perpSpread;
      sy = starA.y + (starB.y - starA.y) * tEdge + Math.sin(perpAngle) * perpSpread;
      sz = starA.z + (starB.z - starA.z) * tEdge + (rand() - 0.5) * 0.12;
      scatterSeed = 0.4 + rand() * 0.22;
    } else {
      // Clean, quiet background Milky Way stardust band pushed behind the zodiac (zero foreground clutter)
      const bandT = (rand() - 0.5) * 2.0;
      const diagX = bandT * 11.5;
      const diagY = bandT * 4.4 + (rand() - 0.5) * 4.6;
      const depthZ = -4.2 - rand() * 7.5;
      sx = diagX + (rand() - 0.5) * 2.8;
      sy = diagY;
      sz = depthZ;
      scatterSeed = rand() * 0.32;
    }

    scatter[i4] = sx;
    scatter[i4 + 1] = sy;
    scatter[i4 + 2] = sz;
    scatter[i4 + 3] = scatterSeed;

    // =================================================================
    // HEART: Dual-layer rose-crystal & champagne 3D heart + tilted golden fairy halo + rising wish embers
    // =================================================================
    let hx: number;
    let hy: number;
    let hz: number;

    if (i < heartBodyCount) {
      // Sculpted dual-layer 3D parametric heart (luminous contour shell + warm beating core)
      const t = rand() * Math.PI * 2;
      const rawHx = 16 * Math.pow(Math.sin(t), 3);
      const rawHy =
        13 * Math.cos(t) - 5 * Math.cos(2 * t) - 2 * Math.cos(3 * t) - Math.cos(4 * t);

      const isOuterCrystalShell = rand() < 0.72;
      const shellFill = isOuterCrystalShell
        ? 0.74 + 0.26 * Math.pow(rand(), 0.45)
        : 0.2 + 0.56 * Math.pow(rand(), 0.5);

      const scale = 0.26;
      hx = rawHx * scale * shellFill;
      hy = rawHy * scale * shellFill;

      const thicknessProfile = Math.sqrt(Math.max(0.03, 1 - shellFill * shellFill * 0.86));
      const maxDepth = 1.72;
      hz = (rand() * 2 - 1) * maxDepth * thicknessProfile;

      heartBodyYSum += hy;
    } else if (i < heartBodyCount + heartHaloCount) {
      // Tilted orbiting champagne-gold fairy-dust halo ring encircling the crystal heart
      const ringAngle = rand() * Math.PI * 2;
      const ringR = 4.65 + (rand() - 0.5) * 0.75;
      const rx = Math.cos(ringAngle) * ringR;
      const rz = Math.sin(ringAngle) * ringR;
      const ry = (rand() - 0.5) * 0.28;

      const tiltX = 0.44;
      const tiltZ = -0.28;
      const y1 = ry * Math.cos(tiltX) - rz * Math.sin(tiltX);
      const z1 = ry * Math.sin(tiltX) + rz * Math.cos(tiltX);
      hx = rx * Math.cos(tiltZ) - y1 * Math.sin(tiltZ);
      hy = rx * Math.sin(tiltZ) + y1 * Math.cos(tiltZ) + 0.15;
      hz = z1;
    } else {
      // Organic spherical fairy-ember cloud gently surrounding the heart (no rectangular bounds)
      const u = rand() * 2 - 1;
      const phi = rand() * Math.PI * 2;
      const rad = 3.2 + Math.pow(rand(), 0.7) * 3.4;
      const s = Math.sqrt(Math.max(0, 1 - u * u));
      hx = rad * s * Math.cos(phi);
      hy = rad * u * 0.85 + 0.15;
      hz = rad * s * Math.sin(phi) * 0.82;
    }

    heart[i4] = hx;
    heart[i4 + 1] = hy;
    heart[i4 + 2] = hz;
    heart[i4 + 3] = 0;
    return scatterSeed;
  });

  // Second pass: exact vertical centering correction for the full HEART ensemble & normalized pulsePhase [0..1]
  const targetHeartCenterY = 0.15;
  const meanBodyY = heartBodyYSum / Math.max(1, heartBodyCount);
  const bodyShift = targetHeartCenterY - meanBodyY;

  let totalHeartYSum = 0;
  for (let i = 0; i < safeCount; i++) {
    const i4 = i * 4;
    if (i < heartBodyCount) {
      heart[i4 + 1] += bodyShift;
    }
    totalHeartYSum += heart[i4 + 1];
  }

  // Fine-tune residual halo/ember vertical offset so overall heart centroid sits cleanly at y = 0.15
  const residualShift = targetHeartCenterY - totalHeartYSum / safeCount;
  let minHeartY = Infinity;
  let maxHeartY = -Infinity;
  for (let i = 0; i < safeCount; i++) {
    const i4 = i * 4;
    heart[i4 + 1] += residualShift;
    const y = heart[i4 + 1];
    if (y < minHeartY) minHeartY = y;
    if (y > maxHeartY) maxHeartY = y;
  }

  const heartHeight = Math.max(1e-3, maxHeartY - minHeartY);
  for (let i = 0; i < safeCount; i++) {
    const i4 = i * 4;
    // Keep pulsePhase strictly within [0, 1] for all particles
    const basePhase = Math.max(0, Math.min(1, (heart[i4 + 1] - minHeartY) / heartHeight));
    // Encode halo/sparks near top end [0.85..1.0] so shader tints them warm golden champagne
    heart[i4 + 3] = i < heartBodyCount ? basePhase * 0.84 : 0.86 + ((i % 100) / 100) * 0.14;
  }

  return {
    count: safeCount,
    formed,
    scatter,
    heart,
    color,
    initialPosition,
    roleCounts,
  };
}
