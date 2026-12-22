// Webcam capture and the link to the pose worker.
export class Camera {
  constructor(onPose) {
    this.onPose = onPose;
    this.video = document.createElement("video");
    this.video.muted = this.video.playsInline = true;
    this.busy = false;
    this.failures = 0;
    this.live = false;
    this.rate = 0;
  }

  async start(status) {
    if (!navigator.mediaDevices?.getUserMedia)
      throw new Error("This page can’t reach a camera. Open it over https or on localhost.");
    status("Allow camera access in your browser");
    try {
      this.stream = await navigator.mediaDevices.getUserMedia({
        audio: false,
        video: { width: { ideal: 640 }, height: { ideal: 480 }, frameRate: { ideal: 60, min: 15 }, facingMode: "user" }
      });
    } catch (error) {
      throw new Error({
        NotAllowedError: "Camera access was blocked. Allow it from the address bar, then try again.",
        NotFoundError: "No camera was found. Plug one in, then try again.",
        NotReadableError: "Another app is using your camera. Close it, then try again."
      }[error.name] || "The camera couldn’t start: " + error.message);
    }
    try {
      this.video.srcObject = this.stream;
      await this.video.play();
      status("Loading body tracking (about 24 MB the first time)");
      if (!this.worker) await this.boot();
    } catch (error) {
      this.stop();
      throw error;
    }
    this.stream.getVideoTracks()[0].addEventListener("ended", () => { this.stop(); this.onLost?.(); });
    this.live = true;
    this.pump();
  }

  boot() {
    return new Promise((resolve, reject) => {
      const worker = new Worker(new URL("./pose-worker.js", import.meta.url), { type: "module" });
      const fail = message => { worker.terminate(); reject(new Error("Body tracking couldn’t load. " + message)); };
      worker.onerror = event => fail(event.message || "");
      worker.onmessage = ({ data }) => {
        if (data.type === "error") fail(data.message);
        else if (data.type === "ready") {
          this.worker = worker;
          this.delegate = data.delegate;
          resolve();
        } else this.receive(data);
      };
      worker.postMessage({ type: "start" });
    });
  }

  receive(data) {
    this.busy = false;
    if (data.failed) {
      if (++this.failures === 30) { console.error(data.failed); this.stop(); this.onLost?.(); }
      return;
    }
    this.failures = 0;
    if (this.last) this.rate += (1000 / Math.max(1, data.time - this.last) - this.rate) * .08;
    this.last = data.time;
    this.cost = data.cost;
    if (this.live) this.onPose(data.image, data.time, this.video.videoWidth / this.video.videoHeight);
  }

  pump() {
    const next = () => {
      if (!this.live) return;
      this.video.requestVideoFrameCallback ? this.video.requestVideoFrameCallback(frame) : setTimeout(frame, 16);
    };
    const frame = async () => {
      if (!this.live) return;
      next();
      if (this.busy || this.video.readyState < 2) return;
      this.busy = true;
      try {
        const bitmap = await createImageBitmap(this.video);
        // MediaPipe needs strictly increasing timestamps.
        this.sent = Math.max(performance.now(), (this.sent || 0) + 1);
        this.worker.postMessage({ frame: bitmap, time: this.sent }, [bitmap]);
      } catch { this.busy = false; }
    };
    next();
  }

  stop() {
    this.live = false;
    this.stream?.getTracks().forEach(track => track.stop());
    this.video.srcObject = null;
  }
}
