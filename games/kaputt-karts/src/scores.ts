import type { PropSet } from "./tracks";

// MIDI pitches. Each melody follows its bar's sixteenth-note positions.
type Bar = [bass: number, chord: number[], melody: number[]];

export interface Score {
  bpm: number;
  tonic: number;
  bars: Bar[];
  leadSteps: number[][];
  bassSteps: number[];
  accents: number[];
}

export const scores: Record<PropSet, Score> = {
  // Sunburn Bay: syncopated keys and a plucked, answering melody.
  coast: {
    bpm: 128,
    tonic: 62,
    bars: [
      [43, [54, 59, 62, 69], [74, 78, 81, 83, 81]],
      [45, [55, 59, 61, 64], [76, 73, 71, 73, 76]],
      [38, [54, 57, 61, 64], [78, 76, 74, 69, 74, 76]],
      [35, [54, 57, 62, 66], [78, 81, 83, 81, 78]],
      [43, [54, 59, 62, 69], [74, 78, 81, 83, 86]],
      [45, [55, 59, 61, 64], [85, 83, 81, 76, 73]],
      [42, [57, 61, 64, 69], [73, 76, 78, 81, 78, 76]],
      [35, [54, 57, 62, 66], [74, 71, 69, 71, 73]],
    ],
    leadSteps: [
      [2, 6, 9, 12, 15],
      [2, 6, 10, 12, 14],
      [0, 5, 6, 10, 12, 14],
      [0, 3, 6, 11, 12],
    ],
    bassSteps: [0, 3, 6, 8, 10, 12, 15],
    accents: [2, 6, 9, 14],
  },
  // Duckpond Park: short brass calls over a skipping bass line.
  meadow: {
    bpm: 116,
    tonic: 60,
    bars: [
      [36, [52, 55, 57, 62], [67, 72, 76, 79, 76]],
      [41, [52, 57, 60, 67], [77, 76, 72, 69]],
      [38, [53, 57, 60, 64], [65, 69, 72, 76, 74]],
      [43, [53, 59, 62, 69], [71, 74, 67, 71]],
      [36, [52, 55, 57, 62], [72, 76, 79, 81, 79]],
      [33, [55, 60, 64, 67], [76, 72, 69, 67]],
      [38, [53, 57, 60, 64], [65, 69, 72, 74, 77]],
      [43, [53, 59, 62, 69], [76, 74, 71, 67]],
    ],
    leadSteps: [
      [0, 3, 6, 8, 11],
      [2, 5, 8, 14],
    ],
    bassSteps: [0, 3, 5, 8, 11, 14],
    accents: [3, 7, 10, 14],
  },
  // Frostbite Pass: ringing minor-key figures over a straight dance beat.
  snow: {
    bpm: 144,
    tonic: 64,
    bars: [
      [40, [55, 59, 62, 66], [76, 83, 79, 78, 76]],
      [36, [55, 59, 64, 67], [72, 79, 83, 84]],
      [43, [55, 59, 62, 69], [83, 81, 79, 74, 76]],
      [38, [54, 57, 62, 64], [78, 76, 74, 71]],
      [40, [55, 59, 62, 66], [76, 83, 86, 90, 86]],
      [36, [55, 59, 64, 67], [84, 83, 79, 76]],
      [33, [55, 60, 64, 69], [81, 84, 83, 79, 76]],
      [38, [54, 57, 62, 64], [78, 81, 74, 78]],
    ],
    leadSteps: [
      [0, 4, 7, 10, 14],
      [0, 6, 10, 12],
    ],
    bassSteps: [2, 6, 10, 14],
    accents: [0, 3, 6, 9, 12, 15],
  },
};
