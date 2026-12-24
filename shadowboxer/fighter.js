// The opponent: a sculpted body skinned to a small skeleton, posed with IK.
import * as THREE from "./vendor/three.js";
import { Spring3, springStep, smooth, mix } from "./motion.js";
import { ball, limb, blend, carve, sculpt, paint } from "./sculpt.js";

const V = (x = 0, y = 0, z = 0) => new THREE.Vector3(x, y, z);

// Rest pose, facing +z with arms out and down. Side 1 is the fighter's left.
const HIPS = V(0, .98, 0), CHEST = V(0, 1.16, 0), NECK = V(0, 1.53, -.005);
const SHOULDER = V(.195, 1.445, -.01), ELBOW = V(.408, 1.241, -.02), WRIST = V(.594, 1.062, 0);
const HIP = V(.098, .94, 0), KNEE = V(.125, .515, .015), ANKLE = V(.14, .1, -.015), TOE = V(.15, .05, .16);
const UPPER = SHOULDER.distanceTo(ELBOW), FORE = ELBOW.distanceTo(WRIST);
const THIGH = HIP.distanceTo(KNEE), SHIN = KNEE.distanceTo(ANKLE);
const B = { hips: 0, chest: 1, head: 2, upperL: 3, foreL: 4, upperR: 5, foreR: 6, thighL: 7, shinL: 8, thighR: 9, shinR: 10, footL: 11, footR: 12 };

const side = (p, s) => [p.x * s, p.y, p.z];
const lerp3 = (a, b, t, s, ox = 0, oy = 0, oz = 0) => [mix(a.x, b.x, t) * s + ox * s, mix(a.y, b.y, t) + oy, mix(a.z, b.z, t) + oz];

function bodyShapes() {
  const torso = [
    blend(ball(0, .99, -.005, .148, .11, .105), .05),
    blend(ball(0, 1.12, 0, .135, .15, .092), .06),
    blend(ball(0, 1.32, -.012, .165, .175, .115), .06),
    blend(limb([-.13, 1.455, -.025], [.13, 1.455, -.025], .058), .05),
    blend(limb([0, 1.42, -.03], [0, 1.62, .004], .066, .058), .04)
  ];
  const limbs = [];
  for (const s of [1, -1]) {
    torso.push(
      blend(ball(.08 * s, 1.378, .068, .092, .062, .038), .034),
      blend(ball(.128 * s, 1.29, -.03, .062, .13, .075), .035),
      blend(limb([.05 * s, 1.56, -.025], [.17 * s, 1.475, -.025], .032, .04), .04),
      blend(ball(.07 * s, 1.36, -.095, .07, .09, .03), .03));
    for (let row = 0; row < 3; row++)
      torso.push(blend(ball(.034 * s, 1.245 - row * .064, .083 - row * .002, .03, .029, .019), .011));
    torso.push(blend(ball(.1 * s, 1.1, .055, .035, .08, .035), .025));
    const L = s > 0 ? "L" : "R";
    limbs.push(
      { bone: "upper" + L, ...blend(ball(.212 * s, 1.44, -.008, .073, .078, .073), .03) },
      { bone: "upper" + L, ...blend(limb(side(SHOULDER, s), side(ELBOW, s), .056, .042), .03) },
      { bone: "upper" + L, ...blend(limb(lerp3(SHOULDER, ELBOW, .42, s, 0, 0, .021), lerp3(SHOULDER, ELBOW, .68, s, 0, 0, .021), .037, .034), .02) },
      { bone: "upper" + L, ...blend(limb(lerp3(SHOULDER, ELBOW, .3, s, 0, 0, -.024), lerp3(SHOULDER, ELBOW, .62, s, 0, 0, -.022), .036, .032), .02) },
      { bone: "fore" + L, ...blend(limb(side(ELBOW, s), side(WRIST, s), .042, .031), .025) },
      { bone: "fore" + L, ...blend(limb(lerp3(ELBOW, WRIST, .14, s, .008, .008), lerp3(ELBOW, WRIST, .42, s, .004, .004), .048, .041), .02) },
      { bone: "thigh" + L, ...blend(limb(side(HIP, s), side(KNEE, s), .088, .052), .035) },
      { bone: "thigh" + L, ...blend(ball(.13 * s, .7, .03, .062, .14, .055), .03) },
      { bone: "thigh" + L, ...blend(ball(.125 * s, .515, .025, .05, .052, .048), .02) },
      { bone: "shin" + L, ...blend(limb(side(KNEE, s), side(ANKLE, s), .048, .034), .025) },
      { bone: "shin" + L, ...blend(ball(.135 * s, .385, -.03, .049, .1, .045), .025) });
  }
  return { torso, limbs };
}

