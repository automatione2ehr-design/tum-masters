import * as THREE from "./vendor/three.js";
import { Fighter, makeGlove, bend } from "./fighter.js";
import { makeRing } from "./ring.js";
import { Boxer } from "./punch.js";
import { Camera } from "./camera.js";
import { Sound } from "./audio.js";

const $ = id => document.getElementById(id);
const V = (x = 0, y = 0, z = 0) => new THREE.Vector3(x, y, z);
const clamp = (v, a, b) => Math.min(b, Math.max(a, v));
const pickOne = list => list[Math.random() * list.length | 0];
const calm = matchMedia("(prefers-reduced-motion: reduce)").matches;

const SLIP = .3, DUCK = .35; // in shoulder widths
const ROUNDS = 3, ROUND_TIME = 60, EYE = V(0, 1.6, 1.04);
const DAMAGE = { straight: 5, hook: 7, uppercut: 8.5 };
const NAMES = { straight: ["Jab", "Cross"], hook: ["Left hook", "Right hook"], uppercut: ["Left uppercut", "Right uppercut"] };
// What each guard stops, and where its gloves go (fighter's left, then right).
const GUARDS = {
  tight: { stops: "straight", tip: "Go around: hook or uppercut", hands: [V(.056, 1.53, .3), V(-.056, 1.51, .29)], out: .12 },
  wide: { stops: "hook", tip: "Open middle: straight or uppercut", hands: [V(.15, 1.53, .24), V(-.15, 1.52, .23)], out: .3 },
  low: { stops: "uppercut", tip: "Head open: straight or hook", hands: [V(.09, 1.34, .33), V(-.09, 1.32, .31)], out: .2 }
};
const ATTACKS = {
  jab: { hand: 0, hurt: 6, cue: "Slip or block" },
  cross: { hand: 1, hurt: 9, cue: "Slip or block" },
  hookL: { hand: 0, hurt: 11, cue: "Duck or block", hook: true },
  hookR: { hand: 1, hurt: 11, cue: "Duck or block", hook: true }
};
const FOES = [
  { name: "Benny Walsh", hp: 95, power: .75, tell: .78, wait: [1.9, 3.1], rises: 0, combos: [["jab"], ["jab"], ["cross"], ["hookL"]],
    look: { skin: 0xc98f70, hair: 0x4a2a17, beard: 0, main: 0x1f55b8, trim: 0xf2f2f2, gloves: 0x2463cf, size: .98 } },
  { name: "Rico Vance", hp: 125, power: 1, tell: .62, wait: [1.4, 2.5], rises: 1, combos: [["jab"], ["jab", "cross"], ["hookR"], ["jab", "hookR"]],
    look: { skin: 0x9a5f40, hair: 0x120c0a, beard: .6, main: 0x15171d, trim: 0xe9b92e, gloves: 0xc4201d, size: 1.01 } },
  { name: "The Anvil", hp: 160, power: 1.25, tell: .5, wait: [.95, 1.9], rises: 1, combos: [["jab", "cross"], ["jab", "jab", "cross"], ["hookL", "hookR"], ["jab", "cross", "hookL"], ["cross"]],
    look: { skin: 0x6b4029, hair: 0x0b0807, beard: .9, main: 0x8d1414, trim: 0x101114, gloves: 0x17181c, size: 1.05 } }
];

// Storage can be unavailable in private windows. The game still works.
const saved = {
  get(key, fallback) { try { return JSON.parse(localStorage.getItem("shadowboxer." + key)) ?? fallback; } catch { return fallback; } },
  set(key, value) { try { localStorage.setItem("shadowboxer." + key, JSON.stringify(value)); } catch { /* not saved */ } }
};

// ---------- Scene
const renderer = new THREE.WebGLRenderer({ canvas: $("world"), antialias: true, powerPreference: "high-performance" });
renderer.toneMapping = THREE.ACESFilmicToneMapping;
renderer.toneMappingExposure = 1.02;
renderer.shadowMap.enabled = true;
await document.fonts.load("italic 900 20px Display").catch(() => {});
const ring = makeRing(renderer), { scene } = ring;
const eye = new THREE.PerspectiveCamera(60, 1, .04, 60);
scene.add(eye);
let pixels = Math.min(devicePixelRatio, 1.75);
function resize() {
  renderer.setPixelRatio(pixels);
  renderer.setSize(innerWidth, innerHeight, false);
  eye.aspect = innerWidth / innerHeight;
  eye.fov = eye.aspect < 1.2 ? 74 : 60;
  eye.updateProjectionMatrix();
}
addEventListener("resize", resize);
resize();

const fighter = new Fighter();
scene.add(fighter.group);

