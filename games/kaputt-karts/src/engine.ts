import { baseTopSpeed, forwardSpeed, isAirborne, type Kart } from "./kart";

export interface Engine {
  drive(kart: Kart, throttle: number, volume: number): void;
}

// Cross-plane V8. The cylinders fire evenly, but each exhaust bank gets
// uneven groups of pulses. The far bank arrives a little later and softer.
const firingBanks = [0, 1, 1, 0, 1, 0, 0, 1];
const referenceHz = 160;

export function createExhaust(context: AudioContext): AudioBuffer {
  const buffer = context.createBuffer(
    1,
    context.sampleRate * 2,
    context.sampleRate,
  );
  const samples = buffer.getChannelData(0);
  const period = buffer.sampleRate / referenceHz;
  for (let pulse = 0; pulse < referenceHz * buffer.duration; pulse++) {
    const farBank = firingBanks[pulse % firingBanks.length] === 1;
    const wobble = 0.065 * Math.sin((pulse * Math.PI) / 16);
    const start = Math.round(
      (pulse + (farBank ? 0.21 : 0) + wobble + Math.random() * 0.06) * period,
    );
    const force = (farBank ? 0.48 : 1) * (0.8 + Math.random() * 0.4);
    for (let i = 0; i < period * 3; i++) {
      const t = i / period;
      const angle = 2 * Math.PI * t;
      const thump = Math.sin(angle * 0.52) * Math.exp(-1.65 * t);
      const bark = Math.sin(angle * 1.85) * Math.exp(-4 * t);
      const rasp = (Math.random() - 0.5) * Math.exp(-3.2 * t);
      // Wrap the tail onto the first cycle so the loop joins cleanly.
      const index = (start + i) % samples.length;
      samples[index] =
        (samples[index] ?? 0) + force * (thump + 0.94 * bark + rasp);
    }
  }
  // Saturate the overlapping exhaust pulses before filtering for throttle.
  for (let i = 0; i < samples.length; i++) {
    samples[i] = 0.89 * Math.tanh(2.2 * (samples[i] ?? 0));
  }
  return buffer;
}

// Sound only. The downshift margin prevents hunting around a shift point.
const upshiftSpeeds = [15, 28];
const gearRatios = [3.7, 2.05, 1.34];

export function startEngine(
  context: AudioContext,
  output: AudioNode,
  exhaust: AudioBuffer,
  noise: AudioBuffer,
  pitch: number,
  isPlayer: boolean,
): Engine {
  const mix = context.createGain();
  mix.gain.value = isPlayer ? 1 : 0.32;
  mix.connect(output);

  function layer(
    buffer: AudioBuffer,
    type: BiquadFilterType,
    resonance: number,
    destination: AudioNode = mix,
  ) {
    const source = context.createBufferSource();
    source.buffer = buffer;
    source.loop = true;
    const filter = context.createBiquadFilter();
    filter.type = type;
    filter.Q.value = resonance;
    const gain = context.createGain();
    gain.gain.value = 0;
    source.connect(filter).connect(gain).connect(destination);
    source.start(0, Math.random() * buffer.duration);
    return { source, filter, gain: gain.gain };
  }

  const rumble = context.createBiquadFilter();
  rumble.type = "highpass";
  rumble.frequency.value = 38;
  rumble.Q.value = 0.7;
  rumble.connect(mix);
  const motor = layer(exhaust, "lowpass", 0.5, rumble);
  const intake = layer(noise, "bandpass", 1.6);
  const rush = layer(noise, "bandpass", 0.7);

  let gear = 0;
  let shiftUntil = 0;
  let wasBoosting = false;
  let steadySpeed = 0;
  let steadySince = 0;
  let cruising = false;
  return {
    drive(kart, throttle, volume) {
      const now = context.currentTime;
      const speed = forwardSpeed(kart);
      const boosting = kart.boostSeconds > 0;
      const gas =
        kart.spinSeconds > 0
          ? 0
          : Math.max(0, speed < -1 ? -throttle : throttle);
      const load = boosting ? 1 : gas;
      const airborne = isAirborne(kart);
      if (!airborne) {
        if (speed >= (upshiftSpeeds[gear] ?? Infinity)) {
          gear++;
          shiftUntil = now + 0.085;
        } else if (speed < (upshiftSpeeds[gear - 1] ?? -Infinity) - 4) {
          gear--;
        }
      }
      const shifting = now < shiftUntil && !boosting;

      // Holding the accelerator at speed takes less load than pulling away.
      // Widen the speed band once in overdrive so small corrections don't kick it out.
      const steady = Math.abs(speed - steadySpeed) <= (cruising ? 2.5 : 1);
      const canCruise = !boosting && !airborne && !kart.driftDirection;
      if (!canCruise || gas === 0 || speed < baseTopSpeed || !steady) {
        steadySpeed = speed;
        steadySince = now;
        // Lifting off shouldn't raise the revs. Stay in overdrive until the next shift.
        cruising =
          cruising && canCruise && gas === 0 && gear === gearRatios.length - 1;
      } else {
        cruising = now - steadySince >= 0.8;
      }

      const level = cruising ? volume * 0.63 : volume; // -4 dB
      const bite = cruising ? 0.5 + 0.04 * Math.sin(now * 3 + pitch) : 1;
      const wheelHz =
        speed < 0 ? Math.min(-speed * 3, 40) : speed * (gearRatios[gear] ?? 1);
      const spinUp = airborne ? 57 : 11;
      const firingHz = Math.min(
        360,
        56 +
          3.8 *
            (Math.max(wheelHz, spinUp * load) + 5 * load + (boosting ? 9 : 0)),
      );
      motor.source.playbackRate.setTargetAtTime(
        (firingHz * pitch * (cruising ? 0.82 : 1)) / referenceHz,
        now,
        cruising ? 0.16 : shifting ? 0.03 : 0.07,
      );
      motor.filter.frequency.setTargetAtTime(
        340 + firingHz * 1.6 + load * 2300 * bite,
        now,
        0.045,
      );
      motor.gain.setTargetAtTime(
        level * (shifting ? 0.17 : 0.19 + 0.37 * load),
        now,
        cruising && gas > 0 ? 0.13 : 0.025,
      );
      intake.filter.frequency.setTargetAtTime(150 + firingHz * 1.6, now, 0.055);
      intake.gain.setTargetAtTime(
        level * (shifting ? 0.025 : load * 0.25),
        now,
        0.04,
      );

      // The short blast leads into a sustained air rush for pads, items and drift boosts.
      if (boosting && !wasBoosting) {
        rush.filter.frequency.setValueAtTime(320, now);
        rush.filter.frequency.exponentialRampToValueAtTime(1750, now + 0.15);
        rush.gain.setTargetAtTime(0.55, now, 0.005);
        rush.gain.setTargetAtTime(0.19, now + 0.02, 0.095);
      } else if (!boosting && wasBoosting) {
        rush.gain.setTargetAtTime(0, now, 0.08);
      }
      wasBoosting = boosting;
    },
  };
}
