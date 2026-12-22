// Sculpts smooth meshes from blended signed distance shapes (surface nets).
import * as THREE from "./vendor/three.js";

const { min, max, sqrt, abs } = Math;

export const ball = (x, y, z, rx, ry = rx, rz = rx) => {
  const small = min(rx, ry, rz);
  return { c: [x, y, z], r: max(rx, ry, rz), at(px, py, pz) {
    const dx = (px - x) / rx, dy = (py - y) / ry, dz = (pz - z) / rz;
    const k0 = sqrt(dx * dx + dy * dy + dz * dz);
    const k1 = sqrt((dx / rx) ** 2 + (dy / ry) ** 2 + (dz / rz) ** 2);
    return k1 < 1e-6 ? -small : k0 * (k0 - 1) / k1;
  } };
};

export const limb = (a, b, ra, rb = ra) => {
  const ax = b[0] - a[0], ay = b[1] - a[1], az = b[2] - a[2], len = ax * ax + ay * ay + az * az;
  return { c: a.map((v, i) => (v + b[i]) / 2), r: sqrt(len) / 2 + max(ra, rb), at(px, py, pz) {
    const x = px - a[0], y = py - a[1], z = pz - a[2];
    const t = max(0, min(1, (x * ax + y * ay + z * az) / len));
    const dx = x - ax * t, dy = y - ay * t, dz = z - az * t;
    return sqrt(dx * dx + dy * dy + dz * dz) - ra - (rb - ra) * t;
  } };
};

export const blend = (shape, k) => ({ ...shape, k });
export const carve = (shape, k = .01) => ({ ...shape, k, cut: true });

// Combined distance. Each shape carries its own blend radius k.
export function field(shapes) {
  return (x, y, z) => {
    let d = 1;
    for (const s of shapes) {
      const k = s.k ?? .03;
      const rough = sqrt((x - s.c[0]) ** 2 + (y - s.c[1]) ** 2 + (z - s.c[2]) ** 2) - s.r;
      if (s.cut) {
        if (rough > .02) continue;
        const e = -s.at(x, y, z), h = max(k - abs(d - e), 0) / k;
        d = max(d, e) + h * h * k / 4;
      } else {
        if (rough > d + k) continue;
        const e = s.at(x, y, z), h = max(k - abs(d - e), 0) / k;
        d = min(d, e) - h * h * k / 4;
      }
    }
    return d;
  };
}

export function sculpt(shapes, lo, hi, step) {
  const f = field(shapes);
  const nx = Math.ceil((hi[0] - lo[0]) / step) + 1;
  const ny = Math.ceil((hi[1] - lo[1]) / step) + 1;
  const nz = Math.ceil((hi[2] - lo[2]) / step) + 1;
  const grid = new Float32Array(nx * ny * nz).fill(1);
  const id = (i, j, k) => i + nx * (j + ny * k);
  // Sample coarse blocks first, then only refine blocks near the surface.
  const B = 6, near = B * step * 1.1;
  for (let k = 0; k < nz; k += B) for (let j = 0; j < ny; j += B) for (let i = 0; i < nx; i += B) {
    const d = f(lo[0] + (i + B / 2) * step, lo[1] + (j + B / 2) * step, lo[2] + (k + B / 2) * step);
    const skip = abs(d) > near;
    for (let c = k; c < min(k + B, nz); c++) for (let b = j; b < min(j + B, ny); b++) for (let a = i; a < min(i + B, nx); a++)
      grid[id(a, b, c)] = skip ? d : f(lo[0] + a * step, lo[1] + b * step, lo[2] + c * step);
  }
  const cell = new Int32Array(nx * ny * nz).fill(-1), points = [], index = [];
  const corner = [0, 1, 2, 3, 4, 5, 6, 7].map(n => [n & 1, n >> 1 & 1, n >> 2 & 1]);
  const edges = [[0, 1], [2, 3], [4, 5], [6, 7], [0, 2], [1, 3], [4, 6], [5, 7], [0, 4], [1, 5], [2, 6], [3, 7]];
  const v = new Array(8);
  for (let k = 0; k < nz - 1; k++) for (let j = 0; j < ny - 1; j++) for (let i = 0; i < nx - 1; i++) {
    let inside = 0;
    for (let n = 0; n < 8; n++) {
      v[n] = grid[id(i + corner[n][0], j + corner[n][1], k + corner[n][2])];
      if (v[n] < 0) inside++;
    }
    if (!inside || inside === 8) continue;
    let x = 0, y = 0, z = 0, count = 0;
    for (const [a, b] of edges) {
      if (v[a] < 0 === v[b] < 0) continue;
      const t = v[a] / (v[a] - v[b]);
      x += corner[a][0] + (corner[b][0] - corner[a][0]) * t;
      y += corner[a][1] + (corner[b][1] - corner[a][1]) * t;
      z += corner[a][2] + (corner[b][2] - corner[a][2]) * t;
      count++;
    }
    cell[id(i, j, k)] = points.length / 3;
    points.push(lo[0] + (i + x / count) * step, lo[1] + (j + y / count) * step, lo[2] + (k + z / count) * step);
  }
  const quad = (a, b, c, d, flip) => {
    if (a < 0 || b < 0 || c < 0 || d < 0) return;
    flip ? index.push(a, c, b, a, d, c) : index.push(a, b, c, a, c, d);
  };
  for (let k = 1; k < nz - 1; k++) for (let j = 1; j < ny - 1; j++) for (let i = 1; i < nx - 1; i++) {
    const s = grid[id(i, j, k)] < 0;
    if (s !== grid[id(i + 1, j, k)] < 0)
      quad(cell[id(i, j - 1, k - 1)], cell[id(i, j, k - 1)], cell[id(i, j, k)], cell[id(i, j - 1, k)], !s);
    if (s !== grid[id(i, j + 1, k)] < 0)
      quad(cell[id(i - 1, j, k - 1)], cell[id(i - 1, j, k)], cell[id(i, j, k)], cell[id(i, j, k - 1)], !s);
    if (s !== grid[id(i, j, k + 1)] < 0)
      quad(cell[id(i - 1, j - 1, k)], cell[id(i, j - 1, k)], cell[id(i, j, k)], cell[id(i - 1, j, k)], !s);
  }
  const normals = new Float32Array(points.length), e = step * .6;
  for (let n = 0; n < points.length; n += 3) {
    const [x, y, z] = [points[n], points[n + 1], points[n + 2]];
    const a = f(x + e, y, z) - f(x - e, y, z), b = f(x, y + e, z) - f(x, y - e, z), c = f(x, y, z + e) - f(x, y, z - e);
    const len = Math.hypot(a, b, c) || 1;
    normals[n] = a / len; normals[n + 1] = b / len; normals[n + 2] = c / len;
  }
  const geometry = new THREE.BufferGeometry();
  geometry.setAttribute("position", new THREE.Float32BufferAttribute(points, 3));
  geometry.setAttribute("normal", new THREE.BufferAttribute(normals, 3));
  geometry.setIndex(index);
  return geometry;
}

// Per-vertex colour from a function of position.
export function paint(geometry, colour) {
  const p = geometry.attributes.position, data = new Float32Array(p.count * 3), c = new THREE.Color();
  for (let i = 0; i < p.count; i++) {
    colour(c, p.getX(i), p.getY(i), p.getZ(i));
    data.set([c.r, c.g, c.b], i * 3);
  }
  geometry.setAttribute("color", new THREE.BufferAttribute(data, 3));
  return geometry;
}