// Your arms, in camera space.
const elbowBall = new THREE.SphereGeometry(.0505, 20, 14), upperArm = new THREE.CylinderGeometry(.062, .05, 1, 20).translate(0, .5, 0);
const sleeve = new THREE.MeshPhysicalMaterial({ color: 0xb98262, roughness: .5, clearcoat: .15 });
const forearm = new THREE.CylinderGeometry(.034, .05, 1, 20).translate(0, .5, 0);
const arms = [0, 1].map(side => {
  const s = side ? 1 : -1, glove = makeGlove(0xd8281f, !side), arm = new THREE.Mesh(forearm, sleeve);
  const upper = new THREE.Mesh(upperArm, sleeve), joint = new THREE.Mesh(elbowBall, sleeve);
  eye.add(glove, arm, upper, joint);
  return { s, glove, arm, upper, joint, at: V(s * .2, -.24, -.42), rest: V(s * .2, -.24, -.42), strike: null };
});

const sweat = { mesh: new THREE.InstancedMesh(new THREE.SphereGeometry(.006, 6, 5), new THREE.MeshBasicMaterial({ color: 0xcfe4ff }), 60), drops: [] };
sweat.mesh.frustumCulled = false;
sweat.mesh.count = 0;
scene.add(sweat.mesh);
function spray(at, dir, count) {
  for (let i = 0; i < count && sweat.drops.length < 60; i++)
    sweat.drops.push({ p: at.clone(), v: dir.clone().multiplyScalar(1 + Math.random() * 2.4).add(V(Math.random() - .5, Math.random() * 1.1, Math.random() - .5)), life: .7 });
}

// ---------- State
const sound = new Sound(), boxer = new Boxer();
boxer.sensitivity = clamp(Number(saved.get("sensitivity", 1)) || 1, .7, 1.5);
const keys = { on: false, guard: false, lean: 0, duck: 0 };
let level = clamp(saved.get("level", 0) | 0, 0, FOES.length - 1);
let screen = "menu", onGo = null, holdTime = 0, holding = false, missing = 0, clock = 0, slow = 0, shake = 0, cueTimer = 0;
let you, foe, bout;
const stance = { lean: 0, duck: 0, guard: false };

function newBout() {
  const spec = FOES[level];
  you = { hp: 100, late: 100, stamina: 100, knocked: 0 };
  foe = { spec, hp: spec.hp, state: "ready", t: 0, guard: "tight", guardT: 1.5, wait: 2, queue: [], attack: null, falls: 0, hurtT: 0 };
  bout = { round: 1, time: ROUND_TIME, dealt: 0, taken: 0, combo: 0, comboT: 0, thrown: 0, landed: 0, best: 0, phase: "off" };
  fighter.dress(spec.look);
  fighter.fall = 0;
  setCue("");
  $("foe-name").textContent = spec.name;
  drawBars();
}

// ---------- Interface
function show(name) {
  screen = name;
  document.body.dataset.screen = name;
  $("menu").hidden = name !== "menu";
  $("panel").hidden = name !== "panel";
}
function panel({ title, text = "", go, action, hold = false, steps = [], tune = false, big = false, quit = false }) {
  show("panel");
  $("title").textContent = title;
  $("text").textContent = text;
  $("go").textContent = go;
  $("steps").replaceChildren(...steps.map(step => Object.assign(document.createElement("li"), { textContent: step })));
  holding = hold && !keys.on;
  holdTime = -.7;
  $("hold").hidden = !holding;
  $("sense").hidden = !tune || keys.on;
  $("quit").hidden = !quit;
  $("mirror").classList.toggle("big", big);
  onGo = action;
  if (keys.on) $("go").focus();
}
function call(text, stay = false) {
  const el = $("call");
  el.textContent = text;
  el.className = "";
  void el.offsetWidth;
  el.className = stay ? "stay" : "pop";
}
function setCue(text, hold = 0) {
  $("cue").textContent = text;
  $("cue").className = text ? "stay" : "";
  cueTimer = hold;
}
function drawBars() {
  const scale = (id, v) => { $(id).style.transform = `scaleX(${clamp(v, 0, 1)})`; };
  scale("you-hp", you.hp / 100); scale("you-late", you.hp / 100);
  scale("foe-hp", foe.hp / foe.spec.hp); scale("foe-late", foe.hp / foe.spec.hp);
  scale("stamina", you.stamina / 100);
  const left = Math.ceil(Math.max(0, bout.time));
  $("time").textContent = `${left / 60 | 0}:${String(left % 60).padStart(2, "0")}`;
  $("guard").classList.toggle("on", stance.guard);
  $("round").textContent = `Round ${bout.round}`;
  $("opening").textContent = bout.phase !== "fight" ? "" : foe.state === "ready" ? GUARDS[foe.guard].tip
    : foe.state === "recover" || foe.state === "hurt" ? "Wide open" : "";
}

