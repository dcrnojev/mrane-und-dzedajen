import type { TrackTheme } from "./definition";

export const meadowTheme: TrackTheme = {
  bannerColors: { background: "#ff5a36", text: "#ffffff" },
  crowdColors: ["#ff4757", "#1e90ff", "#2ed573", "#ffa502", "#a55eea", "#ff6bcb", "#ffd21f"],
  flagColors: ["#ff4757", "#ffd21f", "#1e90ff", "#2ed573"],
  fog: { color: "#b4e7fc", far: 790, near: 100 },
  ground: {
    base: "#7cb352",
    specks: ["#8cc45c", "#6da346", "#94cc66", "#5f9a3e"],
  },
  hazard: "ducks",
  kerbColors: ["#ed6161", "#f9f9f9"],
  lightGroundColor: "#5a7d3a",
  name: "Sunny meadow",
  props: "meadow",
  roadColor: "#4a4a52",
  roadLineColor: "#f2f2f2",
  sky: { horizon: "#b4e7fc", top: "#1674dc" },
  wallColors: ["#1d1d1d", "#d9342b", "#f2f2f2"],
};

export const coastTheme: TrackTheme = {
  bannerColors: { background: "#1d5fa8", text: "#fff8e1" },
  crowdColors: ["#ff6f61", "#ffd166", "#06d6a0", "#118ab2", "#ef476f", "#ffffff"],
  flagColors: ["#ff6f61", "#ffd166", "#18b6c9", "#06d6a0"],
  fog: { color: "#99d6ff", far: 610, near: 78 },
  ground: {
    base: "#b9b06a",
    specks: ["#c9bd78", "#a9a35c", "#d8caa8", "#9c9862"],
  },
  hazard: "beach-balls",
  kerbColors: ["#d63a2f", "#f5f1e8"],
  lightGroundColor: "#b59e89",
  name: "Riviera coast",
  props: "coast",
  roadColor: "#55524f",
  roadLineColor: "#f5f1e8",
  sky: { horizon: "#99d6ff", top: "#0059dc" },
  wallColors: ["#2a2a2a", "#ff6f61", "#18b6c9"],
};

export const snowTheme: TrackTheme = {
  bannerColors: { background: "#2f6fd6", text: "#ffffff" },
  crowdColors: ["#e63946", "#2f6fd6", "#ffd84d", "#2a9d8f", "#f4a261", "#9b5de5"],
  flagColors: ["#e63946", "#2f6fd6", "#ffd84d", "#f9f9f9"],
  fog: { color: "#cedff8", far: 850, near: 90 },
  ground: {
    base: "#dfe7f0",
    specks: ["#f4f8fc", "#cfdae6", "#e9f0f7", "#c3d1e0"],
  },
  hazard: "penguins",
  kerbColors: ["#2f6fd6", "#f9f9f9"],
  lightGroundColor: "#b9c8da",
  name: "Snowy hill",
  props: "snow",
  roadColor: "#565e6b",
  roadLineColor: "#ffd84d",
  sky: { horizon: "#d8ebff", top: "#3460bd" },
  wallColors: ["#22262e", "#2f6fd6", "#f2f2f2"],
};
