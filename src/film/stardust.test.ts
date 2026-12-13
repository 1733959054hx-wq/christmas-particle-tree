import { describe, expect, it } from 'vitest';
import { v } from './geometry';
import { drift, emissions } from './stardust';
import { takeoff } from './score';

describe('detached sleigh trail', () => {
  const particles = emissions((t) => v(t * 8.43, 8, 0));
  it('leaves sparks near their birthplace while the runner travels on', () => {
    const sample = particles.filter((s) => s.birth > takeoff + 1 && s.life > 1.7);
    expect(sample.length).toBeGreaterThan(300);
    let fallen = 0;
    const position = v();
    for (const s of sample) {
      expect(drift(s, s.birth + 1.3, position)).toBeGreaterThan(0);
      expect(Math.abs(position.x - s.birth * 8.43)).toBeLessThan(1);
      fallen += s.position.y - position.y;
    }
    expect(fallen / sample.length).toBeGreaterThan(0.5);
  });
  it('flickers, expires, and reconstructs the same position for reflections and seeks', () => {
    const s = particles[1337],
      a = v(),
      b = v();
    expect(drift(s, s.birth - 0.01, a)).toBe(0);
    const level = drift(s, s.birth + 0.27, a);
    expect(drift(s, s.birth + 0.5, b)).not.toEqual(level);
    expect(drift(s, s.birth + s.life + 0.01, b)).toBe(0);
    expect(drift(s, s.birth + 0.27, b)).toBe(level);
    expect(a.toArray()).toEqual(b.toArray());
  });
});