// ---------- Flow
const camera = new Camera((image, time, aspect) => {
  const punches = boxer.update(image, time, aspect);
  drawMirror(boxer.points);
  for (const punch of punches) throwPunch(punch);
});
camera.onLost = () => { newBout(); goMenu("The camera stopped. Turn it on again to keep playing."); };

function goMenu(message = "") {
  bout.phase = "off";
  keys.on = false;
  $("mirror").hidden = true;
  $("status").textContent = message;
  $("camera").disabled = $("keys").disabled = false;
  show("menu");
}

$("camera").onclick = async () => {
  sound.wake();
  $("camera").disabled = $("keys").disabled = true;
  try {
    await camera.start(text => { $("status").textContent = text; });
    boxer.reset();
    $("mirror").hidden = false;
    setup();
  } catch (error) {
    goMenu(error.message);
  }
};
$("keys").onclick = () => {
  sound.wake();
  keys.on = true;
  panel({
    title: "Controls", go: "Enter the ring", action: intro,
    steps: ["F and J: left and right straight", "D and K: left and right hook", "R and U: left and right uppercut", "Arrow keys: slip left, slip right, duck", "Space: hold your guard"]
  });
};

function setup() {
  panel({ title: "Get in frame", text: "Stand about 1.5 metres (5 feet) from the camera so your head, shoulders and elbows fit. Then raise both fists to your chin.", go: "Continue", hold: true, big: true, action: warmup });
}
let guardHeld = 0;
const drill = { on: false, done: [] };
function warmup() {
  boxer.centre();
  drill.on = true;
  drill.done = [false, false, false, false];
  panel({
    title: "Warm up", text: "Punch at the camera, then bring your fist back to your chin.", go: "Skip warm-up", big: true, tune: true, hold: true,
    steps: ["Punch with your left", "Punch with your right", "Move your head sideways, or duck", "Hold both fists at your chin to block"], action: () => { drill.on = false; intro(); }
  });
}
function drillStep(i) {
  if (!drill.on || drill.done[i]) return;
  drill.done[i] = true;
  sound.tick();
  $("steps").children[i].classList.add("done");
  if (drill.done.every(Boolean)) { $("go").textContent = "Enter the ring"; $("text").textContent = "You’re ready."; holdTime = -.5; }
}
function intro() {
  newBout();
  const { spec } = foe;
  panel({ title: spec.name, text: `Fight ${level + 1} of ${FOES.length}. ${ROUNDS} one-minute rounds. Slip a punch, then hit back for extra damage.`, go: "Fight", hold: true, action: startRound });
}
function startRound() {
  boxer.centre();
  $("mirror").classList.remove("big");
  show("fight");
  document.activeElement?.blur();
  bout.phase = "fight";
  bout.time = ROUND_TIME;
  you.stamina = 100;
  Object.assign(foe, { state: "ready", t: 0, wait: 2.2, queue: [], attack: null });
  missing = 0;
  call(`Round ${bout.round}`);
  sound.bell(1); sound.cheer(.7); ring.cheer(.6);
}
function endRound() {
  bout.phase = "off";
  setCue("");
  sound.bell(3);
  if (bout.round >= ROUNDS) {
    const won = bout.dealt / foe.spec.hp >= bout.taken / 100;
    return finish(won, "Decision");
  }
  bout.round++;
  you.hp = Math.min(100, you.hp + 22);
  foe.hp = Math.min(foe.spec.hp, foe.hp + foe.spec.hp * .08);
  panel({ title: "Breathe", text: `Shake out your arms. Round ${bout.round} is next.`, steps: [], go: `Start round ${bout.round}`, hold: true, action: startRound });
}
function finish(won, how) {
  bout.phase = "over";
  setCue("");
  if (won) { sound.cheer(1.4); ring.cheer(1.5); }
  const accuracy = bout.thrown ? Math.round(bout.landed / bout.thrown * 100) : 0;
  const stats = [`${bout.landed} of ${bout.thrown} punches landed (${accuracy}%)`, `Best combo: ${bout.best}`];
  const champion = won && level === FOES.length - 1;
  if (won) level = champion ? 0 : level + 1;
  saved.set("level", level);
  panel({
    title: champion ? "Champion" : won ? "You win" : "You lose",
    text: `${how === "Decision" ? "By decision" : "By " + how.toLowerCase()} in round ${bout.round}. ${stats.join(". ")}.`,
    go: champion ? "Fight again" : won ? "Next opponent" : "Rematch", hold: true, action: intro, quit: true
  });
}
function pause(reason) {
  if (bout.phase === "off" || bout.phase === "over" || bout.paused) return;
  bout.paused = true;
  panel({ title: "Paused", text: reason, go: "Resume", hold: true, tune: true, quit: true, action: () => { bout.paused = false; missing = 0; boxer.centre(); $("mirror").classList.remove("big"); show("fight"); document.activeElement?.blur(); } });
}
$("go").onclick = () => { sound.wake(); const next = onGo; onGo = null; next?.(); };
$("quit").onclick = () => { drill.on = false; camera.stop(); newBout(); goMenu(); };
$("sensitivity").value = boxer.sensitivity;
$("sensitivity").oninput = event => { boxer.sensitivity = +event.target.value; saved.set("sensitivity", boxer.sensitivity); };
$("mute").onclick = () => {
  sound.mute(!sound.muted);
  $("mute").setAttribute("aria-pressed", sound.muted);
  $("mute").textContent = sound.muted ? "Unmute" : "Mute";
  $("mute").blur();
};
$("full").onclick = () => { document.fullscreenElement ? document.exitFullscreen() : document.documentElement.requestFullscreen?.().catch(() => {}); $("full").blur(); };
document.addEventListener("visibilitychange", () => { if (document.hidden) pause("You left the tab."); });

