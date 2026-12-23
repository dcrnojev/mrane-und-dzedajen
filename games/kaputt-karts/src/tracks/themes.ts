import type { TrackTheme } from "./definition";

export const meadowTheme: TrackTheme = {
  bannerColors: { background: "#ff5a36", text: "#ffffff" },
  crowdColors: ["#ff4757", "#1e90ff", "#2ed573", "#ffa502", "#a55eea", "#ff6bcb", "#ffd21f"],
  flagColors: ["#ff4757", "#ffd21f", "#1e90ff", "#2ed573"],
  fog: { color: "#8fd3ff", far: 520, near: 160 },
  ground: {
    base: "#7cb352",
    specks: ["#8cc45c", "#6da346", "#94cc66", "#5f9a3e"],
  },
  hazard: null,
  kerbColors: ["#ed6161", "#f9f9f9"],
  lightGroundColor: "#5a7d3a",
  name: "Sunny meadow",
  props: "meadow",
  road: {
    base: "#4a4a52",
    specks: ["#55555e", "#3f3f46", "#5e5e66", "#44444b"],
  },
  roadLineColor: "#f2f2f2",
  sky: { horizon: "#8fd3ff", top: "#3f9be8" },
  wallColors: ["#1d1d1d", "#d9342b", "#f2f2f2"],
};

export const coastTheme: TrackTheme = {
  bannerColors: { background: "#1d5fa8", text: "#fff8e1" },
  crowdColors: ["#ff6f61", "#ffd166", "#06d6a0", "#118ab2", "#ef476f", "#ffffff"],
  flagColors: ["#ff6f61", "#ffd166", "#18b6c9", "#06d6a0"],
  fog: { color: "#d4ebf8", far: 900, near: 260 },
  ground: {
    base: "#b9b06a",
    specks: ["#c9bd78", "#a9a35c", "#d8caa8", "#9c9862"],
  },
  hazard: "beach-balls",
  kerbColors: ["#d63a2f", "#f5f1e8"],
  lightGroundColor: "#cbb88f",
  name: "Riviera coast",
  props: "coast",
  road: {
    base: "#55524f",
    specks: ["#5c5955", "#4f4c49", "#625e59", "#595551"],
  },
  roadLineColor: "#f5f1e8",
  sky: { horizon: "#d4ebf8", top: "#2a7be2" },
  wallColors: ["#2a2a2a", "#ff6f61", "#18b6c9"],
};

export const snowTheme: TrackTheme = {
  bannerColors: { background: "#2f6fd6", text: "#ffffff" },
  crowdColors: ["#e63946", "#2f6fd6", "#ffd84d", "#2a9d8f", "#f4a261", "#9b5de5"],
  flagColors: ["#e63946", "#2f6fd6", "#ffd84d", "#f9f9f9"],
  fog: { color: "#d8e4f0", far: 470, near: 130 },
  ground: {
    base: "#dfe7f0",
    specks: ["#f4f8fc", "#cfdae6", "#e9f0f7", "#c3d1e0"],
  },
  hazard: "penguins",
  kerbColors: ["#2f6fd6", "#f9f9f9"],
  lightGroundColor: "#b9c8da",
  name: "Snowy hill",
  props: "snow",
  road: {
    base: "#565e6b",
    specks: ["#646c79", "#4a515d", "#9fb0c4", "#5c6471"],
  },
  roadLineColor: "#ffd84d",
  sky: { horizon: "#d8e4f0", top: "#6f9fd8" },
  wallColors: ["#22262e", "#2f6fd6", "#f2f2f2"],
};

export const hillsTheme: TrackTheme = {
  bannerColors: { background: "#7a3fd1", text: "#fff3c4" },
  crowdColors: ["#ff7a1a", "#7a3fd1", "#ffd23f", "#e84855", "#3bb273", "#ffffff"],
  flagColors: ["#ff7a1a", "#7a3fd1", "#ffd23f", "#3bb273"],
  fog: { color: "#f3d9b8", far: 560, near: 170 },
  ground: {
    base: "#93a64a",
    specks: ["#a3b555", "#83963f", "#b0a64e", "#7b8c3a"],
  },
  hazard: null,
  kerbColors: ["#7a3fd1", "#f6f1e6"],
  lightGroundColor: "#7f8a3c",
  name: "Autumn hills",
  props: "meadow",
  road: {
    base: "#4f4b4f",
    specks: ["#5a5559", "#454146", "#625c60", "#4b474b"],
  },
  roadLineColor: "#ffd23f",
  sky: { horizon: "#f6dcb5", top: "#4d8fe0" },
  wallColors: ["#1f1b22", "#ff7a1a", "#f6f1e6"],
};
