import { finale, scoreStep, type Scene } from "./score";
import type { Faction } from "./sector";

type Cue = "click" | "launch" | "heavy" | "build" | "impact" | "burst" | "warning" | "research" | "transmission" | "strike" | "travel";
type Tone = Faction | "triangle" | "sine";
const cooldown: Partial<Record<Cue, number>> = { impact: 0.14, burst: 0.22, warning: 2, heavy: 0.65 };

function instruments(context: AudioContext) {
  const wave = (...harmonics: number[]) =>
    context.createPeriodicWave(new Float32Array(harmonics.length + 1), new Float32Array([0, ...harmonics]));
  const noise = context.createBuffer(1, 9600, 24000);
  const data = noise.getChannelData(0);
  for (let i = 0; i < data.length; i++) data[i] = Math.random() * 2 - 1;
  return {
    noise,
    terran: wave(1, 0.26, 0.19, 0.04, 0.075),
    scrap: wave(1, -0.06, 0.37, 0, 0.21, 0, 0.13, 0, 0.075),
    veyra: wave(1, 0.08, 0, 0.34, 0, 0.14),
    hollow: wave(0.7, -0.42, 0.14, 0, 0.24, 0.12, -0.07),
  };
}

export class Channel {
  private context: AudioContext;
  private sounds: ReturnType<typeof instruments>;
  private limit: number;
  private active = new Map<AudioScheduledSourceNode, GainNode>();
  private bus: GainNode;
  private left: StereoPannerNode;
  private right: StereoPannerNode;

  constructor(context: AudioContext, sounds: ReturnType<typeof instruments>, limit: number, volume: number) {
    this.context = context;
    this.sounds = sounds;
    this.limit = limit;
    this.bus = context.createGain();
    this.bus.gain.value = volume;
    this.bus.connect(context.destination);
    this.left = context.createStereoPanner();
    this.right = context.createStereoPanner();
    this.left.pan.value = -0.44;
    this.right.pan.value = 0.44;
    this.left.connect(this.bus);
    this.right.connect(this.bus);
  }
  volume(level: number) {
    this.bus.gain.setTargetAtTime(level, this.context.currentTime, 0.012);
    if (!level) this.clear();
  }
  clear() {
    const now = this.context.currentTime;
    for (const [voice, envelope] of this.active) {
      const currentLevel = envelope.gain.value;
      envelope.gain.cancelScheduledValues(now);
      envelope.gain.setValueAtTime(currentLevel, now);
      envelope.gain.linearRampToValueAtTime(0, now + 0.024);
      voice.stop(now + 0.025);
    }
    this.active.clear();
  }
  private start(source: AudioScheduledSourceNode, time: number, length: number, volume: number, attack: number, pan = 0) {
    const envelope = this.context.createGain();
    envelope.gain.value = 0;
    envelope.gain.setValueAtTime(0, time);
    envelope.gain.linearRampToValueAtTime(volume, time + attack);
    envelope.gain.exponentialRampToValueAtTime(volume * 0.012, time + length);
    envelope.gain.linearRampToValueAtTime(0, time + length + 0.008);
    source.connect(envelope).connect(pan < 0 ? this.left : pan > 0 ? this.right : this.bus);
    this.active.set(source, envelope);
    source.onended = () => {
      this.active.delete(source);
      source.disconnect();
      envelope.disconnect();
    };
    source.start(time);
    source.stop(time + length + 0.008);
  }
  tone(type: Tone, time: number, from: number, length: number, volume: number, attack = 0.005, to = from, pan = 0) {
    if (this.active.size >= this.limit) return;
    const voice = this.context.createOscillator();
    if (type === "triangle" || type === "sine") voice.type = type;
    else voice.setPeriodicWave(this.sounds[type]);
    voice.frequency.setValueAtTime(from, time);
    if (from !== to) voice.frequency.exponentialRampToValueAtTime(to, time + length);
    this.start(voice, time, length, volume, attack, pan);
  }
  noise(time: number, length: number, volume: number, speed: number) {
    if (this.active.size >= this.limit) return;
    const source = this.context.createBufferSource();
    source.buffer = this.sounds.noise;
    source.playbackRate.value = speed;
    this.start(source, time, length, volume, 0.002);
  }
}

