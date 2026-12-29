import { BoxGeometry, Group, Mesh, MeshStandardMaterial, RepeatWrapping, Vector3 } from "three";
import { canvasTexture } from "./canvasTexture";
import type { Track } from "./track";
import type { Kart } from "./kart";
import type { PropSet } from "./tracks";

const bends: Record<PropSet, [number, number]> = { meadow: [465, 592], snow: [630, 720], coast: [716, 810] };
const width = 8;
export function buildCut(samples: Track["samples"], style: PropSet) {
  const [from, to] = bends[style];
  const start = samples[from]!.point.clone().addScaledVector(samples[from]!.right, 4);
  const end = samples[to]!.point.clone().addScaledVector(samples[to]!.right, 4);
  const forward = end.clone().sub(start);
  const length = forward.length();
  forward.normalize();
  const right = new Vector3(-forward.z, 0, forward.x);
  function distance(pos: { x: number; z: number }) {
    return (pos.x - start.x) * forward.x + (pos.z - start.z) * forward.z;
  }
  function side(pos: { x: number; z: number }) {
    return (pos.x - start.x) * right.x + (pos.z - start.z) * right.z;
  }
  function contains(pos: { x: number; z: number }, margin = 0) {
    const d = distance(pos);
    return d >= -margin && d <= length + margin && Math.abs(side(pos)) <= width / 2 + margin;
  }
  return { from, to, start, end, forward, right, length, side, distance, contains };
}
export function shortcutTarget(track: Track, kart: Kart) {
  const cut = track.cut;
  if (kart.trackIndex < cut.from - 32 || kart.trackIndex > cut.to - 6) return null;
  const d = cut.distance(kart.position);
  if (d > 10 && !cut.contains(kart.position, 3)) return null;
  return cut.start.clone().addScaledVector(cut.forward, Math.min(cut.length, Math.max(0, d + 16)));
}
export function shortcutMesh(track: Track) {
  const cut = track.cut;
  const group = new Group();
  const snow = track.theme.props === "snow";
  const coast = track.theme.props === "coast";
  const map = canvasTexture(128, 256, (c) => {
    c.fillStyle = snow ? "#92c4dd" : coast ? "#e9b288" : "#dba869";
    c.fillRect(0, 0, 128, 256);
    c.fillStyle = "rgba(50,22,18,.15)";
    for (let i = 0; i < 256; i += 16) c.fillRect(0, i, 128, 1);
    for (let x of [0, 122]) {
      c.fillStyle = "#fff6d7";
      c.fillRect(x, 0, 6, 256);
      c.fillStyle = snow ? "#2779b0" : "#ee6749";
      c.fillRect(x, 0, 6, 128);
    }
    c.fillStyle = "#fff2b0";
    c.beginPath();
    c.moveTo(24, 118);
    c.lineTo(64, 143);
    c.lineTo(104, 118);
    c.lineTo(104, 134);
    c.lineTo(64, 159);
    c.lineTo(24, 134);
    c.fill();
  });
  map.wrapT = RepeatWrapping;
  map.repeat.y = Math.round(cut.length / 14);
  const floor = new Mesh(new BoxGeometry(width, 0.28, cut.length), new MeshStandardMaterial({ map }));
  floor.position.z = cut.length / 2;
  floor.position.y = -0.093;
  floor.receiveShadow = true;
  group.add(floor);
  group.position.copy(cut.start);
  group.rotation.y = Math.atan2(cut.forward.x, cut.forward.z);
  const edge = new MeshStandardMaterial({ color: snow ? "#3773b7" : coast ? "#d68054" : "#689e3c" });
  const railLength = cut.length * (coast ? 0.48 : 0.31);
  const rail = new Mesh(new BoxGeometry(0.44, 1.05, railLength), edge);
  rail.position.set(4.15, 0.5, cut.length / 2);
  group.add(rail);
  if (snow) {
    const hurdle = new Mesh(new BoxGeometry(width, 0.9, 1.3), new MeshStandardMaterial({ color: "#f15732" }));
    hurdle.position.set(0, 0.42, 17);
    group.add(hurdle);
  }
  return group;
}
