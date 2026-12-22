import type { Faction } from "./sector";
import type { Channel } from "./audio";

export type Scene = "title" | "map" | "planning" | "battle" | "combat" | "victory" | "defeat";

// Each bar has a bass note, a three-note pad and four lead notes in MIDI pitches.
interface Theme {
  bpm: number;
  phrasing: number[];
  bars: [number, number, number, number, number, number, number, number][];
}

const themes: Record<Faction, Theme> = {
  terran: {
    bpm: 104,
    phrasing: [0, 3, 6, 12],
    bars: [
      [38, 53, 57, 64, 62, 69, 74, 76],
      [34, 53, 57, 62, 77, 74, 72, 69],
      [41, 52, 57, 60, 65, 72, 76, 79],
      [36, 52, 55, 62, 76, 74, 67, 69],
      [38, 53, 57, 60, 62, 69, 74, 81],
      [34, 53, 57, 62, 79, 77, 74, 72],
      [31, 53, 58, 62, 70, 67, 65, 70],
      [33, 52, 55, 61, 69, 73, 76, 61],
    ],
  },
  scrap: {
    bpm: 119,
    phrasing: [0, 2, 7, 11],
    bars: [
      [31, 50, 55, 58, 67, 70, 73, 74],
      [34, 53, 58, 60, 77, 74, 70, 67],
      [36, 51, 55, 60, 72, 75, 79, 77],
      [31, 50, 55, 58, 74, 73, 70, 67],
      [31, 50, 53, 58, 55, 62, 65, 67],
      [36, 51, 55, 60, 63, 67, 72, 70],
      [39, 51, 55, 58, 70, 75, 74, 67],
      [38, 50, 54, 60, 66, 69, 74, 72],
    ],
  },
  veyra: {
    bpm: 96,
    phrasing: [1, 5, 9, 14],
    bars: [
      [41, 52, 57, 60, 76, 83, 81, 79],
      [43, 52, 59, 62, 74, 81, 79, 71],
      [40, 55, 59, 62, 71, 74, 79, 76],
      [33, 52, 59, 60, 72, 71, 64, 67],
      [38, 53, 57, 64, 65, 69, 76, 74],
      [43, 53, 59, 62, 67, 74, 79, 83],
      [40, 55, 59, 62, 86, 83, 79, 76],
      [33, 55, 60, 64, 79, 76, 72, 69],
    ],
  },
  hollow: {
    bpm: 88,
    phrasing: [0, 6, 8, 15],
    bars: [
      [38, 51, 57, 62, 62, 63, 57, 62],
      [39, 50, 55, 58, 67, 63, 62, 58],
      [38, 53, 56, 62, 56, 57, 65, 63],
      [37, 52, 55, 61, 61, 67, 64, 61],
      [38, 51, 57, 62, 50, 51, 57, 62],
      [34, 50, 53, 58, 65, 70, 65, 62],
      [32, 51, 56, 60, 63, 68, 72, 68],
      [33, 52, 55, 61, 69, 70, 64, 61],
    ],
  },
};

const hz = (note: number) => 440 * 2 ** ((note - 69) / 12);
const arpeggio = [1, 2, 3, 2, 1, 3, 2, 3];

export function scoreStep(channel: Channel, scene: Scene, faction: Faction, step: number, time: number) {
  const { bpm, bars, phrasing } = themes[faction];
  const tick = 15 / bpm;
  const beat = step % 16;
  const bar = Math.floor(step / 16);
  const notes = bars[bar % bars.length]!;
  const combat = scene === "combat";
  const marching = combat || scene === "battle";
  const quiet = scene === "map" || scene === "planning";

  if (beat === 0) {
    for (let i = 1; i <= 3; i++) {
      const pitch = hz(notes[i]!);
      channel.tone("sine", time + 0.036 * i, pitch, tick * 17, quiet ? 0.042 : 0.032, 0.32, pitch, i - 2);
    }
  }
  if (beat === 0 || (marching && (beat === 8 || beat === 11)) || (combat && (beat === 3 || beat === 6 || beat === 14))) {
    const bass = hz(notes[0] + (beat === 11 || beat === 6 ? 12 : 0));
    channel.tone("triangle", time, bass, tick * (marching ? 3 : 15), quiet ? 0.07 : 0.116, 0.014);
  }

  const lead = phrasing.indexOf(beat);
  const response = Math.floor(bar / bars.length) % 2 === 1;
  if (lead >= 0 && (!quiet || (bar + lead) % 2 === 0) && (!response || bar % 2 === 0 || lead > 1)) {
    const melody = hz(notes[4 + lead]! - (response && faction !== "hollow" ? 12 : 0));
    const length = tick * (faction === "scrap" ? 2 : 5);
    channel.tone(faction, time, melody, length, quiet ? 0.04 : 0.067, faction === "hollow" ? 0.14 : 0.018);
    channel.tone("sine", time + tick * 3, melody, length, 0.016, 0.04, melody, lead % 2 ? -1 : 1);
  }

  if (beat % 2 === 0 && (scene === "title" || combat || (scene === "map" && response))) {
    const pitch = hz(notes[arpeggio[beat / 2]!]! + 12);
    channel.tone("triangle", time, pitch, tick * 1.7, quiet ? 0.018 : 0.032);
  }
  if (marching) {
    if (beat === 0 || beat === 8 || (combat && (beat === 6 || beat === 11))) channel.tone("sine", time, 145, 0.22, 0.18, 0.003, 39);
    if (beat === 12 || (combat && beat === 4)) {
      channel.tone("triangle", time, 216, 0.14, 0.064, 0.004, 145);
      channel.noise(time, 0.18, 0.082, 1.15);
    }
    if (beat % 4 === 2 || (combat && bar % 4 === 3 && beat > 12)) channel.noise(time, beat === 14 ? 0.092 : 0.046, 0.031, 1.8);
  }
  return tick;
}

export function finale(channel: Channel, won: boolean, time: number) {
  const notes = won ? [62, 69, 74, 76, 78, 81] : [62, 61, 57, 53, 51, 50];
  const step = won ? 0.135 : 0.235;
  notes.forEach((note, i) => channel.tone(won ? "terran" : "hollow", time + step * i, hz(note), 1.35, 0.09, 0.038));
  channel.tone("triangle", time, hz(38), 2.8, 0.127, 0.04, hz(won ? 50 : 26));
}
