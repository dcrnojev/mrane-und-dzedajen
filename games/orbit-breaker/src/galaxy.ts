import { clouds, cores, craftFor, fragments, stars as nebula, stationFrame, surface, worlds } from "./art";
import { colony, factions, opal, port, type Faction, type Star } from "./sector";

type Context = CanvasRenderingContext2D;
interface Point {
  x: number;
  y: number;
}
interface Transit {
  from: number;
  to: number;
  faction: Faction;
  start?: number;
}

const cyan = factions.terran.color;
const gold = "#ffda69";
const ink = "#070b20";
const neutral = "#c2c8e8";
const tint = (s: Star) => (s.known && s.owner ? factions[s.owner].color : neutral);
const radii = [24, 18, 17, 17, 24, 18];

function halo(g: Context, x: number, y: number, radius: number, color: string) {
  const glow = g.createRadialGradient(x, y, 0, x, y, radius);
  glow.addColorStop(0, color);
  glow.addColorStop(1, color.slice(0, 7) + "00");
  g.fillStyle = glow;
  g.fillRect(x - radius, y - radius, 2 * radius, 2 * radius);
}

// Clip each territory along the halfway line to every other system.
function territory(g: Context, center: Point, points: Point[], w: number, h: number, star: Star) {
  let corners = [
    { x: 0, y: 0 },
    { x: w, y: 0 },
    { x: w, y: h },
    { x: 0, y: h },
  ];
  for (const other of points) {
    if (other === center) continue;
    const dx = other.x - center.x,
      dy = other.y - center.y;
    const side = (p: Point) => (p.x - center.x - dx / 2) * dx + (p.y - center.y - dy / 2) * dy;
    const clipped: Point[] = [];
    for (const [index, p] of corners.entries()) {
      const q = corners[(index + 1) % corners.length]!;
      const a = side(p),
        b = side(q);
      if (a <= 0) clipped.push(p);
      if (a <= 0 !== b <= 0) clipped.push({ x: p.x + ((q.x - p.x) * a) / (a - b), y: p.y + ((q.y - p.y) * a) / (a - b) });
    }
    corners = clipped;
  }
  g.save();
  g.beginPath();
  for (const p of corners) g.lineTo(p.x, p.y);
  g.closePath();
  g.clip();
  const color = tint(star);
  g.fillStyle = !star.known ? "#070b21b0" : star.owner ? color + "14" : "#0d102835";
  g.fill();
  g.strokeStyle = star.known ? color + "45" : "#47477155";
  g.lineWidth = 2;
  g.stroke();
  if (!star.known) {
    g.beginPath();
    for (let i = -h; i < w; i += 10) {
      g.moveTo(i, h);
      g.lineTo(i + h, 0);
    }
    g.strokeStyle = "#626ba01e";
    g.lineWidth = 1;
    g.stroke();
  }
  g.restore();
}

function route(g: Context, a: Point, b: Point, color: string, width: number, dashed = false) {
  g.beginPath();
  g.moveTo(a.x, a.y);
  g.lineTo(b.x, b.y);
  if (dashed) g.setLineDash([4, 5]);
  g.strokeStyle = ink;
  g.lineWidth = width + 2;
  g.stroke();
  g.strokeStyle = color;
  g.lineWidth = width;
  g.stroke();
  if (dashed) g.setLineDash([]);
}

function ring(g: Context, radius: number, color: string, width: number) {
  g.beginPath();
  g.arc(0, 0, radius, 0, Math.PI * 2);
  g.strokeStyle = color;
  g.lineWidth = width;
  g.stroke();
}

