import { harbour } from "./harbour";
import { Group, type Matrix4 } from "three";
import propsUrl from "../../assets/sunburn-bay-props.glb";
import { loadModelLibrary, type ModelLibrary } from "../models";
import { poseMatrix } from "../poseMatrix";
import { loadQuality } from "../quality";
import { seededRandom } from "../seededRandom";
import { sampleAt, type Track } from "../track";
import { createIsland, type Island } from "./coastTerrain";
import { rivieraGardens } from "./rivieraGardens";
import { nearVilla } from "./rivieraLayout";
import { rivieraPalms } from "./rivieraPalms";
import { rivieraSea } from "./rivieraSea";
import { rivieraVillage } from "./rivieraVillage";

export async function createCoastScenery(track: Track) {
  const library = await loadModelLibrary(propsUrl);
  const island = createIsland(track);
  const sea = rivieraSea(track, library);
  const root = new Group();
  const marina = harbour(track);
  root.add(
    marina.root,
    island.root,
    sea.root,
    rivieraVillage(library),
    groves(track, island, library),
    rivieraGardens(track),
    rivieraPalms(track),
  );
  return {
    root,
    animate(delta: number) {
      sea.animate(delta);
      marina.animate(delta);
    },
  };
}

function groves(track: Track, island: Island, library: ModelLibrary): Group {
  const root = new Group();
  const random = seededRandom(672);
  const clusters = new Map<string, Matrix4[]>();
  function plant(name: string, x: number, z: number, y: number, size: number, yaw = random() * Math.PI * 2) {
    const matrices = clusters.get(name) ?? [];
    matrices.push(poseMatrix({ position: [x, y, z], rotation: [0, yaw, 0], scale: size }));
    clusters.set(name, matrices);
  }
  const treeCount = loadQuality() === "low" ? 186 : 320;
  for (let i = 0; i < treeCount; i++) {
    const { point, right } = sampleAt(track, random() * track.sampleCount);
    const { x, z } = point.clone().addScaledVector(right, 20 + random() * 42);
    const d = island.inland(x, z);
    if (track.cut.contains({ x, z }, 6) || d < 18 || Math.hypot(x - 14, z - 44) < 14 || nearVilla(x, z, 7)) continue;
    const y = island.heightAt(x, z);
    const kind = i % 3 === 0 ? "umbrella_pine" : i % 3 === 1 ? "cypress" : "shrub";
    plant(kind + "_" + (1 + (i % 2)), x, z, y - 0.42, 0.65 + random() * 0.72);
  }
  for (const [i, sample] of track.samples.entries()) {
    if (i % 13 !== 0) continue;
    const { x, z } = sample.point.clone().addScaledVector(sample.right, 16.9);
    if (track.cut.contains({ x, z }, 5) || Math.hypot(x - 14, z - 44) < 15) continue;
    plant("shrub_" + (1 + (i % 2)), x, z, island.heightAt(x, z) - 0.25, 1.3 + random() * 0.8);
  }
  for (const [name, matrices] of clusters) root.add(library.instanced(name, matrices));
  return root;
}
