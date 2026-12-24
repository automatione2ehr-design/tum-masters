// Runs pose tracking off the main thread so the fight keeps its frame rate.
// Only same-origin requests leave this worker: camera frames stay on the
// device, and the library's usage reporting is switched off.
const local = url => new URL(url, location.href).origin === location.origin;
const realFetch = self.fetch.bind(self);
self.fetch = (input, init) => local(input?.url ?? input)
  ? realFetch(input, init) : Promise.reject(new TypeError("Blocked: off-site request"));
const realOpen = XMLHttpRequest.prototype.open;
XMLHttpRequest.prototype.open = function (method, url, ...rest) {
  if (!local(url)) throw new TypeError("Blocked: off-site request");
  return realOpen.call(this, method, url, ...rest);
};

import { misread } from "./punch.js";

let landmarker, wrong = 0, pad = 0;
// Borders to try around the picture when the search keeps finding nonsense.
const PADS = [1, 1.4, 1.8], framed = new OffscreenCanvas(1, 1), draw = framed.getContext("2d", { alpha: false });
const blank = new OffscreenCanvas(64, 48);
blank.getContext("2d").fillRect(0, 0, 64, 48);

async function start() {
  const { PoseLandmarker, FilesetResolver } = await import("./vendor/vision.mjs");
  const base = new URL("./vendor/", import.meta.url).href;
  const response = await fetch(base + "pose.task");
  if (!response.ok) throw new Error("Tracking model returned " + response.status);
  const model = new Uint8Array(await response.arrayBuffer());
  const files = await FilesetResolver.forVisionTasks(base + "wasm", true);
  const create = delegate => PoseLandmarker.createFromOptions(files, {
    baseOptions: { modelAssetBuffer: model.slice(), delegate },
    runningMode: "VIDEO",
    numPoses: 1,
    minPoseDetectionConfidence: .5,
    minPosePresenceConfidence: .5,
    minTrackingConfidence: .5
  });
  let delegate = "GPU";
  try { landmarker = await create("GPU"); }
  catch { delegate = "CPU"; landmarker = await create("CPU"); }
  postMessage({ type: "ready", delegate });
}

function frameUp(frame, scale) {
  if (scale === 1) return frame;
  const w = Math.round(frame.width * scale), h = Math.round(frame.height * scale);
  if (framed.width !== w || framed.height !== h) { framed.width = w; framed.height = h; }
  draw.fillRect(0, 0, w, h);
  draw.drawImage(frame, (w - frame.width) / 2, (h - frame.height) / 2);
  return framed;
}

const pick = (points, scale) => points?.map(p => [p.x * scale - (scale - 1) / 2, p.y * scale - (scale - 1) / 2, p.z * scale, p.visibility ?? 1]);

onmessage = ({ data }) => {
  if (data.type === "start") {
    start().catch(error => postMessage({ type: "error", message: String(error?.message || error) }));
    return;
  }
  const began = performance.now();
  try {
    const result = landmarker.detectForVideo(frameUp(data.frame, PADS[pad]), data.time);
    const image = pick(result.landmarks[0], PADS[pad]);
    // An empty frame breaks a bad lock, so the next one searches from scratch
    // with a different border. The same view would repeat the same mistake.
    wrong = image && misread(image) ? wrong + 1 : 0;
    if (wrong > 1) { landmarker.detectForVideo(blank, data.time + .5); wrong = 0; pad = (pad + 1) % PADS.length; }
    postMessage({
      type: "pose", time: data.time, cost: performance.now() - began,
      image
    });
  } catch (error) {
    postMessage({ type: "pose", time: data.time, failed: String(error?.message || error) });
  } finally {
    data.frame.close();
  }
};