const KEYMAP = { KeyF: [0, "straight"], KeyJ: [1, "straight"], KeyD: [0, "hook"], KeyK: [1, "hook"], KeyR: [0, "uppercut"], KeyU: [1, "uppercut"] };
const steer = (code, down) => {
  if (code === "ArrowLeft") keys.lean = down ? -1 : Math.max(0, keys.lean);
  else if (code === "ArrowRight") keys.lean = down ? 1 : Math.min(0, keys.lean);
  else if (code === "ArrowDown") keys.duck = down ? 1 : 0;
  else if (code === "Space") keys.guard = down;
  else return false;
  return true;
};
addEventListener("keydown", event => {
  if (event.ctrlKey || event.metaKey || event.altKey) return;
  if (event.code === "Escape" && screen === "fight") return pause("Take a breath.");
  if (screen !== "fight" || !keys.on) return;
  if (steer(event.code, true)) event.preventDefault();
  const punch = KEYMAP[event.code];
  if (punch && !event.repeat) throwPunch({ side: punch[0], type: punch[1], power: 1 });
});
addEventListener("keyup", event => steer(event.code, false));
addEventListener("blur", () => { keys.guard = false; keys.lean = keys.duck = 0; });

// ---------- Mirror view
const glass = $("mirror").firstElementChild, ink = glass.getContext("2d");
const LINKS = [[11, 12], [11, 13], [13, 15], [12, 14], [14, 16], [11, 23], [12, 24], [23, 24]];
function drawMirror(points) {
  const { video } = camera, w = glass.width, h = Math.round(w * video.videoHeight / video.videoWidth) || 360;
  if (glass.height !== h) glass.height = h;
  ink.save();
  ink.translate(w, 0); ink.scale(-1, 1);
  ink.drawImage(video, 0, 0, w, h);
  if (points && boxer.head) {
    ink.lineWidth = 5; ink.lineCap = "round"; ink.strokeStyle = "#ffffffb0";
    for (const [a, b] of LINKS) {
      if (points[a][3] < .4 || points[b][3] < .4) continue;
      ink.beginPath(); ink.moveTo(points[a][0] * w, points[a][1] * h); ink.lineTo(points[b][0] * w, points[b][1] * h); ink.stroke();
    }
    // Your head, so you can see what slips and ducks are read from.
    const { at, size } = boxer.head;
    ink.lineWidth = 5; ink.strokeStyle = boxer.guard ? "#58c481" : "#ffd289";
    ink.beginPath(); ink.arc(at[0] * w, at[1] * h, Math.max(14, size * h), 0, 7); ink.stroke();
    [15, 16].forEach((i, side) => {
      if (points[i][3] < .35) return;
      ink.fillStyle = boxer.hands[side].armed ? "#e8412f" : "#ffd94d";
      ink.beginPath(); ink.arc(points[i][0] * w, points[i][1] * h, boxer.hands[side].armed ? 14 : 22, 0, 7); ink.fill();
    });
  }
  ink.restore();
  $("mirror").classList.toggle("ok", boxer.visible && !boxer.problem);
  $("mirror").lastElementChild.textContent = boxer.problem || (boxer.guard ? "Guard up" : boxer.tip);
}

// ---------- Fighting
function throwPunch({ side, type, power }) {
  const arm = arms[side];
  if (drill.on) drillStep(side);
  if (screen === "panel" && !drill.on) return;
  if (arm.strike && arm.strike.t < .2) return;
  arm.strike = { type, power, t: 0, from: arm.at.clone(), done: false };
  sound.swing();
  if (bout?.phase === "fight") {
    bout.thrown++;
    arm.strike.power *= .55 + .45 * you.stamina / 100;
    you.stamina = Math.max(0, you.stamina - (type === "straight" ? 7 : 10));
  } else if (bout?.phase === "floored") {
    bout.effort++;
    sound.tick();
  }
}