const headShapes = () => {
  const list = [
    blend(ball(0, 1.755, -.018, .077, .087, .095), .03),
    blend(ball(0, 1.71, .012, .068, .085, .076), .03),
    blend(ball(0, 1.643, .034, .046, .034, .045), .035),
    blend(limb([0, 1.53, -.022], [0, 1.65, -.012], .06, .054), .025),
    blend(limb([-.036, 1.746, .077], [.036, 1.746, .077], .011), .016),
    blend(limb([0, 1.738, .086], [0, 1.702, .104], .009, .0125), .01),
    blend(ball(0, 1.698, .098, .017, .009, .011), .008),
    blend(ball(0, 1.667, .079, .023, .0065, .011), .005),
    blend(ball(0, 1.655, .077, .02, .007, .011), .006),
    blend(ball(0, 1.627, .066, .02, .016, .016), .015)
  ];
  for (const s of [1, -1]) list.push(
    blend(limb([.052 * s, 1.67, -.005], [.028 * s, 1.632, .05], .018, .017), .03),
    blend(ball(.045 * s, 1.704, .055, .02, .013, .02), .02),
    blend(ball(.036 * s, 1.672, .046, .024, .034, .028), .03),
    blend(ball(.079 * s, 1.713, -.012, .01, .029, .018), .008),
    carve(ball(.031 * s, 1.727, .096, .018, .011, .018), .012),
    blend(ball(.031 * s, 1.728, .068, .0155), .003));
  return list;
};

const shortsShapes = () => {
  const list = [
    blend(ball(0, 1.02, -.004, .16, .075, .12), .03),
    blend(ball(0, .95, -.005, .168, .1, .125), .04)
  ];
  for (const s of [1, -1]) list.push(
    blend(limb([.095 * s, .93, 0], [.135 * s, .64, .01], .1, .1), .03),
    carve(limb([.145 * s, .4, .01], [.137 * s, .6, .01], .086, .082), .01));
  return list;
};

const bootShapes = s => [
  blend(limb([.138 * s, .3, -.012], [.14 * s, .1, -.016], .05, .043), .02),
  blend(limb([.14 * s, .06, -.045], [.15 * s, .048, .12], .043, .04), .035),
  blend(ball(.15 * s, .045, .12, .046, .036, .06), .02),
  carve({ c: [0, -.5, 0], r: 9, at: (x, y) => y - .012 }, .004)
];

const gloveShapes = () => [
  blend(ball(0, .088, .004, .059, .074, .058), .02),
  blend(ball(0, .118, .012, .06, .05, .054), .03),
  blend(ball(0, .05, .012, .046, .05, .048), .02),
  blend(limb([.03, .045, .04], [.036, .1, .052], .02, .023), .012),
  blend(limb([0, -.075, 0], [0, .02, 0], .046, .042), .015),
  carve({ c: [0, -.5, 0], r: 9, at: (x, y) => y + .085 }, .004)
];

