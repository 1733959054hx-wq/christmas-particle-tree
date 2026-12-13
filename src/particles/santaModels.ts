import * as THREE from 'three/webgpu';
import { normalView, normalWorld, positionViewDirection, vec3 } from 'three/tsl';

export interface SantaSleighModel {
  group: THREE.Group;
  wavingArm: THREE.Group;
  handAnchorLocal: THREE.Vector3;
  trailAnchorLocal: THREE.Vector3;
  dispose: () => void;
}

export interface ArticulatedLeg {
  hip: THREE.Group;
  knee: THREE.Group;
  hock: THREE.Group;
  ankle: THREE.Group;
}

export interface ReindeerModel {
  group: THREE.Group;
  head: THREE.Group;
  tail: THREE.Mesh;
  legs: {
    fl: ArticulatedLeg;
    fr: ArticulatedLeg;
    bl: ArticulatedLeg;
    br: ArticulatedLeg;
  };
  collarLocal: THREE.Vector3;
  noseLocal: THREE.Vector3;
  dispose: () => void;
}

export interface SantaModelLibrary {
  createSleigh: () => SantaSleighModel;
  createReindeer: (isRudolph: boolean, darkerCoat: boolean) => ReindeerModel;
  dispose: () => void;
}

/**
 * Shared true-3D sculpted holiday model library inspired by the Baroque crimson-and-gold
 * sleigh, waving Santa, gift sack, and 9 leaping reindeer reference illustrations.
 * Reuses all geometries & PBR materials across the 9-reindeer team for 60fps performance.
 */
