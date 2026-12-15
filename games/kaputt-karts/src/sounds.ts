import { Vector3, type Camera } from "three";
import type { ItemEvent } from "./items";
import { baseTopSpeed, forwardSpeed, type Kart } from "./kart";
import type { KartState, KartWatch } from "./kartWatch";

export interface Sounds {
  beep(high: boolean): void;
  /** The player's engine: 0 at rest to 1 at top speed. */
  engine(speedRatio: number, boosting: boolean): void;
  /** Hears the karts' landings, hits, bumps and slides, and gives each driver a horn. */
  follow(watch: KartWatch): void;
  /** Plays the kart's own horn; from its spot on the track unless it is the player. */
  honk(kart: Kart): void;
  item(event: ItemEvent, kart: Kart): void;
  isMuted(): boolean;
  toggleMute(): boolean;
  /** Call once per frame after the camera has moved. */
  update(camera: Camera): void;
}

interface Engine {
  filter: BiquadFilterNode;
  gain: GainNode;
  oscillators: OscillatorNode[];
  /** Multiplies every frequency, so karts don't all drone on the same note. */
  pitch: number;
}

interface Screech {
  filter: BiquadFilterNode;
  gain: GainNode;
}

interface KartVoice {
  /** Null for the player, whose engine is the unpanned one driven by `engine()`. */
  engine: Engine | null;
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
const audibleDistance = 140;
const pannerSettings: PannerOptions = {
  distanceModel: "inverse",
  maxDistance: audibleDistance,
  panningModel: "equalpower",
  refDistance: 5,
  rolloffFactor: 1.3,
};
const aiEngineLoudness = 1.2;
const screechSlip = 9;
const fullScreechSlip = 16;
const screechVolume = 0.11;
const bumpHonkChance = 0.6;
const bumpHonkCooldownSeconds = 2.5;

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
  [
    note("square", [880, 900], 0.12, 0.07),
    note("square", [880, 900], 0.14, 0.07, 0.17),
  ],
  // Wobbly, like a bent kazoo.
  [
    note("triangle", [330, 310], 0.6, 0.2, 0, 9),
    note("sine", [495, 465], 0.6, 0.1, 0, 9),
  ],
  // Low brass parp.
  [
    note("sawtooth", [147, 140], 0.5, 0.09),
    note("sawtooth", [185, 176], 0.5, 0.07),
  ],
  // Goose honk, twice.
  [
    note("sawtooth", [560, 400], 0.18, 0.09),
    note("sawtooth", [580, 410], 0.22, 0.09, 0.24),
  ],
  [
    note("square", [392, 392], 0.35, 0.12),
    note("square", [494, 494], 0.35, 0.1),
  ],
  // Ship's foghorn.
  [
    note("sawtooth", [98, 95], 0.9, 0.12),
    note("sawtooth", [147, 143], 0.9, 0.08),
  ],
];

