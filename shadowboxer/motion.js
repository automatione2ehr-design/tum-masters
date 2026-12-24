// Small building blocks for body movement: springs, curves and easing.
import * as THREE from "./vendor/three.js";

export const smooth = (a, b, x) => { const t = Math.min(1, Math.max(0, (x - a) / (b - a))); return t * t * (3 - 2 * t); };
export const mix = (a, b, t) => a + (b - a) * t;

// Muscles overshoot and settle. `speed` is how fast, `firm` how little they wobble.
const STEP = 1 / 120;
export function springStep(value, velocity, target, speed, firm, dt) {
  for (let left = dt; left > 1e-6; left -= STEP) {
    const h = Math.min(STEP, left);
    velocity += ((target - value) * speed * speed - 2 * firm * speed * velocity) * h;
    value += velocity * h;
  }
  return [value, velocity];
}

export class Spring3 {
  constructor(at = new THREE.Vector3()) { this.at = at.clone(); this.v = new THREE.Vector3(); }
  toward(target, speed, firm, dt) {
    for (const k of ["x", "y", "z"]) [this.at[k], this.v[k]] = springStep(this.at[k], this.v[k], target[k], speed, firm, dt);
    return this.at;
  }
  // Follow a path exactly, but remember the speed so the release flows on.
  drive(target, dt) {
    if (dt > 0) this.v.subVectors(target, this.at).divideScalar(dt).clampLength(0, 6);
    this.at.copy(target);
  }
}

// Point on a curve that leaves `a` heading for `via` and arrives at `b`.
export function arc(out, a, via, b, t) {
  const u = 1 - t;
  return out.set(0, 0, 0).addScaledVector(a, u * u).addScaledVector(via, 2 * u * t).addScaledVector(b, t * t);
}