function connect(arm, side) {
  const { type, power } = arm.strike;
  if (bout.phase !== "fight" || foe.state === "down") return;
  const point = fighter.worldHead(), s = arm.s;
  if (foe.state === "ready" && GUARDS[foe.guard].stops === type) {
    sound.block();
    fighter.hit(0, -.6, 0, .5);
    foe.guardT = Math.min(foe.guardT, .45);
    bout.combo = 0;
    return;
  }
  const open = foe.state !== "ready";
  const counter = foe.state === "recover" && foe.slipped ? 1.9 : open ? 1.35 : 1;
  const damage = DAMAGE[type] * power * counter;
  foe.hp -= damage;
  bout.dealt += damage;
  bout.landed++;
  bout.combo++; bout.comboT = 1.4;
  bout.best = Math.max(bout.best, bout.combo);
  const force = power * Math.min(1.5, counter);
  if (type === "straight") fighter.hit(-s * 2.5 * force, -7.5 * force, 0, 2.2 * force);
  else if (type === "hook") fighter.hit(-s * 13 * force, -1, s * 5 * force, .8);
  else fighter.hit(-s * 2, -12 * force, 0, 1.4 * force);
  spray(point, V(type === "hook" ? -s * 1.2 : 0, type === "uppercut" ? 1.4 : .3, -.7), 5 + force * 7 | 0);
  sound.land(clamp(force * .75, .5, 1.2));
  sound.cheer(clamp(force * .35, 0, .8)); ring.cheer(force * .14);
  shake = Math.max(shake, .25 * force);
  const label = counter > 1.5 ? "Counter!" : bout.combo > 2 ? `${bout.combo} hits` : NAMES[type][side];
  $("combo").textContent = label;
  $("combo").className = ""; void $("combo").offsetWidth; $("combo").className = "pop";
  if (foe.hp <= 0) return dropFoe();
  if (open || force > 1.05) {
    // Heavy or well-timed punches stop an attack before it starts.
    if (foe.state === "strike") return;
    foe.state = "hurt"; foe.t = .32; foe.queue = []; foe.attack = null; foe.slipped = false;
    setCue("");
  } else if (Math.random() < .3) foe.guardT = 0;
}

function dropFoe() {
  foe.hp = 0;
  foe.falls++;
  foe.state = "down"; foe.t = 0; foe.count = 0; foe.queue = []; foe.attack = null;
  slow = .9;
  setCue("");
  sound.thud(); sound.cheer(1.3); ring.cheer(1.4);
  call("Down!");
}

function takeHit(attack) {
  const move = ATTACKS[attack];
  const dodged = stance.duck > DUCK || (!move.hook && Math.abs(stance.lean) > SLIP);
  if (dodged) {
    foe.slipped = true;
    you.stamina = Math.min(100, you.stamina + 14);
    setCue("Hit back!", .8);
    sound.swing();
    return false;
  }
  const s = move.hand ? -1 : 1; // the fighter's left hand comes from your right
  if (stance.guard) {
    // A clean block costs stamina, never health.
    you.stamina = Math.max(0, you.stamina - 9);
    sound.block();
    shake = Math.max(shake, .12);
    setCue("Blocked", .6);
  } else {
    const damage = move.hurt * foe.spec.power;
    you.hp -= damage;
    bout.taken += damage;
    bout.combo = 0;
    sound.hurt(.8); sound.cheer(.4);
    shake = 1;
    view.kick += s * (move.hook ? .2 : .07);
    $("pain").style.opacity = .85;
    setCue("Ouch", .45);
  }
  if (you.hp <= 0) floored();
  return true;
}

function floored() {
  you.hp = 0;
  you.knocked++;
  foe.state = "ready"; foe.queue = []; foe.attack = null; foe.wait = 2.5;
  sound.thud(); sound.cheer(1);
  bout.phase = "floored";
  bout.floorT = 0; bout.effort = 0;
  setCue("");
}

function updateFloored(dt) {
  bout.floorT += dt;
  const count = Math.floor(bout.floorT) + 1, out = you.knocked > 1;
  const need = 10;
  call(String(Math.min(count, 10)), true);
  if (!out) setCue(`Punch to get up: ${Math.min(bout.effort, need)} of ${need}`);
  if (!out && bout.effort >= need) {
    bout.phase = "fight";
    you.hp = 40; you.stamina = 70;
    call("Fight on"); setCue("");
    ring.cheer(1); sound.cheer(1);
  } else if (bout.floorT > (out ? 3 : 10)) {
    $("call").className = "";
    finish(false, "Knockout");
  }
}

