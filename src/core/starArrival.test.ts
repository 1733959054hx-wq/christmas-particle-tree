import * as THREE from 'three/webgpu';
import { describe, expect, it } from 'vitest';
import { evaluateOpeningChoreography, SNOW_SURFACE_Y } from './openingChoreography';
import {
  APPROACH_DURATION_SEC,
  evaluateGiftUnbox,
  evaluateStarArrival,
  STAR_ARRIVAL_DURATION_SEC,
  UNBOX_DURATION_SEC,
} from './starArrival';

describe('the star arrival & magic gift unbox shot', () => {
  it('glides smoothly along the snowy village lane into the hero gift-box framing', () => {
    const start = evaluateGiftUnbox(0, false, 0);
    const mid = evaluateGiftUnbox(0, false, APPROACH_DURATION_SEC * 0.5);
    const settled = evaluateGiftUnbox(0, false, APPROACH_DURATION_SEC);

    expect(start.state).toBe('waiting');
    expect(start.eye.z).toBeGreaterThan(settled.eye.z + 3);
    expect(start.eye.y).toBeGreaterThan(settled.eye.y + 1.5);
    expect(mid.eye.z).toBeLessThan(start.eye.z);
    expect(mid.eye.z).toBeGreaterThan(settled.eye.z);

    // 2D mode skips the high-to-low glide so the box never slides over the static 2D snowbank
    const start2d = evaluateGiftUnbox(0, false, 0, undefined, true);
    const settled2d = evaluateGiftUnbox(0, false, APPROACH_DURATION_SEC, undefined, true);
    expect(start2d.eye).toEqual(settled2d.eye);
    expect(start2d.target.y).toBeGreaterThan(settled.target.y);
  });

  it('unseals ribbon, pops lid, blooms walls & hands off seamlessly to the village swoop', () => {
    const waiting = evaluateGiftUnbox(0, false);
    const unsealing = evaluateGiftUnbox(0.32, true);
    const popped = evaluateGiftUnbox(0.95, true);
    const blooming = evaluateGiftUnbox(1.5, true);
    const unboxEnd = evaluateGiftUnbox(UNBOX_DURATION_SEC, true);
    const arrivalStart = evaluateStarArrival(0);

    expect(waiting.state).toBe('waiting');
    expect(waiting.ribbonUnwrap).toBe(0);
    expect(waiting.lidOpen).toBe(0);
    expect(waiting.starVisible).toBe(false);

    expect(unsealing.ribbonUnwrap).toBeGreaterThan(0.5);
    expect(unsealing.lidFlight).toBe(0);

    expect(popped.state).toBe('unboxing');
    expect(popped.lidOpen).toBeGreaterThan(0.85);
    expect(popped.lidFlight).toBeGreaterThan(0.5);
    expect(popped.shockwave).toBeGreaterThan(0.4);
    expect(popped.starVisible).toBe(true);
    expect(popped.starPos.y).toBeGreaterThan(SNOW_SURFACE_Y + 1.5);

    expect(blooming.wallBloom).toBeGreaterThan(0.5);
    expect(blooming.boxDissolve).toBeGreaterThan(0.4);

    expect(unboxEnd.starPos.x).toBeCloseTo(arrivalStart.hero.x, 4);
    expect(unboxEnd.starPos.y).toBeCloseTo(arrivalStart.hero.y, 4);
    expect(unboxEnd.starPos.z).toBeCloseTo(arrivalStart.hero.z, 4);
    expect(unboxEnd.eye.x).toBeCloseTo(arrivalStart.eye.x, 4);
    expect(unboxEnd.eye.y).toBeCloseTo(arrivalStart.eye.y, 4);
    expect(unboxEnd.eye.z).toBeCloseTo(arrivalStart.eye.z, 4);
  });

  it('swoops smoothly across the snow village and lands at the exact start of the golden spiral', () => {
    const first = evaluateStarArrival(0);
    const mid = evaluateStarArrival(STAR_ARRIVAL_DURATION_SEC * 0.5);
    const last = evaluateStarArrival(STAR_ARRIVAL_DURATION_SEC);

    expect(first.roll).toBe(0);
    expect(mid.roll).toBe(0);
    expect(last.roll).toBe(0);
    expect(mid.hero.y).toBeGreaterThan(first.hero.y + 1.5);
    expect(last.eye.z).toBeGreaterThan(first.eye.z);

    expect(last.hero.x).toBeCloseTo(evaluateOpeningChoreography(0, true).heroPos.x, 4);
    expect(last.hero.y).toBeCloseTo(evaluateOpeningChoreography(0, true).heroPos.y, 4);
    expect(last.hero.z).toBeCloseTo(evaluateOpeningChoreography(0, true).heroPos.z, 4);
  });

  it('keeps the star strictly inside the viewport throughout unbox and swoop (16:9 and 1:1)', () => {
    const cam = new THREE.PerspectiveCamera(42, 16 / 9, 0.1, 180);
    const pt = new THREE.Vector3();

    for (const aspect of [16 / 9, 1.0]) {
      cam.aspect = aspect;
      for (let t = 0.5; t <= UNBOX_DURATION_SEC; t += 0.05) {
        const f = evaluateGiftUnbox(t, true);
        if (!f.starVisible) continue;
        cam.fov = f.fov;
        cam.position.set(f.eye.x, f.eye.y, f.eye.z);
        cam.lookAt(f.target.x, f.target.y, f.target.z);
        cam.updateProjectionMatrix();
        cam.updateMatrixWorld(true);
        pt.set(f.starPos.x, f.starPos.y, f.starPos.z).project(cam);
        expect(Math.abs(pt.x)).toBeLessThan(0.88);
        expect(Math.abs(pt.y)).toBeLessThan(0.86);
      }

      for (let t = 0; t <= STAR_ARRIVAL_DURATION_SEC; t += 0.05) {
        const f = evaluateStarArrival(t);
        cam.fov = f.fov;
        cam.position.set(f.eye.x, f.eye.y, f.eye.z);
        cam.lookAt(f.target.x, f.target.y, f.target.z);
        cam.updateProjectionMatrix();
        cam.updateMatrixWorld(true);
        pt.set(f.hero.x, f.hero.y, f.hero.z).project(cam);
        expect(Math.abs(pt.x)).toBeLessThan(0.88);
        expect(Math.abs(pt.y)).toBeLessThan(0.86);
      }
    }
  });
});
