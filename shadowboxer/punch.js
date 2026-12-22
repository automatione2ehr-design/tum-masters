// Turns body landmarks into boxing moves. No DOM or rendering in here.
// Distances are in shoulder widths, so players of any size or distance match.
// Everything is read from the flat image. The model's depth is too unsteady to
// see a fist coming at the lens, but the elbow always lifts out of the guard.
const NOSE = 0, SHOULDER = [11, 12], ELBOW = [13, 14], WRIST = [15, 16];
const clamp = (v, a, b) => Math.min(b, Math.max(a, v));

const WINDOW = 320;      // a punch must develop within this many ms
const GLITCH = 300;      // ride out tracking slips shorter than this
const NEED = { straight: .24, hook: .75, uppercut: .7 };

export class Boxer {
  constructor() {
    this.sensitivity = 1;
    this.reset();
  }

  reset() {
    this.hands = [0, 1].map(() => ({
      trail: [], armed: true, firedAt: 0, highAt: -1e9, looseAt: -1e9, since: -1e9, seen: false,
      x: 0, y: -.4, inward: 0, up: -.4, flare: 0
    }));
    this.base = null;
    this.width = 0;
    this.path = [];
    this.guard = false;
    this.lean = 0;
    this.duck = 0;
    this.visible = false;
    this.problem = "Step into view";
    this.seenAt = -1e9;
  }

  // Returns the punches that landed on this frame.
  update(image, time, aspect) {
    if (!image) return this.lose("Step into view", time);
    const [l, r] = SHOULDER;
    if (image[l][3] < .5 || image[r][3] < .5) return this.lose("Show both shoulders", time);
    // Your left shoulder is on the image's right. Swapped means a misread frame.
    const facing = (image[l][0] - image[r][0]) * aspect;
    const flat = Math.hypot(facing, image[l][1] - image[r][1]);
    if (facing < .07) return this.lose(flat < .09 ? "Come closer and face the camera" : "Face the camera", time);
    if (flat > .62) return this.lose("Step back a little", time);
    // The first moments after you appear are too shaky to score.
    if (!this.visible) for (const hand of this.hands) hand.since = time + 350;
    this.visible = true;
    this.problem = "";
    this.seenAt = time;

    // Turning into a punch narrows the shoulders, so let the width shrink slowly.
    this.width = this.width ? Math.max(flat, this.width + (flat - this.width) * .02) : flat;
    const mid = [(image[l][0] + image[r][0]) / 2, (image[l][1] + image[r][1]) / 2];
    this.body(image, mid, aspect);
    // Slips and ducks shake the arms, so nothing counts until the body settles.
    this.path.push([time, mid[0] * aspect / this.width, mid[1] / this.width]);
    while (time - this.path[0][0] > 260) this.path.shift();
    const moving = this.path.some(p => Math.hypot(p[1] - this.path.at(-1)[1], p[2] - this.path.at(-1)[2]) > .32);
    if (moving) for (const hand of this.hands) hand.since = time;

    for (let side = 0; side < 2; side++) this.read(side, image, time, aspect, mid);
    let best = null;
    for (let side = 0; side < 2; side++) {
      const found = this.detect(side, time);
      if (found && (!best || found.score > best.score)) best = found;
    }
    // Turning the body drags the other arm along. One punch at a time.
    const busy = best && this.hands[1 - best.side], age = best && time - busy.firedAt;
    const punches = best && age > 110 && (busy.armed || age > 380) ? [this.fire(best, time)] : [];
    this.guard = this.hands.every(h => h.seen && h.armed && h.up > -.08 && h.inward > -.3 && h.inward < 1);
    if (!this.hands.some(h => h.seen)) this.problem = "Show both fists";
    return punches;
  }

  lose(problem, time) {
    if (time - this.seenAt < GLITCH) return [];
    this.visible = this.guard = false;
    this.problem = problem;
    for (const hand of this.hands) { hand.trail.length = 0; hand.seen = false; }
    return [];
  }