let shared;
function build() {
  if (shared) return shared;
  const { torso, limbs } = bodyShapes();
  const lo = [-.68, .1, -.2], hi = [.68, 1.66, .2];
  const body = sculpt([...torso, ...limbs], lo, hi, .0115);
  const head = sculpt(headShapes(), [-.11, 1.5, -.13], [.11, 1.86, .13], .0052);
  const shorts = sculpt(shortsShapes(), [-.27, .56, -.17], [.27, 1.12, .17], .007);
  // Tuck the skin that shorts cover, so thighs can't poke through the cloth.
  const p = body.attributes.position, n = body.attributes.normal;
  for (let i = 0; i < p.count; i++) {
    const y = p.getY(i), x = Math.abs(p.getX(i));
    if (x > .3) continue;
    const t = smooth(.6, .68, y) * smooth(1.06, 1.0, y) * .026;
    p.setXYZ(i, p.getX(i) - n.getX(i) * t, y, p.getZ(i) - n.getZ(i) * t);
  }
  const boots = [1, -1].map(s => sculpt(bootShapes(s), [s > 0 ? .07 : -.23, -.01, -.12], [s > 0 ? .23 : -.07, .37, .22], .009));
  const glove = sculpt(gloveShapes(), [-.09, -.11, -.09], [.09, .19, .12], .0055);
  paint(glove, (c, x, y) => c.setScalar(y < -.012 && y > -.05 ? 3 : 1));

  // Skin weights fall off with distance from the shapes each bone owns.
  const attach = (geometry, weigh) => {
    const p = geometry.attributes.position, ids = new Uint16Array(p.count * 4), ws = new Float32Array(p.count * 4);
    for (let i = 0; i < p.count; i++) {
      const top = weigh(p.getX(i), p.getY(i), p.getZ(i)).sort((a, b) => b[1] - a[1]).slice(0, 4);
      const sum = top.reduce((t, w) => t + w[1], 0);
      top.forEach(([bone, w], n) => { ids[i * 4 + n] = bone; ws[i * 4 + n] = w / sum; });
    }
    geometry.setAttribute("skinIndex", new THREE.BufferAttribute(ids, 4));
    geometry.setAttribute("skinWeight", new THREE.BufferAttribute(ws, 4));
  };
  const spread = .02;
  const weights = (x, y, z) => {
    let core = 1;
    for (const s of torso) core = Math.min(core, s.at(x, y, z));
    const near = {};
    for (const s of limbs) if (x * s.c[0] > -.01) near[s.bone] = Math.min(near[s.bone] ?? 1, s.at(x, y, z));
    let low = core;
    for (const bone in near) low = Math.min(low, near[bone]);
    const list = [], t = smooth(1.02, 1.24, y), k = Math.exp(-(core - low) / spread);
    list.push([B.hips, k * (1 - t)], [B.chest, k * t]);
    for (const bone in near) list.push([B[bone], Math.exp(-(near[bone] - low) / spread)]);
    return list;
  };
  attach(body, weights);
  attach(head, (x, y) => { const t = smooth(1.53, 1.63, y); return [[B.head, t], [B.chest, 1 - t]]; });
  attach(shorts, (x, y) => {
    const t = smooth(.97, .82, y) * .92, l = smooth(-.05, .05, x);
    return [[B.hips, 1 - t], [B.thighL, t * l], [B.thighR, t * (1 - l)]];
  });
  boots.forEach((g, i) => attach(g, (x, y) => {
    const t = smooth(.16, .08, y);
    return [[i ? B.footR : B.footL, t], [i ? B.shinR : B.shinL, 1 - t]];
  }));
  return shared = { body, head, shorts, boots, glove };
}

export function makeGlove(colour, right) {
  const mesh = new THREE.Mesh(build().glove, new THREE.MeshPhysicalMaterial({
    color: colour, vertexColors: true, roughness: .38, clearcoat: .55, clearcoatRoughness: .3
  }));
  mesh.castShadow = true;
  if (right) mesh.scale.x = -1;
  return mesh;
}

// Rotation carrying a rest segment and its bend direction onto a posed one.
const m1 = new THREE.Matrix4(), m2 = new THREE.Matrix4(), ax = V(), ay = V(), az = V();
function basis(out, along, pole) {
  ay.copy(along).normalize();
  az.copy(pole).addScaledVector(ay, -pole.dot(ay)).normalize();
  ax.crossVectors(ay, az);
  return out.makeBasis(ax, ay, az);
}
function turn(q, restAlong, restPole, along, pole) {
  basis(m1, restAlong, restPole); basis(m2, along, pole);
  return q.setFromRotationMatrix(m2.multiply(m1.transpose()));
}

export function bend(root, target, a, b, pole, joint) {
  const dir = target.clone().sub(root), reach = a + b - .004;
  let d = dir.length();
  dir.divideScalar(d || 1);
  if (d > reach) { d = reach; target.copy(root).addScaledVector(dir, d); }
  d = Math.max(d, .1);
  const along = (a * a - b * b + d * d) / (2 * d), out = Math.sqrt(Math.max(0, a * a - along * along));
  const side = pole.clone().addScaledVector(dir, -pole.dot(dir)).normalize();
  return joint.copy(root).addScaledVector(dir, along).addScaledVector(side, out);
}

const BACK = V(0, 0, -1), FRONT = V(0, 0, 1);