function wreckage(g: Context, r: number) {
  g.fillStyle = "#0a072ba3";
  g.beginPath();
  g.arc(0, 0, r, 0, Math.PI * 2);
  g.fill();
  const u = Math.max(1, r / 12);
  g.save();
  g.translate(-0.88 * r, -0.9 * r);
  g.rotate(-0.55);
  g.scale(u, u);
  g.fillStyle = ink;
  g.fillRect(-6, -3, 11, 6);
  g.fillStyle = "#9296b5";
  g.fillRect(-5, -2, 4, 4);
  g.fillRect(1, -2, 3, 3);
  g.fillStyle = "#ff617d";
  g.fillRect(-1, -1, 2, 2);
  g.fillStyle = "#7982a0";
  g.fillRect(6, 2, 2, 1);
  g.fillRect(-8, -4, 2, 2);
  g.fillRect(-4, -6, 1, 1);
  g.restore();
}

function planet(g: Context, stars: Star[], index: number, p: Point, r: number, selected: number, focus?: number) {
  const s = stars[index]!;
  const color = tint(s),
    font = Math.max(10, Math.round(r * 0.58));
  g.save();
  g.translate(p.x, p.y);
  if (s.known) {
    halo(g, 0, 0, r * 2.7, color + (s.owner ? "7a" : "3c"));
    ring(g, r + 1.5, ink, 4);
    ring(g, r + 1.5, color, s.owner ? 2 : 1);
    if (s.fort) {
      g.setLineDash([3, 3]);
      ring(g, r + 5, color, 1.5);
      g.setLineDash([]);
    }
    const pixel = r / radii[s.terrain]!;
    g.drawImage(worlds[s.terrain]!, -43 * pixel, -32 * pixel, 86 * pixel, 64 * pixel);
    if (s.abandoned || s.owner === "hollow") wreckage(g, r);
    else if (index === port) {
      const size = Math.max(27, r * 1.8);
      g.drawImage(stationFrame(3, 1, 6), -r - size / 2, -r * 0.8 - size / 2, size, size);
    }
  } else {
    g.beginPath();
    g.arc(0, 0, r, 0, Math.PI * 2);
    g.fillStyle = "#10152e";
    g.fill();
    g.setLineDash([3, 3]);
    ring(g, r, "#7584b8", 1.5);
    g.setLineDash([]);
    g.font = "bold " + Math.round(r * 1.35) + "px monospace";
    g.textAlign = "center";
    g.textBaseline = "middle";
    g.fillStyle = "#909bc8";
    g.fillText("?", 0, 1);
  }
  g.textAlign = "center";
  g.textBaseline = "middle";
  g.font = "bold " + font + "px monospace";
  if (focus === undefined && s.known && s.owner) {
    const x = Math.round(r * 0.72),
      y = -r - font * 0.55;
    const w = 2 * font;
    g.fillStyle = ink;
    g.fillRect(x - 1, y - 1, w + 2, font + 4);
    g.fillStyle = color;
    g.fillRect(x, y, w, font + 2);
    g.fillStyle = ink;
    g.beginPath();
    g.moveTo(x + font * 0.56, y + 2);
    g.lineTo(x + font * 0.95, y + font);
    g.lineTo(x + font * 0.56, y + font * 0.8);
    g.lineTo(x + font * 0.17, y + font);
    g.fill();
    g.fillText(String(s.fleet), x + font * 1.45, y + font * 0.5 + 1.5);
  }
  const label = s.known ? s.name.toUpperCase() : "???";
  const labelWidth = Math.ceil(g.measureText(label).width) + 10;
  const top = Math.round(r + Math.max(4, r * 0.3));
  const active = index === (focus ?? selected);
  g.fillStyle = active ? (index === focus ? gold : "#faffff") : ink + "eb";
  g.fillRect(-labelWidth / 2, top, labelWidth, font + 5);
  g.fillStyle = active ? ink : s.known ? color : "#8c95b9";
  g.fillText(label, 0, top + font * 0.5 + 3);
  g.restore();
}

