// Sprites are painted once at native pixel resolution.
export function surface(w: number, h: number) {
  const canvas = document.createElement("canvas");
  canvas.width = w;
  canvas.height = h;
  return canvas.getContext("2d")!;
}
function random(seed: number) {
  return () => {
    seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0;
    return seed / 4294967296;
  };
}
const rng = random(84721);
const field = Array.from({ length: 65536 }, rng);
function noise(x: number, y: number) {
  const i = Math.floor(x),
    j = Math.floor(y);
  const u = x - i,
    v = y - j;
  const sample = (a: number, b: number) => field[(a & 255) + 256 * (b & 255)]!;
  const row = (b: number) => sample(i, b) * (1 - u) + sample(i + 1, b) * u;
  return row(j) * (1 - v) + row(j + 1) * v;
}
function haze(x: number, y: number) {
  return noise(x, y) * 0.49 + noise(x * 2.15, y * 2.15) * 0.26 + noise(x * 4.8, y * 4.8) * 0.16 + noise(x * 10, y * 10) * 0.09;
}
export function sky() {
  const g = surface(720, 330);
  const shades = ["080b20", "0b0e28", "101232", "151640", "1d194c", "281d60", "372477", "492989", "61359a", "8441a7"];
  for (let y = 0; y < 330; y++)
    for (let x = 0; x < 720; x++) {
      const dust = haze(x / 67 + 5, y / 53);
      const band = Math.exp(-Math.pow((y - 195 + Math.sin((x - 100) / 106) * 129 + 100 * (dust - 0.5)) / 68, 2));
      const n = 1 + band * 4.7 + 6 * (dust - 0.53) + 2 * (noise(x / 7, y / 7) - 0.5) + rng() * 0.7;
      g.fillStyle = "#" + shades[Math.max(0, Math.min(9, Math.floor(n)))];
      g.fillRect(x, y, 1, 1);
    }
  for (let i = 0; i < 1650; i++) {
    const x = Math.floor(rng() * 720),
      y = Math.floor(rng() * 330);
    const size = rng();
    g.globalAlpha = 0.23 + rng() * 0.75;
    g.fillStyle = ["#a1a1ff", "#f9f0ff", "#84dbff", "#ed96ef"][i % 4]!;
    if (size > 0.978) {
      g.fillRect(x - 2, y, 5, 1);
      g.fillRect(x, y - 2, 1, 5);
      g.fillStyle = "#fff";
    } else if (size > 0.88) {
      g.fillRect(x, y, 2, 1);
    }
    g.fillRect(x, y, 1, 1);
  }
  g.globalAlpha = 1;
  return g.canvas;
}
export const stars = sky();

