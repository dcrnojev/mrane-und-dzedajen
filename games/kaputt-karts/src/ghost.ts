import { MathUtils, Mesh, type Group, type Material } from "three";
import type { Kart } from "./kart";

export type Replay = { time: number; frames: number[] };
const stride = 6;
const frequency = 10;
const prefix = "kaputt-karts.ghost.";
export function loadReplay(key: string): Replay | null {
  try {
    const r = JSON.parse(localStorage.getItem(prefix + key) ?? "null");
    if (
      !r ||
      !Number.isFinite(r.time) ||
      r.time <= 0 ||
      r.time > 600 ||
      !Array.isArray(r.frames) ||
      r.frames.length < stride * 2 ||
      r.frames.length % stride ||
      !r.frames.every(Number.isFinite)
    )
      return null;
    return r;
  } catch {
    return null;
  }
}
export function saveBestReplay(key: string, replay: Replay) {
  const previous = loadReplay(key);
  if (previous && previous.time <= replay.time) return true;
  if (replay.time >= 600) return false;
  try {
    localStorage.setItem(prefix + key, JSON.stringify(replay));
    return true;
  } catch {
    return false;
  }
}
export function recordFrame(frames: number[], time: number, kart: Kart) {
  if (frames.length >= stride * frequency * 600 || time * frequency < frames.length / stride) return;
  const { position, rotation } = kart.model.root;
  for (const n of [position.x, position.y, position.z, rotation.x, rotation.y, rotation.z]) frames.push(Math.round(n * 100));
}
export function ghostDriver(model: Group, replay: Replay) {
  const materials = new Map<Material, Material>();
  model.traverse((part) => {
    if (!(part instanceof Mesh)) return;
    const original: Material = part.material;
    if (!materials.has(original)) {
      const mat = original.clone();
      mat.transparent = true;
      mat.depthWrite = false;
      mat.opacity = 0.36;
      materials.set(original, mat);
    }
    part.castShadow = false;
    part.material = materials.get(original)!;
  });
  const data = replay.frames;
  return (seconds: number) => {
    const f = seconds * frequency;
    const i = Math.floor(f) * stride;
    model.visible = i + stride < data.length && seconds < replay.time;
    if (!model.visible) return;
    const value = (j: number) => {
      const a = data[i + j]! / 100,
        b = data[i + stride + j]! / 100;
      if (j < 3) return MathUtils.lerp(a, b, f % 1);
      return a + Math.atan2(Math.sin(b - a), Math.cos(b - a)) * (f % 1);
    };
    model.position.set(value(0), value(1), value(2));
    model.rotation.set(value(3), value(4), value(5), "YXZ");
  };
}