function reticle(g: Context, p: Point, r: number, color: string) {
  g.save();
  g.translate(p.x, p.y);
  const u = Math.max(2, Math.round(r * 0.14));
  for (let i = 0; i < 2; i++) {
    g.scale(-1, 1);
    for (let border = 1; border >= 0; border--) {
      g.fillStyle = border ? ink : color;
      g.fillRect(r - border, -3 * u - border, u + 2 * border, 6 * u + 2 * border);
      g.fillRect(r - u - border, -3 * u - border, u + 2 * border, u + 2 * border);
      g.fillRect(r - u - border, 2 * u - border, u + 2 * border, u + 2 * border);
    }
  }
  g.restore();
}

function ship(g: Context, model: number, team: Faction, size: number, x: number, y: number, angle: number, t: number) {
  const sprite = craftFor(model, team);
  const u = size / sprite.width;
  g.save();
  g.translate(x, y);
  g.rotate(angle);
  const plume = size * (0.35 + 0.06 * Math.sin(t * 20));
  g.fillStyle = factions[team].color + "77";
  g.fillRect(-size * 0.37, -2 * u, -plume, 4 * u);
  g.fillStyle = factions[team].color;
  g.fillRect(-size * 0.37, -u, -plume * 0.8, 2 * u);
  g.fillStyle = "white";
  g.fillRect(-size * 0.37, -0.5 * u, -plume * 0.58, u);
  g.drawImage(sprite, -size / 2, (-sprite.height * u) / 2, size, sprite.height * u);
  g.restore();
}

function twinkle(g: Context, w: number, h: number, t: number, points: Point[], radius: number) {
  for (let i = 0; i < 42; i++) {
    const pulse = Math.sin(t * 1.65 + i * 24);
    if (pulse < 0.25) continue;
    const x = Math.floor(w * ((i * 0.754 + 0.12) % 1)),
      y = Math.floor(h * ((i * 0.547 + 0.29) % 1));
    if (points.some((p) => Math.abs(p.x - x) < radius * 2.7 && Math.abs(p.y - y) < radius * 2.5)) continue;
    const r = pulse > 0.94 ? 3 : 1;
    g.globalAlpha = pulse * 0.85;
    g.fillStyle = i % 2 ? "#cdfaff" : "#ffddfd";
    g.fillRect(x - r, y, r * 2 + 1, 1);
    g.fillRect(x, y - r, 1, 2 * r + 1);
  }
  g.globalAlpha = 1;
}

function cargoTug() {
  const g = surface(20, 8);
  g.translate(13, 4);
  g.fillStyle = cyan;
  g.fillRect(-13, -1, 6, 2);
  g.fillStyle = ink;
  g.fillRect(-8, -3, 15, 6);
  g.fillRect(-7, -4, 9, 8);
  g.fillStyle = "#fff6cf";
  g.fillRect(-10, -1, 3, 2);
  g.fillRect(-7, -2, 14, 3);
  g.fillStyle = "#798cb9";
  g.fillRect(-7, 1, 13, 1);
  g.fillRect(4, -1, 3, 1);
  for (const dx of [-6, -2]) {
    g.fillStyle = "#ffb854";
    g.fillRect(dx, -3, 3, 6);
    g.fillStyle = "#b45147";
    g.fillRect(dx, 1, 3, 2);
  }
  return g.canvas;
}

let tug: HTMLCanvasElement | undefined;
function shuttle(g: Context, x: number, y: number, size: number, heading: number, t: number) {
  g.save();
  g.translate(x, y);
  g.rotate(heading);
  g.scale(size / 18, size / 18);
  g.drawImage((tug ??= cargoTug()), -13, -4);
  if (Math.sin(t * 5) > 0) {
    g.fillStyle = "#ff6376";
    g.fillRect(2, -3, 1, 1);
  }
  g.restore();
}