const palettes = [
  "161741 252564 32389c 1862bc 1a9ad3 38d5e0 87fbfc dcffff",
  "1f1b3c 3e3662 605784 8879a5 a999bf cec5e3 e2ddf5 ffffff",
  "17172f 322842 51415a 74566a 946f75 b28a7f e1b099 ffd8a3",
  "141831 322948 484165 676089 9285aa b2abcd e0def5 ffffff",
  "341744 692352 993054 db4a53 f87a47 ffa74c fcd080 fff4ba",
  "26194b 412166 63308a 8945ae b15dcd d781e8 edaffc ffeafa",
].map((p) => p.split(" ").map((c) => "#" + c));
function world(index: number) {
  const rock = index === 2 || index === 3;
  const moon = index === 1 || index === 5;
  const g = surface(86, 64),
    rad = rock ? 17 : moon ? 18 : 24;
  const colors = palettes[index]!;
  const rand = random(37842 + index);
  const craters = Array.from({ length: moon ? 15 : 7 }, () => ({
    x: rand() * 1.8 - 0.9,
    y: rand() * 1.8 - 0.9,
    r: 0.06 + rand() * 0.19,
  }));
  function ring(front: boolean) {
    if (index !== 4) return;
    for (let y = -22; y <= 22; y++)
      for (let x = -42; x <= 42; x++) {
        const a = x * 0.938 - y * 0.347,
          b = y * 0.938 + x * 0.347;
        if (b > 0 !== front) continue;
        const d = Math.hypot(a, b * 3.65);
        if (d < 29 || d > 42 || (d > 36 && d < 38)) continue;
        g.fillStyle = d < 31 ? "#b65479" : d < 33 ? "#ffab80" : d < 36 ? "#ffdda0" : "#df7e79";
        // Project the ring point onto the shadow axis, with depth from the tilted ring plane.
        const depth = b * Math.sqrt(3.65 ** 2 - 1);
        const along = x * 0.8 + y * 0.2 - depth * Math.sqrt(0.32);
        if (along > 0 && d * d - along * along < rad * rad) g.fillStyle = d < 33 || d > 36 ? "#662d5d" : "#a74c70";
        g.fillRect(x + 43, y + 32, 1, 1);
      }
  }
  ring(false);
  for (let y = -25; y <= 25; y++)
    for (let x = -25; x <= 25; x++) {
      const u = x / rad,
        v = y / rad;
      const n = haze(u * 2 + 9 * index, v * 2 + 32);
      const radius = rock ? 0.68 + 0.64 * (noise(32 + index + u * 1.65, v * 1.65) - 0.25) : 1;
      const d = Math.hypot(u, v);
      if (d > radius) continue;
      const z = Math.sqrt(Math.max(0, 1 - d * d));
      let light = (z * 0.67 - u * 0.51 - v * 0.55) * 4.7 + 1.55;
      if (rock || moon) {
        light += (n - 0.5) * (rock ? 13 : 4);
        for (const c of craters) {
          const r = Math.hypot(c.x - u, c.y - v) / c.r;
          if (r < 1) light += r > 0.75 ? (u + v < c.x + c.y ? -2 : 1.2) : -1;
        }
      } else if (index === 0) {
        const land = haze(3 * u + 11, 3.8 * v + z * 0.8);
        light += land > 0.54 ? 1 : -0.9;
        if (land > 0.64) light += 0.7;
      } else {
        const line = v + 0.21 * u + 0.14 * z;
        light += Math.sin(line * 18) * 0.74 + Math.cos(line * 39) * 0.48 + (n - 0.5) * 2;
        if (Math.hypot(u + 0.34, (line - 0.24) * 2) < 0.18) light -= 1.8;
      }
      if (!rock && d > 0.94) light += u + v < 0 ? 1.8 : 1.1;
      g.fillStyle = colors[Math.max(0, Math.min(7, Math.floor(light + rand() * 0.52)))]!;
      g.fillRect(x + 43, y + 32, 1, 1);
    }
  ring(true);
  return g.canvas;
}
export const worlds = palettes.map((_, i) => world(i));

export const clouds = Array.from({ length: 64 }, (_, step) => {
  const g = surface(48, 48);
  for (let y = -23; y <= 23; y++)
    for (let x = -23; x <= 23; x++) {
      const z = Math.sqrt(24 * 24 - x * x - y * y);
      if (!(z > 0)) continue;
      const longitude = Math.atan2(x, z) - (step * Math.PI) / 32;
      const density = noise(10 + Math.sin(longitude) * 4, y * 0.27 + Math.cos(longitude) * 2 + z * 0.07);
      if (density < 0.64) continue;
      const lit = z - x - y > 0;
      g.fillStyle = lit ? "#edffff" : "#7bcaff";
      g.globalAlpha = (density > 0.78 ? 0.88 : 0.52) * (lit ? 1 : 0.48);
      g.fillRect(x + 24, y + 24, 1, 1);
    }
  return g.canvas;
});

export const fragments = [2, 3].map((index) => {
  const g = surface(8, 7);
  const rows = ["..6654", ".655543", "76544542", "55433432", ".432232", "..3211", "...1"];
  rows.forEach((row, y) => {
    for (const [x, value] of [...row].entries()) {
      if (value === ".") continue;
      g.fillStyle = palettes[index]![Number(value)]!;
      g.fillRect(x, y, 1, 1);
    }
  });
  return g.canvas;
});

const paint = [
  "070e24 1c2546 30416a 6177a2 a6bddc f4fcff 1366be 14bde0 4dffff eaffff",
  "160c23 381b3c 583157 92537d db96a3 fff2dc b02152 f43859 ff784e ffdc84",
  "110f2a 262047 403a6b 7371a1 c5bade ffffff 5731c4 9355ff d895ff fff3ff",
  "171127 352044 614367 986079 eab1a1 fff8ea de570f ff9723 ffd64d fffff5",
].map((row) => row.split(" ").map((color) => "#" + color));

