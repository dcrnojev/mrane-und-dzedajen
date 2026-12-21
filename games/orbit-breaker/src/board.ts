import { Battle, Ship, along, fleet, laneLength, route, type Effect, type Point, type Station, type Unit } from "./battle";
import { clouds, cores, fragments, stars, stationFrames, vessels, worlds } from "./art";
export const blue = "#52f5ff",
  red = "#ff526d";
const shipWidths = [24, 37, 60];
const fragmentOffsets = [
  [-21, -8, 6],
  [13, -17, 5],
  [19, 9, 8],
  [-11, 18, 4],
] as const;

export class Board {
  private g: CanvasRenderingContext2D;
  private sx = 1;
  private sy = 1;
  private scale = 1;
  private builds = new WeakMap<Station, { level: number; start: number }>();
  constructor(canvas: HTMLCanvasElement) {
    this.g = canvas.getContext("2d")!;
    const resize = () => {
      const ratio = Math.min(devicePixelRatio, 2);
      canvas.width = Math.round(canvas.clientWidth * ratio);
      canvas.height = Math.round(canvas.clientHeight * ratio);
      this.sx = canvas.width / 1200;
      this.sy = canvas.height / 550;
      this.scale = Math.min(this.sx, this.sy);
      this.g.imageSmoothingEnabled = false;
      canvas.parentElement!.style.setProperty("--u", String(this.scale / ratio) + "px");
    };
    resize();
    new ResizeObserver(resize).observe(canvas);
  }
  private sprite(image: HTMLCanvasElement, p: Point, w: number, angle = 0) {
    const g = this.g;
    g.save();
    g.translate(this.sx * p.x, this.sy * p.y);
    g.rotate(angle);
    g.scale(this.scale, this.scale);
    const h = (w * image.height) / image.width;
    g.drawImage(image, -w / 2, -h / 2, w, h);
    g.restore();
  }
  private glow(p: Point, r: number, color: string) {
    const g = this.g,
      x = p.x * this.sx,
      y = p.y * this.sy;
    r *= this.scale;
    const grad = g.createRadialGradient(x, y, 0, x, y, r);
    grad.addColorStop(0, color);
    grad.addColorStop(1, color.slice(0, 7) + "00");
    g.fillStyle = grad;
    g.fillRect(x - r, y - r, 2 * r, 2 * r);
  }
  private bar(unit: Unit, y: number, w: number) {
    const g = this.g;
    g.save();
    g.translate(unit.x * this.sx, unit.y * this.sy);
    g.scale(this.scale, this.scale);
    g.fillStyle = "#090d25";
    g.fillRect(-w / 2 - 2, y - 2, w + 4, 9);
    g.fillStyle = "#443955";
    g.fillRect(-w / 2, y, w, 5);
    g.fillStyle = unit.side === 1 ? blue : red;
    g.fillRect(-w / 2, y, (w * unit.hp) / unit.maxHp, 5);
    g.restore();
  }
  private engines(ship: Ship, angle: number, pixel: number, time: number) {
    const g = this.g;
    const age = time - ship.deployedAt;
    const color = ship.side === 1 ? blue : red;
    g.save();
    g.translate(this.sx * ship.x, this.sy * ship.y);
    g.rotate(angle);
    g.scale(pixel, pixel);
    if (ship.hull === fleet[0]) {
      const reach = 5 + Math.round(2 * Math.sin(age * 24 + ship.offset));
      g.fillStyle = color + "66";
      g.fillRect(-6, -1.5, -reach - 2, 3);
      g.fillStyle = color;
      g.fillRect(-6, -0.5, -reach, 1);
      g.restore();
      return;
    }
    const flare = Math.sin(Math.PI * Math.min(1, age / 2.4));
    const length = Math.round(6 + 13 * flare + 1.5 * Math.sin(age * 5));
    // Work in sprite pixels so each jet stays aligned with its nozzle through turns.
    for (const y of [-6, 0, 6]) {
      const reach = y === 0 ? length : Math.round(length * 0.7);
      g.fillStyle = color + "50";
      g.fillRect(-17, y - 3.5, -reach, 7);
      g.fillStyle = color;
      g.fillRect(-17, y - 1.5, -Math.round(reach * 0.75), 3);
      g.fillStyle = "#fff";
      g.fillRect(-17, y - 0.5, -Math.round(reach * 0.5), 1);
    }
    g.fillStyle = Math.sin(age * 4) > 0.5 ? "#fffac1" : "#ffae32";
    for (const y of [-10.5, 8.5]) g.fillRect(-8, y, 2, 2);
    g.restore();
  }
  private terrain(t: Station, index: number, time: number) {
    const p = t.site;
    const pixel = p.radius / (p.kind === "Planet" ? 24 : p.kind === "Moon" ? 18 : 16);
    this.sprite(worlds[index]!, p, pixel * 86);
    if (index === 0) this.sprite(clouds[Math.floor(time * 6) % clouds.length]!, p, pixel * 48);
    if (p.kind !== "Asteroid") return;
    const g = this.g;
    for (const [i, [x, y, w]] of fragmentOffsets.entries()) {
      const angle = time * (0.4 + i * 0.1) + index + i * 4;
      g.save();
      g.translate(p.x * this.sx, p.y * this.sy);
      g.scale(pixel * this.scale, pixel * this.scale);
      g.translate(x + 2 * Math.cos(angle), y + 2 * Math.sin(angle));
      g.rotate(i % 2 ? angle : -angle);
      g.drawImage(fragments[index - 2]!, -w / 2, -w / 2, w, w);
      g.restore();
    }
  }
  private station(t: Station, time: number) {
    let build = this.builds.get(t);
    if (build?.level !== t.level) {
      build = { level: t.level, start: time };
      this.builds.set(t, build);
    }
    const age = time - build.start;
    const frames = stationFrames[t.level - 1]!;
    const step = Math.min(frames.length - 1, Math.floor(age * 9));
    const pulse = Math.max(0, 1 - Math.abs(age - 0.7) * 3);
    this.sprite(frames[step]!, t.site, 70);
    this.glow(t.site, 16 + pulse * 17, pulse > 0.6 ? "#deffff" : blue + "aa");
  }
  private impact({ a, b, side, age }: Effect, fort: Unit) {
    const g = this.g;
    const x = (a.x - b.x) * this.sx;
    const y = (a.y - b.y) * this.sy;
    const radius = b instanceof Ship ? shipWidths[fleet.indexOf(b.hull)]! * 0.4 : b === fort ? 24 : 54;
    g.save();
    g.translate(b.x * this.sx, b.y * this.sy);
    g.rotate(Math.atan2(y, x));
    if (age < 0.14) {
      g.globalAlpha = Math.min(1, (0.14 - age) * 12);
      g.beginPath();
      g.moveTo(Math.hypot(x, y), 0);
      g.lineTo(radius * this.scale, 0);
      g.strokeStyle = side === 1 ? blue : red;
      g.lineWidth = 4 * this.scale;
      g.stroke();
      g.strokeStyle = "white";
      g.lineWidth = this.scale;
      g.stroke();
    }
    g.scale(this.scale, this.scale);
    g.globalAlpha = 1 - age / 0.36;
    const spread = 0.32 + age * 2.4;
    g.beginPath();
    g.arc(0, 0, radius + age * 26, -spread, spread);
    g.strokeStyle = side === 1 ? red : blue;
    g.lineWidth = 3;
    g.stroke();
    g.fillStyle = age < 0.1 ? "#ffffff" : "#ffd46b";
    for (let i = -2; i <= 2; i++) {
      const speed = i % 2 ? 61 : 34;
      g.fillRect(radius + age * speed, i * (2 + age * 29), 4, 3);
    }
    g.restore();
  }
  private explosion({ a, age, side }: Effect, fort: Unit) {
    const g = this.g;
    g.save();
    if (age < 0.48) {
      g.globalAlpha = Math.min(1, (0.48 - age) * 5);
      this.glow(a, 45, "#ffa341");
    }
    g.translate(a.x * this.sx, a.y * this.sy);
    g.scale(this.scale, this.scale);
    if (age < 0.48) {
      if (a === fort) {
        g.beginPath();
        g.arc(0, 0, 25 + age * 130, 0, Math.PI * 2);
        g.strokeStyle = "#ffd889";
        g.lineWidth = 6;
        g.stroke();
      }
      g.fillStyle = age < 0.23 ? "#fff0a5" : "#ff8b38";
      for (let i = 0; i < 14; i++) {
        const distance = age * ((i % 5) * 20 + 30);
        g.fillRect(Math.sin(i * 17) * distance, Math.cos(i * 17) * distance, 4, 4);
      }
    }
    g.globalAlpha = Math.min(1, (0.85 - age) * 3);
    for (let i = 0; i < 5; i++) {
      const distance = age * (32 + i * 8);
      const direction = i * 1.26 + a.x;
      g.save();
      g.translate(Math.sin(direction) * distance, Math.cos(direction) * distance);
      g.rotate(direction + age * (i % 2 ? 5 : -4));
      g.fillStyle = "#232547";
      g.fillRect(-4, -3, 8, 6);
      g.fillStyle = side === 1 ? "#fe9586" : "#a6dbff";
      g.fillRect(-3, -2, 5, 3);
      g.restore();
    }
    g.restore();
  }
  private road(time: number) {
    const g = this.g;
    g.beginPath();
    for (const p of route) g.lineTo(p.x * this.sx, p.y * this.sy);
    for (const [w, color] of [
      [43, "#8184ff26"],
      [40, "#090d2ca6"],
      [33, "#666de028"],
      [2, "#b5cfff99"],
    ] as const) {
      g.lineWidth = w * this.scale;
      g.strokeStyle = color;
      if (w === 2) g.setLineDash([6 * this.scale, 8 * this.scale]);
      g.stroke();
    }
    g.setLineDash([]);
    for (let i = 100; i < laneLength - 55; i += 107) {
      const p = along(i);
      g.save();
      g.translate(this.sx * p.x, this.sy * p.y);
      g.rotate(Math.atan2(this.sy * Math.sin(p.angle), this.sx * Math.cos(p.angle)) + (i > laneLength / 2 ? Math.PI : 0));
      g.scale(this.scale, this.scale);
      g.globalAlpha = 0.7 + Math.sin(time * 2 - i * 0.02) * 0.2;
      g.strokeStyle = i > laneLength / 2 ? "#ff839c" : "#82ebff";
      g.lineWidth = 3;
      g.beginPath();
      for (const x of [-4, 2]) {
        g.moveTo(x - 3, -6);
        g.lineTo(x + 2, 0);
        g.lineTo(x - 3, 6);
      }
      g.stroke();
      g.restore();
    }
  }
  draw(b: Battle, time: number, focus: number) {
    const g = this.g;
    g.drawImage(stars, 0, 0, g.canvas.width, g.canvas.height);
    this.road(time);
    const target = b.stations[focus];
    if (target) {
      g.beginPath();
      const p = target.site;
      const r = b.blocked(target) ? 210 : p.range;
      g.ellipse(p.x * this.sx, p.y * this.sy, r * this.sx, r * this.sy, 0, 0, Math.PI * 2);
      const color = b.blocked(target) ? red : blue;
      g.fillStyle = color + "15";
      g.fill();
      g.strokeStyle = color + "aa";
      g.lineWidth = this.scale * 2;
      g.stroke();
    }
    for (const [i, t] of b.stations.entries()) {
      const p = t.site;
      const hostile = b.blocked(t);
      const color = hostile ? red : blue;
      this.glow(p, p.radius * 1.7, t.level || hostile ? color + "99" : "#7168ff66");
      this.terrain(t, i, time);
      if (t.level) this.station(t, time);
      if (hostile) {
        this.sprite(vessels[1]![3]!, p, 43);
        this.glow(p, 18, color + "aa");
        this.bar(b.fort, p.radius + 8, 78);
      }
    }
    for (const u of [b.home, b.away]) {
      const color = u.side === 1 ? blue : red;
      this.glow(u, 110, color + "60");
      this.sprite(cores[u.side === 1 ? 0 : 1]!, u, 137);
      this.glow(u, 40, u.flash > 0 ? "#ffffff" : color + "9b");
    }
    for (const ship of b.ships) {
      const model = fleet.indexOf(ship.hull);
      const w = shipWidths[model]!;
      const angle = Math.atan2(this.sy * Math.sin(ship.angle), this.sx * Math.cos(ship.angle)) + (ship.side === 1 ? 0 : Math.PI);
      const image = vessels[ship.side === 1 ? 0 : 1]![model]!;
      this.sprite(image, ship, w, angle);
      if (ship.hull !== fleet[1]) this.engines(ship, angle, (this.scale * w) / image.width, b.elapsed);
      if (ship.flash > 0) this.glow(ship, w * 0.53, "#ffffffb0");
      if (ship.hp < ship.maxHp) this.bar(ship, -w * 0.44, 24);
    }
    for (const effect of b.effects) {
      if (effect.burst) this.explosion(effect, b.fort);
      else this.impact(effect, b.fort);
    }
  }
}
