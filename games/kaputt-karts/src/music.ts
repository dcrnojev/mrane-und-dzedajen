import { scores } from "./scores";
import { seededRandom } from "./seededRandom";
import type { PropSet } from "./tracks";

export type MusicPhase =
  "grid" | "countdown" | "race" | "final" | "win" | "finish";

// Generate one reusable note per instrument. The bass, keys and lead are
// synthesized at C2, C4 and C5 respectively, then pitched by the sequencer.
function instruments(context: AudioContext, style: PropSet) {
  const random = seededRandom(406);
  const noise = () => random() * 2 - 1;
  const tau = 2 * Math.PI;
  function sample(duration: number, wave: (t: number) => number) {
    const rate = 24000;
    const buffer = context.createBuffer(1, Math.ceil(rate * duration), rate);
    const data = buffer.getChannelData(0);
    for (let i = 0; i < data.length; i++) {
      const t = i / rate;
      data[i] = wave(t) * Math.min(1, t * 800, (duration - t) * 80);
    }
    return buffer;
  }
  const kick = sample(0.38, (t) => {
    const phase = tau * (52 * t + 2.55 * (1 - Math.exp(-65 * t)));
    return (
      Math.tanh(1.6 * Math.sin(phase)) * Math.exp(-11 * t) +
      0.18 * noise() * Math.exp(-210 * t)
    );
  });
  const snare = sample(
    0.26,
    (t) =>
      0.62 *
        Math.sin(tau * (189 * t + 0.8 * (1 - Math.exp(-80 * t)))) *
        Math.exp(-24 * t) +
      noise() * Math.exp(-15 * t),
  );
  let previous = 0;
  const hat = sample(0.21, (t) => {
    const next = noise();
    const high = next - previous;
    previous = next;
    return high * Math.exp(-21 * t);
  });
  const bass = sample(1, (t) => {
    const a = tau * 65.41 * t + 0.11 * (1 - Math.exp(-64 * t));
    const snap = style === "meadow" ? 1.1 : 0.35;
    return Math.tanh(
      1.5 * Math.sin(a) +
        0.32 * Math.sin(2 * a) +
        snap * Math.sin(3 * a) * Math.exp(-6 * t),
    );
  });
  const keys = sample(1, (t) => {
    const a = tau * 261.63 * t;
    let chord = Math.sin(0.996 * a);
    for (let h = 1; h <= 7; h++)
      chord += (Math.sin(a * h) * Math.exp(-1.6 * h * t)) / h;
    return chord * 0.5;
  });
  const lead = sample(1.3, (t) => {
    const a = tau * 523.25 * t + 0.035 * Math.sin(32 * t);
    if (style === "snow")
      return (
        (Math.sin(a) + 0.48 * Math.sin(2.71 * a) * Math.exp(-6 * t)) *
        Math.exp(-3.4 * t)
      );
    if (style === "meadow")
      return (
        Math.tanh(
          Math.sin(a) + 0.48 * Math.sin(2 * a) + 0.25 * Math.sin(3 * a),
        ) *
        Math.min(1, t * 55) *
        Math.exp(-2 * t)
      );
    return (
      (Math.sin(a + 0.8 * Math.exp(-24 * t) * Math.sin(2 * a)) +
        0.39 * Math.sin(2.005 * a) * Math.exp(-10 * t) +
        0.22 * Math.sin(3.008 * a) * Math.exp(-16 * t)) *
      Math.exp(-4.3 * t)
    );
  });
  return { kick, snare, hat, bass, keys, lead };
}