function kestrel(g: Context, w: number, h: number, t?: number) {
  const x = Math.round(w / 2),
    y = Math.round(h / 2),
    r = Math.round(Math.min(w * 0.214, h * 0.28));
  const u = r / 24,
    tilt = -0.29,
    major = 1.94 * r,
    minor = 0.63 * r;
  if (t === undefined) {
    halo(g, x, y, r * 2.45, "#0872cea0");
    halo(g, x - r * 0.78, y - r * 0.61, r * 1.4, "#6cfbffab");
    halo(g, x, y, r * 1.18, "#55efffee");
    g.beginPath();
    g.ellipse(x, y, major, minor, tilt, 0, 2 * Math.PI);
    g.setLineDash([3, 6]);
    g.strokeStyle = "#80ceee9e";
    g.stroke();
    g.setLineDash([]);
    g.drawImage(worlds[0]!, x - 43 * u, y - 32 * u, 86 * u, 64 * u);
    g.textAlign = "center";
    g.font = "bold " + Math.max(14, Math.round(r * 0.18)) + "px monospace";
    g.fillStyle = "#d1fbff";
    g.fillText("K E S T R E L", x, y + r * 1.51);
    return;
  }
  twinkle(g, w, h, t, [{ x, y }], r * 0.42);
  g.drawImage(clouds[Math.floor(t * 5) % clouds.length]!, x - r, y - r, 2 * r, 2 * r);
  g.save();
  g.translate(x, y);
  g.rotate(tilt);
  for (let i = 0; i < 4; i++) {
    const phase = i * 1.51 + t * 0.22;
    const dx = Math.cos(phase) * major,
      dy = Math.sin(phase) * minor;
    if (dy < 0 && dx * dx + dy * dy < r * r * 1.08) continue;
    const heading = Math.atan2(minor * Math.cos(phase), -major * Math.sin(phase));
    const size = Math.max(13, r * 0.18 + dy * 0.09);
    shuttle(g, dx, dy, size, heading, t + i);
  }
  g.restore();
  const sx = Math.round(x + r * (1.24 + 0.025 * Math.sin(t * 0.45))),
    sy = Math.round(y - r * (0.83 + 0.03 * Math.cos(t * 0.45)));
  const size = Math.round(r * 0.92);
  g.drawImage(cores[0]!, sx - size / 2, sy - size / 2, size, size);
  halo(g, sx, sy, size * (0.27 + 0.06 * Math.sin(t * 3)), "#ccffffbb");
}

function titleScene(g: Context, w: number, h: number, t?: number) {
  const portrait = w < h,
    r = portrait ? Math.min(h * 0.116, w * 0.211) : Math.min(h * 0.262, w * 0.142);
  const x = w * (portrait ? 0.54 : 0.75),
    y = h * (portrait ? 0.185 : 0.423);
  const pixel = r / 24;
  if (t === undefined) {
    halo(g, x - r * 0.5, y - r * 0.6, r * 2.7, "#ff648976");
    halo(g, x - r * 0.62, y - r * 0.79, r * 1.6, "#ffac667d");
    halo(g, x, y, r * 1.2, "#fd5949ef");
    g.drawImage(worlds[4]!, x - 43 * pixel, y - 32 * pixel, pixel * 86, pixel * 64);
    return;
  }

  const sx = x - r * 0.596,
    sy = y - r * 0.801;
  twinkle(g, w, h, t, [{ x, y }], r * 0.48);
  const flare = 1 + Math.sin(t * 1.84) * 0.09;
  halo(g, sx, sy, r * 0.74 * flare, "#ffad56d1");
  halo(g, sx, sy, r * 0.24 * flare, "#fffadaec");
  for (let i = 1; i < 6; i++) {
    g.fillStyle = "#ffffcf";
    g.globalAlpha = 1 - i * 0.17;
    g.fillRect(sx - r * 0.19 * i * flare, sy - 1, r * 0.38 * i * flare, 2);
    g.fillRect(sx - pixel / 2, sy - r * 0.035 * i, pixel, r * 0.07 * i);
  }
  g.globalAlpha = 1;
  for (let i = 0; i < 10; i++) {
    const dx = Math.cos(i * 17 + t * 0.025) * 1.62,
      dy = Math.sin(i * 17 + t * 0.025) * 1.47;
    const size = r * (i % 3 === 0 ? 0.16 : 0.085);
    g.drawImage(fragments[i % 2]!, x + dx * r, y + dy * r, size, size);
  }
  const bob = 0.025 * Math.sin(t * 1.7),
    drift = 0.1 * Math.sin(t * 0.61);
  const wing = (model: number, size: number, dx: number, dy: number) => {
    ship(g, model, "terran", r * size, x + r * (dx + drift), y + r * (dy + bob), -0.29, t + dx);
  };
  wing(2, 0.97, 0.56, 0.78);
  wing(1, 0.48, -0.3, 1.22);
  wing(0, 0.27, -0.63, 0.93);
  wing(0, 0.24, -0.91, 1.1);
  wing(0, 0.25, 1.1, 0.38);

  const streak = t % 10;
  if (streak < 0.75) {
    const length = r * 0.47;
    g.save();
    g.translate(x - r * 2.6 + streak * 3 * r, y - r * 0.54 - streak * r);
    g.rotate(-0.322);
    g.fillStyle = "#c6f5ff";
    g.globalAlpha = Math.sin((streak * Math.PI) / 0.75);
    for (let i = 0; i < 7; i++) {
      g.fillRect(0, 0, (-length * i) / 3, 1);
      g.globalAlpha *= 0.63;
    }
    g.restore();
  }
}

