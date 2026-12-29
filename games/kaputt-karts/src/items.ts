import { BoxGeometry, Mesh, MeshStandardMaterial, type Object3D, type Scene, type Vector3 } from "three";
import { canvasTexture } from "./canvasTexture";
import { createItemModels } from "./itemModels";
import { isAirborne, raceProgress, type Kart } from "./kart";
import { lateralOffset, sampleAt, type Track } from "./track";

export const itemLabels = {
  boing: "🦘 Boing",
  jelly: "🟢 Jelly",
  turbo: "🔥 Turbo",
  shield: "🛡️ Shield",
  magnet: "🧲 Magnet",
  rocket: "🚀 Rocket",
  oil: "🛢️ Oil",
  emp: "⚡ EMP",
  tornado: "🌪️ Tornado",
};
export type ItemKind = keyof typeof itemLabels;
export type ItemEvent = Exclude<ItemKind, "jelly"> | "pickup" | "jelly-drop" | "splat" | "star" | "shield-break" | "blast" | "slip";

export const starDurationSeconds = 16;
export const empRadius = 21;
const boxRespawnSeconds = 3;
const pickupDistance = 2.4;
const spinSeconds = Math.PI / 7;

export interface Items {
  boxes: readonly ItemBox[];
  traps: readonly Trap[];
  update(karts: Kart[], elapsedSeconds: number): void;
  use(kart: Kart, karts: Kart[]): void;
}

interface ItemBox {
  mesh: Mesh<BoxGeometry, MeshStandardMaterial>;
  home: Vector3;
  respawnAtSeconds: number;
}

interface Trap {
  kind: "oil" | "jelly";
  expiresAtSeconds: number;
  mesh: Object3D;
}

interface Projectile {
  mesh: Object3D;
  expiresAtSeconds: number;
  lateral: number;
  progress: number;
  owner: Kart;
  target: Kart | null;
  hits: Set<Kart>;
}

// Front, midfield, back. Leaders get defensive items, chasers get more ways to close the gap.
const odds: [ItemKind | "star", number, number, number][] = [
  ["shield", 22, 13, 7],
  ["oil", 20, 10, 3],
  ["jelly", 21, 9, 3],
  ["magnet", 9, 10, 8],
  ["boing", 12, 11, 9],
  ["turbo", 8, 15, 24],
  ["emp", 6, 10, 8],
  ["rocket", 0, 10, 17],
  ["tornado", 0, 8, 14],
  ["star", 2, 4, 7],
];

export function rollItem(place: number, count: number, roll: number): ItemKind | "star" {
  const column = place === 1 ? 1 : place > (count * 2) / 3 ? 3 : 2;
  let left = roll * 100;
  for (const row of odds) {
    left -= row[column];
    if (left < 0) return row[0];
  }
  return "turbo";
}