// Each row is reflected across the hull's centerline.
const patterns = [
  ["..66", "..4766", "...48866", "...254431", "774554444331", "8954467888555"],
  [
    "..3334",
    "..4555433",
    "...56776331...46",
    "..134454444334443",
    "..77333555554444431",
    "887444233334455555531",
    "99755556778899546666665",
  ],
  [
    "....46666778",
    "...555554466733",
    "..234443324554433",
    "8876555541455554433......4555443",
    "9976444431344443321444444677777354",
    "8876222221222222212333333666666233",
    "..133341155554314455544331",
    "..45551356776551344434445443",
    "887444137898765133332334444433",
    "9975553137776314555544555555443",
    "9976666667888766666666777888998",
  ],
  ["...33..77..33", "..3554.99.4553", "..366644444663", "..344555555443", "77442567776524477", "99553678987635599", "77442567776524477"],
];
export function craft(model: number, team: number) {
  const rows = patterns[model]!;
  const g = surface(Math.max(...rows.map((s) => s.length)) + 2, rows.length * 2 + 1);
  const colors = paint[team]!;
  for (const outline of [true, false]) {
    rows.forEach((row, y) =>
      [...row].forEach((value, x) => {
        if (value === ".") return;
        for (const iy of [y + 1, rows.length * 2 - 1 - y]) {
          g.fillStyle = colors[outline ? 0 : Number(value)]!;
          const size = outline ? 3 : 1;
          g.fillRect(x + 1 - (outline ? 1 : 0), iy - (outline ? 1 : 0), size, size);
        }
      }),
    );
  }
  return g.canvas;
}
export const vessels = [0, 1].map((side) => [0, 1, 2, 3].map((h) => craft(h, side)));
function station(level: number, step: number) {
  const g = surface(31, 31);
  const tower = vessels[0]![3]!;
  const panels = level === 1 ? step : 6;
  const inset = 6 - panels;
  if (level === 2) {
    for (let y = -14; y <= 14; y++)
      for (let x = -14; x <= 14; x++) {
        const r = Math.hypot(x, y);
        if (r < 10 || r > 14 || Math.min(Math.abs(x), Math.abs(y)) > 1 + step * 1.5) continue;
        g.fillStyle = r < 11 || r > 13 ? "#070e24" : r < 12 ? "#1366be" : "#4dffff";
        g.fillRect(15 + x, 15 + y, 1, 1);
      }
    for (const x of [-1, 1])
      for (const y of [-1, 1]) {
        const offset = 5 + Math.round(step * 0.66);
        g.fillStyle = "#141831";
        g.fillRect(13 + x * offset, 13 + y * offset, 5, 5);
        g.fillStyle = "#ffcc46";
        g.fillRect(14 + x * offset, 14 + y * offset, 3, 3);
      }
  }
  g.drawImage(tower, inset, 0, tower.width - 2 * inset, tower.height, 6 + inset, 8, tower.width - 2 * inset, tower.height);
  return g.canvas;
}
export const stationFrames = [1, 2].map((level) => Array.from({ length: 7 }, (_, step) => station(level, step)));

function citadel(side: number) {
  const g = surface(65, 65);
  const palette = paint[side]!;
  g.translate(32, 32);
  const box = (x: number, y: number, w: number, h: number, c: number) => {
    g.fillStyle = palette[c]!;
    g.fillRect(x, y, w, h);
  };
  function disc(radius: number, shade: number) {
    for (let y = -radius; y <= radius; y++) {
      const x = Math.round(Math.sqrt(radius * radius - y * y));
      box(-x, y, 2 * x + 1, 1, shade);
    }
  }
  disc(24, 0);
  disc(22, 3);
  disc(21, 1);
  for (let i = 0; i < 4; i++) {
    g.rotate(Math.PI / 2);
    box(-3, -31, 7, 24, 0);
    box(-2, -30, 5, 16, 3);
    box(-1, -30, 3, 9, 7);
    box(-6, -27, 13, 12, 0);
    box(-5, -26, 11, 10, 2);
    box(-4, -26, 8, 2, 5);
    box(-5, -23, 10, 3, 6);
    box(-4, -23, 8, 1, 8);
    box(6, -19, 10, 13, 0);
    box(7, -18, 8, 10, 4);
    box(9, -16, 6, 6, 2);
    box(11, -15, 2, 4, 8);
    box(-2, -19, 5, 6, 3);
    box(-1, -19, 2, 6, 5);
  }
  disc(17, 0);
  disc(16, 3);
  disc(15, 4);
  disc(13, 2);
  disc(12, 1);
  for (let i = 0; i < 4; i++) {
    g.rotate(Math.PI / 2);
    box(-5, -16, 11, 4, 1);
    box(-4, -16, 9, 1, 5);
    box(-4, -14, 9, 2, 7);
    box(-3, -14, 7, 1, 8);
    box(8, -11, 3, 3, 5);
  }
  disc(10, 0);
  disc(9, 6);
  disc(8, 7);
  disc(6, 8);
  disc(4, 9);
  box(-7, -1, 15, 2, 9);
  box(-1, -7, 2, 15, 9);
  return g.canvas;
}
export const cores = [citadel(0), citadel(1)];
