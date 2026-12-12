import * as THREE from 'three/webgpu';
import { evaluateStarArrival, STAR_BRANCH_BRUSH_SEC, STAR_FOREST_EXIT_SEC } from '../core/starArrival';
import { createSeededRandom } from './treeGeometry';

const FLAKE_COUNT = 26;

export function createWoodlandBoughs(touch: THREE.Vector3) {
  const group = new THREE.Group();
  const frame = evaluateStarArrival(STAR_BRANCH_BRUSH_SEC);
  const flakeGeometry = new THREE.IcosahedronGeometry(1, 1);
  const flakeMaterial = new THREE.MeshBasicMaterial({ color: 0xe4f1fb, transparent: true });
  const flakes = new THREE.InstancedMesh(flakeGeometry, flakeMaterial, FLAKE_COUNT);
  flakes.name = 'Snow shaken loose by the comet';
  flakes.frustumCulled = false;
  flakes.visible = false;
  group.add(flakes);
  const random = createSeededRandom(205);
  const motion = Array.from({ length: FLAKE_COUNT }, () => ({
    span: random(),
    drift: random() - 0.5,
    speed: 0.62 + random() * 0.78,
    size: 0.015 + random() * 0.026,
  }));
  const transform = new THREE.Object3D();

  return {
    group,
    update(forestTime: number | null) {
      group.visible = forestTime !== null && forestTime < STAR_FOREST_EXIT_SEC;
      const age = forestTime === null ? -2 : forestTime - STAR_BRANCH_BRUSH_SEC;
      flakes.visible = age >= 0 && age < 0.98;
      if (!flakes.visible) return;
      flakeMaterial.opacity = 1 - THREE.MathUtils.smoothstep(age, 0.52, 0.98);
      for (const [i, flake] of motion.entries()) {
        transform.position.set(
          touch.x + flake.span * 0.34 + frame.heroVelocity.x * 0.075 * age + flake.drift * age,
          touch.y + flake.span * 0.1 - 0.22 * age - 1.38 * flake.speed * age * age,
          touch.z + flake.drift * 0.72 + frame.heroVelocity.z * 0.11 * flake.speed * age
        );
        transform.scale.setScalar(flake.size * (0.75 + Math.min(1, age * 12) * 0.25));
        transform.updateMatrix();
        flakes.setMatrixAt(i, transform.matrix);
      }
      flakes.instanceMatrix.needsUpdate = true;
    },
    dispose() {
      flakes.dispose();
      flakeGeometry.dispose();
      flakeMaterial.dispose();
    },
  };
}