export class Fighter {
  constructor() {
    const parts = build();
    this.group = new THREE.Group();
    this.bones = Object.keys(B).map(() => new THREE.Bone());
    const rest = [HIPS, CHEST, NECK];
    for (const s of [1, -1]) rest.push(...[SHOULDER, ELBOW].map(p => V(...side(p, s))));
    for (const s of [1, -1]) rest.push(...[HIP, KNEE].map(p => V(...side(p, s))));
    for (const s of [1, -1]) rest.push(V(...side(ANKLE, s)));
    this.bones.forEach((bone, i) => { bone.position.copy(rest[i]); this.group.add(bone); });
    this.group.updateMatrixWorld(true);
    const skeleton = new THREE.Skeleton(this.bones);
    const skin = (geometry, material) => {
      const mesh = new THREE.SkinnedMesh(geometry, material);
      mesh.bind(skeleton, new THREE.Matrix4());
      mesh.castShadow = mesh.receiveShadow = true;
      mesh.frustumCulled = false;
      this.group.add(mesh);
      return mesh;
    };
    this.skin = new THREE.MeshPhysicalMaterial({ roughness: .47, clearcoat: .22, clearcoatRoughness: .42 });
    this.face = new THREE.MeshPhysicalMaterial({ vertexColors: true, roughness: .5, clearcoat: .2, clearcoatRoughness: .45 });
    this.cloth = new THREE.MeshPhysicalMaterial({ vertexColors: true, roughness: .42, sheen: .6, sheenRoughness: .4, side: THREE.DoubleSide });
    this.leather = new THREE.MeshStandardMaterial({ roughness: .5 });
    skin(parts.body, this.skin);
    this.headMesh = skin(parts.head.clone(), this.face);
    this.shortsMesh = skin(parts.shorts.clone(), this.cloth);
    parts.boots.forEach(g => skin(g, this.leather));
    this.gloves = [makeGlove(0xffffff, false), makeGlove(0xffffff, true)];
    this.group.add(...this.gloves);

    // Everything animated springs toward `want`.
    this.now = { x: 0, z: 0, crouch: .06, yaw: -.35, pitch: .12, roll: 0, headYaw: 0, headPitch: 0, headRoll: 0, heelL: 0, heelR: .25, turnL: 0, turnR: 0, reachL: 0, reachR: 0 };
    this.want = { ...this.now };
    this.speed = Object.fromEntries(Object.keys(this.now).map(key => [key, 0]));
    this.arms = [new Spring3(V(.12, 1.55, .32)), new Spring3(V(-.1, 1.52, .24))];
    this.hands = this.arms.map(arm => arm.at);
    this.handWant = this.hands.map(h => h.clone());
    this.drive = [null, null];
    this.elbowOut = [.25, .25];
    this.elbowNow = [.25, .25];
    this.jolt = { yaw: 0, pitch: 0, roll: 0, x: 0, z: 0, vy: 0, vp: 0, vr: 0, vx: 0, vz: 0 };
    // The body answers a beat after the head.
    this.sway = { yaw: 0, pitch: 0, roll: 0, vy: 0, vp: 0, vr: 0 };
    this.feet = [1, -1].map((s, i) => ({ at: this.footHome(s, i), from: V(), to: V(), t: 1 }));
    this.fall = 0;
    this.tilt = 0;
    this.headAt = V(0, 1.7, 0);
  }

  dress({ skin, hair, beard, trim, main, gloves, size }) {
    this.skin.color.set(skin);
    const flesh = new THREE.Color(skin), dark = new THREE.Color(hair), lip = flesh.clone().lerp(new THREE.Color(0x8a3430), .42);
    paint(this.headMesh.geometry, (c, x, y, z) => {
      c.copy(flesh);
      const ax = Math.abs(x), eye = Math.hypot(ax - .031, y - .0 - 1.728);
      const line = 1.783 - smooth(.02, -.05, z) * .085 + smooth(.045, .07, ax) * -.012;
      c.lerp(dark, smooth(line - .003, line + .005, y) * .93);
      if (y < 1.79 && z > .05) c.lerp(dark, smooth(.0065, .0035, Math.abs(y - 1.7505 + (ax - .032) ** 2 * 6)) * smooth(.012, .017, ax) * smooth(.056, .05, ax) * .9);
      if (beard) c.lerp(dark, beard * smooth(1.7, 1.665, y - ax * .3) * smooth(1.595, 1.612, y) * smooth(-.012, .012, z));
      c.lerp(lip, smooth(1.677, 1.671, y) * smooth(1.645, 1.651, y) * smooth(.025, .018, ax) * smooth(.07, .078, z));
      if (z > .072 && eye < .0155) {
        const open = Math.abs(y - 1.728) < .0052;
        if (open) c.set(eye < .0062 ? 0x140b07 : 0xe6ded6); else c.multiplyScalar(.72);
      }
    });
    const base = new THREE.Color(main), edge = new THREE.Color(trim);
    paint(this.shortsMesh.geometry, (c, x, y) =>
      c.copy(base).lerp(edge, Math.max(smooth(1.022, 1.03, y), smooth(.2, .208, Math.abs(x)) * .9)));
    this.leather.color.set(trim);
    this.gloves.forEach(g => g.material.color.set(gloves));
    this.group.scale.setScalar(size);
  }

