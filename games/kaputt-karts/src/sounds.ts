import { Vector3, type Camera } from "three";
import { readSetting, writeSetting } from "./storage";
import type { ItemEvent } from "./items";
import { createExhaust, startEngine, type Engine } from "./engine";
import { driftTier, type Kart } from "./kart";
import type { KartState, KartWatch } from "./kartWatch";
import { createMusic, type MusicPhase } from "./music";
import { createReactions } from "./reactions";
import type { PropSet } from "./tracks";

export interface Sounds {
  beep(high: boolean): void;
  engine(kart: Kart, throttle: number): void;
  engineLevel(): string;
  toggleEngineLevel(): void;
  musicLevel(): string;
  cycleMusicLevel(): void;
  setPaused(paused: boolean): void;
  /** Hears the karts' landings, hits, bumps and slides, and gives each driver a horn. */
  follow(watch: KartWatch, style: PropSet): void;
  /** Plays the kart's own horn; from its spot on the track unless it is the player. */
  honk(kart: Kart): void;
  item(event: ItemEvent, kart: Kart): void;
  isMuted(): boolean;
  toggleMute(): boolean;
  /** Call once per frame after the camera has moved. */
  update(camera: Camera, phase: MusicPhase): void;
}

interface Screech {
  filter: BiquadFilterNode;
  gain: GainNode;
}

interface KartVoice {
  engine: Engine;
  tier: number;
  panner: PannerNode | null;
  screech: Screech;
}

interface Note {
  delaySeconds: number;
  durationSeconds: number;
  frequencies: readonly number[];
  type: OscillatorType;
  /** Wobble rate in Hz; 0 for a steady pitch. */
  vibratoHz: number;
  volume: number;
}

type Horn = readonly Note[];

const masterVolume = 0.6;
const mutedStorageKey = "kaputt-karts.muted";
const engineStorageKey = "kaputt-karts.engine";
const musicStorageKey = "kaputt-karts.music";
const musicLevels = { On: 0.68, Soft: 0.35, Off: 0 };
const audibleDistance = 140;
const pannerSettings: PannerOptions = {
  distanceModel: "inverse",
  maxDistance: audibleDistance,
  panningModel: "equalpower",
  refDistance: 5,
  rolloffFactor: 1.3,
};
const screechVolume = 0.24;
const chargeNotes = [660, 880, 1100];
const bumpHonkChance = 0.6;
const bumpHonkCooldownSeconds = 2.5;
const hardBumpSpeed = 12;
const hardWallHitSpeed = 14;

const note = (
  type: OscillatorType,
  frequencies: readonly number[],
  durationSeconds: number,
  volume: number,
  delaySeconds = 0,
  vibratoHz = 0,
): Note => ({
  delaySeconds,
  durationSeconds,
  frequencies,
  type,
  vibratoHz,
  volume,
});

/** One per kart in roster order; the fifth, the original two-tone horn, is the player's slot in the roster. */
const horns: readonly Horn[] = [
  // Squeaky double meep.
  [note("square", [880, 900], 0.12, 0.07), note("square", [880, 900], 0.14, 0.07, 0.17)],
  // Wobbly, like a bent kazoo.
  [note("triangle", [330, 310], 0.6, 0.2, 0, 9), note("sine", [495, 465], 0.6, 0.1, 0, 9)],
  // Low brass parp.
  [note("sawtooth", [147, 140], 0.5, 0.09), note("sawtooth", [185, 176], 0.5, 0.07)],
  // Goose honk, twice.
  [note("sawtooth", [560, 400], 0.18, 0.09), note("sawtooth", [580, 410], 0.22, 0.09, 0.24)],
  [note("square", [392, 392], 0.35, 0.095), note("square", [494, 494], 0.35, 0.08)],
  // Ship's foghorn.
  [note("sawtooth", [98, 95], 0.9, 0.12), note("sawtooth", [147, 143], 0.9, 0.08)],
];