function effect(channel: Channel, cue: Cue, t: number) {
  switch (cue) {
    case "click":
      channel.tone("triangle", t, 720, 0.07, 0.042, 0.003, 500);
      break;
    case "launch":
      channel.tone("triangle", t, 330, 0.18, 0.068, 0.006, 880);
      channel.noise(t, 0.21, 0.034, 0.45);
      break;
    case "heavy":
      channel.tone("triangle", t, 123, 1.65, 0.135, 0.09, 38);
      channel.tone("terran", t + 0.09, 146.83, 0.82, 0.09, 0.04);
      channel.tone("terran", t + 0.26, 220, 0.85, 0.078, 0.04);
      channel.tone("terran", t + 0.43, 293.66, 1.05, 0.068, 0.06);
      break;
    case "build":
      channel.tone("scrap", t, 240, 0.095, 0.055, 0.003, 110);
      channel.tone("triangle", t + 0.066, 588, 0.21, 0.082);
      channel.tone("triangle", t + 0.135, 880, 0.28, 0.071);
      break;
    case "impact":
      channel.tone("triangle", t, 810, 0.117, 0.03, 0.003, 175);
      break;
    case "burst":
      channel.tone("sine", t, 158, 0.31, 0.097, 0.003, 34);
      channel.noise(t, 0.355, 0.101, 0.38);
      break;
    case "warning":
      for (const delay of [0, 0.23]) channel.tone("scrap", t + delay, 494, 0.21, 0.061, 0.045, 392);
      break;
    case "research":
      [440, 554, 660, 988, 1320].forEach((hz, i) => channel.tone("veyra", t + i * 0.081, hz, 0.56, 0.058, 0.012));
      break;
    case "transmission":
      channel.noise(t, 0.18, 0.058, 1.28);
      for (const delay of [0.042, 0.124]) channel.tone("sine", t + delay, 880, 0.071, 0.083);
      channel.tone("sine", t + 0.211, 659, 0.21, 0.075);
      break;
    case "strike":
      channel.tone("hollow", t, 110, 0.39, 0.098, 0.25, 1760);
      channel.tone("triangle", t + 0.26, 340, 0.93, 0.172, 0.01, 33);
      channel.noise(t + 0.28, 0.84, 0.146, 0.23);
      break;
    case "travel":
      channel.tone("sine", t, 146, 0.65, 0.115, 0.11, 1175);
      channel.tone("triangle", t + 0.13, 220, 0.58, 0.071, 0.076, 1760);
      break;
  }
}

export class Soundtrack {
  private mixer?: { context: AudioContext; music: Channel; effects: Channel };
  private music = 0.65;
  private effects = 0.8;
  private faction: Faction = "terran";
  private unlocked = false;
  private scene: Scene = "title";
  private paused = false;
  private timer?: number;
  private nextTime = 0;
  private step = 0;
  private available: Partial<Record<Cue, number>> = {};

  unlock() {
    if (!window.AudioContext) return;
    this.unlocked = true;
    if (!this.mixer) {
      if (!this.music && !this.effects) return;
      try {
        const context = new AudioContext();
        const bank = instruments(context);
        const music = new Channel(context, bank, 18, this.music);
        const effects = new Channel(context, bank, 12, this.effects);
        this.mixer = { context, music, effects };
        context.onstatechange = () => this.schedule();
        document.addEventListener("visibilitychange", () => this.sync());
      } catch {
        // Audio may be unavailable even after a gesture. Leave the game playable.
        return;
      }
    }
    if (this.mixer.context.state !== "running" || this.paused || document.hidden) this.sync();
    else this.schedule();
  }
  setVolume(music: number, effects: number) {
    this.music = Math.min(1, Math.max(0, music));
    this.effects = Math.min(1, Math.max(0, effects));
    this.mixer?.music.volume(this.music);
    this.mixer?.effects.volume(this.effects);
    if (!this.mixer && this.unlocked) this.unlock();
    else this.sync();
  }
  setScene(scene: Scene, faction: Faction) {
    if (scene === this.scene && faction === this.faction) return;
    const continueBattle = (scene === "battle" || scene === "combat") && (this.scene === "battle" || this.scene === "combat");
    if (!continueBattle || faction !== this.faction) {
      this.mixer?.music.clear();
      this.nextTime = 0;
      this.step = 0;
      if (scene === "planning" || scene === "title" || scene === "map") {
        this.mixer?.effects.clear();
        this.available = {};
      }
    }
    this.scene = scene;
    this.faction = faction;
    this.schedule();
  }
  pause(paused: boolean) {
    if (paused === this.paused) return;
    this.paused = paused;
    this.sync();
  }
  private sync() {
    if (!this.mixer) return;
    const { context } = this.mixer;
    if (this.paused || document.hidden || (!this.music && !this.effects)) {
      window.clearTimeout(this.timer);
      this.timer = undefined;
      void context.suspend().catch(() => {});
    } else {
      void context
        .resume()
        .then(() => this.schedule())
        .catch(() => {});
    }
  }
  private schedule() {
    if (!this.mixer || this.timer !== undefined || !this.music || this.paused || document.hidden) return;
    const { context, music } = this.mixer;
    if (context.state !== "running") return;
    const now = context.currentTime;
    if (this.scene === "victory" || this.scene === "defeat") {
      if (!this.step) finale(music, this.scene === "victory", now + 0.01);
      this.step = 1;
      return;
    }
    // The audio clock runs independently of battle speed and requestAnimationFrame stalls.
    this.nextTime = Math.max(this.nextTime, now + 0.01);
    while (this.nextTime < now + 0.18) {
      this.nextTime += scoreStep(music, this.scene, this.faction, this.step++, this.nextTime);
    }
    this.timer = window.setTimeout(() => {
      this.timer = undefined;
      this.schedule();
    }, 75);
  }
  play(cue: Cue) {
    if (!this.mixer || !this.effects || this.paused || document.hidden) return;
    const { context, effects } = this.mixer;
    const time = context.currentTime;
    if (time < (this.available[cue] ?? 0)) return;
    this.available[cue] = time + (cooldown[cue] ?? 0.06);
    effect(effects, cue, time);
  }
}