  // Orthodox stance: left foot forward, right foot back and turned out.
  footHome(s, i) {
    const n = this.now;
    return V(s * .155 + n.x + this.jolt.x, .1, (i ? -.21 : .17) + n.z + this.jolt.z * .8);
  }

  // Impulse from a landed punch, in radians per second.
  hit(yaw, pitch, roll, push, across = 0) {
    const j = this.jolt;
    j.vy += yaw; j.vp += pitch; j.vr += roll; j.vz -= push; j.vx += across;
  }

  // Knock the gloves back when a punch lands on them.
  knock(x, y, z) { for (const arm of this.arms) { arm.v.x += x; arm.v.y += y; arm.v.z += z; } }

  update(dt, speed = 11, handSpeed = 17) {
    const n = this.now, w = this.want, v = this.speed, j = this.jolt, b = this.sway;
    for (const key in n) [n[key], v[key]] = springStep(n[key], v[key], w[key], speed, .82, dt);
    this.arms.forEach((arm, i) => {
      if (this.drive[i]) arm.drive(this.drive[i], dt);
      else arm.toward(this.handWant[i], handSpeed, .78, dt);
      this.elbowNow[i] += (this.elbowOut[i] - this.elbowNow[i]) * (1 - Math.exp(-dt * 16));
    });
    for (const [p, q] of [["yaw", "vy"], ["pitch", "vp"], ["roll", "vr"]]) {
      [j[p], j[q]] = springStep(j[p], j[q], 0, 11.5, .52, dt);
      [b[p], b[q]] = springStep(b[p], b[q], j[p], 9, .6, dt);
    }
    [j.x, j.vx] = springStep(j.x, j.vx, 0, 5.5, .9, dt);
    [j.z, j.vz] = springStep(j.z, j.vz, 0, 5.5, .9, dt);
    this.walk(dt);
    this.pose();
  }

  // Feet stay planted until the body has moved off them, then step one at a time.
  walk(dt) {
    this.feet.forEach((foot, i) => {
      const home = this.footHome(i ? -1 : 1, i), other = this.feet[1 - i];
      if (this.fall > .02) { foot.at.lerp(home, 1 - Math.exp(-dt * 9)); foot.t = 1; return; }
      if (foot.t < 1) {
        foot.t = Math.min(1, foot.t + dt / .17);
        foot.to.lerp(home, .3);
        foot.at.lerpVectors(foot.from, foot.to, smooth(0, 1, foot.t));
        foot.at.y = .1 + Math.sin(foot.t * Math.PI) * .035;
      } else {
        const off = foot.at.distanceTo(home), rest = other.t >= 1 ? other.at.distanceTo(this.footHome(i ? 1 : -1, 1 - i)) : 0;
        if (other.t >= 1 && off > .055 && off >= rest) { foot.from.copy(foot.at); foot.to.copy(home); foot.t = 0; }
        // Never let a leg be pulled out of its socket.
        else if (off > .24) foot.at.lerp(home, 1 - .24 / off);
      }
    });
  }