/** Browsers only allow audio after a key press or click. */
export function createSounds(signal: AbortSignal): Sounds {
  let nextAmbience = 0;
  let lastLap = -1;
  let context: AudioContext | null = null;
  let master: GainNode | null = null;
  let motors: GainNode | null = null;
  let faded = false;
  let noiseBuffer: AudioBuffer | null = null;
  let exhaust: AudioBuffer | null = null;
  let paused = false;
  let watch: KartWatch | null = null;
  let muted = readSetting(mutedStorageKey) === "true";
  let lowEngine = readSetting(engineStorageKey) !== "Full";
  const savedMusic = readSetting(musicStorageKey);
  let musicLevel: keyof typeof musicLevels = savedMusic === "Soft" || savedMusic === "Off" ? savedMusic : "On";
  let musicStyle: PropSet | undefined;
  let music: ReturnType<typeof createMusic> | undefined;
  let playReaction: (() => void) | undefined;

  const voices = new Map<Kart, KartVoice>();
  const hornByKart = new Map<Kart, Horn>();
  const nextHonkAllowed = new Map<Kart, number>();
  const listenerPosition = new Vector3();
  const listenerForward = new Vector3();
  const listenerUp = new Vector3();

  const level = () => (muted || paused || document.hidden ? 0 : masterVolume);
  function refreshLevel() {
    if (master && context) master.gain.setTargetAtTime(level(), context.currentTime, 0.008);
  }
  document.addEventListener("visibilitychange", refreshLevel, { signal });
  const unlock = () => {
    if (context) {
      if (context.state === "suspended") void context.resume();
      return;
    }

    context = new AudioContext();
    master = context.createGain();
    motors = context.createGain();
    motors.connect(master);
    master.gain.value = level();
    const limiter = context.createDynamicsCompressor();
    limiter.threshold.value = -9;
    limiter.knee.value = 6;
    limiter.ratio.value = 10;
    limiter.attack.value = 0.003;
    limiter.release.value = 0.14;
    master.connect(limiter).connect(context.destination);
    playReaction = createReactions(context, master);
    noiseBuffer = createNoiseBuffer(context);
    exhaust = createExhaust(context);
  };

  window.addEventListener("keydown", unlock, { signal });
  window.addEventListener("pointerdown", unlock, { signal });
  signal.addEventListener(
    "abort",
    () => {
      void context?.close();
    },
    { once: true },
  );

  const react = (kart: Kart) => {
    if (kart.isPlayer && kart.finishSeconds === null && level() > 0) playReaction?.();
  };

  /** Where a sound about `kart` should go: straight out for the player, through a panner at its spot otherwise. */
  const outputFor = (kart: Kart, position: Vector3): AudioNode | null => {
    if (!context || !master) return null;

    if (kart.isPlayer) return master;

    if (position.distanceTo(listenerPosition) > audibleDistance) return null;

    const panner = new PannerNode(context, {
      ...pannerSettings,
      positionX: position.x,
      positionY: position.y,
      positionZ: position.z,
    });
    panner.connect(master);
    return panner;
  };

  const play = (notes: readonly Note[], destination: AudioNode | null) => {
    if (!context || !destination) return;

    for (const { delaySeconds, durationSeconds, frequencies, type, vibratoHz, volume } of notes) {
      const start = context.currentTime + delaySeconds;
      const end = start + durationSeconds;
      const gain = context.createGain();
      gain.gain.setValueAtTime(volume, start);
      gain.gain.exponentialRampToValueAtTime(0.001, end);
      gain.connect(destination);

      const oscillator = context.createOscillator();
      oscillator.type = type;
      oscillator.frequency.setValueAtTime(frequencies[0] ?? 440, start);
      frequencies.slice(1).forEach((frequency, index) => {
        oscillator.frequency.linearRampToValueAtTime(frequency, start + (durationSeconds * (index + 1)) / (frequencies.length - 1));
      });

      if (vibratoHz > 0) {
        const wobble = context.createOscillator();
        wobble.frequency.value = vibratoHz;
        const depth = context.createGain();
        depth.gain.value = (frequencies[0] ?? 440) * 0.04;
        wobble.connect(depth).connect(oscillator.frequency);
        wobble.start(start);
        wobble.stop(end);
      }

      oscillator.connect(gain);
      oscillator.start(start);
      oscillator.stop(end);
    }
  };

  const tone = (
    type: OscillatorType,
    frequencies: readonly number[],
    durationSeconds: number,
    volume: number,
    destination: AudioNode | null = master,
  ) => play([note(type, frequencies, durationSeconds, volume)], destination);

  const noise = (durationSeconds: number, volume: number, cutoff: number, destination: AudioNode | null = master) => {
    if (!context || !noiseBuffer || !destination) return;

    const now = context.currentTime;
    const source = context.createBufferSource();
    source.buffer = noiseBuffer;
    const filter = context.createBiquadFilter();
    filter.type = "lowpass";
    filter.frequency.value = cutoff;
    const gain = context.createGain();
    gain.gain.setValueAtTime(volume, now);
    gain.gain.exponentialRampToValueAtTime(0.001, now + durationSeconds);
    source.connect(filter).connect(gain).connect(destination);
    source.start(now, Math.random() * (noiseBuffer.duration - durationSeconds));
    source.stop(now + durationSeconds);
  };

  const honkFrom = (kart: Kart, delaySeconds: number) => {
    const horn = hornByKart.get(kart) ?? horns[0];

    if (!horn) return;

    play(
      horn.map((hornNote) => ({
        ...hornNote,
        delaySeconds: hornNote.delaySeconds + delaySeconds,
      })),
      outputFor(kart, kart.position),
    );
  };

  const voiceFor = (kart: Kart): KartVoice | null => {
    const existing = voices.get(kart);

    if (existing || !context || !motors || !noiseBuffer || !exhaust) return existing ?? null;

    const panner = kart.isPlayer ? null : new PannerNode(context, pannerSettings);
    const output = panner ?? motors;
    panner?.connect(motors);

    const filter = context.createBiquadFilter();
    filter.type = "bandpass";
    filter.frequency.value = 1150;
    filter.Q.value = 6;
    const gain = context.createGain();
    gain.gain.value = 0;
    // Offset each loop so nearby karts skidding together don't amplify the same noise samples.
    const screechNoise = context.createBufferSource();
    screechNoise.buffer = noiseBuffer;
    screechNoise.loop = true;
    screechNoise.connect(filter).connect(gain).connect(output);
    screechNoise.start(0, Math.random() * noiseBuffer.duration);

    const pitch = kart.isPlayer ? 1 : 0.84 + voices.size * 0.06;
    const voice: KartVoice = {
      engine: startEngine(context, output, exhaust, noiseBuffer, pitch, kart.isPlayer),
      tier: 0,
      panner,
      screech: { filter, gain },
    };
    voices.set(kart, voice);
    return voice;
  };

  const updateVoice = (state: KartState, now: number) => {
    const { kart } = state;
    const voice = voiceFor(kart);

    if (!voice) return;

    if (voice.panner) {
      voice.panner.positionX.value = kart.position.x;
      voice.panner.positionY.value = kart.position.y + 0.5;
      voice.panner.positionZ.value = kart.position.z;
    }

    const tier = driftTier(kart);
    const pitch = chargeNotes[tier - 1];
    if (kart.isPlayer && tier > voice.tier && pitch) {
      tone("sine", [pitch * 0.8, pitch, pitch], 0.2, 0.13);
    }
    voice.tier = tier;

    const screech = Math.min(1, state.skidStrength * (1 + tier * 0.1));
    const volume = kart.isPlayer ? screechVolume : screechVolume * 0.45;
    voice.screech.gain.gain.setTargetAtTime(screech * volume, now, 0.04);
    voice.screech.filter.frequency.setTargetAtTime(900 + screech * 850 + 95 * Math.sin(now * 28), now, 0.035);
  };

  const placeListener = (camera: Camera) => {
    if (!context) return;

    camera.getWorldPosition(listenerPosition);
    camera.getWorldDirection(listenerForward);
    listenerUp.copy(camera.up).applyQuaternion(camera.quaternion);
    const { listener } = context;

    // Firefox has no AudioParams on the listener, only the older setters.
    if (listener.positionX) {
      listener.positionX.value = listenerPosition.x;
      listener.positionY.value = listenerPosition.y;
      listener.positionZ.value = listenerPosition.z;
      listener.forwardX.value = listenerForward.x;
      listener.forwardY.value = listenerForward.y;
      listener.forwardZ.value = listenerForward.z;
      listener.upX.value = listenerUp.x;
      listener.upY.value = listenerUp.y;
      listener.upZ.value = listenerUp.z;
    } else {
      listener.setPosition(listenerPosition.x, listenerPosition.y, listenerPosition.z);
      listener.setOrientation(listenerForward.x, listenerForward.y, listenerForward.z, listenerUp.x, listenerUp.y, listenerUp.z);
    }
  };

  const honkWhenBumped = (kart: Kart) => {
    if (!context || kart.isPlayer || Math.random() > bumpHonkChance) return;

    const now = context.currentTime;

    if (now < (nextHonkAllowed.get(kart) ?? 0)) return;

    nextHonkAllowed.set(kart, now + bumpHonkCooldownSeconds);
    honkFrom(kart, 0.12 + Math.random() * 0.25);
  };

  return {
    beep: (high) => tone("square", [high ? 880 : 440], high ? 0.5 : 0.25, 0.15),

    engine(kart, throttle) {
      voiceFor(kart)?.engine.drive(kart, throttle, lowEngine ? 0.65 : 1);
    },

    engineLevel: () => (lowEngine ? "Low" : "Full"),
    toggleEngineLevel() {
      lowEngine = !lowEngine;
      writeSetting(engineStorageKey, lowEngine ? "Low" : "Full");
    },

    musicLevel: () => musicLevel,
    cycleMusicLevel() {
      musicLevel = musicLevel === "On" ? "Soft" : musicLevel === "Soft" ? "Off" : "On";
      writeSetting(musicStorageKey, musicLevel);
    },

    setPaused(value) {
      if (paused === value) return;
      paused = value;
      refreshLevel();
    },

    follow(watchToFollow, style) {
      watch = watchToFollow;
      musicStyle = style;
      watch.karts.forEach((kart, index) => {
        const horn = horns[index % horns.length];

        if (horn) hornByKart.set(kart, horn);
      });

      watch.subscribe({
        bumped(a, b, closingSpeed, contact) {
          const loudness = Math.min(1, closingSpeed / 15);
          const output = outputFor(a.isPlayer ? a : b, contact);
          tone("triangle", [420, 220], 0.12, 0.25 * loudness, output);
          tone("square", [180, 120], 0.08, 0.06 * loudness, output);
          noise(0.06, 0.3 * loudness, 1500, output);
          honkWhenBumped(a);
          honkWhenBumped(b);
          if (closingSpeed >= hardBumpSpeed) react(a.isPlayer ? a : b);
        },

        hitWall(kart, speedIntoWall, contact) {
          const loudness = Math.min(1, Math.max(0.15, speedIntoWall / 20));
          const output = outputFor(kart, contact);
          tone("sine", [110, 55], 0.22, 0.4 * loudness, output);
          tone("triangle", [300, 180], 0.15, 0.12 * loudness, output);
          noise(0.12, 0.5 * loudness, 700, output);
          if (speedIntoWall >= hardWallHitSpeed) react(kart);
        },

        landed(kart, fallSpeed) {
          const loudness = Math.min(1, Math.max(0.15, (fallSpeed - 3) / 15));
          const output = outputFor(kart, kart.position);
          tone("sine", [140, 40], 0.25, 0.35 * loudness, output);
          noise(0.15, 0.4 * loudness, 400, output);
        },
      });
    },

    honk: (kart) => honkFrom(kart, 0),

    item(event, kart) {
      // The engine plays the boost blast for items, pads and mini-turbos alike.
      if (event === "turbo") return;
      const output = outputFor(kart, kart.position);

      switch (event) {
        case "shield":
        case "star":
          tone("sine", [280, 1040, 980], 0.28, 0.23, output);
          break;
        case "shield-break":
          noise(0.17, 0.28, 4500, output);
          tone("triangle", [1350, 510], 0.21, 0.12, output);
          break;
        case "magnet":
          tone("triangle", [220, 550, 210, 890], 0.46, 0.16, output);
          break;
        case "oil":
        case "slip":
          noise(0.26, 0.19, 1700, output);
          tone("sine", [170, 710, 320], 0.29, 0.18, output);
          break;
        case "emp":
          tone("sawtooth", [1100, 90, 300, 70], 0.32, 0.085, output);
          break;
        case "tornado":
          noise(0.68, 0.38, 1700, output);
          tone("sine", [170, 550, 100], 0.59, 0.15, output);
          break;
        case "rocket":
          noise(0.34, 0.32, 2400, output);
          tone("triangle", [130, 910], 0.36, 0.17, output);
          break;
        case "blast":
          noise(0.35, 0.46, 1400, output);
          tone("triangle", [225, 58], 0.32, 0.28, output);
          react(kart);
          break;
        case "pickup":
          tone("triangle", [520, 780, 1040], 0.25, 0.15, output);
          break;
        case "jelly-drop":
          tone("sine", [300, 120], 0.3, 0.25, output);
          break;
        case "boing":
          tone("sine", [150, 650, 220, 500], 0.6, 0.3, output);
          break;
        case "splat":
          noise(0.35, 0.5, 900, output);
          tone("sine", [500, 80], 0.4, 0.2, output);
          react(kart);
          break;
      }
    },

    isMuted: () => muted,

    toggleMute() {
      muted = !muted;
      writeSetting(mutedStorageKey, String(muted));

      refreshLevel();

      return muted;
    },

    update(camera, phase) {
      if (!context || !watch || !master) return;

      if (!faded && (phase === "win" || phase === "finish")) {
        motors?.gain.setTargetAtTime(0.035, context.currentTime, 0.45);
        faded = true;
      }
      placeListener(camera);
      const racer = watch.karts.find((k) => k.isPlayer);
      if (racer && !paused && phase !== "grid" && phase !== "countdown") {
        if (racer.lapsCompleted > lastLap) {
          lastLap = racer.lapsCompleted;
          for (let i = 0; i < 5; i++) noise(1.3, 0.12, 900 + i * 550);
        }
        if (context.currentTime >= nextAmbience) {
          nextAmbience = context.currentTime + 1.6;
          if (musicStyle === "meadow") tone("sine", [1560, 2160, 2110, 1660], 0.18, 0.023);
          if (musicStyle === "coast") tone("triangle", [840, 1160, 980, 810], 0.55, 0.019);
          noise(1.9, musicStyle === "coast" ? 0.11 : 0.055, musicStyle === "snow" ? 570 : 1150);
        }
      }
      const now = context.currentTime;

      for (const state of watch.states) updateVoice(state, now);
      if (musicStyle && phase !== "grid" && (music || musicLevel !== "Off")) {
        music ??= createMusic(context, master, musicStyle);
        music(phase, musicLevels[musicLevel]);
      }
    },
  };
}

function createNoiseBuffer(context: AudioContext): AudioBuffer {
  const buffer = context.createBuffer(1, context.sampleRate * 2, context.sampleRate);
  const data = buffer.getChannelData(0);

  for (let index = 0; index < data.length; index++) data[index] = Math.random() * 2 - 1;

  return buffer;
}
