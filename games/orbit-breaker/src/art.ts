import type { Faction } from "./sector";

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
  "100517 2e102c 4e123a 8d1741 be2048 e05d6a ee1443 ff3754 ff9276 ffeabc",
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
const foundry = [
  ["..456..77", ".87362.88733", ".87655676774", "447633344", "9767788577", "98544673555"],
  [
    ".3344455....76",
    ".5887676...78833",
    ".73366334445776888",
    "8877334334677788832",
    "977333655431666754",
    "..457767655567744335551",
    "..267766688877766444433",
  ],
  [
    "........33............88",
    "..45544333.....777...8876543",
    "..477743333..3377734457788833",
    "88776677774444545466776997766",
    "997433667732224437663476677331",
    "88766443212221233214466777343",
    "..3355555455.....44432333556",
    ".366777763344444555437777655443",
    ".476677775433337877776666737774433",
    "9773364443122257979998444333232333",
    "9983446677776578889987443344466776",
  ],
  ["..86...33...68", "..76...46...67", ".57844488444875", ".77667377376677", "45676655555667654", "84433769896733448", "88766678987666788"],
];
const prisms = [
  [".......8", ".....878", "...8776", "..8766", "88767698", "99769898766"],
  [
    "...............88",
    "...........887776",
    "......88877666",
    "...98776334",
    ".8877654366788",
    "98776678987667788",
    "..8877899987666677788",
  ],
  [
    ".....................888877",
    "................888877776",
    "...........888877766663",
    ".......88877766666443",
    "...988777663334554",
    ".9987766678888766",
    "...87766678899887766....877766",
    "....87634367777888887777776",
    ".9987766677788877666677777788",
    "9877767778999988777766677888877",
    ".87766678899999887666666677778888",
  ],
  [".......887", ".87...79887...78", ".878.6789767.878", "..7767678767677", "..8766777776678", ".987678898876789", "87767889998876778"],
];
const brood = [
  [".......8766", "....38763", "..53663", "73231466778", "9762279642", ".363178776"],
  [
    "............4867",
    ".........436763",
    "...5432336762....8874",
    "..76763566222226773",
    "8876224376645663",
    "...324327789763",
    ".54322237768986664",
  ],
  [
    "..................3667986",
    "..............3667666",
    "..........35676623...........87763",
    "88763466364662322.......35776663",
    "9987665422322366666666776663",
    "8876223212234567622233",
    "...132212676233233666667776",
    ".476622126366222233466663",
    "..231116222233666789763556667",
    "7862223221222367899987666333",
    "9976334622223667899998766666778",
  ],
  ["..86.........68", "...773.....377", "....766666667", ".677622322226776", "..8732678762378", "..4367899987634", "87666689998666678"],
];
function paintCraft(rows: string[], team: number) {
  const g = surface(Math.max(...rows.map((s) => s.length)) + 2, rows.length * 2 + 1);
  const colors = paint[team]!;
  for (const outline of [true, false]) {
    rows.forEach((row, y) =>
      [...row].forEach((value, x) => {
        if (value === ".") return;
        const bottom = rows.length * 2 - 1 - y;
        // The salvagers bolt a different wing to each side.
        const shift = foundry.includes(rows) && y < rows.length - 2 ? Math.min(3, rows.length - 2 - y, g.canvas.width - 2 - row.length) : 0;
        for (const iy of [y + 1, bottom]) {
          g.fillStyle = colors[outline ? 0 : Number(value)]!;
          const size = outline ? 3 : 1;
          g.fillRect(x + 1 - (outline ? 1 : 0) + (iy === bottom ? shift : 0), iy - (outline ? 1 : 0), size, size);
        }
      }),
    );
  }
  return g.canvas;
}
export function craft(model: number, team: number) {
  return paintCraft(patterns[model]!, team);
}
const hulls = [patterns, patterns, prisms, foundry, brood];
export const vessels = hulls.map((models, team) => models.map((rows) => paintCraft(rows, team)));
export const freighter = paintCraft(
  [
    "....44444.44444.44444",
    "..377787737778737778773",
    "88769666476966647696664..344",
    "997676664767666476766642467788",
    "8866555546655554665555434666553",
    "...11111111111111111111234566653",
    "87666666677777777777777778889998",
  ],
  3,
);
const carriers = new Map<number, HTMLCanvasElement>();
export function mothership(team: number) {
  const cached = carriers.get(team);
  if (cached) return cached;
  const image = paintCraft(
    [
      ".........6777888",
      ".....44667777766653333",
      "...466654444566666666633333",
      "..37554453334444555566666666778",
      "8877333222222322333344445555555554",
      "99664446787787877877867777666666666",
      "88623334444444445555544444443333222",
      "..12333211111222223333222211111",
      "...234544444554443333221",
      "8877433334444455554444433333322222",
      "997654444677765555555556666777777788",
      "886533333566665544443333444433333333",
      "...2112333333322233322222",
      "....2333444555555443333333322222",
      "...3766666677877766666655555555554",
      "8877755554444444444555555555566666666",
      "99766666666778888777777777777888888888",
    ],
    team,
  );
  carriers.set(team, image);
  return image;
}
export const livery = { terran: 0, veyra: 2, scrap: 3, hollow: 4 };
const mirrors = new Map<number, HTMLCanvasElement[]>();
export function opponentCraft(team: number) {
  if (team === 0) return vessels[1]!;
  const cached = mirrors.get(team);
  if (cached) return cached;
  const fleet = hulls[team]!.map((rows) => paintCraft(rows, team === 4 ? 0 : 1));
  mirrors.set(team, fleet);
  return fleet;
}
export function craftFor(model: number, faction: Faction) {
  return vessels[livery[faction]]![model]!;
}
function station(team: number, level: number, step: number) {
  const g = surface(31, 31);
  const tower = vessels[team]![3]!;
  const palette = paint[team]!;
  const panels = level === 1 ? step : 6;
  const inset = 6 - panels;
  if (level === 2) {
    for (let y = -14; y <= 14; y++)
      for (let x = -14; x <= 14; x++) {
        const r = Math.hypot(x, y);
        if (r < 10 || r > 14 || Math.min(Math.abs(x), Math.abs(y)) > 1 + step * 1.5) continue;
        g.fillStyle = palette[r < 11 || r > 13 ? 0 : r < 12 ? 6 : 8]!;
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
const stationFrames = new Map<number, HTMLCanvasElement>();
export function stationFrame(team: number, level: number, step: number) {
  const id = (team * 2 + level) * 7 + step;
  const cached = stationFrames.get(id);
  if (cached) return cached;
  const frame = station(team, level, step);
  stationFrames.set(id, frame);
  return frame;
}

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
    if (side === 2) {
      for (let y = -31; y < -12; y++) {
        const w = Math.round((31 + y) * 0.53);
        box(-w - 1, y, w * 2 + 3, 1, 0);
        box(-w, y, w * 2 + 1, 1, 7);
        box(-w, y, w + 1, 1, 8);
      }
      box(-1, -26, 3, 11, 5);
      continue;
    }
    if (side === 4) {
      for (let y = -31; y < -13; y++) {
        const x = Math.round(Math.sin((y + 27) * 0.23) * 6);
        const w = Math.round((31 + y) * 0.36);
        box(x - w - 1, y, 2 * w + 3, 1, 0);
        box(x - w, y, 2 * w + 1, 1, 3);
        box(x - w, y, w + 1, 1, 6);
        box(x - w, y, 1, 1, 8);
      }
      continue;
    }
    if (side === 3) {
      const shift = i % 2 ? 3 : -5;
      box(-10 + shift, -29, 21, 17, 0);
      box(-9 + shift, -28, 19, 14, 2);
      box(-9 + shift, -28, 19, 4, 7);
      for (let x = -7; x < 10; x += 5) box(x + shift, -26, 2, 7, 8);
      box(-10 + shift, -20, 21, 4, 3);
      continue;
    }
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
export const cores = paint.map((_, side) => citadel(side));