export function createMusic(
  context: AudioContext,
  destination: AudioNode,
  style: PropSet,
) {
  const score = scores[style];
  const band = instruments(context, style);
  const mix = context.createGain();
  mix.gain.value = 0;
  mix.connect(destination);
  const left = context.createStereoPanner();
  const right = context.createStereoPanner();
  left.pan.value = -0.55;
  right.pan.value = 0.55;
  left.connect(mix);
  right.connect(mix);

  function play(
    buffer: AudioBuffer,
    time: number,
    level: number,
    semitones = 0,
    duration = buffer.duration,
    out: AudioNode = mix,
  ) {
    const source = context.createBufferSource();
    source.buffer = buffer;
    source.playbackRate.value = 2 ** (semitones / 12);
    const envelope = context.createGain();
    envelope.gain.setValueAtTime(level, time);
    envelope.gain.setValueAtTime(level, time + duration * 0.8);
    envelope.gain.linearRampToValueAtTime(0, time + duration);
    source.connect(envelope).connect(out);
    source.start(time);
    source.stop(time + duration);
  }

  let phase: MusicPhase = "grid";
  let nextTime = 0;
  let step = 0;

  function schedule(time: number, sixteenth: number) {
    const barNumber = Math.floor(step / 16);
    const beat = step % 16;
    const bar = score.bars[barNumber % score.bars.length];
    if (!bar) return;
    const [root, chord, melody] = bar;
    const lastLap = phase === "final";
    const swing = style === "meadow" && beat % 2 === 1 ? sixteenth * 0.19 : 0;
    const at = time + swing;
    const turnaround = barNumber % 8 === 7;

    if (beat % 4 === 0 || (style === "meadow" && beat === 7))
      play(band.kick, at, 0.24);
    if (beat % 8 === 4 || (turnaround && beat >= 14))
      play(band.snare, at, beat >= 14 ? 0.09 : 0.16);
    if (beat % 2 === 0 || lastLap || beat === 13)
      play(
        band.hat,
        at,
        beat % 4 === 2 ? 0.043 : 0.018,
        (beat % 2) * 4,
        beat % 4 === 2 ? 0.18 : 0.055,
        right,
      );

    const bassIndex = score.bassSteps.indexOf(beat);
    if (bassIndex >= 0) {
      const octave = style !== "snow" && bassIndex % 3 === 1 ? 12 : 0;
      play(
        band.bass,
        at,
        0.11,
        root - 36 + octave,
        sixteenth * (beat % 4 === 0 ? 2.65 : 1.35),
      );
    }
    const accent = score.accents.indexOf(beat);
    if (accent >= 0) {
      chord.forEach((key, i) => {
        if (style === "snow" && i !== accent % chord.length) return;
        play(
          band.keys,
          at + i * 0.004,
          style === "snow" ? 0.094 : 0.047,
          key - 60,
          sixteenth * 1.65,
          i % 2 ? right : left,
        );
      });
    }
    if (phase === "countdown" || phase === "win" || phase === "finish") return;
    const rhythm = score.leadSteps[barNumber % score.leadSteps.length];
    if (!rhythm) return;
    const index = rhythm.indexOf(beat);
    const note = melody[index];
    if (note === undefined) return;
    // Drop into a lower register for the second eight bars, with space for the bass to answer.
    const reply = barNumber % 16 >= 8;
    if (reply && barNumber % 2 === 1 && index > 1) return;
    const pitch = note - 72 - (reply ? 12 : 0);
    const length = Math.min(4, (rhythm[index + 1] ?? 16) - beat) * sixteenth;
    play(band.lead, at, 0.144, pitch, length);
    play(band.lead, at + sixteenth * 3, 0.032, pitch, length, right);
    if (lastLap) play(band.lead, at, 0.043, pitch + 12, length, left);
  }

  return function update(next: MusicPhase, volume: number) {
    const now = context.currentTime;
    if (next !== phase) {
      phase = next;
      if (next !== "final") {
        step = 0;
        nextTime = now + 0.02;
      }
      if (next === "win" || next === "finish") {
        const run = next === "win" ? [0, 4, 7, 12, 16, 19, 24] : [0, 7, 12];
        run.forEach((note, i) =>
          play(
            band.lead,
            nextTime + i * 0.115,
            0.38,
            score.tonic - 72 + note,
            0.6,
          ),
        );
        nextTime += 1.3;
      }
    }
    const quiet =
      phase === "countdown" || phase === "win" || phase === "finish";
    mix.gain.setTargetAtTime(volume * (quiet ? 0.48 : 1), now, 0.035);
    if (phase === "grid" || volume === 0) return;
    const sixteenth = 15 / (score.bpm + (phase === "final" ? 10 : 0));
    // Schedule on the audio clock. Skip the pause gap instead of playing a backlog.
    nextTime = Math.max(nextTime, now);
    while (nextTime < now + 0.2) {
      schedule(nextTime, sixteenth);
      nextTime += sixteenth;
      step++;
    }
  };
}
