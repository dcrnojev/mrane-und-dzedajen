export interface Point {
  x: number;
  y: number;
}
export type Side = 1 | -1;
export const fleet = [
  {
    name: "Fighters",
    price: 35,
    count: 3,
    speed: 85,
    hp: 23,
    range: 82,
    power: 4,
    period: 0.65,
    role: "Three fast interceptors",
  },
  {
    name: "Frigate",
    price: 75,
    count: 1,
    speed: 61,
    hp: 126,
    range: 118,
    power: 14,
    period: 0.8,
    role: "Armored escort",
  },
  {
    name: "Dreadnought",
    price: 165,
    count: 1,
    speed: 41,
    hp: 255,
    range: 154,
    power: 28,
    period: 1.15,
    role: "Double damage to structures",
  },
] as const;
export type Hull = (typeof fleet)[number];
export const sites = [
  {
    x: 227,
    y: 93,
    kind: "Planet",
    radius: 44,
    price: 105,
    income: 2,
    range: 217,
    power: 10,
  },
  {
    x: 385,
    y: 285,
    kind: "Moon",
    radius: 31,
    price: 75,
    income: 1,
    range: 191,
    power: 9,
  },
  {
    x: 495,
    y: 432,
    kind: "Asteroid",
    radius: 28,
    price: 60,
    income: 2,
    range: 218,
    power: 4,
  },
  {
    x: 687,
    y: 91,
    kind: "Asteroid",
    radius: 30,
    price: 60,
    income: 2,
    range: 218,
    power: 4,
  },
  {
    x: 815,
    y: 252,
    kind: "Planet",
    radius: 48,
    price: 105,
    income: 2,
    range: 217,
    power: 10,
  },
  {
    x: 974,
    y: 436,
    kind: "Moon",
    radius: 33,
    price: 75,
    income: 1,
    range: 191,
    power: 9,
  },
] as const;
export type Site = (typeof sites)[number];
export const route: Point[] = [];
// Smooth the turns, then measure the lane so ship speeds stay constant.
const controls = [
  [106, 275],
  [208, 275],
  [325, 148],
  [471, 148],
  [725, 402],
  [878, 402],
  [995, 275],
  [1094, 275],
] as const;
for (let i = 0; i < controls.length - 1; i++) {
  const a = controls[Math.max(0, i - 1)]!,
    b = controls[i]!,
    c = controls[i + 1]!,
    d = controls[Math.min(controls.length - 1, i + 2)]!;
  for (let step = 0; step < 24; step++) {
    const t = step / 24;
    function coordinate(k: 0 | 1) {
      return (
        b[k] +
        0.5 *
          t *
          (c[k] -
            a[k] +
            t *
              (2 * a[k] -
                5 * b[k] +
                4 * c[k] -
                d[k] +
                t * (3 * (b[k] - c[k]) + d[k] - a[k])))
      );
    }
    route.push({ x: coordinate(0), y: coordinate(1) });
  }
}
route.push({ x: 1094, y: 275 });
const distance = (a: Point, b: Point) => Math.hypot(a.x - b.x, a.y - b.y);
const lengths = [0];
for (let i = 1; i < route.length; i++)
  lengths.push(lengths[i - 1]! + distance(route[i - 1]!, route[i]!));
export const laneLength = lengths.at(-1)!;
export function along(path: number, offset = 0) {
  const pos = Math.max(0, Math.min(laneLength, path));
  let low = 0,
    high = lengths.length - 1;
  while (high - low > 1) {
    const mid = (high + low) >> 1;
    if (lengths[mid]! <= pos) low = mid;
    else high = mid;
  }
  const a = route[low]!,
    b = route[high]!;
  const angle = Math.atan2(b.y - a.y, b.x - a.x);
  const t = (pos - lengths[low]!) / (lengths[high]! - lengths[low]!);
  return {
    x: a.x + (b.x - a.x) * t - offset * Math.sin(angle),
    y: a.y + (b.y - a.y) * t + offset * Math.cos(angle),
    angle,
  };
}

