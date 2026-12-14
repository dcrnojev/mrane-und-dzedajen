import type { ItemEvent } from "./items";

export interface Sounds {
  beep(high: boolean): void;
  /** 0 at rest to 1 at top speed. */
  engine(speedRatio: number, boosting: boolean): void;
  honk(): void;
  item(event: ItemEvent): void;
  toggleMute(): boolean;
}

interface Engine {
  filter: BiquadFilterNode;
  gain: GainNode;
  oscillators: OscillatorNode[];
}

/** Synthesized with Web Audio, so the game ships no sound files. Browsers only allow audio after a key press or click. */
export function createSounds(): Sounds {
  let context: AudioContext | null = null;
  let master: GainNode | null = null;
  let engineNodes: Engine | null = null;
  let muted = false;

  const unlock = () => {
    if (context) return;

    context = new AudioContext();
    master = context.createGain();
    master.gain.value = muted ? 0 : 0.6;
    master.connect(context.destination);
    engineNodes = startEngine(context, master);
  };

  window.addEventListener("keydown", unlock);
  window.addEventListener("pointerdown", unlock);

  const tone = (
    type: OscillatorType,
    frequencies: number[],
    durationSeconds: number,
    volume: number,
  ) => {
    if (!context || !master) return;

    const now = context.currentTime;
    const gain = context.createGain();
    gain.gain.setValueAtTime(volume, now);
    gain.gain.exponentialRampToValueAtTime(0.001, now + durationSeconds);
    gain.connect(master);

    const oscillator = context.createOscillator();
    oscillator.type = type;
    oscillator.frequency.setValueAtTime(frequencies[0] ?? 440, now);
    frequencies.slice(1).forEach((frequency, index) => {
      oscillator.frequency.linearRampToValueAtTime(
        frequency,
        now + (durationSeconds * (index + 1)) / (frequencies.length - 1),
      );
    });
    oscillator.connect(gain);
    oscillator.start(now);
    oscillator.stop(now + durationSeconds);
  };

  const noise = (durationSeconds: number, volume: number) => {
    if (!context || !master) return;

    const buffer = context.createBuffer(
      1,
      context.sampleRate * durationSeconds,
      context.sampleRate,
    );
    const data = buffer.getChannelData(0);

    for (let index = 0; index < data.length; index++)
      data[index] = (Math.random() * 2 - 1) * (1 - index / data.length);

    const source = context.createBufferSource();
    source.buffer = buffer;
    const filter = context.createBiquadFilter();
    filter.type = "lowpass";
    filter.frequency.value = 900;
    const gain = context.createGain();
    gain.gain.value = volume;
    source.connect(filter).connect(gain).connect(master);
    source.start();
  };

  return {
    beep: (high) => tone("square", [high ? 880 : 440], high ? 0.5 : 0.25, 0.15),

    engine(speedRatio, boosting) {
      if (!context || !engineNodes) return;

      const now = context.currentTime;
      const frequency = 45 + speedRatio * 95 + (boosting ? 35 : 0);
      engineNodes.oscillators.forEach((oscillator, index) => {
        oscillator.frequency.setTargetAtTime(
          frequency * (index === 0 ? 1 : 1.5),
          now,
          0.05,
        );
      });
      engineNodes.filter.frequency.setTargetAtTime(
        300 + speedRatio * 900,
        now,
        0.05,
      );
      engineNodes.gain.gain.setTargetAtTime(0.05 + speedRatio * 0.05, now, 0.1);
    },

    honk() {
      tone("square", [392, 392], 0.35, 0.12);
      tone("square", [494, 494], 0.35, 0.1);
    },

    item(event) {
      switch (event) {
        case "pickup":
          tone("triangle", [520, 780, 1040], 0.25, 0.15);
          break;
        case "turbo":
          tone("sawtooth", [200, 900], 0.6, 0.1);
          break;
        case "jelly-drop":
          tone("sine", [300, 120], 0.3, 0.25);
          break;
        case "boing":
          tone("sine", [150, 650, 220, 500], 0.6, 0.3);
          break;
        case "splat":
          noise(0.35, 0.5);
          tone("sine", [500, 80], 0.4, 0.2);
          break;
      }
    },

    toggleMute() {
      muted = !muted;

      if (master) master.gain.value = muted ? 0 : 0.6;

      return muted;
    },
  };
}

function startEngine(context: AudioContext, destination: AudioNode): Engine {
  const filter = context.createBiquadFilter();
  filter.type = "lowpass";
  filter.frequency.value = 300;

  const gain = context.createGain();
  gain.gain.value = 0;
  filter.connect(gain).connect(destination);

  const oscillators = (["sawtooth", "square"] as const).map((type) => {
    const oscillator = context.createOscillator();
    oscillator.type = type;
    oscillator.frequency.value = 45;
    oscillator.connect(filter);
    oscillator.start();
    return oscillator;
  });

  return { filter, gain, oscillators };
}