/** Synthesized with Web Audio, so the game ships no sound files. Browsers only allow audio after a key press or click. */
export function createSounds(): Sounds {
  let context: AudioContext | null = null;
  let master: GainNode | null = null;
  let noiseBuffer: AudioBuffer | null = null;
  let screechNoise: AudioBufferSourceNode | null = null;
  let playerEngine: Engine | null = null;
  let watch: KartWatch | null = null;
  let muted = localStorage.getItem(mutedStorageKey) === "true";

  const voices = new Map<Kart, KartVoice>();
  const hornByKart = new Map<Kart, Horn>();
  const nextHonkAllowed = new Map<Kart, number>();
  const listenerPosition = new Vector3();
  const listenerForward = new Vector3();
  const listenerUp = new Vector3();

  const unlock = () => {
    if (context) return;

    context = new AudioContext();
    master = context.createGain();
    master.gain.value = muted ? 0 : masterVolume;
    master.connect(context.destination);
    noiseBuffer = createNoiseBuffer(context);
    playerEngine = startEngine(context, master, 1);
    screechNoise = context.createBufferSource();
    screechNoise.buffer = noiseBuffer;
    screechNoise.loop = true;
    screechNoise.start();
  };

  window.addEventListener("keydown", unlock);
  window.addEventListener("pointerdown", unlock);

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

    for (const {
      delaySeconds,
      durationSeconds,
      frequencies,
      type,
      vibratoHz,
      volume,
    } of notes) {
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
        oscillator.frequency.linearRampToValueAtTime(
          frequency,
          start + (durationSeconds * (index + 1)) / (frequencies.length - 1),
        );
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

  const noise = (
    durationSeconds: number,
    volume: number,
    cutoff: number,
    destination: AudioNode | null = master,
  ) => {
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

    if (existing || !context || !master || !screechNoise)
      return existing ?? null;

    const panner = kart.isPlayer
      ? null
      : new PannerNode(context, pannerSettings);
    const output = panner ?? master;
    panner?.connect(master);

    const filter = context.createBiquadFilter();
    filter.type = "bandpass";
    filter.frequency.value = 1800;
    filter.Q.value = 7;
    const gain = context.createGain();
    gain.gain.value = 0;
    screechNoise.connect(filter).connect(gain).connect(output);

    const pitch = 0.88 + (voices.size % 5) * 0.06;
    const voice: KartVoice = {
      engine: kart.isPlayer ? null : startEngine(context, output, pitch),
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

    if (voice.engine)
      driveEngine(
        voice.engine,
        Math.min(1, Math.abs(forwardSpeed(kart)) / baseTopSpeed),
        kart.boostSeconds > 0,
        aiEngineLoudness,
        now,
      );

    const slip = Math.abs(state.lateralSlip);
    const screeching = state.onGround && !state.offRoad && slip > screechSlip;
    const screech = screeching
      ? Math.min(1, (slip - screechSlip) / (fullScreechSlip - screechSlip))
      : 0;
    voice.screech.gain.gain.setTargetAtTime(screech * screechVolume, now, 0.04);
    voice.screech.filter.frequency.setTargetAtTime(
      1500 + screech * 700,
      now,
      0.05,
    );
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
      listener.setPosition(
        listenerPosition.x,
        listenerPosition.y,
        listenerPosition.z,
      );
      listener.setOrientation(
        listenerForward.x,
        listenerForward.y,
        listenerForward.z,
        listenerUp.x,
        listenerUp.y,
        listenerUp.z,
      );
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

    engine(speedRatio, boosting) {
      if (!context || !playerEngine) return;

      driveEngine(playerEngine, speedRatio, boosting, 1, context.currentTime);
    },

    follow(watchToFollow) {
      watch = watchToFollow;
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
        },

        hitWall(kart, speedIntoWall, contact) {
          const loudness = Math.min(1, Math.max(0.15, speedIntoWall / 20));
          const output = outputFor(kart, contact);
          tone("sine", [110, 55], 0.22, 0.4 * loudness, output);
          tone("triangle", [300, 180], 0.15, 0.12 * loudness, output);
          noise(0.12, 0.5 * loudness, 700, output);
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
      const output = outputFor(kart, kart.position);

      switch (event) {
        case "pickup":
          tone("triangle", [520, 780, 1040], 0.25, 0.15, output);
          break;
        case "turbo":
          tone("sawtooth", [200, 900], 0.6, 0.1, output);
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
          break;
      }
    },

    isMuted: () => muted,

    toggleMute() {
      muted = !muted;
      localStorage.setItem(mutedStorageKey, String(muted));

      if (master) master.gain.value = muted ? 0 : masterVolume;

      return muted;
    },

    update(camera) {
      if (!context || !watch) return;

      placeListener(camera);
      const now = context.currentTime;

      for (const state of watch.states) updateVoice(state, now);
    },
  };
}

function createNoiseBuffer(context: AudioContext): AudioBuffer {
  const buffer = context.createBuffer(
    1,
    context.sampleRate * 2,
    context.sampleRate,
  );
  const data = buffer.getChannelData(0);

  for (let index = 0; index < data.length; index++)
    data[index] = Math.random() * 2 - 1;

  return buffer;
}

function startEngine(
  context: AudioContext,
  destination: AudioNode,
  pitch: number,
): Engine {
  const filter = context.createBiquadFilter();
  filter.type = "lowpass";
  filter.frequency.value = 300;

  const gain = context.createGain();
  gain.gain.value = 0;
  filter.connect(gain).connect(destination);

  const oscillators = (["sawtooth", "square"] as const).map((type, index) => {
    const oscillator = context.createOscillator();
    oscillator.type = type;
    oscillator.frequency.value = 45 * pitch * (index === 0 ? 1 : 1.5);
    oscillator.connect(filter);
    oscillator.start();
    return oscillator;
  });

  return { filter, gain, oscillators, pitch };
}

function driveEngine(
  engine: Engine,
  speedRatio: number,
  boosting: boolean,
  loudness: number,
  now: number,
): void {
  const frequency = (45 + speedRatio * 95 + (boosting ? 35 : 0)) * engine.pitch;
  engine.oscillators.forEach((oscillator, index) => {
    oscillator.frequency.setTargetAtTime(
      frequency * (index === 0 ? 1 : 1.5),
      now,
      0.05,
    );
  });
  engine.filter.frequency.setTargetAtTime(300 + speedRatio * 900, now, 0.05);
  engine.gain.gain.setTargetAtTime(
    (0.05 + speedRatio * 0.05) * loudness,
    now,
    0.1,
  );
}