export class Unit {
  hp: number;
  reload = 0;
  flash = 0;
  angle = 0;
  x: number;
  y: number;
  side: Side;
  maxHp: number;
  constructor(x: number, y: number, side: Side, maxHp: number) {
    this.x = x;
    this.y = y;
    this.side = side;
    this.maxHp = maxHp;
    this.hp = maxHp;
  }
}
export class Ship extends Unit {
  path: number;
  offset: number;
  hull: Hull;
  constructor(
    side: Side,
    hull: Hull,
    path: number,
    offset: number,
    scale: number,
  ) {
    const { x, y, angle } = along(path, offset);
    super(x, y, side, Math.round(hull.hp * scale));
    this.hull = hull;
    this.angle = angle;
    this.path = path;
    this.offset = offset;
  }
}
export interface Station {
  site: Site;
  level: number;
  reload: number;
}
export interface Effect {
  a: Point;
  b: Point;
  side: Side;
  life: number;
  burst: boolean;
}
export const wavePeriod = 21;
export class Battle {
  home = new Unit(106, 275, 1, 500);
  away = new Unit(1094, 275, -1, 500);
  fort = new Unit(sites[5].x, sites[5].y, -1, 325);
  stations: Station[] = sites.map((site) => ({ site, level: 0, reload: 0 }));
  ships: Ship[] = [];
  effects: Effect[] = [];
  credits = 240;
  wave = 0;
  remaining = 0;
  elapsed = 0;
  result: "Victory" | "Defeat" | null = null;
  private queue: { time: number; hull: Hull; side: Side }[] = [];
  get income() {
    return (
      5 + this.stations.reduce((total, t) => total + t.site.income * t.level, 0)
    );
  }
  get pending() {
    return this.queue.filter((entry) => entry.side === 1).length;
  }
  blocked(t: Station) {
    return t.site === sites[5] && this.fort.hp > 0;
  }
  build(t: Station) {
    if (
      this.blocked(t) ||
      t.level >= 2 ||
      this.credits < t.site.price ||
      this.result
    )
      return false;
    this.credits -= t.site.price;
    t.level++;
    return true;
  }
  buy(hull: Hull) {
    if (this.result || this.credits < hull.price) return false;
    this.credits -= hull.price;
    this.order(hull, 1, 0);
    return true;
  }
  private order(hull: Hull, side: Side, delay: number) {
    const last = this.queue.filter((entry) => entry.side === side).at(-1);
    this.queue.push({
      hull,
      side,
      time: Math.max(this.elapsed + delay, last ? last.time + 0.65 : 0),
    });
  }
  private nextWave() {
    this.wave++;
    this.remaining = wavePeriod;
    for (let group = 0; group < 2 + Math.floor(this.wave / 4); group++) {
      const hull =
        group % 3 === 0 || this.wave === 1
          ? fleet[0]
          : this.wave >= 5 && group % 3 === 1
            ? fleet[2]
            : fleet[1];
      this.order(hull, -1, group * 1.6);
    }
  }
  private lanes = { 1: 0, "-1": 0 };
  private deploy() {
    this.queue = this.queue.filter(({ time, hull, side }) => {
      if (time > this.elapsed) return true;
      const scale = side === 1 ? 1 : 1 + 0.07 * (this.wave - 1);
      for (let i = 0; i < hull.count; i++) {
        const lane = hull.count === 1 ? this.lanes[side]++ % 3 : i;
        const offset = lane === 0 ? 0 : lane === 1 ? 22 : -22;
        const path = (side === 1 ? 0 : laneLength) + side * (i === 0 ? 37 : 16);
        this.ships.push(new Ship(side, hull, path, offset, scale));
      }
      return false;
    });
  }
  private shoot(origin: Point, target: Unit, power: number) {
    const side = target.side === 1 ? -1 : 1;
    target.hp = Math.max(0, target.hp - power);
    target.flash = 0.1;
    this.effects.push({
      a: { x: origin.x, y: origin.y },
      b: { x: target.x, y: target.y },
      side,
      life: 0.14,
      burst: false,
    });
    if (target.hp === 0) {
      this.effects.push({
        a: target,
        b: target,
        side,
        life: 0.48,
        burst: true,
      });
      if (target.side === -1)
        this.credits +=
          target instanceof Ship ? Math.ceil(target.hull.hp / 25) : 55;
    }
  }
  private defend(
    tower: { reload: number },
    origin: Point,
    side: Side,
    range: number,
    power: number,
    period: number,
    dt: number,
  ) {
    tower.reload -= dt;
    if (tower.reload > 0) return;
    let first: Ship | undefined;
    for (const s of this.ships) {
      if (
        s.side !== side &&
        s.hp > 0 &&
        distance(origin, s) <= range &&
        (!first || side * (s.path - first.path) < 0)
      )
        first = s;
    }
    if (first) {
      this.shoot(origin, first, power);
      tower.reload = period;
    }
  }
  private advance(s: Ship, dt: number) {
    s.reload -= dt;
    let target: Unit | undefined;
    let nearest: number = s.hull.range;
    for (const other of this.ships) {
      if (other.side === s.side || other.hp <= 0) continue;
      const dist = distance(other, s);
      if (dist <= nearest) {
        target = other;
        nearest = dist;
      }
    }
    const core = s.side === 1 ? this.away : this.home;
    if (
      !target &&
      s.side === 1 &&
      this.fort.hp > 0 &&
      distance(this.fort, s) < s.hull.range + 38
    )
      target = this.fort;
    if (!target && distance(s, core) <= s.hull.range + 38) target = core;
    if (target) {
      if (s.reload <= 0) {
        const siege = !(target instanceof Ship) && s.hull === fleet[2];
        this.shoot(s, target, s.hull.power * (siege ? 2 : 1));
        s.reload = s.hull.period;
      }
      return;
    }
    let step = s.hull.speed * dt;
    for (const other of this.ships) {
      if (
        other === s ||
        other.side !== s.side ||
        other.hp <= 0 ||
        other.offset !== s.offset
      )
        continue;
      const gap = (other.path - s.path) * s.side;
      if (gap > 0) step = Math.min(step, Math.max(0, gap - 29));
    }
    s.path += s.side * step;
    Object.assign(s, along(s.path, s.offset));
  }
  tick(dt: number) {
    if (this.result) return;
    this.elapsed += dt;
    this.credits += dt * this.income;
    this.remaining -= dt;
    if (this.remaining <= 0) this.nextWave();
    this.deploy();
    this.effects = this.effects.filter((e) => (e.life -= dt) > 0);
    for (const u of [this.home, this.away, this.fort, ...this.ships])
      u.flash -= dt;
    this.defend(this.home, this.home, 1, 183, 8, 0.65, dt);
    this.defend(this.away, this.away, -1, 183, 9, 0.6, dt);
    if (this.fort.hp > 0)
      this.defend(this.fort, this.fort, -1, 210, 11, 0.63, dt);
    for (const t of this.stations)
      if (t.level)
        this.defend(
          t,
          t.site,
          1,
          t.site.range,
          t.site.power * t.level,
          0.75,
          dt,
        );
    for (const s of this.ships) if (s.hp > 0) this.advance(s, dt);
    this.ships = this.ships.filter((s) => s.hp > 0);
    if (!this.home.hp) this.result = "Defeat";
    else if (!this.away.hp) this.result = "Victory";
  }
}