export function createSantaModelLibrary(): SantaModelLibrary {
  const disposables: Array<{ dispose: () => void }> = [];
  const track = <T extends { dispose: () => void }>(item: T): T => {
    disposables.push(item);
    return item;
  };

  // --- Shared PBR Holiday Materials (subtle emissive floor keeps night-sky forms rich & luminous) ---
  const crimsonLacquer = track(
    new THREE.MeshStandardMaterial({
      color: 0x921731,
      emissive: 0x270f1f,
      roughness: 0.32,
      metalness: 0.18,
    })
  );
  const crimsonVelvet = track(
    new THREE.MeshStandardMaterial({
      color: 0x9b1022,
      emissive: 0x32050b,
      roughness: 0.72,
      metalness: 0.04,
    })
  );
  const santaRed = track(
    new THREE.MeshStandardMaterial({
      color: 0xcf1b2e,
      emissive: 0x480810,
      roughness: 0.62,
      metalness: 0.05,
    })
  );
  const sculptedGold = track(
    new THREE.MeshStandardMaterial({
      color: 0xf4ca64,
      emissive: 0x5c3c0c,
      roughness: 0.22,
      metalness: 0.82,
    })
  );
  const whiteFur = track(
    new THREE.MeshStandardMaterial({
      color: 0xf8f4ec,
      emissive: 0x4a4640,
      roughness: 0.88,
      metalness: 0.02,
    })
  );
  const santaSkin = track(
    new THREE.MeshStandardMaterial({
      color: 0xf6c6a8,
      emissive: 0x462c20,
      roughness: 0.65,
      metalness: 0.02,
    })
  );
  const rosyCheek = track(
    new THREE.MeshStandardMaterial({
      color: 0xe87b7b,
      emissive: 0x4a1d1d,
      roughness: 0.7,
    })
  );
  const darkLeather = track(
    new THREE.MeshStandardMaterial({
      color: 0x1e1d24,
      emissive: 0x0b0a0e,
      roughness: 0.36,
      metalness: 0.15,
    })
  );
  const burlapMat = track(
    new THREE.MeshStandardMaterial({
      color: 0xa6794a,
      emissive: 0x332212,
      roughness: 0.88,
      metalness: 0.02,
    })
  );
  const giftGreen = track(
    new THREE.MeshStandardMaterial({
      color: 0x1d7a52,
      emissive: 0x0b3222,
      roughness: 0.42,
      metalness: 0.12,
    })
  );
  const giftIvory = track(
    new THREE.MeshStandardMaterial({
      color: 0xf4ead4,
      emissive: 0x484032,
      roughness: 0.48,
      metalness: 0.08,
    })
  );

  // Reindeer materials
  // The moon and the lake tint opposite edges of the coat. The same
  // Fresnel term is evaluated from the reflected camera beneath the ice.
  const makeCoat = (far: boolean) => {
    const coat = track(
      new THREE.MeshStandardNodeMaterial({
        color: far ? 0x59404a : 0x89533a,
        roughness: 0.81,
      })
    );
    const edge = normalView.dot(positionViewDirection).clamp().oneMinus().pow(2.35);
    const top = normalWorld.y.add(0.22).clamp();
    const silver = vec3(0.23, 0.46, 0.58).mul(top);
    const lantern = vec3(0.33, 0.129, 0.047).mul(top.oneMinus());
    coat.emissiveNode = vec3(0.014, 0.012, 0.024).add(
      silver
        .add(lantern)
        .mul(edge)
        .mul(far ? 0.69 : 1)
    );
    return coat;
  };
  const deerCoatNear = makeCoat(false);
  const deerCoatFar = makeCoat(true);
  const deerCream = track(
    new THREE.MeshStandardMaterial({
      color: 0xe5d2b8,
      emissive: 0x302839,
      roughness: 0.84,
      metalness: 0.02,
    })
  );
  const antlerMat = track(
    new THREE.MeshStandardMaterial({
      color: 0x855839,
      emissive: 0x51311d,
      roughness: 0.62,
      metalness: 0.06,
    })
  );
  const harnessRed = track(
    new THREE.MeshStandardMaterial({
      color: 0xa6182a,
      emissive: 0x38070d,
      roughness: 0.44,
      metalness: 0.14,
    })
  );
  const hoofMat = track(
    new THREE.MeshStandardMaterial({
      color: 0x221b18,
      emissive: 0x0b0807,
      roughness: 0.42,
      metalness: 0.16,
    })
  );
  const rudolphNoseMat = track(
    new THREE.MeshStandardMaterial({
      color: 0xff3b4a,
      emissive: 0xff2436,
      emissiveIntensity: 2.3,
      roughness: 0.2,
      metalness: 0.1,
    })
  );

  // --- Shared Reindeer Geometries (reused across all 9 reindeer!) ---
  const torsoGeo = track(new THREE.CapsuleGeometry(0.214, 0.66, 8, 14));
  torsoGeo.rotateZ(Math.PI * 0.5);
  const bellyGeo = track(new THREE.CapsuleGeometry(0.19, 0.56, 6, 12));
  bellyGeo.rotateZ(Math.PI * 0.5);
  const chestGeo = track(new THREE.SphereGeometry(0.236, 12, 10));
  const rumpGeo = track(new THREE.SphereGeometry(0.235, 12, 10));
  const neckGeo = track(new THREE.CylinderGeometry(0.125, 0.19, 0.48, 12));
  const maneGeo = track(new THREE.SphereGeometry(0.195, 10, 10));
  const headGeo = track(new THREE.SphereGeometry(0.155, 12, 10));
  const snoutGeo = track(new THREE.CylinderGeometry(0.065, 0.115, 0.22, 10));
  snoutGeo.rotateZ(-Math.PI * 0.5);
  const earGeo = track(new THREE.ConeGeometry(0.055, 0.17, 7));
  const eyeGeo = track(new THREE.SphereGeometry(0.028, 8, 6));
  const noseGeo = track(new THREE.SphereGeometry(0.052, 10, 8));
  const tailGeo = track(new THREE.ConeGeometry(0.068, 0.2, 8));
  const harnessRingGeo = track(new THREE.TorusGeometry(0.224, 0.027, 8, 18));
  const collarRingGeo = track(new THREE.TorusGeometry(0.18, 0.032, 8, 16));
  const medallionGeo = track(new THREE.SphereGeometry(0.048, 8, 6));
  const studGeo = track(new THREE.SphereGeometry(0.024, 6, 5));

  // Articulated leg geometries (pivoted at top of each segment)
  // Taper from a muscular shoulder/haunch to a narrow cannon bone. The
  // rounded overlaps hide seams even when the carpus folds through 135°.
  function limb(length: number, radii: number[]) {
    const profile = radii.map((r, i) => new THREE.Vector2(r, -length + (length * i) / (radii.length - 1)));
    return track(new THREE.LatheGeometry(profile, 10));
  }
  const thighGeo = limb(0.285, [0.065, 0.096, 0.134, 0.146, 0.135]);
  const armGeo = limb(0.244, [0.061, 0.081, 0.105, 0.112, 0.093]);
  const shankGeo = limb(0.316, [0.042, 0.04, 0.047, 0.063, 0.071]);
  const cannonGeo = limb(0.245, [0.035, 0.028, 0.032, 0.042]);
  const jointGeo = track(new THREE.SphereGeometry(0.047, 9, 7));
  const pasternGeo = limb(0.078, [0.035, 0.032, 0.035]);
  const hoofGeo = track(new THREE.SphereGeometry(1, 10, 7));
  hoofGeo.scale(0.07, 0.051, 0.046);
  hoofGeo.translate(0.019, -0.092, 0);

  // Branching 3D antler tube geometries (left & right mirrored)
  const buildAntlerGeos = (side: 1 | -1): THREE.TubeGeometry[] => {
    const mainCurve = new THREE.CatmullRomCurve3([
      new THREE.Vector3(0, 0, 0),
      new THREE.Vector3(-0.04, 0.18, side * 0.08),
      new THREE.Vector3(-0.14, 0.38, side * 0.18),
      new THREE.Vector3(-0.22, 0.54, side * 0.22),
    ]);
    const tine1 = new THREE.CatmullRomCurve3([
      new THREE.Vector3(-0.04, 0.16, side * 0.07),
      new THREE.Vector3(0.08, 0.27, side * 0.13),
      new THREE.Vector3(0.15, 0.35, side * 0.14),
    ]);
    const tine2 = new THREE.CatmullRomCurve3([
      new THREE.Vector3(-0.11, 0.32, side * 0.15),
      new THREE.Vector3(0.02, 0.44, side * 0.21),
      new THREE.Vector3(0.06, 0.54, side * 0.23),
    ]);
    const tine3 = new THREE.CatmullRomCurve3([
      new THREE.Vector3(-0.17, 0.43, side * 0.19),
      new THREE.Vector3(-0.08, 0.56, side * 0.25),
    ]);
    return [
      track(new THREE.TubeGeometry(mainCurve, 10, 0.022, 6, false)),
      track(new THREE.TubeGeometry(tine1, 6, 0.015, 5, false)),
      track(new THREE.TubeGeometry(tine2, 6, 0.014, 5, false)),
      track(new THREE.TubeGeometry(tine3, 5, 0.012, 5, false)),
    ];
  };
  const leftAntlers = buildAntlerGeos(-1);
  const rightAntlers = buildAntlerGeos(1);

  const createReindeer = (isRudolph: boolean, darkerCoat: boolean): ReindeerModel => {
    const root = new THREE.Group();
    const coat = darkerCoat ? deerCoatFar : deerCoatNear;

    // Sculpted body
    const torso = new THREE.Mesh(torsoGeo, coat);
    torso.position.set(0, 0.05, 0);
    root.add(torso);

    const belly = new THREE.Mesh(bellyGeo, deerCream);
    belly.position.set(0.02, -0.05, 0);
    belly.scale.set(0.95, 0.72, 0.88);
    root.add(belly);

    const chest = new THREE.Mesh(chestGeo, coat);
    chest.position.set(0.32, 0.08, 0);
    root.add(chest);

    const rump = new THREE.Mesh(rumpGeo, coat);
    rump.position.set(-0.34, 0.06, 0);
    root.add(rump);

    // Fluffy upturned white tail
    const tail = new THREE.Mesh(tailGeo, deerCream);
    tail.position.set(-0.56, 0.2, 0);
    tail.rotation.z = 0.65;
    root.add(tail);

    // Arched neck + fluffy cream chest mane
    const neck = new THREE.Mesh(neckGeo, coat);
    neck.position.set(0.46, 0.34, 0);
    neck.rotation.z = -0.34;
    root.add(neck);

    const mane = new THREE.Mesh(maneGeo, deerCream);
    mane.position.set(0.48, 0.24, 0);
    mane.scale.set(0.9, 1.35, 0.92);
    root.add(mane);

    // Sculpted head + snout + ears + eyes + nose
    const headGroup = new THREE.Group();
    headGroup.position.set(0.58, 0.58, 0);
    headGroup.rotation.z = -0.08;
    root.add(headGroup);

    const head = new THREE.Mesh(headGeo, coat);
    head.scale.set(1.15, 0.95, 0.88);
    headGroup.add(head);

    const snout = new THREE.Mesh(snoutGeo, coat);
    snout.position.set(0.19, -0.03, 0);
    headGroup.add(snout);

    for (const side of [-1, 1] as const) {
      const ear = new THREE.Mesh(earGeo, coat);
      ear.position.set(-0.08, 0.12, side * 0.11);
      ear.rotation.z = 0.68;
      ear.rotation.x = side * 0.42;
      headGroup.add(ear);

      const eye = new THREE.Mesh(eyeGeo, darkLeather);
      eye.position.set(0.08, 0.04, side * 0.11);
      headGroup.add(eye);
    }

    const nose = new THREE.Mesh(noseGeo, isRudolph ? rudolphNoseMat : darkLeather);
    nose.position.set(0.31, -0.02, 0);
    nose.scale.setScalar(isRudolph ? 1.25 : 0.85);
    headGroup.add(nose);

    // True 3D branching antlers
    const antlerAnchor = new THREE.Group();
    antlerAnchor.position.set(-0.02, 0.13, 0);
    headGroup.add(antlerAnchor);
    for (const g of leftAntlers) antlerAnchor.add(new THREE.Mesh(g, antlerMat));
    for (const g of rightAntlers) antlerAnchor.add(new THREE.Mesh(g, antlerMat));

    // Crimson leather & gold-studded harness
    const girth = new THREE.Mesh(harnessRingGeo, harnessRed);
    girth.position.set(0.08, 0.04, 0);
    girth.rotation.y = Math.PI * 0.5;
    root.add(girth);

    const collar = new THREE.Mesh(collarRingGeo, harnessRed);
    collar.position.set(0.41, 0.24, 0);
    collar.rotation.y = Math.PI * 0.5;
    collar.rotation.x = 0.48;
    root.add(collar);

    const medallion = new THREE.Mesh(medallionGeo, sculptedGold);
    medallion.position.set(0.48, 0.17, 0);
    root.add(medallion);

    for (const side of [-1, 1] as const) {
      const stud = new THREE.Mesh(studGeo, sculptedGold);
      stud.position.set(0.08, 0.06, side * 0.26);
      root.add(stud);
    }

    const makeLeg = (x: number, z: number): ArticulatedLeg => {
      const rear = x < 0;
      const hip = new THREE.Group(),
        knee = new THREE.Group(),
        hock = new THREE.Group(),
        ankle = new THREE.Group();
      hip.position.set(x, 0.076, z);
      knee.position.y = rear ? -0.285 : -0.244;
      hock.position.y = -0.316;
      ankle.position.y = -0.245;
      const hinge = new THREE.Mesh(jointGeo, coat);
      hinge.scale.setScalar(1.48);
      const fetlock = new THREE.Mesh(jointGeo, coat);
      fetlock.scale.setScalar(0.82);
      hip.add(new THREE.Mesh(rear ? thighGeo : armGeo, coat), knee);
      knee.add(hinge, new THREE.Mesh(shankGeo, coat), hock);
      hock.add(new THREE.Mesh(jointGeo, coat), new THREE.Mesh(cannonGeo, coat), ankle);
      ankle.add(fetlock, new THREE.Mesh(pasternGeo, coat), new THREE.Mesh(hoofGeo, hoofMat));
      root.add(hip);
      return { hip, knee, hock, ankle };
    };
    const fl = makeLeg(0.34, 0.127),
      fr = makeLeg(0.34, -0.127);
    const bl = makeLeg(-0.345, 0.12),
      br = makeLeg(-0.345, -0.12);
    return {
      group: root,
      head: headGroup,
      tail,
      legs: { fl, fr, bl, br },
      collarLocal: new THREE.Vector3(0.46, 0.22, 0),
      noseLocal: new THREE.Vector3(0.9, 0.56, 0),
      dispose() {
        // Shared geometries & materials disposed by library.dispose()
      },
    };
  };

  // --- Sculpted Baroque Crimson-Gold Sleigh + Seated Waving 3D Santa ---
  const createSleigh = (): SantaSleighModel => {
    const root = new THREE.Group();

    // 1. Baroque S-Curved Sleigh Side Panels (ExtrudeGeometry matching reference silhouette)
    const sideShape = new THREE.Shape();
    sideShape.moveTo(-1.42, 0.42);
    sideShape.bezierCurveTo(-1.32, 0.84, -0.95, 0.78, -0.78, 0.46);
    sideShape.bezierCurveTo(-0.46, 0.02, 0.34, 0.04, 0.66, 0.48);
    sideShape.bezierCurveTo(0.86, 0.72, 1.24, 0.66, 1.32, 0.34);
    sideShape.bezierCurveTo(1.36, 0.06, 1.14, -0.32, 0.76, -0.38);
    sideShape.lineTo(-0.88, -0.38);
    sideShape.bezierCurveTo(-1.26, -0.34, -1.48, 0.04, -1.42, 0.42);

    const sideGeo = track(
      new THREE.ExtrudeGeometry(sideShape, {
        depth: 0.09,
        bevelEnabled: true,
        bevelThickness: 0.025,
        bevelSize: 0.025,
        bevelSegments: 2,
      })
    );
    sideGeo.translate(0, 0, -0.045);

    const rimCurve = new THREE.CatmullRomCurve3([
      new THREE.Vector3(-1.42, 0.42, 0),
      new THREE.Vector3(-1.14, 0.72, 0),
      new THREE.Vector3(-0.78, 0.46, 0),
      new THREE.Vector3(-0.12, 0.14, 0),
      new THREE.Vector3(0.56, 0.36, 0),
      new THREE.Vector3(0.98, 0.64, 0),
      new THREE.Vector3(1.3, 0.42, 0),
    ]);
    const rimGeo = track(new THREE.TubeGeometry(rimCurve, 26, 0.042, 8, false));

    // Sweeping Victorian Double-Curled Golden Runners
    const runnerCurve = new THREE.CatmullRomCurve3([
      new THREE.Vector3(-1.58, -0.68, 0),
      new THREE.Vector3(-1.68, -0.54, 0),
      new THREE.Vector3(-1.46, -0.82, 0),
      new THREE.Vector3(-0.6, -0.86, 0),
      new THREE.Vector3(0.6, -0.84, 0),
      new THREE.Vector3(1.36, -0.68, 0),
      new THREE.Vector3(1.68, -0.32, 0),
      new THREE.Vector3(1.52, -0.04, 0),
      new THREE.Vector3(1.34, -0.18, 0),
    ]);
    const runnerGeo = track(new THREE.TubeGeometry(runnerCurve, 32, 0.046, 8, false));
    const strutGeo = track(new THREE.CylinderGeometry(0.032, 0.036, 0.5, 7));

    for (const side of [-1, 1] as const) {
      const z = side * 0.58;
      const panel = new THREE.Mesh(sideGeo, crimsonLacquer);
      panel.position.z = z;
      root.add(panel);

      const rim = new THREE.Mesh(rimGeo, sculptedGold);
      rim.position.z = z + side * 0.035;
      root.add(rim);

      const runner = new THREE.Mesh(runnerGeo, sculptedGold);
      runner.position.z = z;
      root.add(runner);

      for (const sx of [-0.92, -0.08, 0.72]) {
        const strut = new THREE.Mesh(strutGeo, sculptedGold);
        strut.position.set(sx, -0.6, z);
        strut.rotation.z = sx * 0.14;
        root.add(strut);
      }
    }

    // Sleigh floor, backrest, plush tufted velvet seat & curved front dash
    const floorGeo = track(new THREE.BoxGeometry(2.35, 0.14, 1.18));
    const floor = new THREE.Mesh(floorGeo, crimsonLacquer);
    floor.position.set(-0.05, -0.34, 0);
    root.add(floor);

    const backGeo = track(new THREE.BoxGeometry(0.16, 0.85, 1.16));
    const back = new THREE.Mesh(backGeo, crimsonLacquer);
    back.position.set(-1.18, 0.14, 0);
    back.rotation.z = 0.28;
    root.add(back);

    const dashGeo = track(new THREE.CylinderGeometry(0.22, 0.24, 1.16, 12));
    dashGeo.rotateX(Math.PI * 0.5);
    const dash = new THREE.Mesh(dashGeo, crimsonLacquer);
    dash.position.set(1.06, 0.34, 0);
    root.add(dash);

    const seatGeo = track(new THREE.BoxGeometry(0.76, 0.24, 1.06));
    const seat = new THREE.Mesh(seatGeo, crimsonVelvet);
    seat.position.set(-0.08, -0.14, 0);
    root.add(seat);

    const seatBackGeo = track(new THREE.BoxGeometry(0.24, 0.62, 1.04));
    const seatBack = new THREE.Mesh(seatBackGeo, crimsonVelvet);
    seatBack.position.set(-0.46, 0.2, 0);
    seatBack.rotation.z = 0.16;
    root.add(seatBack);

    // 2. Bulging 3D Burlap Gift Sack + 4 Wrapped 3D Gift Boxes in Rear
    const sackGeo = track(new THREE.SphereGeometry(0.54, 14, 12));
    const sack = new THREE.Mesh(sackGeo, burlapMat);
    sack.position.set(-0.88, 0.36, 0);
    sack.scale.set(0.95, 1.05, 1.02);
    root.add(sack);

    const addGiftBox = (
      x: number,
      y: number,
      z: number,
      sx: number,
      sy: number,
      sz: number,
      rz: number,
      boxMat: THREE.Material,
      ribMat: THREE.Material
    ) => {
      const g = new THREE.Group();
      g.position.set(x, y, z);
      g.rotation.set(0.12, 0.25, rz);
      const box = new THREE.Mesh(track(new THREE.BoxGeometry(sx, sy, sz)), boxMat);
      const r1 = new THREE.Mesh(track(new THREE.BoxGeometry(sx + 0.02, sy + 0.02, sz * 0.2)), ribMat);
      const r2 = new THREE.Mesh(track(new THREE.BoxGeometry(sx * 0.2, sy + 0.02, sz + 0.02)), ribMat);
      const bow = new THREE.Mesh(track(new THREE.TorusGeometry(sx * 0.18, 0.028, 6, 12)), ribMat);
      bow.position.y = sy * 0.52;
      g.add(box, r1, r2, bow);
      root.add(g);
    };

    addGiftBox(-1.02, 0.88, 0.18, 0.38, 0.36, 0.36, 0.24, crimsonLacquer, sculptedGold);
    addGiftBox(-0.68, 0.86, -0.16, 0.34, 0.4, 0.34, -0.18, giftGreen, sculptedGold);
    addGiftBox(-0.88, 0.82, -0.24, 0.3, 0.28, 0.3, 0.12, giftIvory, santaRed);
    addGiftBox(-0.62, 0.72, 0.26, 0.28, 0.26, 0.28, -0.22, sculptedGold, santaRed);

    // 3. Seated Waving 3D Santa Claus
    const santa = new THREE.Group();
    santa.position.set(0.02, 0.02, 0);
    root.add(santa);

    // Plump crimson velvet torso + black leather belt + golden buckle
    const santaTorso = new THREE.Mesh(track(new THREE.SphereGeometry(0.38, 14, 12)), santaRed);
    santaTorso.position.set(0, 0.34, 0);
    santaTorso.scale.set(0.96, 1.15, 1.05);
    santa.add(santaTorso);

    const belt = new THREE.Mesh(track(new THREE.TorusGeometry(0.365, 0.052, 8, 20)), darkLeather);
    belt.position.set(0, 0.22, 0);
    belt.rotation.x = Math.PI * 0.5;
    santa.add(belt);

    const buckle = new THREE.Mesh(track(new THREE.BoxGeometry(0.08, 0.14, 0.16)), sculptedGold);
    buckle.position.set(0.36, 0.22, 0);
    santa.add(buckle);

    const collarFur = new THREE.Mesh(track(new THREE.TorusGeometry(0.24, 0.075, 8, 16)), whiteFur);
    collarFur.position.set(0.02, 0.68, 0);
    collarFur.rotation.x = Math.PI * 0.5;
    santa.add(collarFur);

    // Seated legs & black boots tucked inside sleigh
    for (const side of [-1, 1] as const) {
      const thigh = new THREE.Mesh(track(new THREE.CapsuleGeometry(0.12, 0.34, 6, 8)), santaRed);
      thigh.position.set(0.28, 0.08, side * 0.18);
      thigh.rotation.z = Math.PI * 0.44;
      santa.add(thigh);

      const boot = new THREE.Mesh(track(new THREE.CapsuleGeometry(0.1, 0.2, 6, 8)), darkLeather);
      boot.position.set(0.56, -0.02, side * 0.18);
      boot.rotation.z = 0.2;
      santa.add(boot);
    }

    // Head, rosy cheeks, eyes, full sculpted white beard & drooping Santa hat
    const head = new THREE.Mesh(track(new THREE.SphereGeometry(0.23, 14, 12)), santaSkin);
    head.position.set(0.04, 0.92, 0);
    santa.add(head);

    const beard = new THREE.Mesh(track(new THREE.SphereGeometry(0.23, 12, 10)), whiteFur);
    beard.position.set(0.15, 0.78, 0);
    beard.scale.set(0.9, 1.15, 1.05);
    santa.add(beard);

    for (const side of [-1, 1] as const) {
      const cheek = new THREE.Mesh(track(new THREE.SphereGeometry(0.055, 8, 6)), rosyCheek);
      cheek.position.set(0.2, 0.9, side * 0.1);
      santa.add(cheek);

      const eye = new THREE.Mesh(eyeGeo, darkLeather);
      eye.position.set(0.23, 0.96, side * 0.075);
      santa.add(eye);
    }

    const hatBand = new THREE.Mesh(track(new THREE.TorusGeometry(0.22, 0.062, 8, 18)), whiteFur);
    hatBand.position.set(0.02, 1.07, 0);
    hatBand.rotation.x = Math.PI * 0.5;
    hatBand.rotation.y = 0.14;
    santa.add(hatBand);

    const hatCurve = new THREE.CatmullRomCurve3([
      new THREE.Vector3(0.02, 1.08, 0),
      new THREE.Vector3(-0.08, 1.32, 0),
      new THREE.Vector3(-0.34, 1.36, 0),
      new THREE.Vector3(-0.48, 1.24, 0),
    ]);
    const hatCone = new THREE.Mesh(track(new THREE.TubeGeometry(hatCurve, 12, 0.14, 8, false)), santaRed);
    santa.add(hatCone);

    const pomPom = new THREE.Mesh(track(new THREE.SphereGeometry(0.085, 10, 8)), whiteFur);
    pomPom.position.set(-0.5, 1.22, 0);
    santa.add(pomPom);

    // Right arm reaching forward to grip twin golden reins
    const rightArm = new THREE.Mesh(track(new THREE.CapsuleGeometry(0.095, 0.34, 6, 8)), santaRed);
    rightArm.position.set(0.26, 0.44, 0.28);
    rightArm.rotation.z = -1.15;
    santa.add(rightArm);

    const rightCuff = new THREE.Mesh(track(new THREE.TorusGeometry(0.095, 0.04, 6, 12)), whiteFur);
    rightCuff.position.set(0.46, 0.42, 0.28);
    rightCuff.rotation.y = Math.PI * 0.5;
    santa.add(rightCuff);

    const rightMitten = new THREE.Mesh(track(new THREE.SphereGeometry(0.095, 10, 8)), santaRed);
    rightMitten.position.set(0.54, 0.42, 0.28);
    santa.add(rightMitten);

    // Hinged waving left arm (animated in santaSleigh.ts!)
    const wavingArm = new THREE.Group();
    wavingArm.position.set(0.06, 0.62, -0.34);
    const leftSleeve = new THREE.Mesh(track(new THREE.CapsuleGeometry(0.095, 0.36, 6, 8)), santaRed);
    leftSleeve.position.set(0.08, 0.22, -0.06);
    leftSleeve.rotation.z = -0.35;
    leftSleeve.rotation.x = -0.25;
    const leftCuff = new THREE.Mesh(track(new THREE.TorusGeometry(0.095, 0.04, 6, 12)), whiteFur);
    leftCuff.position.set(0.16, 0.4, -0.12);
    leftCuff.rotation.x = Math.PI * 0.5;
    const leftMitten = new THREE.Mesh(track(new THREE.SphereGeometry(0.1, 10, 8)), santaRed);
    leftMitten.position.set(0.19, 0.49, -0.14);
    wavingArm.add(leftSleeve, leftCuff, leftMitten);
    santa.add(wavingArm);

    return {
      group: root,
      wavingArm,
      handAnchorLocal: new THREE.Vector3(0.56, 0.44, 0.14),
      trailAnchorLocal: new THREE.Vector3(-1.45, -0.78, 0),
      dispose() {
        // Shared geometries & materials disposed by library.dispose()
      },
    };
  };

  return {
    createSleigh,
    createReindeer,
    dispose() {
      for (const d of disposables) d.dispose();
    },
  };
}