  pose() {
    const n = this.now, j = this.jolt, b = this.sway, bones = this.bones, q = new THREE.Quaternion();
    const hips = V(n.x + j.x, HIPS.y - n.crouch - Math.abs(b.roll) * .05, n.z + j.z);
    bones[B.hips].position.copy(hips);
    bones[B.hips].quaternion.setFromEuler(new THREE.Euler(n.pitch * .3 + b.pitch * .1, n.yaw * .8 + b.yaw * .15, n.roll * .3, "YXZ"));
    const chestQ = new THREE.Quaternion().setFromEuler(new THREE.Euler(n.pitch + b.pitch * .42, n.yaw + b.yaw * .5, n.roll + b.roll * .55, "YXZ"));
    const chest = CHEST.clone().sub(HIPS).applyQuaternion(bones[B.hips].quaternion).add(hips);
    bones[B.chest].position.copy(chest);
    bones[B.chest].quaternion.copy(chestQ);
    const onChest = p => p.clone().sub(CHEST).applyQuaternion(chestQ).add(chest);

    const neck = onChest(V(NECK.x, NECK.y - .028, NECK.z));
    bones[B.head].position.copy(neck);
    // The head keeps looking at you while the body turns.
    bones[B.head].quaternion.setFromEuler(new THREE.Euler(n.headPitch + j.pitch, n.headYaw + j.yaw, n.headRoll + n.roll * .4 + j.roll, "YXZ"));
    this.headAt.set(0, 1.71, .05).sub(NECK).applyQuaternion(bones[B.head].quaternion).add(neck);

    [1, -1].forEach((s, i) => {
      const reach = i ? n.reachR : n.reachL;
      // The shoulder rolls up and forward to cover the chin behind a punch.
      const shoulder = onChest(V(SHOULDER.x * s * (1 - reach * .1), SHOULDER.y + reach * .03, SHOULDER.z + reach * .06)), wrist = this.hands[i].clone(), elbow = V();
      const pole = V(s * this.elbowNow[i], -1, -.25);
      bend(shoulder, wrist, UPPER, FORE, pole, elbow);
      const rest = [V(...side(SHOULDER, s)), V(...side(ELBOW, s)), V(...side(WRIST, s))];
      const up = bones[i ? B.upperR : B.upperL], fore = bones[i ? B.foreR : B.foreL];
      // The point of the elbow faces away from the bend.
      up.position.copy(shoulder);
      turn(up.quaternion, rest[1].clone().sub(rest[0]), BACK, elbow.clone().sub(shoulder), pole);
      fore.position.copy(elbow);
      const along = wrist.clone().sub(elbow);
      turn(fore.quaternion, rest[2].clone().sub(rest[1]), BACK, along, pole);
      const glove = this.gloves[i];
      glove.position.copy(wrist).addScaledVector(along.normalize(), .035);
      // Thumbs point back at the chin in the guard. A punch turns the fist over.
      const twist = i ? n.turnR : n.turnL;
      basis(m1, along, V(-s * mix(.5, 1, twist), mix(.25, -.35, twist), mix(-.4, 0, twist)));
      glove.quaternion.setFromRotationMatrix(m1);
    });

    [1, -1].forEach((s, i) => {
      const heel = Math.max(0, i ? n.heelR : n.heelL) + Math.sin(this.feet[i].t * Math.PI) * .25, face = (i ? -.65 : -.1) + (i ? n.yaw + .35 : 0) * .55;
      // Rising onto the ball of the foot lifts and carries the ankle forward.
      const foot = this.feet[i].at.clone().add(V(Math.sin(face), 0, Math.cos(face)).multiplyScalar(heel * .05)), hip = V(...side(HIP, s)).sub(HIPS).applyQuaternion(bones[B.hips].quaternion).add(hips), knee = V();
      foot.y += Math.sin(heel) * .15;
      const pole = V(s * .3, 0, 1);
      bend(hip, foot, THIGH, SHIN, pole, knee);
      const thigh = bones[i ? B.thighR : B.thighL], shin = bones[i ? B.shinR : B.shinL], ankle = bones[i ? B.footR : B.footL];
      thigh.position.copy(hip);
      turn(thigh.quaternion, V(...side(KNEE, s)).sub(V(...side(HIP, s))), FRONT, knee.clone().sub(hip), pole);
      shin.position.copy(knee);
      turn(shin.quaternion, V(...side(ANKLE, s)).sub(V(...side(KNEE, s))), FRONT, foot.clone().sub(knee), pole);
      ankle.position.copy(foot);
      ankle.quaternion.setFromEuler(new THREE.Euler(heel, face, 0, "YXZ"));
    });

    // Knockdown: tip back off the heels onto the canvas.
    const f = this.fall;
    this.group.rotation.set(-f * 1.5, 0, this.tilt * Math.sin(f * Math.PI) * .5);
    this.group.position.y = f * .13;
    this.group.updateMatrixWorld(true);
  }

  worldHead(out = V()) { return this.group.localToWorld(out.copy(this.headAt)); }
}