export class Galaxy {
  private screen: Context;
  private chart: Context;
  private paths: Transit[] = [];
  private key = "";
  private points: Point[] = [];
  private lastFrame = -1;
  private width = 0;
  private height = 0;
  private radius = 0;
  private training = false;
  private observer: ResizeObserver;

  constructor(canvas: HTMLCanvasElement) {
    this.screen = canvas.getContext("2d")!;
    this.chart = surface(1, 1);
    const resize = () => {
      const w = canvas.clientWidth,
        h = canvas.clientHeight;
      if (w === this.width && h === this.height) return;
      this.width = w;
      this.height = h;
      if (!w || !h) {
        this.screen.canvas.width = this.chart.canvas.width = 1;
        return;
      }
      const ratio = Math.min(2, devicePixelRatio, Math.sqrt(1200000 / (w * h)));
      for (const context of [this.screen, this.chart]) {
        context.canvas.width = Math.floor(w * ratio);
        context.canvas.height = Math.floor(h * ratio);
        context.setTransform(context.canvas.width / w, 0, 0, context.canvas.height / h, 0, 0);
        context.imageSmoothingEnabled = false;
      }
      this.radius = Math.round(Math.max(8, Math.min(w * 0.033, h * 0.056, 39)));
      this.key = "";
    };
    this.observer = new ResizeObserver(resize);
    this.observer.observe(canvas);
    resize();
  }

  travel(from: number, to: number, faction: Faction) {
    this.paths.push({ from, to, faction });
  }

  dispose() {
    this.observer.disconnect();
    this.screen.canvas.width = this.chart.canvas.width = 1;
    this.paths = [];
  }

  private paint(stars: Star[], selected: number, source: number | null, targets: number[], focus?: number) {
    const { chart: g, width: w, height: h, radius: r } = this;
    this.points = stars.map((s) => ({ x: Math.round((w * s.x) / 100), y: Math.round((h * s.y) / 100) }));
    g.drawImage(nebula, 0, 0, w, h);
    if (!stars.length) return titleScene(g, w, h);
    this.training = stars.every((s, i) => s.known === (i === colony));
    if (this.training) return kestrel(g, w, h);
    stars.forEach((s, i) => territory(g, this.points[i]!, this.points, w, h, s));
    stars.forEach((s, i) => {
      for (const j of s.links) {
        if (i > j) continue;
        const b = stars[j]!;
        const fog = !s.known || !b.known;
        const color = fog ? "#555e85" : s.owner && s.owner === b.owner ? tint(s) : "#acb6de";
        route(g, this.points[i]!, this.points[j]!, color, fog ? 1 : Math.max(1.5, r * 0.09), fog);
      }
    });
    if (source !== null) {
      for (const i of targets) {
        const warp = !stars[source]!.links.includes(i);
        route(g, this.points[source]!, this.points[i]!, "#f8ff95", Math.max(2, r * 0.16), warp);
      }
    }
    if (focus === opal && !stars[opal]!.owner) route(g, this.points[colony]!, this.points[opal]!, gold, Math.max(2, r * 0.16));
    stars.forEach((_, i) => planet(g, stars, i, this.points[i]!, r, selected, focus));
  }

