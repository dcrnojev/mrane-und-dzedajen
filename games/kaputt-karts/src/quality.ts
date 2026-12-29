import { readSetting, writeSetting } from "./storage";
export type Quality = "low" | "medium" | "high";

export const qualityLevels: readonly Quality[] = ["low", "medium", "high"];

export interface QualitySettings {
  bloom: boolean;
  maxPixelRatio: number;
  /** The cloud panorama is generated once when the track loads. */
  cloudScale: number;
  /** `null` turns shadows off. */
  shadowMapSize: number | null;
}

export const qualitySettings: Record<Quality, QualitySettings> = {
  low: { bloom: false, maxPixelRatio: 1, cloudScale: 0.5, shadowMapSize: null },
  medium: { bloom: true, maxPixelRatio: 1.5, cloudScale: 1, shadowMapSize: 1024 },
  high: { bloom: true, maxPixelRatio: 2, cloudScale: 1, shadowMapSize: 2048 },
};

const storageKey = "kaputt-karts.quality";
const smallScreenPixels = 600;
const lowEndCores = 4;
const highEndCores = 8;

/** The player's saved choice, or a guess from the device when they never picked one. */
export function loadQuality(): Quality {
  const saved = readSetting(storageKey);
  return qualityLevels.find((level) => level === saved) ?? detectQuality();
}

export function saveQuality(quality: Quality): void {
  writeSetting(storageKey, quality);
}

function detectQuality(): Quality {
  const cores = navigator.hardwareConcurrency;

  if (Math.min(screen.width, screen.height) < smallScreenPixels || cores <= lowEndCores) return "low";

  return cores >= highEndCores ? "high" : "medium";
}