function updateFoe(dt) {
  const { spec } = foe, w = fighter.want;
  foe.t += foe.state === "hurt" ? -dt : dt;
  const bob = Math.sin(clock * 3.1), step = Math.sin(clock * 1.35);
  Object.assign(w, { x: step * .07 + bob * .012, z: Math.sin(clock * .9) * .03, crouch: .075 + bob * .014, yaw: -.32, pitch: .12, roll: step * .05, headYaw: 0, headPitch: .06, headRoll: 0 });
  const guard = GUARDS[foe.guard];
  let hands = guard.hands.map(h => h.clone().add(V(w.x, bob * .012, 0))), out = guard.out, speed = 14, handSpeed = 15;
  fighter.gloves.forEach(g => g.material.emissive.setScalar(0));

  if (bout.phase === "fight" && foe.state !== "down") {
    if (foe.state === "ready") {
      foe.guardT -= dt; foe.wait -= dt;
      if (foe.guardT <= 0) {
        foe.guard = pickOne(Object.keys(GUARDS).filter(g => g !== foe.guard));
        foe.guardT = 1.5 + Math.random() * 1.6 - level * .25;
      }
      if (foe.wait <= 0) { foe.queue = [...pickOne(spec.combos)]; beginAttack(); }
    } else if (foe.state === "wind") {
      const move = ATTACKS[foe.attack], glow = foe.t / foe.wind;
      fighter.gloves[move.hand].material.emissive.setRGB(.9 * glow, .5 * glow, 0);
      if (foe.t >= foe.wind) { foe.state = "strike"; foe.t = 0; foe.met = false; }
    } else if (foe.state === "strike") {
      if (foe.t >= .12 && !foe.met) { foe.met = true; foe.clean = takeHit(foe.attack); }
      if (foe.t >= .2 && foe.state === "strike") {
        if (foe.queue.length && !foe.slipped) beginAttack(.72);
        else { foe.state = "recover"; foe.t = 0; foe.queue = []; }
      }
    } else if (foe.state === "recover") {
      if (foe.t > (foe.slipped ? .95 : .45)) rest();
    } else if (foe.state === "hurt" && foe.t <= 0) rest();
  }

  const move = ATTACKS[foe.attack];
  if (foe.state === "wind") {
    const s = move.hand ? -1 : 1;
    speed = 10; handSpeed = 11;
    w.yaw = move.hand ? -.6 : .25; w.crouch += .05; w.z -= .06;
    hands[move.hand] = move.hook ? V(s * .46, 1.45, .06) : V(s * .24, 1.42, .02);
    out = move.hook ? .9 : .4;
  } else if (foe.state === "strike") {
    const s = move.hand ? -1 : 1, t = clamp(foe.t / .12, 0, 1);
    speed = 24; handSpeed = 34;
    w.yaw = move.hand ? .55 : -.95; w.z = .14; w.pitch = .24;
    // Aim where you started the exchange, so a slip makes it miss.
    const target = fighter.group.worldToLocal(V(foe.aim, EYE.y - .06, EYE.z - .4));
    hands[move.hand] = move.hook ? target.clone().add(V(s * (.34 - t * .42), -.02, -.1)) : target;
    out = move.hook ? 2.2 : .5;
  } else if (foe.state === "recover") {
    w.z = .12; w.pitch = foe.slipped ? .3 : .2; w.crouch = .1;
    hands = [V(.2, 1.32, .3), V(-.2, 1.32, .28)];
  } else if (foe.state === "hurt") {
    w.z = -.1; w.pitch = -.02;
    hands = [V(.2, 1.42, .24), V(-.2, 1.4, .24)];
  } else if (foe.state === "down") {
    hands = [V(.42, 1.05, .08), V(-.42, 1.05, .08)];
    w.headPitch = -.2; w.crouch = .02; w.z = -.1; w.yaw = 0; w.pitch = 0;
    downTime(dt);
  }
  fighter.handWant[0].copy(hands[0]); fighter.handWant[1].copy(hands[1]);
  fighter.elbowOut[0] = fighter.elbowOut[1] = out;
  fighter.update(dt, speed, handSpeed);
}

function rest() {
  foe.state = "ready"; foe.t = 0; foe.attack = null; foe.slipped = false;
  foe.guardT = Math.max(foe.guardT, .7);
  const [a, b] = foe.spec.wait;
  foe.wait = a + Math.random() * (b - a);
}
function beginAttack(quick = 1) {
  foe.attack = foe.queue.shift();
  foe.state = "wind"; foe.t = 0; foe.slipped = false;
  foe.wind = foe.spec.tell * quick;
  foe.aim = 0;
  setCue(ATTACKS[foe.attack].cue);
  sound.warn();
}

function downTime(dt) {
  const last = foe.falls > foe.spec.rises, t = foe.t;
  if (bout.phase === "over") { fighter.fall = 1; return; }
  if (!last && t > 6.2) {
    fighter.fall = Math.max(0, fighter.fall - dt * 1.25);
    if (!fighter.fall) { foe.hp = foe.spec.hp * .42; rest(); foe.wait = 1.4; call("Fight on"); sound.cheer(.8); }
    return;
  }
  fighter.fall = Math.min(1, t / .75) ** 2;
  const count = Math.floor((t - 1.1) / (last ? .55 : .85)) + 1;
  if (count > foe.count && count <= 10) { foe.count = count; call(String(count), true); sound.tick(); }
  if (last && count > 10) { $("call").className = ""; sound.bell(3); finish(true, "Knockout"); }
}