  draw(stars: Star[], selected: number, source: number | null, time: number, destinations?: number[], focus?: number) {
    const { screen: g, width: w, height: h, radius: r } = this;
    if (!w || !h) return;
    if (this.key && time >= this.lastFrame && time - this.lastFrame < 1 / 24) return;
    const targets = destinations ?? (source === null ? [] : stars[source]!.links);
    const key = [
      selected,
      source,
      focus,
      targets.join(","),
      ...stars.map((s) => [s.owner, s.fleet, s.known, s.fort, s.abandoned].join("/")),
    ].join("|");
    if (key !== this.key) {
      this.key = key;
      this.paint(stars, selected, source, targets, focus);
    }
    this.lastFrame = time;
    g.drawImage(this.chart.canvas, 0, 0, w, h);
    if (!stars.length) {
      this.paths = [];
      titleScene(g, w, h, time);
      return;
    }
    if (this.training) return kestrel(g, w, h, time);
    twinkle(g, w, h, time, this.points, r);
    const pulse = Math.round(1.4 * Math.sin(time * 4));
    for (const [i, s] of stars.entries()) {
      if (!s.known) continue;
      const p = this.points[i]!;
      if (s.terrain === 0 && !s.abandoned && s.owner !== "hollow") {
        g.drawImage(clouds[Math.floor(time * 5) % clouds.length]!, p.x - r, p.y - r, r * 2, r * 2);
      }
      if (i === focus) {
        const offset = r + 7 + Math.round(3 * Math.sin(time * 3));
        reticle(g, p, offset, gold);
        const u = Math.max(2, Math.round(r * 0.13));
        g.fillStyle = gold;
        for (let row = 0; row < 3; row++) g.fillRect(p.x - (2.5 - row) * u, p.y - offset - (3 - row) * u, (5 - 2 * row) * u, u);
      } else if (focus === undefined && (i === selected || targets.includes(i) || i === source)) {
        reticle(g, p, r + 4 + pulse, i === source ? cyan : targets.includes(i) ? "#f8ff95" : "#ffffff");
      }
    }
    if (!this.paths.length) return;
    this.paths = this.paths.filter((transit) => {
      transit.start ??= time;
      const progress = (time - transit.start) / 1.35;
      const a = this.points[transit.from]!,
        b = this.points[transit.to]!;
      if (progress >= 1) {
        if (progress >= 1.8 || transit.faction !== "terran" || stars[transit.to]!.owner !== "terran") return false;
        const arrival = (progress - 1) / 0.8;
        g.save();
        g.translate(b.x, b.y);
        g.globalAlpha = 1 - arrival;
        ring(g, r * (1 + arrival * 1.6), cyan, 2);
        for (const side of [-1, 1]) {
          ship(g, 0, "terran", Math.max(14, r * 0.84), r * side * arrival * 1.55, -arrival * r * 2, -Math.PI / 2 + side * 0.65, time);
        }
        g.restore();
        return true;
      }
      const angle = Math.atan2(b.y - a.y, b.x - a.x);
      const x = a.x + (b.x - a.x) * progress,
        y = a.y + (b.y - a.y) * progress;
      halo(g, x, y, r * 1.65, factions[transit.faction].color + "89");
      const fighter = focus === opal && transit.from === colony && transit.to === opal;
      ship(g, fighter ? 0 : 1, transit.faction, Math.max(21, r * 1.35), x, y, angle, time);
      return true;
    });
  }
}
