import {
  BoxGeometry,
  CanvasTexture,
  Mesh,
  MeshStandardMaterial,
  Scene,
  SphereGeometry,
  SRGBColorSpace,
} from "three";
import { isAirborne, type Kart } from "./kart";
import { sampleAt, type Track } from "./track";

export type ItemKind = "turbo" | "jelly" | "boing";

export const starDurationSeconds = 16;
const starChance = 0.1;

export const itemLabels: Record<ItemKind, string> = {
  boing: "🦘 Boing",
  jelly: "🟢 Jelly",
  turbo: "🚀 Turbo",
};

export type ItemEvent =
  "pickup" | "turbo" | "jelly-drop" | "boing" | "splat" | "star";

export interface Items {
  update(karts: Kart[], elapsedSeconds: number): void;
  use(kart: Kart): void;
}

interface ItemBox {
  mesh: Mesh;
  respawnAtSeconds: number;
}

interface Jelly {
  expiresAtSeconds: number;
  mesh: Mesh;
}

const itemKinds: readonly ItemKind[] = ["turbo", "jelly", "boing"];
const boxRespawnSeconds = 3;
const jellyLifetimeSeconds = 25;
const pickupDistance = 2.4;
const jellyHitDistance = 2;

export function createItems(
  scene: Scene,
  track: Track,
  onEvent: (event: ItemEvent, kart: Kart) => void,
): Items {
  const boxGeometry = new BoxGeometry(1.4, 1.4, 1.4);
  const boxTexture = questionMarkTexture();
  const boxes: ItemBox[] = [];
  let elapsed = 0;

  for (const rowIndex of track.itemRowIndexes) {
    const sample = sampleAt(track, rowIndex);

    for (const lateral of [-6, -2, 2, 6]) {
      const mesh = new Mesh(
        boxGeometry,
        new MeshStandardMaterial({
          map: boxTexture,
          emissiveMap: boxTexture,
          emissiveIntensity: 0.8,
        }),
      );
      mesh.position
        .copy(sample.point)
        .addScaledVector(sample.right, lateral)
        .setY(1.3);
      mesh.castShadow = true;
      scene.add(mesh);
      boxes.push({ mesh, respawnAtSeconds: 0 });
    }
  }

  const jellyGeometry = new SphereGeometry(1, 20, 14);
  const jellyMaterial = new MeshStandardMaterial({
    color: "#4cd964",
    transparent: true,
    opacity: 0.8,
    roughness: 0.15,
  });
  const jellies: Jelly[] = [];

  return {
    update(karts, elapsedSeconds) {
      elapsed = elapsedSeconds;

      boxes.forEach((box, index) => {
        box.mesh.visible = elapsedSeconds >= box.respawnAtSeconds;
        box.mesh.rotation.set(
          elapsedSeconds * 0.7 + index,
          elapsedSeconds * 1.3 + index,
          0,
        );
        box.mesh.position.y = 1.3 + Math.sin(elapsedSeconds * 3 + index) * 0.2;
        const material = box.mesh.material as MeshStandardMaterial;
        material.color.setHSL(
          (elapsedSeconds * 0.3 + index * 0.1) % 1,
          0.8,
          0.6,
        );
        material.emissive.copy(material.color);

        if (!box.mesh.visible) return;

        const collector = karts.find(
          (kart) =>
            kart.item === null && distanceXZ(kart, box.mesh) < pickupDistance,
        );

        if (!collector) return;

        box.respawnAtSeconds = elapsedSeconds + boxRespawnSeconds;
        if (
          collector.starSeconds === 0 &&
          collector.finishSeconds === null &&
          Math.random() < starChance
        ) {
          collector.starSeconds = starDurationSeconds;
          collector.spinSeconds = 0;
          onEvent("star", collector);
          return;
        }

        collector.item =
          itemKinds[Math.floor(Math.random() * itemKinds.length)]!;
        onEvent("pickup", collector);
      });

      for (let index = jellies.length - 1; index >= 0; index--) {
        const jelly = jellies[index]!;
        const wobble = Math.sin(elapsedSeconds * 9 + index) * 0.12;
        jelly.mesh.scale.set(1.3 + wobble, 0.55 - wobble, 1.3 + wobble);

        const victim = karts.find(
          (kart) =>
            kart.starSeconds === 0 &&
            !isAirborne(kart) &&
            kart.spinSeconds === 0 &&
            distanceXZ(kart, jelly.mesh) < jellyHitDistance,
        );

        if (victim) {
          victim.spinSeconds = 1.1;
          victim.velocity.multiplyScalar(0.45);
          victim.squashVelocity -= 2.5;
          onEvent("splat", victim);
        }

        if (victim || elapsedSeconds > jelly.expiresAtSeconds) {
          scene.remove(jelly.mesh);
          jellies.splice(index, 1);
        }
      }
    },

    use(kart) {
      switch (kart.item) {
        case "turbo":
          kart.boostSeconds = Math.max(kart.boostSeconds, 2);
          onEvent("turbo", kart);
          break;
        case "jelly": {
          const mesh = new Mesh(jellyGeometry, jellyMaterial);
          mesh.position.set(
            kart.position.x - Math.sin(kart.heading) * 3.5,
            0.4,
            kart.position.z - Math.cos(kart.heading) * 3.5,
          );
          mesh.castShadow = true;
          scene.add(mesh);
          jellies.push({
            expiresAtSeconds: elapsed + jellyLifetimeSeconds,
            mesh,
          });
          onEvent("jelly-drop", kart);
          break;
        }
        case "boing":
          kart.verticalSpeed = 17;
          kart.boostSeconds = Math.max(kart.boostSeconds, 0.6);
          kart.squashVelocity += 4;
          onEvent("boing", kart);
          break;
        case null:
          return;
      }

      kart.item = null;
    },
  };
}

function distanceXZ(kart: Kart, mesh: Mesh): number {
  return Math.hypot(
    kart.position.x - mesh.position.x,
    kart.position.z - mesh.position.z,
  );
}

function questionMarkTexture(): CanvasTexture {
  const canvas = document.createElement("canvas");
  canvas.width = 128;
  canvas.height = 128;
  const context = canvas.getContext("2d")!;
  context.fillStyle = "#ffffff";
  context.fillRect(0, 0, 128, 128);
  context.strokeStyle = "#333333";
  context.lineWidth = 10;
  context.strokeRect(5, 5, 118, 118);
  context.fillStyle = "#222222";
  context.font = "bold 96px system-ui, sans-serif";
  context.textAlign = "center";
  context.textBaseline = "middle";
  context.fillText("?", 64, 70);

  const texture = new CanvasTexture(canvas);
  texture.colorSpace = SRGBColorSpace;
  return texture;
}