// ---------- Your body
const view = { x: 0, y: 0, roll: 0, kick: 0, fall: 0, down: 0, z: 0, side: 0 };
const Y = V(0, 1, 0), m = new THREE.Matrix4(), ax = V(), az = V();
function updateYou(dt) {
  if (keys.on) {
    stance.lean = keys.lean; stance.duck = keys.duck;
    stance.guard = keys.guard && arms.every(a => !a.strike);
  } else {
    stance.lean = boxer.visible ? boxer.lean : 0; stance.duck = boxer.visible ? boxer.duck : 0;
    stance.guard = boxer.guard;
    guardHeld = drill.on && stance.guard ? guardHeld + dt : 0;
    if (guardHeld > .6) drillStep(3);
  }
  if (Math.abs(stance.lean) > SLIP || stance.duck > DUCK) drillStep(2);

  const ease = 1 - Math.exp(-dt * 16);
  view.x += (clamp(stance.lean, -1, 1) * .36 - view.x) * ease;
  view.y += (-clamp(stance.duck, -.2, 1) * .36 - view.y) * ease;
  view.kick *= Math.exp(-dt * 7);
  view.fall += ((bout?.phase === "floored" || (bout?.phase === "over" && you.hp <= 0) ? 1 : 0) - view.fall) * (1 - Math.exp(-dt * 5));
  shake *= Math.exp(-dt * 9);
  const jitter = calm ? 0 : shake * .022;
  const menu = screen !== "fight" && bout?.phase !== "over";
  const lunge = arms.some(a => a.strike && a.strike.t < .14) ? .06 : 0;
  view.z = view.z + ((menu ? .85 : 0) - lunge - view.z) * (1 - Math.exp(-dt * 9));
  view.side = view.side + ((menu ? -.62 : 0) - view.side) * (1 - Math.exp(-dt * 6));
  eye.position.set(EYE.x + view.x + view.side + (Math.random() - .5) * jitter, EYE.y + view.y - view.fall * 1.2 + (Math.random() - .5) * jitter + Math.sin(clock * 2.4) * .004, EYE.z + view.z + view.fall * .5);
  view.down += ((screen === "fight" && foe.state === "down" ? fighter.fall : 0) - view.down) * (1 - Math.exp(-dt * 4));
  eye.rotation.set(view.fall * .42 - view.y * .12 - view.down * .62, view.kick - (view.x) * -.28, -view.x * .22 + view.kick * .6 + view.fall * .35, "YXZ");
  eye.updateMatrixWorld(true);

  arms.forEach((arm, side) => {
    const { s, rest } = arm;
    if (keys.on || !boxer.visible) {
      if (keys.on && stance.guard) rest.set(s * .1, -.07, -.36);
      else rest.set(s * .2, -.23 + Math.sin(clock * 2.4 + side) * .006, -.44);
    } else {
      // Your real fist, scaled from shoulder widths to arm's reach.
      const hand = boxer.hands[side];
      if (hand.seen) rest.set(clamp(hand.x * .3, -.62, .62), clamp(-.27 + hand.y * .27, -.62, .16), -.4 - clamp(hand.flare + .45, 0, 1) * .22);
      else rest.set(s * .24, -.4, -.4);
      // A guard that counts should look like one.
      if (stance.guard) rest.lerp(V(s * .1, -.07, -.36), .75);
    }
    const strike = arm.strike;
    if (strike) {
      strike.t += dt;
      const { type, t } = strike, OUT = .085, HOLD = .05, IN = .2;
      const target = eye.worldToLocal(fighter.worldHead());
      const blocked = bout?.phase === "fight" && foe.state === "ready" && GUARDS[foe.guard].stops === type;
      if (type === "straight") target.add(V(s * .02, -.02, blocked ? .34 : .17));
      else if (type === "hook") target.add(V(s * (blocked ? .3 : .15), 0, .1));
      else target.add(V(s * .02, blocked ? -.3 : -.13, .14));
      if (t < OUT) {
        const k = t / OUT, e = 1 - (1 - k) ** 2;
        arm.at.lerpVectors(strike.from, target, e);
        if (type === "hook") arm.at.x += s * Math.sin(e * Math.PI) * .26;
        if (type === "uppercut") arm.at.y -= Math.sin(e * Math.PI) * .2;
      } else if (t < OUT + HOLD) {
        arm.at.copy(target);
        if (!strike.done) { strike.done = true; if (bout) connect(arm, side); }
      } else {
        arm.at.lerp(rest, 1 - Math.exp(-dt * 17));
        if (t > OUT + HOLD + IN) arm.strike = null;
      }
    } else arm.at.lerp(rest, 1 - Math.exp(-dt * 26));

    const shoulder = V(s * .21, -.36, .12), wrist = arm.at.clone(), gap = wrist.distanceTo(shoulder), stretch = Math.max(1, gap / .58);
    const hooking = strike?.type === "hook" && strike.t < .2;
    const elbow = bend(shoulder, wrist, .3 * stretch, .29 * stretch, V(s * (hooking ? 1.4 : .45), hooking ? -.1 : -1, .1), V());
    const along = wrist.clone().sub(elbow), length = along.length();
    along.normalize();
    az.set(s * -.5, .25, .4); az.addScaledVector(along, -az.dot(along)).normalize();
    ax.crossVectors(along, az);
    arm.glove.position.copy(wrist);
    arm.glove.quaternion.setFromRotationMatrix(m.makeBasis(ax, along, az));
    arm.arm.position.copy(elbow);
    arm.arm.scale.set(1, length * .92, 1);
    arm.arm.quaternion.setFromUnitVectors(Y, along);
    const back = shoulder.sub(elbow), rear = back.length();
    arm.upper.position.copy(elbow);
    arm.upper.scale.set(1, rear, 1);
    arm.upper.quaternion.setFromUnitVectors(Y, back.divideScalar(rear));
    arm.joint.position.copy(elbow);
    arm.glove.visible = arm.arm.visible = arm.upper.visible = arm.joint.visible = screen === "fight" || drill.on;
  });
}

