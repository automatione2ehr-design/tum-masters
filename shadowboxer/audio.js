// All sound is synthesised, so there is nothing to download.
export class Sound {
  constructor() { this.muted = false; }

  wake() {
    if (this.ctx) { this.ctx.resume(); return; }
    const ctx = this.ctx = new (window.AudioContext || window.webkitAudioContext)();
    this.out = ctx.createGain();
    this.out.gain.value = this.muted ? 0 : .8;
    const squash = ctx.createDynamicsCompressor();
    this.out.connect(squash).connect(ctx.destination);
    this.noise = ctx.createBuffer(1, ctx.sampleRate * 3, ctx.sampleRate);
    const data = this.noise.getChannelData(0);
    for (let i = 0; i < data.length; i++) data[i] = Math.random() * 2 - 1;
    // Crowd bed: two bands of slow, wandering noise.
    this.crowd = ctx.createGain();
    this.crowd.gain.value = .035;
    this.crowd.connect(this.out);
    for (const [f, q, wobble] of [[480, .7, .23], [1150, 1.1, .37]]) {
      const src = ctx.createBufferSource(), band = ctx.createBiquadFilter(), lfo = ctx.createOscillator(), depth = ctx.createGain();
      src.buffer = this.noise; src.loop = true; src.playbackRate.value = .8 + wobble;
      band.type = "bandpass"; band.frequency.value = f; band.Q.value = q;
      lfo.frequency.value = wobble; depth.gain.value = f * .2;
      lfo.connect(depth).connect(band.frequency);
      src.connect(band).connect(this.crowd);
      src.start(); lfo.start();
    }
  }

  mute(on) {
    this.muted = on;
    this.out?.gain.setTargetAtTime(on ? 0 : .8, this.ctx.currentTime, .02);
  }

  burst(type, freq, length, gain, q = 1, to = freq) {
    if (!this.ctx) return;
    const { ctx } = this, t = ctx.currentTime, src = ctx.createBufferSource(), filter = ctx.createBiquadFilter(), g = ctx.createGain();
    src.buffer = this.noise;
    filter.type = type; filter.Q.value = q;
    filter.frequency.setValueAtTime(freq, t);
    filter.frequency.exponentialRampToValueAtTime(to, t + length);
    g.gain.setValueAtTime(gain, t);
    g.gain.exponentialRampToValueAtTime(.0008, t + length);
    src.connect(filter).connect(g).connect(this.out);
    src.start(t, Math.random() * 2, length + .05);
  }

  tone(freq, to, length, gain, type = "sine", delay = 0) {
    if (!this.ctx) return;
    const { ctx } = this, t = ctx.currentTime + delay, osc = ctx.createOscillator(), g = ctx.createGain();
    osc.type = type;
    osc.frequency.setValueAtTime(freq, t);
    osc.frequency.exponentialRampToValueAtTime(to, t + length);
    g.gain.setValueAtTime(gain, t);
    g.gain.exponentialRampToValueAtTime(.0008, t + length);
    osc.connect(g).connect(this.out);
    osc.start(t); osc.stop(t + length + .02);
  }

  swing() { this.burst("bandpass", 700, .16, .22, 1.2, 1900); }
  land(power) {
    this.tone(150, 42, .2, .85 * power);
    this.burst("lowpass", 2600, .09, .75 * power, .8, 300);
    this.burst("highpass", 2200, .035, .28 * power);
  }
  block() { this.tone(210, 90, .09, .35); this.burst("lowpass", 1300, .07, .5, 1, 400); }
  hurt(power) { this.tone(88, 30, .34, 1 * power); this.burst("lowpass", 700, .16, .8 * power, 1, 120); }
  warn() { this.tone(620, 880, .07, .06, "triangle"); }
  tick() { this.tone(880, 860, .06, .12, "triangle"); }
  thud() { this.tone(70, 26, .5, 1); this.burst("lowpass", 380, .3, .9, 1, 80); }
  bell(times = 1) {
    for (let i = 0; i < times; i++)
      for (const [f, g] of [[784, .22], [1571, .12], [2350, .07], [3310, .04]]) this.tone(f, f * .998, 1.5, g, "sine", i * .28);
  }
  cheer(amount) {
    if (!this.ctx) return;
    const g = this.crowd.gain, t = this.ctx.currentTime;
    g.cancelScheduledValues(t);
    g.setTargetAtTime(.035 + amount * .16, t, .08);
    g.setTargetAtTime(.035, t + .5 + amount, .9);
  }
}
