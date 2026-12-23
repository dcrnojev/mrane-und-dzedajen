import { BoxGeometry, CanvasTexture, Mesh, MeshStandardMaterial, Scene, SphereGeometry, SRGBColorSpace, type Vector3 } from "three";
import { isAirborne, standingsOf, type Kart } from "./kart";
import { sampleAt, type Track } from "./track";
import { createWeapons } from "./weapons";

export type ItemKind = "turbo" | "jelly" | "boing" | "rocket" | "leader-rocket" | "laser" | "slowdown";

export const starDurationSeconds = 16;
const starChance = 0.1;

export const itemLabels: Record<ItemKind, string> = {
  boing: "🦘 Boing",
  jelly: "🟢 Jelly",
  laser: "⚡ Laser",
  "leader-rocket": "👑 Hunter",
  rocket: "🎯 Rocket",
  slowdown: "🐌 Slowdown",
  turbo: "🚀 Turbo",
};

/**
 * Something an item (or the slipstream) did to a kart. Launch events name the kart that used the item; "splat",
 * "blasted", "zapped" and "slowed" name the kart it hit.
 */
export type ItemEvent =
  | "pickup"
  | "turbo"
  | "jelly-drop"
  | "boing"
  | "splat"
  | "star"
  | "rocket-launch"
  | "blasted"
  | "laser"
  | "zapped"
  | "slowdown"
  | "slowed"
  | "slingshot";

/** Hears about items, and about the rockets they fire, so sounds and effects can follow. */
export interface ItemListener {
  event(event: ItemEvent, kart: Kart): void;
  explosion(position: Vector3): void;
  rocketFlying(position: Vector3, direction: Vector3): void;
}

export interface Items {
  update(karts: Kart[], elapsedSeconds: number): void;
  use(kart: Kart): void;
}

interface ItemBox {
  baseHeight: number;
  mesh: Mesh;
  respawnAtSeconds: number;
}

interface Jelly {
  expiresAtSeconds: number;
  mesh: Mesh;
}

/**
 * How likely each item is, by race position: the front runner gets defensive items, the back of the pack gets the
 * ones that catch up. Each row is [first place, middle, last places].
 */
const itemOdds: Record<ItemKind, readonly [number, number, number]> = {
  boing: [2, 2, 1],
  jelly: [4, 2, 1],
  laser: [2, 2, 2],
  "leader-rocket": [0, 1, 2.5],
  rocket: [0, 3, 2.5],
  slowdown: [0.5, 1, 2],
  turbo: [3, 2, 2],
};
const slowdownSeconds = 5;
const boxRespawnSeconds = 3;
const jellyLifetimeSeconds = 25;
const pickupDistance = 2.4;
const jellyHitDistance = 2;

export function createItems(scene: Scene, track: Track, listener: ItemListener): Items {
  const onEvent = listener.event;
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
      mesh.position.copy(sample.point).addScaledVector(sample.right, lateral);
      mesh.castShadow = true;
      scene.add(mesh);
      boxes.push({ baseHeight: mesh.position.y + 1.3, mesh, respawnAtSeconds: 0 });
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
  let racers: readonly Kart[] = [];

  const weapons = createWeapons(scene, track, {
    exploded(position, victim) {
      listener.explosion(position);

      if (victim && victim.starSeconds === 0) onEvent("blasted", victim);
    },
    rocketFlying: listener.rocketFlying,
    zapped(victim) {
      if (victim.starSeconds === 0) onEvent("zapped", victim);
    },
  });

  const rollItem = (kart: Kart): ItemKind => {
    const standings = standingsOf(racers, track);
    const place = standings.indexOf(kart);
    const column = place <= 0 ? 0 : place >= standings.length - 2 ? 2 : 1;
    const kinds = Object.keys(itemOdds) as ItemKind[];
    const total = kinds.reduce((sum, kind) => sum + itemOdds[kind][column], 0);
    let roll = Math.random() * total;

    for (const kind of kinds) {
      roll -= itemOdds[kind][column];

      if (roll < 0) return kind;
    }

    return "turbo";
  };

  return {
    update(karts, elapsedSeconds) {
      const deltaSeconds = elapsed === 0 ? 0 : elapsedSeconds - elapsed;
      elapsed = elapsedSeconds;
      racers = karts;
      weapons.update(karts, deltaSeconds);

      boxes.forEach((box, index) => {
        box.mesh.visible = elapsedSeconds >= box.respawnAtSeconds;
        box.mesh.rotation.set(elapsedSeconds * 0.7 + index, elapsedSeconds * 1.3 + index, 0);
        box.mesh.position.y = box.baseHeight + Math.sin(elapsedSeconds * 3 + index) * 0.2;
        const material = box.mesh.material as MeshStandardMaterial;
        material.color.setHSL((elapsedSeconds * 0.3 + index * 0.1) % 1, 0.8, 0.6);
        material.emissive.copy(material.color);

        if (!box.mesh.visible) return;

        const collector = karts.find((kart) => kart.item === null && distanceXZ(kart, box.mesh) < pickupDistance);

        if (!collector) return;

        box.respawnAtSeconds = elapsedSeconds + boxRespawnSeconds;
        if (collector.starSeconds === 0 && collector.finishSeconds === null && Math.random() < starChance) {
          collector.starSeconds = starDurationSeconds;
          collector.spinSeconds = 0;
          onEvent("star", collector);
          return;
        }

        collector.item = rollItem(collector);
        onEvent("pickup", collector);
      });

      for (let index = jellies.length - 1; index >= 0; index--) {
        const jelly = jellies[index]!;
        const wobble = Math.sin(elapsedSeconds * 9 + index) * 0.12;
        jelly.mesh.scale.set(1.3 + wobble, 0.55 - wobble, 1.3 + wobble);

        const victim = karts.find(
          (kart) =>
            kart.starSeconds === 0 && !isAirborne(kart) && kart.spinSeconds === 0 && distanceXZ(kart, jelly.mesh) < jellyHitDistance,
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
            kart.groundHeight + 0.4,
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
        case "rocket": {
          const standings = standingsOf(racers, track);
          const place = standings.indexOf(kart);
          weapons.fireRocket(kart, place > 0 ? (standings[place - 1] ?? null) : null, "chaser");
          onEvent("rocket-launch", kart);
          break;
        }
        case "leader-rocket": {
          const standings = standingsOf(racers, track);
          // First place can't aim at itself, so it goes after whoever is chasing it.
          const target = standings.find((other) => other !== kart && other.finishSeconds === null) ?? null;
          weapons.fireRocket(kart, target, "leader");
          onEvent("rocket-launch", kart);
          break;
        }
        case "laser":
          weapons.fireLaser(kart);
          onEvent("laser", kart);
          break;
        case "slowdown":
          onEvent("slowdown", kart);

          for (const other of racers) {
            if (other === kart || other.finishSeconds !== null || other.starSeconds > 0) continue;

            other.slowSeconds = slowdownSeconds;
            onEvent("slowed", other);
          }
          break;
        case null:
          return;
      }

      kart.item = null;
    },
  };
}

/** Ground distance, or infinity when one is on a bridge and the other on the road beneath it. */
function distanceXZ(kart: Kart, mesh: Mesh): number {
  if (Math.abs(kart.position.y - mesh.position.y) > 3.5) return Infinity;

  return Math.hypot(kart.position.x - mesh.position.x, kart.position.z - mesh.position.z);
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