export function createItems(scene: Scene, track: Track, onEvent: (event: ItemEvent, kart: Kart) => void): Items {
  const model = createItemModels(scene);
  const boxes = createBoxes(scene, track);
  const traps: Trap[] = [];
  const shots: Projectile[] = [];
  const pulses: { mesh: Object3D; start: number }[] = [];
  const shields = new Map<Kart, Object3D>();
  const magnets = new Map<Kart, Object3D>();
  let elapsed = 0;

  function blocked(kart: Kart) {
    if (kart.starSeconds > 0 || kart.finishSeconds !== null) return true;
    if (!kart.shield) return false;
    kart.shield = false;
    onEvent("shield-break", kart);
    return true;
  }

  function collect(kart: Kart, karts: Kart[]) {
    let place = 1;
    for (const rival of karts) if (raceProgress(rival, track) > raceProgress(kart, track)) place++;
    const prize = rollItem(place, karts.length, Math.random());
    if (prize === "star" && kart.starSeconds === 0) {
      kart.starSeconds = starDurationSeconds;
      kart.spinSeconds = kart.empSeconds = kart.oilSeconds = 0;
      onEvent("star", kart);
      return;
    }
    kart.item = prize === "star" || (prize === "shield" && kart.shield) || (prize === "magnet" && kart.magnetSeconds > 0) ? "turbo" : prize;
    onEvent("pickup", kart);
  }

  function updateBoxes(karts: Kart[], delta: number) {
    boxes.forEach(({ mesh, home, respawnAtSeconds }, index) => {
      mesh.visible = elapsed >= respawnAtSeconds;
      if (!mesh.visible) return;
      mesh.rotation.set(elapsed * 0.7 + index, elapsed * 1.3 + index, 0);
      mesh.material.color.setHSL((elapsed * 0.3 + index * 0.1) % 1, 0.8, 0.6);
      mesh.material.emissive.copy(mesh.material.color);
      let nearest = 19;
      let magnet: Kart | undefined;
      for (const kart of karts) {
        if (kart.finishSeconds !== null || kart.item) continue;
        const distance = Math.hypot(kart.position.x - mesh.position.x, kart.position.z - mesh.position.z);
        if (distance < pickupDistance) {
          collect(kart, karts);
          mesh.visible = false;
          mesh.position.copy(home);
          boxes[index]!.respawnAtSeconds = elapsed + boxRespawnSeconds;
          return;
        }
        if (kart.magnetSeconds > 0 && distance < nearest) {
          nearest = distance;
          magnet = kart;
        }
      }
      if (magnet) mesh.position.lerp(magnet.position, Math.min(1, (delta * 95) / nearest));
      else mesh.position.lerp(home, Math.min(1, delta * 9));
      mesh.position.y = 1.3 + Math.sin(elapsed * 3 + index) * 0.2;
    });
  }

  function updateTraps(karts: Kart[]) {
    for (let index = traps.length - 1; index >= 0; index--) {
      const trap = traps[index]!;
      const { mesh, kind } = trap;
      if (elapsed >= trap.expiresAtSeconds) {
        mesh.visible = false;
        traps.splice(index, 1);
        continue;
      }
      if (kind === "jelly") {
        const wobble = Math.sin(elapsed * 9 + index) * 0.12;
        mesh.scale.set(1.3 + wobble, 0.55 - wobble, 1.3 + wobble);
      }
      const victim = karts.find(
        (kart) =>
          kart.finishSeconds === null &&
          !isAirborne(kart) &&
          !kart.spinSeconds &&
          !kart.starSeconds &&
          Math.hypot(kart.position.x - mesh.position.x, kart.position.z - mesh.position.z) < (kind === "oil" ? 2.65 : 2),
      );
      if (victim && !blocked(victim)) {
        if (kind === "oil") {
          victim.oilSeconds = 1.7;
          victim.velocity.addScaledVector(sampleAt(track, victim.trackIndex).right, victim.steer > 0 ? 13 : -13);
          onEvent("slip", victim);
        } else {
          victim.spinSeconds = spinSeconds * 2;
          victim.velocity.multiplyScalar(0.45);
          victim.squashVelocity -= 2.5;
          onEvent("splat", victim);
        }
      }
      if (victim) {
        mesh.visible = false;
        traps.splice(index, 1);
      }
    }
  }

  function advance(shot: Projectile, karts: Kart[], delta: number): boolean {
    const { mesh, target } = shot;
    if (elapsed >= shot.expiresAtSeconds || (target && target.finishSeconds !== null)) return false;
    const previous = shot.progress;
    shot.progress += (delta * (target ? 100 : 75)) / track.length;
    const road = sampleAt(track, shot.progress * track.sampleCount);
    const remaining = target ? (raceProgress(target, track) - shot.progress) * track.length : Infinity;
    if (target) {
      const offset = lateralOffset(track, target.position, target.trackIndex);
      shot.lateral += (offset - shot.lateral) * Math.min(1, delta * 9);
      mesh.rotation.set(0, Math.atan2(road.forward.x, road.forward.z), elapsed * 7);
    } else {
      shot.lateral *= Math.exp(-delta * 3);
      mesh.rotation.y = elapsed * 12;
    }
    mesh.position.copy(road.point).addScaledVector(road.right, shot.lateral);
    if (target) {
      mesh.position.y = 1.35;
      mesh.position.lerp(target.position, Math.max(0, Math.min(1, 1 - remaining / 14)));
      mesh.position.y += 0.8;
    }

    for (const rival of karts) {
      if (rival === shot.owner || (target && rival !== target) || shot.hits.has(rival)) continue;
      const progress = raceProgress(rival, track);
      if (target ? remaining > 1.6 : progress < previous || progress > shot.progress + 4 / track.length) continue;
      if (!target && Math.abs(lateralOffset(track, rival.position, rival.trackIndex) - shot.lateral) > 5) continue;
      shot.hits.add(rival);
      if (!blocked(rival)) {
        rival.velocity.multiplyScalar(target ? 0.55 : 0.72);
        rival.spinSeconds = spinSeconds;
        rival.impactStrength = 0.8;
        if (!target) {
          rival.verticalSpeed = 11;
          rival.velocity.addScaledVector(road.right, lateralOffset(track, rival.position, rival.trackIndex) > 0 ? 11 : -11);
        }
        onEvent("blast", rival);
      }
      if (target) return false;
    }
    return true;
  }

  function updateAura(kart: Kart, kind: "shield" | "magnet", active: boolean) {
    const auras = kind === "shield" ? shields : magnets;
    const aura = auras.get(kart);
    if (!active || kart.finishSeconds !== null) {
      if (aura) aura.visible = false;
      auras.delete(kart);
      return;
    }
    const node = aura ?? model(kind);
    auras.set(kart, node);
    node.position.copy(kart.position);
    node.position.y += kind === "shield" ? 1.05 : 0.5 + Math.sin(elapsed * 7) * 0.23;
    node.rotation.y = elapsed * 5;
  }

  return {
    boxes,
    traps,
    update(karts, elapsedSeconds) {
      const delta = Math.max(0, elapsedSeconds - elapsed);
      elapsed = elapsedSeconds;
      updateBoxes(karts, delta);
      updateTraps(karts);
      for (let index = shots.length - 1; index >= 0; index--) {
        const shot = shots[index]!;
        if (!advance(shot, karts, delta)) {
          shot.mesh.visible = false;
          shots.splice(index, 1);
        }
      }
      for (let index = pulses.length - 1; index >= 0; index--) {
        const { mesh, start } = pulses[index]!;
        mesh.scale.setScalar(empRadius * Math.min(1, (elapsed - start) / 0.38));
        if (elapsed - start > 0.38) {
          mesh.visible = false;
          pulses.splice(index, 1);
        }
      }
      for (const kart of karts) {
        kart.magnetSeconds = Math.max(0, kart.magnetSeconds - delta);
        kart.empSeconds = Math.max(0, kart.empSeconds - delta);
        kart.oilSeconds = Math.max(0, kart.oilSeconds - delta);
        updateAura(kart, "shield", kart.shield);
        updateAura(kart, "magnet", kart.magnetSeconds > 0);
      }
    },

    use(kart, karts) {
      if (kart.finishSeconds !== null || kart.item === null) return;
      const kind = kart.item;
      switch (kind) {
        case "turbo":
          kart.boostSeconds = Math.max(kart.boostSeconds, 2);
          break;
        case "jelly":
        case "oil": {
          const mesh = model(kind);
          mesh.position.set(
            kart.position.x - Math.sin(kart.heading) * 3.5,
            kind === "oil" ? 0.09 : 0.4,
            kart.position.z - Math.cos(kart.heading) * 3.5,
          );
          mesh.rotation.y = kart.heading;
          traps.push({ kind, expiresAtSeconds: elapsed + 25, mesh });
          break;
        }
        case "boing":
          kart.verticalSpeed = 17;
          kart.boostSeconds = Math.max(kart.boostSeconds, 0.6);
          kart.squashVelocity += 4;
          break;
        case "shield":
          kart.shield = true;
          break;
        case "magnet":
          kart.magnetSeconds = 7;
          break;
        case "emp": {
          const mesh = model("emp");
          mesh.position.copy(kart.position).setY(0.55);
          pulses.push({ mesh, start: elapsed });
          for (const rival of karts) {
            if (rival === kart || rival.position.distanceToSquared(kart.position) > empRadius ** 2 || blocked(rival)) continue;
            rival.empSeconds = 1.6;
            rival.boostSeconds = 0;
            onEvent("blast", rival);
          }
          break;
        }
        case "rocket":
        case "tornado": {
          const progress = raceProgress(kart, track);
          let target: Kart | null = null;
          if (kind === "rocket") {
            for (const rival of karts) {
              if (rival.finishSeconds !== null || raceProgress(rival, track) <= progress) continue;
              if (!target || raceProgress(rival, track) < raceProgress(target, track)) target = rival;
            }
            if (!target) return;
          }
          const mesh = model(kind);
          shots.push({
            mesh,
            target,
            owner: kart,
            progress,
            lateral: lateralOffset(track, kart.position, kart.trackIndex),
            expiresAtSeconds: elapsed + (target ? 7 : 1.8),
            hits: new Set(),
          });
          break;
        }
      }
      onEvent(kind === "jelly" ? "jelly-drop" : kind, kart);
      kart.item = null;
    },
  };
}

function createBoxes(scene: Scene, track: Track): ItemBox[] {
  const geometry = new BoxGeometry(1.4, 1.4, 1.4);
  const texture = canvasTexture(128, 128, (context) => {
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
  });
  const boxes: ItemBox[] = [];
  for (const rowIndex of track.itemRowIndexes) {
    const sample = sampleAt(track, rowIndex);
    for (const lateral of [-6, -2, 2, 6]) {
      const mesh = new Mesh(geometry, new MeshStandardMaterial({ map: texture, emissiveMap: texture, emissiveIntensity: 0.8 }));
      mesh.position.copy(sample.point).addScaledVector(sample.right, lateral).setY(1.3);
      mesh.castShadow = true;
      scene.add(mesh);
      boxes.push({ mesh, home: mesh.position.clone(), respawnAtSeconds: 0 });
    }
  }
  return boxes;
}
