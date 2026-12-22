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

let landmarker;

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

const pick = points => points?.map(p => [p.x, p.y, p.z, p.visibility ?? 1]);

onmessage = ({ data }) => {
  if (data.type === "start") {
    start().catch(error => postMessage({ type: "error", message: String(error?.message || error) }));
    return;
  }
  const began = performance.now();
  try {
    const result = landmarker.detectForVideo(data.frame, data.time);
    postMessage({
      type: "pose", time: data.time, cost: performance.now() - began,
      image: pick(result.landmarks[0])
    });
  } catch (error) {
    postMessage({ type: "pose", time: data.time, failed: String(error?.message || error) });
  } finally {
    data.frame.close();
  }
};
