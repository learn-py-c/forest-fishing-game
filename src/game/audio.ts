// WebAudio-synthesized ambience + SFX. No external audio files.
// Starts on first user interaction (autoplay policy).
//
// V2.2.1 water-audio rework (user feedback: stream was too loud and an
// obvious short loop). Water is now three separate spatial buses —
// stream, falls, lake/pond lapping — each built from long, mutually
// prime-length coloured-noise layers (brown low flow + pink mid +
// white fine trickle) started at random offsets/rates, with slow
// random gain/filter drift and occasional random droplets/splashes,
// so no loop point is audible. Overall level is background-quiet and
// user-adjustable via the ambience volume slider (persisted).

import type { Season, TimeOfDay, Weather } from "./data";

export interface WaterAudioLevels {
  /** 0..1 proximity level for the inflow/outflow streams. */
  stream: number;
  /** 0..1 proximity level for the falls / plunge pool. */
  falls: number;
  /** 0..1 proximity level for lake / pond / wetland lapping. */
  lake: number;
  /** Stereo pan -1..1 toward each source. */
  streamPan: number;
  fallsPan: number;
  lakePan: number;
}

interface DriftLayer {
  gain: GainNode;
  baseGain: number;
  filter: BiquadFilterNode;
  baseFreq: number;
  src: AudioBufferSourceNode;
  baseRate: number;
  sceneK: number;
}

interface WaterBus {
  bus: GainNode;
  panner: StereoPannerNode;
  layers: DriftLayer[];
}

const clamp01 = (v: number) => Math.min(1, Math.max(0, v));

class GameAudio {
  private ctx: AudioContext | null = null;
  private master: GainNode | null = null;
  private ambienceBus: GainNode | null = null;
  private buffers: Record<"white" | "pink" | "brown", AudioBuffer> | null = null;
  private windLayers: DriftLayer[] = [];
  private rainLayer: DriftLayer | null = null;
  private insectLayer: DriftLayer | null = null;
  private streamBus: WaterBus | null = null;
  private fallsBus: WaterBus | null = null;
  private lakeBus: WaterBus | null = null;
  private levels: WaterAudioLevels = {
    stream: 0, falls: 0, lake: 0, streamPan: 0, fallsPan: 0, lakePan: 0,
  };
  private ambienceVolume = 0.28;
  private driftTimer: number | null = null;
  private dropletTimer: number | null = null;
  private birdTimer: number | null = null;
  muted = false;
  private timeOfDay: TimeOfDay = "morning";
  private weather: Weather = "sunny";
  private season: Season = "summer";