  body(image, mid, aspect) {
    const x = (image[NOSE][0] * .5 + mid[0] * .5) * aspect, y = image[NOSE][1] * .5 + mid[1] * .5;
    this.at = { x, y, width: this.width };
    if (!this.base) return;
    const width = this.base.width;
    // The mirror view flips x: leaning to your left reads as negative.
    this.lean = clamp(-(x - this.base.x) / width, -1.5, 1.5);
    this.duck = clamp((y - this.base.y) / width, -1, 1.5);
    // Follow slow drift without cancelling a slip or a duck.
    if (Math.abs(this.lean) < .4 && Math.abs(this.duck) < .3) {
      this.base.x += (x - this.base.x) * .006;
      this.base.y += (y - this.base.y) * .006;
      this.base.width += (this.width - width) * .006;
    }
  }

  centre() {
    if (this.at) this.base = { ...this.at };
    this.lean = this.duck = 0;
  }

  read(side, image, time, aspect, mid) {
    const hand = this.hands[side], shoulder = image[SHOULDER[side]], elbow = image[ELBOW[side]], wrist = image[WRIST[side]];
    hand.seen = wrist[3] > .35 && wrist[0] > -.05 && wrist[0] < 1.05 && wrist[1] < 1.05;
    if (!hand.seen) { hand.trail.length = 0; return; }
    const across = side ? -1 : 1;
    const inward = p => -across * (p[0] - shoulder[0]) * aspect / this.width;
    const up = p => -(p[1] - shoulder[1]) / this.width;
    // flare: how far the elbow has swung up and out from the ribs.
    const sample = { time, inward: inward(wrist), up: up(wrist), flare: up(elbow) - inward(elbow) };
    hand.trail.push(sample);
    while (time - hand.trail[0].time > WINDOW) hand.trail.shift();
    Object.assign(hand, sample);
    hand.x = -(wrist[0] - mid[0]) * aspect / this.width;
    hand.y = -(wrist[1] - mid[1]) / this.width;
    if (sample.up > -.2) hand.highAt = time;
    // Wide or low fists are winding up a hook or an uppercut, not a straight.
    if (sample.up < -.3 || sample.inward < -.12) hand.looseAt = time;
  }

  detect(side, time) {
    const hand = this.hands[side], now = hand.trail.at(-1);
    if (!now || now.time !== time) return null;

    if (!hand.armed) {
      // Pull the fist back before the same hand can score again.
      const { key, back } = hand.fired, age = time - hand.firedAt;
      hand.fired.peak = Math.max(hand.fired.peak, now[key]);
      if ((age > 120 && hand.fired.peak - now[key] > back) || age > 800) {
        hand.armed = true;
        hand.since = time;
      }
      return null;
    }

    const other = this.hands[1 - side].trail;
    // A sweeping hook or uppercut from one arm jolts the other elbow.
    const swept = other.some(s => Math.hypot(s.inward - other.at(-1).inward, s.up - other.at(-1).up) > .42);
    let best = null;
    for (const then of hand.trail) {
      const took = time - then.time;
      if (took < 25 || then.time < hand.since) continue;
      const inward = now.inward - then.inward, up = now.up - then.up, flare = now.flare - then.flare;
      const start = other.find(s => s.time >= then.time), end = other.at(-1);
      const lifting = start && end ? end.up - start.up : 0;
      const gains = {
        // The fist stays by the chin line on screen while the elbow swings up.
        straight: !swept && time - hand.looseAt > 330 && Math.abs(up) < .35 && Math.abs(inward) < .4 && inward > -.12 && now.inward > -.15 ? flare : 0,
        // The fist sweeps across the body at shoulder height.
        hook: now.up > -.5 && now.inward > .25 && inward > Math.abs(up) * 1.3 ? inward : 0,
        // The fist drops, then drives up. Lifting both hands is only a guard.
        uppercut: then.up < -.2 && now.up > .05 && up > inward && time - hand.highAt < 900 && lifting < .45 ? up : 0
      };
      for (const type in gains) {
        const score = gains[type] / NEED[type] * this.sensitivity;
        if (score > 1 && (!best || score > best.score)) best = { side, type, score, took };
      }
    }
    return best;
  }

  fire({ side, type, score, took }, time) {
    const hand = this.hands[side];
    const [key, back] = { straight: ["flare", .14], hook: ["inward", .24], uppercut: ["up", .16] }[type];
    hand.armed = false;
    hand.firedAt = time;
    hand.fired = { key, back, peak: hand[key] };
    return { side, type, power: clamp(.65 + score * 45 / took, .75, 1.4) };
  }
}
