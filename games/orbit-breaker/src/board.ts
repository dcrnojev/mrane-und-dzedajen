import { Battle, Ship, fleet, type Effect, type Point, type Station, type Unit } from "./battle";
import { clouds, cores, fragments, freighter, livery, mothership, opponentCraft, stars, stationFrame, vessels, worlds } from "./art";
import { factions } from "./sector";
export const blue = "#52f5ff",
  red = "#ff526d";
const shipWidths = [24, 37, 60];
function shipWidth(ship: Ship) {
  if (ship.freighter) return 68;
  if (ship.ally === "scrap") return 86;
  return ship.boss ? 125 : shipWidths[fleet.indexOf(ship.hull)]!;
}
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
  private enemyColor = red;
  private playerColor = blue;
  needsRedraw = true;
  private resized = true;
  private builds = new WeakMap<Station, { level: number; start: number }>();
  constructor(canvas: HTMLCanvasElement) {
    this.g = canvas.getContext("2d")!;
    new ResizeObserver(() => {
      this.resized = this.needsRedraw = true;
    }).observe(canvas);
  }
  release() {
    this.g.canvas.width = this.g.canvas.height = 0;
    this.resized = this.needsRedraw = true;
  }
  private resize() {
    const canvas = this.g.canvas;
    const ratio = Math.min(devicePixelRatio, 2);
    const width = Math.round(canvas.clientWidth * ratio);
    const height = Math.round(canvas.clientHeight * ratio);
    if (canvas.width !== width) canvas.width = width;
    if (canvas.height !== height) canvas.height = height;
    this.sx = canvas.width / 1200;
    this.sy = canvas.height / 550;
    this.scale = Math.min(this.sx, this.sy);
    this.g.imageSmoothingEnabled = false;
    canvas.parentElement!.style.setProperty("--u", String(this.scale / ratio) + "px");
    this.resized = false;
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
    g.fillStyle = unit.side === 1 ? this.playerColor : this.enemyColor;
    g.fillRect(-w / 2, y, (w * unit.hp) / unit.maxHp, 5);
    g.restore();
  }
  private engines(ship: Ship, angle: number, width: number, image: HTMLCanvasElement, time: number) {
    const g = this.g;
    const age = time - ship.deployedAt;
    const color = ship.side === 1 ? this.playerColor : this.enemyColor;
    const pixel = (this.scale * width) / image.width;
    const tail = 1 - image.width / 2;
    g.save();
    g.translate(this.sx * ship.x, this.sy * ship.y);
    g.rotate(angle);
    g.scale(pixel, pixel);
    if (ship.hp < ship.maxHp * 0.4) {
      g.fillStyle = "#231537";
      g.fillRect(-3, -2, 4, 3);
      g.fillStyle = Math.sin(age * 19) > 0 ? "#ffb837" : "#fc5740";
      g.fillRect(-3, -2, 2, 2);
      g.fillRect(-Math.floor((age * 20) % 7) - 5, -3, 1, 1);
    }
    if (ship.hull === fleet[0]) {
      const reach = 5 + Math.round(2 * Math.sin(age * 24 + ship.offset));
      g.fillStyle = color + "66";
      g.fillRect(tail, -1.5, -reach - 2, 3);
      g.fillStyle = color;
      g.fillRect(tail, -0.5, -reach, 1);
      g.restore();
      return;
    }
    if (ship.hull === fleet[1]) {
      for (const y of [-1.5, 1.5]) {
        const reach = 6 + Math.round(2 * Math.sin(age * 16 + y));
        g.fillStyle = color + "77";
        g.fillRect(tail, y - 1.5, -reach - 3, 3);
        g.fillStyle = color;
        g.fillRect(tail, y - 0.5, -reach, 1);
        g.fillStyle = "#fff";
        g.fillRect(tail, y - 0.5, -3, 1);
      }
      g.restore();
      return;
    }
    if (ship.boss) {
      const birth = ship.hatchedAt === undefined ? 1 : time - ship.hatchedAt;
      if (birth < 0.8) {
        g.beginPath();
        g.arc(0, 0, 4 + birth * 26, 0, 2 * Math.PI);
        g.strokeStyle = "#ffb890";
        g.lineWidth = 2 * (0.8 - birth);
        g.stroke();
      }
      for (const side of [-1, 1]) {
        for (let i = 0; i < 13; i++) {
          const wave = Math.round(2 * Math.sin(age * 4 - i * 0.4));
          g.fillStyle = i > 10 ? "#ff965e" : i % 2 ? "#ac1949" : "#ff346b";
          g.fillRect(7 + i, side * (8 + wave - i * 0.2) - 1, 2, 2);
        }
      }
      g.fillStyle = Math.sin(age * 4) > 0 ? "#fff6be" : "#ffc27d";
      g.fillRect(1, -1.5, 4, 3);
      g.fillStyle = "#470523";
      g.fillRect(3, -1.5, 1, 3);
    }
    const flare = Math.sin(Math.PI * Math.min(1, age / 2.4));
    const length = Math.round(6 + 13 * flare + 1.5 * Math.sin(age * 5));
    // Work in sprite pixels so each jet stays aligned with its nozzle through turns.
    for (const y of [-6, 0, 6]) {
      const reach = y === 0 ? length : Math.round(length * 0.7);
      g.fillStyle = color + "50";
      g.fillRect(tail, y - 3.5, -reach, 7);
      g.fillStyle = color;
      g.fillRect(tail, y - 1.5, -Math.round(reach * 0.75), 3);
      g.fillStyle = "#fff";
      g.fillRect(tail, y - 0.5, -Math.round(reach * 0.5), 1);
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
    if (index === 4) {
      this.g.globalAlpha = 0.28;
      this.sprite(clouds[Math.floor(time * 3) % clouds.length]!, p, pixel * 46, -0.21);
      this.g.globalAlpha = 1;
    }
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
  private station(t: Station, time: number, team: number) {
    let build = this.builds.get(t);
    if (build?.level !== t.level) {
      build = { level: t.level, start: time };
      this.builds.set(t, build);
    }
    const age = time - build.start;
    const step = Math.max(0, Math.min(6, Math.floor(age * 9)));
    const pulse = Math.max(0, 1 - Math.abs(age - 0.7) * 3);
    this.sprite(stationFrame(team, t.level, step), t.site, 70);
    this.glow(t.site, 16 + pulse * 17, pulse > 0.6 ? "#deffff" : this.playerColor + "aa");
  }
  private strike({ b, age }: Effect) {
    const g = this.g;
    g.save();
    g.translate(b.x * this.sx, b.y * this.sy);
    g.scale(this.scale, this.scale);
    const travel = (b.y * this.sy) / this.scale;
    const width = Math.min(1, age * 24) * Math.max(0, 1 - age * 2.7);
    g.globalAlpha = Math.min(1, (0.85 - age) * 2);
    for (const [size, color] of [
      [48, "#855bff66"],
      [24, "#36caffbd"],
      [13, "#95ffff"],
      [6, "#ffffff"],
    ] as const) {
      const beam = Math.round(width * size);
      g.fillStyle = color;
      g.fillRect(-beam / 2, -travel, beam, travel);
    }
    g.strokeStyle = "#b5f9ff";
    g.lineWidth = 5 * (1 - age);
    g.beginPath();
    g.ellipse(0, 0, 15 + age * 90, 6 + age * 44, 0, 0, Math.PI * 2);
    g.stroke();
    for (let i = 0; i < 15; i++) {
      const radius = ((i % 4) + 1) * 20 * age;
      g.fillStyle = i % 2 ? "#50ebff" : "#f7e6ff";
      g.fillRect(Math.cos(i * 13) * radius, Math.sin(i * 13) * radius - 35 * age, 4, 6);
    }
    g.restore();
  }
  private impact({ a, b, side, age, weapon }: Effect, fort: Unit) {
    const g = this.g;
    const x = (a.x - b.x) * this.sx;
    const y = (a.y - b.y) * this.sy;
    const radius = b instanceof Ship ? shipWidth(b) * 0.4 : b === fort ? 24 : 54;
    g.save();
    g.translate(b.x * this.sx, b.y * this.sy);
    g.rotate(Math.atan2(y, x));
    if (weapon === "missile") {
      const progress = Math.min(1, age / 0.24);
      const left = radius * this.scale;
      const length = Math.hypot(x, y) - left;
      for (let i = 0; i < 9; i++) {
        const t = Math.max(0, progress - i * 0.045);
        const size = (10 - i) * this.scale;
        g.fillStyle = i === 0 ? "#fffad0" : i < 3 ? "#ffb734" : "#fa8b5866";
        g.fillRect(left + (1 - t) * length, Math.sin(t * Math.PI) * 24 * this.scale - size / 2, size, size);
      }
    } else if (age < 0.14) {
      g.globalAlpha = Math.min(1, (0.14 - age) * 12);
      g.beginPath();
      g.moveTo(Math.hypot(x, y), 0);
      g.lineTo(radius * this.scale, 0);
      g.strokeStyle = weapon === "plasma" ? "#55ff96" : side === 1 ? this.playerColor : this.enemyColor;
      g.lineWidth = (weapon === "plasma" ? 7 : 4) * this.scale;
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
    g.strokeStyle = side === 1 ? this.enemyColor : this.playerColor;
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
    const heavy = a instanceof Ship && a.hull === fleet[2];
    if (heavy) g.scale(a.boss ? 2 : 1.35, a.boss ? 2 : 1.35);
    if (age < 0.48) {
      if (a === fort || heavy) {
        g.beginPath();
        g.arc(0, 0, 25 + age * 130, 0, Math.PI * 2);
        g.strokeStyle = "#ffd889";
        g.lineWidth = 6;
        g.stroke();
      }
      const flame = Math.round(14 * Math.sin(age * 6.54));
      g.fillStyle = "#f14a3190";
      g.fillRect(-flame, -flame, flame * 2, flame * 2);
      g.fillStyle = "#ffb143";
      g.fillRect(-flame * 1.35, -flame / 2, flame * 2.7, flame);
      g.fillRect(-flame / 2, -flame * 1.35, flame, flame * 2.7);
      g.fillStyle = "#fff6cb";
      g.fillRect(-flame * 0.65, -flame * 0.65, flame * 1.3, flame * 1.3);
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
      g.fillStyle = side === 1 ? this.enemyColor : this.playerColor;
      g.fillRect(-3, -2, 5, 3);
      g.restore();
    }
    g.restore();
  }
  private detonate(core: Unit, image: HTMLCanvasElement, age: number) {
    if (age >= 0.9) return;
    const g = this.g;
    const fade = 1 - age / 0.9;
    const spread = 1 - fade * fade;
    const color = core.side === 1 ? this.playerColor : this.enemyColor;
    g.save();
    g.globalAlpha = fade;
    this.glow(core, 170, "#ff7c28");
    g.translate(core.x * this.sx, core.y * this.sy);
    g.scale(this.scale, this.scale);
    for (let i = 0; i < 2; i++) {
      const radius = 18 + spread * (i ? 175 : 123);
      g.beginPath();
      g.ellipse(0, 0, radius, i ? radius * 0.46 : radius, -0.2, 0, Math.PI * 2);
      g.strokeStyle = i ? color : "#ffe89d";
      g.lineWidth = 7 * fade;
      g.stroke();
    }
    // Break the eight outer tiles of this faction's actual citadel off its reactor.
    for (let i = 0; i < 9; i++) {
      if (i === 4) continue;
      const x = i % 3,
        y = Math.floor(i / 3);
      const distance = 45 + spread * (46 + ((i * 17) % 65));
      g.save();
      g.translate((x - 1) * distance, (y - 1) * distance);
      g.rotate((i % 2 ? 1 : -1) * age * (2 + i * 0.5));
      g.globalAlpha = Math.min(1, fade * 2);
      g.drawImage(image, (x * image.width) / 3, (y * image.height) / 3, image.width / 3, image.height / 3, -22, -22, 44, 44);
      g.restore();
    }
    for (let i = 0; i < 48; i++) {
      const d = ((i % 7) * 22 + 50) * spread;
      const x = Math.round(Math.sin(i * 2.4) * d),
        y = Math.round(Math.cos(i * 2.4) * d);
      g.fillStyle = i % 3 === 0 ? color : i % 2 ? "#ff8b38" : "#fff7c0";
      g.fillRect(x, y, 6 * fade + 2, 5);
    }
    const flash = Math.round(64 * Math.max(0, 1 - age * 2.4));
    g.fillStyle = "#fffaca";
    g.fillRect(-flash, -flash, 2 * flash, 2 * flash);
    g.fillRect(-2 * flash, -flash * 0.45, 4 * flash, flash * 0.9);
    g.fillRect(-flash * 0.45, -1.5 * flash, flash * 0.9, 3 * flash);
    g.restore();
  }
  private belt() {
    const g = this.g;
    g.fillStyle = "#b0551529";
    g.fillRect(0, 0, g.canvas.width, g.canvas.height);
    for (let i = 0; i < 48; i++) {
      const x = (i * 197) % 1200;
      const y = 510 - x * 0.4 + ((i * i * 31 + 7 * i) % 167) - 83;
      const size = (6 + ((i * 13) % 21)) * this.scale;
      g.drawImage(fragments[i % 2]!, x * this.sx, y * this.sy, size, size);
    }
  }
  private gate(p: Point, time: number) {
    const g = this.g;
    this.glow(p, 95, "#ffcf5177");
    g.save();
    g.translate(p.x * this.sx, p.y * this.sy);
    g.scale(this.scale, this.scale);
    g.rotate(time * 0.55);
    g.strokeStyle = "#ffe091";
    g.lineWidth = 6;
    for (let i = 0; i < 6; i++) {
      g.rotate(Math.PI / 3);
      g.beginPath();
      g.arc(0, 0, 49, 0, 0.88);
      g.stroke();
      g.fillStyle = "#fffbe1";
      g.fillRect(38, -3, 10, 6);
    }
    g.restore();
  }
  private road(time: number, { route, arrows }: Battle["layout"]) {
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
    for (const p of arrows) {
      g.save();
      g.translate(this.sx * p.x, this.sy * p.y);
      g.rotate(Math.atan2(this.sy * Math.sin(p.angle), this.sx * Math.cos(p.angle)) + (p.reversed ? Math.PI : 0));
      g.scale(this.scale, this.scale);
      g.globalAlpha = 0.7 + Math.sin(time * 2 - p.path * 0.02) * 0.2;
      g.strokeStyle = p.reversed ? this.enemyColor : this.playerColor;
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
  draw(b: Battle, time: number, focus: number, finaleSeconds = 0) {
    const g = this.g;
    if (this.resized) this.resize();
    if (!this.scale) return;
    this.needsRedraw = false;
    const enemy = b.mission?.enemy ?? "terran";
    const mirror = b.player === enemy;
    const home = livery[b.player];
    const away = mirror ? (b.player === "hollow" ? 0 : 1) : livery[enemy];
    const rivals = mirror ? opponentCraft(home) : vessels[away]!;
    this.playerColor = factions[b.player].color;
    this.enemyColor = mirror ? (b.player === "hollow" ? blue : red) : factions[enemy].color;
    g.drawImage(stars, 0, 0, g.canvas.width, g.canvas.height);
    if (b.mission?.convoy) this.belt();
    this.road(time, b.layout);
    const target = b.stations[focus];
    if (target) {
      g.beginPath();
      const p = target.site;
      const r = b.blocked(target) ? 210 : p.range;
      g.ellipse(p.x * this.sx, p.y * this.sy, r * this.sx, r * this.sy, 0, 0, Math.PI * 2);
      const color = b.blocked(target) ? this.enemyColor : this.playerColor;
      g.fillStyle = color + "15";
      g.fill();
      g.strokeStyle = color + "aa";
      g.lineWidth = this.scale * 2;
      g.stroke();
    }
    for (const [i, t] of b.stations.entries()) {
      if (b.training && i !== 0) continue;
      const p = t.site;
      const hostile = b.blocked(t);
      const color = hostile ? this.enemyColor : this.playerColor;
      this.glow(p, p.radius * 1.7, t.level || hostile ? color + "99" : "#7168ff66");
      if (i === b.mission?.terrain && b.levelLimit(t)) {
        g.strokeStyle = "#ffcf63";
        g.lineWidth = 2 * this.scale;
        const radius = (p.radius + 8) * this.scale;
        g.beginPath();
        for (let angle = 0; angle < 6; angle += Math.PI / 2) {
          const start = angle + time * 0.4;
          g.moveTo(p.x * this.sx + Math.cos(start) * radius, p.y * this.sy + Math.sin(start) * radius);
          g.arc(p.x * this.sx, p.y * this.sy, radius, start, start + 1);
        }
        g.stroke();
      }
      this.terrain(t, i, time);
      if (t.level) this.station(t, time, home);
      if (hostile) {
        this.sprite(rivals[3]!, p, 43);
        this.glow(p, 18, color + "aa");
        this.bar(b.fort, p.radius + 8, 78);
      }
    }
    const flagship = b.mission?.invasion ? mothership(home) : cores[home]!;
    for (const u of [b.home, b.away]) {
      if (!u.hp) continue;
      if (u === b.away && b.mission?.convoy) {
        this.gate(u, time);
        continue;
      }
      const color = u.side === 1 ? this.playerColor : this.enemyColor;
      this.glow(u, 110, color + "60");
      this.sprite(u.side === 1 ? flagship : cores[away]!, u, 137);
      this.glow(u, 40, u.flash > finaleSeconds ? "#ffffff" : color + "9b");
    }
    for (const ship of b.ships) {
      const model = fleet.indexOf(ship.hull);
      const w = shipWidth(ship);
      const angle = Math.atan2(this.sy * Math.sin(ship.angle), this.sx * Math.cos(ship.angle)) + (ship.side === 1 ? 0 : Math.PI);
      const image = ship.freighter ? freighter : (ship.side === 1 ? vessels[ship.ally ? livery[ship.ally] : home]! : rivals)[model]!;
      if (ship.freighter) this.glow(ship, w, "#ffcf51aa");
      if (ship.side === 1 && !ship.freighter && b.boostTime > 0) {
        g.strokeStyle = this.playerColor + "b0";
        g.lineWidth = this.scale * 3;
        g.beginPath();
        g.moveTo(ship.x * this.sx, ship.y * this.sy);
        g.lineTo(ship.x * this.sx - Math.cos(angle) * this.scale * (w + 25), ship.y * this.sy - Math.sin(angle) * this.scale * (w + 25));
        g.stroke();
      }
      if (ship.ally) this.glow(ship, w, factions[ship.ally].color + "99");
      if (ship.link?.hp) {
        const color = ship.side === 1 ? this.playerColor : this.enemyColor;
        g.beginPath();
        g.moveTo(ship.x * this.sx, ship.y * this.sy);
        g.lineTo(ship.link.x * this.sx, ship.link.y * this.sy);
        g.strokeStyle = color + "b0";
        g.lineWidth = this.scale * 3;
        g.stroke();
        this.glow(ship, w, color + "63");
      }
      if (ship.boss) this.glow(ship, 85 + 10 * Math.sin(time * 3), this.enemyColor + "a0");
      if (ship.cloaked) g.globalAlpha = 0.5;
      this.sprite(image, ship, w, angle);
      this.engines(ship, angle, w, image, b.elapsed);
      if (ship.cloaked) g.globalAlpha = 1;
      if (ship.flash > finaleSeconds) this.glow(ship, w * 0.53, "#ffffffb0");
      if (ship.hp < ship.maxHp || ship.boss || ship.freighter) this.bar(ship, -w * 0.44, ship.boss ? 104 : ship.freighter ? 56 : 24);
    }
    for (const e of b.effects) {
      const age = e.age + finaleSeconds;
      if (age >= (e.burst || e.weapon === "strike" ? 0.85 : 0.36)) continue;
      const effect = finaleSeconds ? { ...e, age } : e;
      if (effect.burst) this.explosion(effect, b.fort);
      else if (effect.weapon === "strike") this.strike(effect);
      else this.impact(effect, b.fort);
    }
    if (!b.home.hp) this.detonate(b.home, flagship, finaleSeconds);
    if (!b.away.hp && b.result) this.detonate(b.away, cores[away]!, finaleSeconds);
  }
}