  ensure() {
    if (this.ctx) {
      if (this.ctx.state === "suspended") void this.ctx.resume();
      return;
    }
    const AC = window.AudioContext ?? (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
    if (!AC) return;
    this.ctx = new AC();
    this.master = this.ctx.createGain();
    this.master.gain.value = this.muted ? 0 : 0.85;
    this.master.connect(this.ctx.destination);
    this.ambienceBus = this.ctx.createGain();
    this.ambienceBus.gain.value = this.ambienceGain();
    // V2.2.4 limiter: a gentle compressor on the ambience path caps
    // water/bird peaks so nothing pokes out harshly; fishing SFX
    // bypass it on the master bus.
    const limiter = this.ctx.createDynamicsCompressor();
    limiter.threshold.value = -24;
    limiter.knee.value = 18;
    limiter.ratio.value = 6;
    limiter.attack.value = 0.01;
    limiter.release.value = 0.24;
    this.ambienceBus.connect(limiter).connect(this.master);
    this.buffers = {
      white: this.colouredNoise(13, "white"),
      pink: this.colouredNoise(23, "pink"),
      brown: this.colouredNoise(19, "brown"),
    };
    this.startAmbience();
    this.applyWaterLevels(0.1);
    this.scheduleDrift();
    this.scheduleDroplet();
  }

  /** Slider 0..1 -> ambience bus gain (perceptual curve). Default
   *  0.28 -> ~0.14 (V2.2.4, was 0.45 -> ~0.28): water sits well
   *  under SFX as background, slider can still bring it up. */
  private ambienceGain() {
    return 0.9 * Math.pow(clamp01(this.ambienceVolume), 1.45);
  }

  setAmbienceVolume(volume: number) {
    this.ambienceVolume = clamp01(volume);
    if (this.ctx && this.ambienceBus) {
      this.ambienceBus.gain.setTargetAtTime(this.ambienceGain(), this.ctx.currentTime, 0.08);
    }
  }

  setMuted(muted: boolean) {
    this.muted = muted;
    if (this.ctx && this.master) {
      this.master.gain.setTargetAtTime(muted ? 0 : 0.85, this.ctx.currentTime, 0.07);
    }
  }

  setScene(timeOfDay: TimeOfDay, weather: Weather, season: Season = this.season) {
    const changed = timeOfDay !== this.timeOfDay || weather !== this.weather || season !== this.season;
    this.timeOfDay = timeOfDay;
    this.weather = weather;
    this.season = season;
    if (changed && this.ctx) {
      // Smooth retargeting only — never restart layers (no jumps).
      this.applySceneLayers();
      this.applyWaterLevels(1.6);
      this.restartBirdTimer();
    }
  }

  /** Spatial water levels from the world (distance + bearing). */
  setWaterLevels(levels: WaterAudioLevels) {
    this.levels = {
      stream: clamp01(levels.stream),
      falls: clamp01(levels.falls),
      lake: clamp01(levels.lake),
      streamPan: Math.min(1, Math.max(-1, levels.streamPan)),
      fallsPan: Math.min(1, Math.max(-1, levels.fallsPan)),
      lakePan: Math.min(1, Math.max(-1, levels.lakePan)),
    };
    this.applyWaterLevels(0.55);
  }

  /** Back-compat single-level entry (stream only). */
  setStreamLevel(level: number) {
    this.setWaterLevels({ ...this.levels, stream: level });
  }

  getDebugState() {
    return {
      muted: this.muted,
      ambienceVolume: this.ambienceVolume,
      ambienceGain: Number(this.ambienceGain().toFixed(3)),
      levels: { ...this.levels },
      busGains: {
        stream: this.streamBus ? Number(this.streamBus.bus.gain.value.toFixed(4)) : null,
        falls: this.fallsBus ? Number(this.fallsBus.bus.gain.value.toFixed(4)) : null,
        lake: this.lakeBus ? Number(this.lakeBus.bus.gain.value.toFixed(4)) : null,
      },
      season: this.season,
      weather: this.weather,
      running: this.ctx?.state ?? "not-started",
    };
  }

  /** Season/weather multipliers: rain swells water slightly, winter
   *  muffles it under ice (high trickle layer mostly gone). */
  private waterMultipliers() {
    const rain = this.weather === "rain" ? 1.18 : this.weather === "fog" ? 0.82 : 1;
    const seasonStream = this.season === "spring" ? 1.12
      : this.season === "winter" ? 0.42 : this.season === "autumn" ? 0.94 : 1;
    const seasonLake = this.season === "winter" ? 0.16 : 1;
    return { stream: rain * seasonStream, falls: rain * (this.season === "winter" ? 0.55 : seasonStream), lake: (this.weather === "rain" ? 1.25 : 1) * seasonLake };
  }

  private applyWaterLevels(tau: number) {
    if (!this.ctx) return;
    const t = this.ctx.currentTime;
    const m = this.waterMultipliers();
    // Peak pre-bus gains (V2.2.4, cut again after on-device
    // feedback): stream 0.052, falls 0.046, lake 0.030; after the
    // default ambience bus (~0.14) the loudest stream bed is
    // ~0.0074 — about a third of the previous default level.
    const targets: [WaterBus | null, number, number][] = [
      [this.streamBus, 0.052 * Math.pow(this.levels.stream, 1.35) * m.stream, this.levels.streamPan],
      [this.fallsBus, 0.046 * Math.pow(this.levels.falls, 1.3) * m.falls, this.levels.fallsPan],
      [this.lakeBus, 0.03 * Math.pow(this.levels.lake, 1.2) * m.lake, this.levels.lakePan],
    ];
    for (const [bus, gain, pan] of targets) {
      if (!bus) continue;
      bus.bus.gain.setTargetAtTime(gain, t, tau);
      bus.panner.pan.setTargetAtTime(pan * 0.72, t, tau);
    }
    // Winter: pull the bright trickle layers down (ice-muffled).
    const brightK = this.season === "winter" ? 0.25 : 1;
    for (const bus of [this.streamBus, this.fallsBus]) {
      const top = bus?.layers[bus.layers.length - 1];
      if (top) {
        top.sceneK = brightK;
        top.gain.gain.setTargetAtTime(top.baseGain * brightK, t, 1.2);
      }
    }
  }

  /** Long coloured-noise buffers. Pink/brown via leaky integrators;
   *  lengths 13/19/23 s (mutually prime) so layer loops never align. */
  private colouredNoise(seconds: number, kind: "white" | "pink" | "brown"): AudioBuffer {
    const ctx = this.ctx!;
    const buf = ctx.createBuffer(1, Math.floor(ctx.sampleRate * seconds), ctx.sampleRate);
    const data = buf.getChannelData(0);
    let b0 = 0, b1 = 0, b2 = 0, last = 0;
    for (let i = 0; i < data.length; i++) {
      const white = Math.random() * 2 - 1;
      if (kind === "white") {
        data[i] = white * 0.7;
      } else if (kind === "pink") {
        b0 = 0.997 * b0 + white * 0.029;
        b1 = 0.985 * b1 + white * 0.032;
        b2 = 0.95 * b2 + white * 0.048;
        data[i] = (b0 + b1 + b2 + white * 0.05) * 3.2;
      } else {
        last = (last + 0.02 * white) / 1.02;
        data[i] = last * 3.5;
      }
    }
    // Short crossfade at the wrap point so the loop seam is inaudible.
    const fade = Math.min(4096, Math.floor(data.length / 8));
    for (let i = 0; i < fade; i++) {
      const k = i / fade;
      data[i] = data[i]! * k + data[data.length - fade + i]! * (1 - k);
    }
    return buf;
  }

  private makeLayer(
    buffer: AudioBuffer, type: BiquadFilterType, freq: number, q: number,
    gain: number, dest: AudioNode, rate = 1,
  ): DriftLayer {
    const ctx = this.ctx!;
    const src = ctx.createBufferSource();
    src.buffer = buffer;
    src.loop = true;
    src.playbackRate.value = rate * (0.94 + Math.random() * 0.12);
    const filter = ctx.createBiquadFilter();
    filter.type = type;
    filter.frequency.value = freq;
    filter.Q.value = q;
    const g = ctx.createGain();
    g.gain.value = gain;
    src.connect(filter).connect(g).connect(dest);
    // Random start offset: layers never share a phase.
    src.start(0, Math.random() * buffer.duration);
    return { gain: g, baseGain: gain, filter, baseFreq: freq, src, baseRate: src.playbackRate.value, sceneK: 1 };
  }

  private makeWaterBus(specs: [keyof NonNullable<GameAudio["buffers"]>, BiquadFilterType, number, number, number, number][]): WaterBus {
    const ctx = this.ctx!;
    const bus = ctx.createGain();
    bus.gain.value = 0;
    const panner = ctx.createStereoPanner();
    bus.connect(panner).connect(this.ambienceBus!);
    const layers = specs.map(([kind, type, freq, q, gain, rate]) =>
      this.makeLayer(this.buffers![kind], type, freq, q, gain, bus, rate));
    return { bus, panner, layers };
  }

  private startAmbience() {
    if (!this.ctx || !this.ambienceBus || !this.buffers) return;
    const amb = this.ambienceBus;
    // Wind through pines: two drifting pink/brown layers.
    this.windLayers = [
      this.makeLayer(this.buffers.pink, "bandpass", 430, 0.5, 0.075, amb, 0.82),
      this.makeLayer(this.buffers.brown, "lowpass", 380, 0.4, 0.12, amb, 0.7),
    ];
    this.rainLayer = this.makeLayer(this.buffers.white, "highpass", 1500, 0.4, 0, amb, 1.05);
    this.insectLayer = this.makeLayer(this.buffers.white, "highpass", 5400, 0.7, 0, amb, 1.3);
    // Stream: low flow body + mid babble + fine trickle sparkle.
    // V2.2.4: high-frequency hiss layers cut hardest (they read as
    // "noise" on phone speakers), babble centre pulled down.
    this.streamBus = this.makeWaterBus([
      ["brown", "lowpass", 410, 0.4, 0.46, 0.9],
      ["pink", "bandpass", 760, 0.45, 0.27, 1.0],
      ["white", "bandpass", 2050, 0.7, 0.05, 1.12],
    ]);
    // Falls: deeper rumble + spray hiss, heard only nearby.
    this.fallsBus = this.makeWaterBus([
      ["brown", "lowpass", 290, 0.4, 0.42, 0.8],
      ["pink", "bandpass", 580, 0.5, 0.3, 0.95],
      ["white", "highpass", 2400, 0.4, 0.04, 1.08],
    ]);
    // Lake/pond: soft lapping wash, no babble frequencies.
    this.lakeBus = this.makeWaterBus([
      ["pink", "lowpass", 480, 0.4, 0.27, 0.62],
      ["white", "bandpass", 1150, 0.6, 0.018, 0.85],
    ]);
    this.applySceneLayers();
    this.restartBirdTimer();
  }

  private applySceneLayers() {
    if (!this.ctx) return;
    const t = this.ctx.currentTime;
    const fogK = this.weather === "fog" ? 0.55 : 1;
    const windGain = (this.season === "autumn" ? 0.1 : this.season === "winter" ? 0.055 : 0.075) * fogK;
    if (this.windLayers[0]) {
      this.windLayers[0].baseGain = windGain;
      this.windLayers[0].gain.gain.setTargetAtTime(windGain, t, 1.4);
      this.windLayers[0].filter.frequency.setTargetAtTime(this.season === "winter" ? 560 : 430, t, 1.4);
    }
    if (this.windLayers[1]) {
      this.windLayers[1].baseGain = windGain * 1.5;
      this.windLayers[1].gain.gain.setTargetAtTime(windGain * 1.5, t, 1.4);
    }
    if (this.rainLayer) {
      const target = this.weather === "rain" && this.season !== "winter" ? 0.06 : 0;
      this.rainLayer.baseGain = target;
      this.rainLayer.gain.gain.setTargetAtTime(target, t, 1.6);
    }
    if (this.insectLayer) {
      const target = this.season === "summer" && this.timeOfDay === "noon" && this.weather === "sunny" ? 0.01 : 0;
      this.insectLayer.baseGain = target;
      this.insectLayer.gain.gain.setTargetAtTime(target, t, 1.6);
    }
  }

  /** Slow random drift: every few seconds each layer's gain, filter
   *  and rate wander to a new random target — the soundscape never
   *  repeats a pattern. */
  private scheduleDrift() {
    if (this.driftTimer !== null) return;
    const tick = () => {
      this.driftTimer = window.setTimeout(tick, 2400 + Math.random() * 3600);
      if (!this.ctx || this.muted) return;
      const t = this.ctx.currentTime;
      const layers = [
        ...this.windLayers,
        ...(this.streamBus?.layers ?? []),
        ...(this.fallsBus?.layers ?? []),
        ...(this.lakeBus?.layers ?? []),
      ];
      for (const layer of layers) {
        if (layer.baseGain <= 0) continue;
        const gainK = 0.7 + Math.random() * 0.62;
        layer.gain.gain.setTargetAtTime(layer.baseGain * layer.sceneK * gainK, t, 1.7 + Math.random() * 1.6);
        layer.filter.frequency.setTargetAtTime(
          layer.baseFreq * (0.84 + Math.random() * 0.36), t, 2.2);
        layer.src.playbackRate.setTargetAtTime(
          layer.baseRate * (0.93 + Math.random() * 0.14), t, 2.6);
      }
      // Lake lapping swell: slower, deeper breathing.
      const lakeTop = this.lakeBus?.layers[0];
      if (lakeTop) {
        lakeTop.gain.gain.setTargetAtTime(
          lakeTop.baseGain * (0.55 + Math.random() * 0.9), t, 2.8);
      }
    };
    this.driftTimer = window.setTimeout(tick, 1800);
  }

  /** Occasional random droplets / mini-splashes near moving water —
   *  irregular timing, pitch and pan, scaled by proximity. */
  private scheduleDroplet() {
    if (this.dropletTimer !== null) return;
    const tick = () => {
      this.dropletTimer = window.setTimeout(tick, 2400 + Math.random() * 7200);
      if (!this.ctx || this.muted) return;
      const streamK = Math.max(this.levels.stream, this.levels.falls * 1.15);
      if (streamK < 0.12 || Math.random() < 0.45) return;
      const pan = (this.levels.falls > this.levels.stream ? this.levels.fallsPan : this.levels.streamPan)
        + (Math.random() - 0.5) * 0.5;
      if (Math.random() < 0.62) {
        // Single drip: short sine plink with fast pitch fall.
        const freq = 950 + Math.random() * 950;
        this.tone(freq, freq * 0.55, 0.09 + Math.random() * 0.06,
          0.028 * streamK, "sine", 0, this.ambienceBus, pan);
        if (Math.random() < 0.35) {
          const f2 = freq * (0.8 + Math.random() * 0.5);
          this.tone(f2, f2 * 0.55, 0.08, 0.02 * streamK, "sine",
            0.12 + Math.random() * 0.2, this.ambienceBus, pan + (Math.random() - 0.5) * 0.3);
        }
      } else {
        // Soft splashlet over stones.
        this.noiseBurst(0.1 + Math.random() * 0.14, 1100 + Math.random() * 900,
          0.03 * streamK, "bandpass", 500, this.ambienceBus, pan);
      }
    };
    this.dropletTimer = window.setTimeout(tick, 2600);
  }

  private restartBirdTimer() {
    if (this.birdTimer !== null) window.clearInterval(this.birdTimer);
    const chirp = () => {
      if (!this.ctx || this.muted) return;
      const roll = Math.random();
      if (this.timeOfDay === "night") {
        if (roll < 0.16) this.owlHoot();
        else if ((this.season === "spring" || this.season === "summer") && roll < 0.48) this.frogCroak();
        else if (this.season !== "winter") this.cricket();
      } else if (this.weather === "rain") {
        if (this.season !== "winter" && roll < 0.62) this.frogCroak();
        else if (roll < 0.78) this.birdChirp();
      } else if (this.timeOfDay === "dusk") {
        if ((this.season === "spring" || this.season === "summer") && roll < 0.5) this.frogCroak();
        else if (roll < 0.82) this.birdChirp();
        else if (this.season === "summer") this.cricket();
      } else if (this.timeOfDay === "noon") {
        if (this.season === "summer" && roll < 0.42) this.insectBuzz();
        else if (this.season !== "winter" || roll < 0.3) this.birdChirp();
      } else {
        const birdChance = this.season === "spring" ? 0.96 : this.season === "winter" ? 0.38 : 0.82;
        if (roll < birdChance) this.birdChirp();
        else if (this.season === "spring") this.frogCroak();
      }
      if (this.weather === "fog" && Math.random() < 0.2) this.duckQuack();
    };
    const interval = this.timeOfDay === "morning" && this.season === "spring" ? 1700
      : this.season === "winter" ? 4200 : 2600;
    this.birdTimer = window.setInterval(() => {
      if (Math.random() < 0.82) chirp();
    }, interval);
  }

  private tone(
    freqA: number, freqB: number, dur: number, gain: number,
    type: OscillatorType = "sine", delay = 0,
    dest: AudioNode | null = null, pan?: number,
  ) {
    if (!this.ctx || !this.master) return;
    const ctx = this.ctx;
    const t0 = ctx.currentTime + delay;
    const osc = ctx.createOscillator();
    osc.type = type;
    osc.frequency.setValueAtTime(freqA, t0);
    osc.frequency.exponentialRampToValueAtTime(Math.max(40, freqB), t0 + dur);
    const g = ctx.createGain();
    g.gain.setValueAtTime(0, t0);
    g.gain.linearRampToValueAtTime(gain, t0 + 0.015);
    g.gain.exponentialRampToValueAtTime(0.0001, t0 + dur);
    let out: AudioNode = g;
    if (pan !== undefined) {
      const panner = ctx.createStereoPanner();
      panner.pan.value = Math.min(1, Math.max(-1, pan));
      g.connect(panner);
      out = panner;
    }
    osc.connect(g);
    out.connect(dest ?? this.master);
    osc.start(t0);
    osc.stop(t0 + dur + 0.05);
  }

  // Ecological voices route through the ambience bus (slider-controlled);
  // gains are pre-bus, roughly matching the old loudness at default.
  private birdChirp() {
    const base = 2400 + Math.random() * 1600;
    const notes = 2 + Math.floor(Math.random() * 3);
    const pan = (Math.random() - 0.5) * 1.2;
    for (let i = 0; i < notes; i++) {
      this.tone(base * (1 + Math.random() * 0.15), base * (0.82 + Math.random() * 0.2),
        0.12, 0.085, "sine", i * 0.16, this.ambienceBus, pan);
    }
  }

  private cricket() {
    for (let i = 0; i < 5; i++) {
      this.tone(4300, 4300, 0.05, 0.04, "sine", i * 0.09, this.ambienceBus, (Math.random() - 0.5));
    }
  }

  private frogCroak() {
    const base = 210 + Math.random() * 90;
    const pan = (Math.random() - 0.5) * 1.1;
    for (let i = 0; i < 2 + Math.floor(Math.random() * 2); i++) {
      this.tone(base, base * 0.72, 0.16, 0.08, "triangle", i * 0.24, this.ambienceBus, pan);
    }
  }

  private owlHoot() {
    const pan = (Math.random() - 0.5) * 0.9;
    this.tone(392, 349, 0.34, 0.13, "sine", 0, this.ambienceBus, pan);
    this.tone(392, 330, 0.52, 0.14, "sine", 0.48, this.ambienceBus, pan);
  }

  private insectBuzz() {
    const base = 3600 + Math.random() * 900;
    for (let i = 0; i < 7; i++) {
      this.tone(base, base * 0.96, 0.045, 0.03, "sine", i * 0.065, this.ambienceBus, (Math.random() - 0.5));
    }
  }

  private duckQuack() {
    for (let i = 0; i < 2; i++) {
      this.tone(620, 340, 0.13, 0.08, "sawtooth", i * 0.2, this.ambienceBus, (Math.random() - 0.5));
    }
  }

  private noiseBurst(
    dur: number, freq: number, gain: number,
    type: BiquadFilterType = "lowpass", sweepTo?: number,
    dest: AudioNode | null = null, pan?: number,
  ) {
    if (!this.ctx || !this.master || !this.buffers) return;
    const ctx = this.ctx;
    const src = ctx.createBufferSource();
    src.buffer = this.buffers.white;
    src.playbackRate.value = 0.9 + Math.random() * 0.25;
    const filter = ctx.createBiquadFilter();
    filter.type = type;
    filter.frequency.setValueAtTime(freq, ctx.currentTime);
    if (sweepTo) filter.frequency.exponentialRampToValueAtTime(sweepTo, ctx.currentTime + dur);
    const g = ctx.createGain();
    g.gain.setValueAtTime(gain, ctx.currentTime);
    g.gain.exponentialRampToValueAtTime(0.0001, ctx.currentTime + dur);
    let out: AudioNode = g;
    if (pan !== undefined) {
      const panner = ctx.createStereoPanner();
      panner.pan.value = Math.min(1, Math.max(-1, pan));
      g.connect(panner);
      out = panner;
    }
    src.connect(filter).connect(g);
    out.connect(dest ?? this.master);
    src.start(0, Math.random() * 8);
    src.stop(ctx.currentTime + dur + 0.05);
  }

  cast() { this.noiseBurst(0.45, 500, 0.12, "bandpass", 2400); }
  splash(big = false) {
    this.noiseBurst(big ? 0.6 : 0.35, 900, big ? 0.22 : 0.13, "lowpass", 300);
    this.tone(big ? 320 : 480, 140, 0.22, 0.05);
  }
  nibble() { this.tone(900, 620, 0.09, 0.03); }
  bite() {
    this.tone(1250, 700, 0.16, 0.09);
    this.noiseBurst(0.25, 1100, 0.12, "lowpass", 350);
  }
  hook() { this.noiseBurst(0.3, 700, 0.16, "bandpass", 2600); }
  reelClick() { this.tone(1800 + Math.random() * 500, 1500, 0.03, 0.018, "square"); }
  snap() {
    this.noiseBurst(0.12, 3200, 0.18, "highpass");
    this.tone(900, 180, 0.3, 0.07, "triangle");
  }
  escape() { this.tone(520, 240, 0.45, 0.06, "triangle"); }
  catchFanfare(rare = false) {
    const notes = rare ? [523, 659, 784, 1047, 1319] : [523, 659, 784, 1047];
    notes.forEach((f, i) => this.tone(f, f, 0.34, 0.07, "triangle", i * 0.11));
    this.splash(true);
  }
  reward() { [784, 988, 1175].forEach((f, i) => this.tone(f, f, 0.25, 0.05, "sine", i * 0.09)); }
  uiClick() { this.tone(660, 560, 0.06, 0.025); }
  private stepAlt = false;
  footstep(surface: "grass" | "wood" | "sand") {
    if (!this.ctx || this.muted) return;
    this.stepAlt = !this.stepAlt;
    const jitter = this.stepAlt ? 1 : 0.92;
    if (surface === "wood") {
      this.noiseBurst(0.09, 640 * jitter, 0.055, "bandpass");
      this.tone(118 * jitter, 82, 0.09, 0.035, "triangle");
    } else if (surface === "sand") {
      this.noiseBurst(0.13, 1500 * jitter, 0.04, "bandpass");
    } else {
      this.noiseBurst(0.11, 880 * jitter, 0.045, "bandpass");
      this.noiseBurst(0.07, 2400, 0.016, "highpass");
    }
  }
}

export const gameAudio = new GameAudio();