function updateSweat(dt) {
  sweat.drops = sweat.drops.filter(d => (d.life -= dt) > 0 && d.p.y > 0);
  sweat.drops.forEach((d, i) => {
    d.v.y -= 6 * dt; d.p.addScaledVector(d.v, dt);
    sweat.mesh.setMatrixAt(i, m.makeTranslation(d.p.x, d.p.y, d.p.z));
  });
  sweat.mesh.count = sweat.drops.length;
  sweat.mesh.instanceMatrix.needsUpdate = true;
}

// ---------- Loop
function tick(real) {
  let dt = real;
  if (slow > 0) { slow -= real; dt *= .35; }
  const fighting = screen === "fight";
  if (!keys.on && camera.live && performance.now() - boxer.seenAt > 1500) {
    missing += real;
    if (fighting && missing > .3) { pause("I can’t see you. Step back into view and hold your guard."); $("mirror").classList.add("big"); }
  } else missing = 0;

  if (holding && screen === "panel") {
    const ready = !drill.on || drill.done.every(Boolean);
    $("hold").hidden = !ready;
    holdTime = ready && boxer.guard ? holdTime + real : Math.min(holdTime, Math.max(0, holdTime - real * 2));
    $("hold").firstElementChild.style.transform = `scaleX(${clamp(holdTime / 1.1, 0, 1)})`;
    if (holdTime > 1.1) { holding = false; sound.tick(); $("go").click(); }
  }

  if (bout?.paused) { renderer.render(scene, eye); return; }
  clock += dt;
  if (fighting && bout.phase === "fight") {
    if (foe.state !== "down") bout.time -= dt;
    you.stamina = Math.min(100, you.stamina + dt * (stance.guard ? 9 : 15));
    if (bout.comboT > 0 && (bout.comboT -= dt) <= 0) bout.combo = 0;
    if (bout.time <= 0 && foe.state !== "strike") endRound();
  } else if (fighting && bout.phase === "floored") updateFloored(real);
  if (cueTimer > 0 && (cueTimer -= dt) <= 0) setCue("");
  updateYou(dt);
  updateFoe(dt);
  updateSweat(dt);
  ring.update(dt, clock);
  const pain = $("pain"), o = +pain.style.opacity || 0;
  if (o) pain.style.opacity = o < .01 ? 0 : o * Math.exp(-dt * 3.2);
  if (fighting) drawBars();
  renderer.render(scene, eye);
}

newBout();
let last = performance.now(), slowFrames = 0;
renderer.setAnimationLoop(now => {
  const gap = now - last;
  last = now;
  // Trade sharpness for speed on slower graphics cards.
  slowFrames = clamp(slowFrames + (gap > 24 && gap < 200 ? 1 : -.5), 0, 90);
  if (slowFrames === 90 && pixels > .8) { pixels = Math.max(.8, pixels * .8); slowFrames = 0; resize(); }
  tick(Math.min(.05, gap / 1000));
});
if (new URLSearchParams(location.search).has("debug"))
  window.debug = { boxer, camera, fighter, arms, stance, get you() { return you; }, get foe() { return foe; }, get bout() { return bout; }, get screen() { return screen; }, throwPunch };
