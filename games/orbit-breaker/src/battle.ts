import type { Faction, Mission, Tech } from "./sector";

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
      return b[k] + 0.5 * t * (c[k] - a[k] + t * (2 * a[k] - 5 * b[k] + 4 * c[k] - d[k] + t * (3 * (b[k] - c[k]) + d[k] - a[k])));
    }
    route.push({ x: coordinate(0), y: coordinate(1) });
  }
}
route.push({ x: 1094, y: 275 });
const distance = (a: Point, b: Point) => Math.hypot(a.x - b.x, a.y - b.y);
const lengths = [0];
for (let i = 1; i < route.length; i++) lengths.push(lengths[i - 1]! + distance(route[i - 1]!, route[i]!));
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
  boss = false;
  ally?: Mission["ally"];
  hatchedAt?: number;
  cloaked = false;
  link?: Ship;
  deployedAt: number;
  path: number;
  offset: number;
  hull: Hull;
  constructor(side: Side, hull: Hull, path: number, offset: number, scale: number, deployedAt: number) {
    const { x, y, angle } = along(path, offset);
    super(x, y, side, Math.round(hull.hp * scale));
    this.hull = hull;
    this.deployedAt = deployedAt;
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
  b: Unit;
  side: Side;
  age: number;
  burst: boolean;
  weapon?: "missile" | "plasma" | "strike";
}
export const wavePeriod = 21;
const siteRank = [0, 2, 1, 4, 5, 5];
export const reliefTime = 12;
const stages = [
  { period: 27, scouts: 2, grace: 2, hull: 0.5, perFleet: 0.025, corePower: 2, fortPower: 2 },
  { period: 24, scouts: 2, grace: 1, hull: 0.52, perFleet: 0.07, corePower: 4, fortPower: 5 },
  { period: 21, scouts: 1, grace: 0, hull: 0.59, perFleet: 0.05, corePower: 6, fortPower: 7 },
  { period: 19, scouts: 0, grace: 0, hull: 0.7, perFleet: 0.06, corePower: 7, fortPower: 8 },
] as const;
export class Battle {
  private readonly stage?: (typeof stages)[number];
  private furthestFront = 0;
  readonly player: Faction;
  readonly mission?: Mission;
  readonly home: Unit;
  readonly away: Unit;
  readonly fort: Unit;
  private readonly tech: Set<Tech>;
  private readonly enemyArmor: number;
  private wrecks = 0;
  private evolution = { 1: 0, "-1": 0 };
  private repairTime = 0;
  strikeCooldown = 0;
  stations: Station[] = sites.map((site) => ({ site, level: 0, reload: 0 }));
  ships: Ship[] = [];
  effects: Effect[] = [];
  firstOrder?: Hull["name"];
  credits = 240;
  wave = 0;
  remaining = 0;
  elapsed = 0;
  result: "Victory" | "Defeat" | null = null;
  private queue: { time: number; hull: Hull; side: Side; boss: boolean }[] = [];
  constructor(mission?: Mission, player: Faction = "terran") {
    this.player = player;
    this.mission = mission;
    this.tech = new Set(mission?.tech);
    const patrol = mission?.rank === 1;
    if (mission?.stage !== undefined) this.stage = stages[patrol ? 0 : Math.min(3, mission.stage)];
    const opposition = mission ? (this.stage?.hull ?? 0.7) + (this.stage?.perFleet ?? 0.1) * mission.strength : 1;
    this.enemyArmor = opposition * (mission?.enemy === "hollow" ? 1 + (mission.adaptation ?? 0) * 0.05 : 1);
    const defense = 60 * (mission?.defense ?? 0) + (this.tech.has("shields") ? 200 : 0);
    this.home = new Unit(106, 275, 1, 500 + defense);
    this.away = new Unit(1094, 275, -1, Math.round((this.training ? 240 : patrol ? 360 : 500) * opposition));
    this.fort = new Unit(sites[5].x, sites[5].y, -1, Math.round((this.training ? 0 : patrol ? 165 : 325) * opposition));
  }
  get training() {
    return this.mission?.stage === 0;
  }
  stationIncome(t: Station) {
    return t.site.income + (this.tech.has("mining") && t.site.kind === "Asteroid" ? 1 : 0);
  }
  stationPower(t: Station) {
    return t.site.power + (this.mission && sites[this.mission.terrain] === t.site ? 3 : 0);
  }
  get income() {
    const base = this.player === "terran" ? 5 : 4;
    return base + this.stations.reduce((total, t) => total + this.stationIncome(t) * t.level, 0);
  }
  get pending() {
    return this.queue.filter((entry) => entry.side === 1).length;
  }
  blocked(t: Station) {
    return t.site === sites[5] && this.fort.hp > 0;
  }
  controls(t: Station) {
    if (this.training) return t.site === sites[0];
    if (this.blocked(t)) return false;
    if (t.site === sites[0] || t.site === sites[2]) return true;
    return this.furthestFront >= t.site.x - (t.site === sites[5] ? 100 : 0);
  }
  canLaunch(hull: Hull) {
    const rank = this.mission?.rank ?? 6;
    return hull === fleet[0] || (hull === fleet[1] ? rank >= 2 : rank >= 4);
  }
  levelLimit(t: Station) {
    const rank = this.mission?.rank ?? 6;
    if (rank < siteRank[sites.indexOf(t.site)]!) return 0;
    return rank >= 3 ? 2 : 1;
  }
  upgraded(hull: Hull) {
    return (this.mission?.rank ?? 0) >= (hull === fleet[0] ? 3 : hull === fleet[1] ? 5 : 6);
  }
  build(t: Station) {
    if (!this.controls(t) || t.level >= this.levelLimit(t) || this.credits < t.site.price || this.result) return false;
    this.credits -= t.site.price;
    t.level++;
    return true;
  }
  buy(hull: Hull) {
    if (this.training && !this.stations[0]!.level) return false;
    if (this.result || !this.canLaunch(hull) || this.credits < hull.price) return false;
    this.credits -= hull.price;
    this.firstOrder ??= hull.name;
    this.order(hull, 1, 0);
    return true;
  }
  private order(hull: Hull, side: Side, delay: number, boss = false) {
    const last = this.queue.filter((entry) => entry.side === side).at(-1);
    this.queue.push({
      hull,
      side,
      boss,
      time: Math.max(this.elapsed + delay, last ? last.time + 0.65 : 0),
    });
  }
  private nextWave() {
    this.wave++;
    this.remaining = this.stage?.period ?? wavePeriod;
    if (this.mission?.boss && this.wave === 1) this.order(fleet[2], -1, 0, true);
    if (this.stage && this.wave <= this.stage.scouts) {
      this.order(fleet[0], -1, 3);
      return;
    }
    const wave = this.wave - (this.stage?.grace ?? 0);
    const groups = 2 + Math.floor(wave / 4);
    const count = this.stage ? Math.min(6, groups) : groups;
    const escort = this.mission?.enemy === "veyra" || (this.stage === stages[3] && !this.mission?.boss);
    for (let group = 0; group < count; group++) {
      const screen = group % 3 === 0 || (this.wave === 1 && !escort);
      const heavy = wave >= 5 && group % 3 === 1;
      const hull = screen ? fleet[0] : heavy ? fleet[2] : fleet[1];
      this.order(hull, -1, group * 1.6);
    }
  }
  private lanes = { 1: 0, "-1": 0 };
  private deploy() {
    this.queue = this.queue.filter(({ time, hull, side, boss }) => {
      if (time > this.elapsed) return true;
      const armor = (this.tech.has("armor") ? 1.25 : 1) + this.evolution[1] * 0.05 + (this.upgraded(hull) ? 0.25 : 0);
      const wave = this.stage ? Math.min(this.wave, 12) : this.wave;
      const enemy = this.enemyArmor * (1 + 0.07 * (wave - 1) + this.evolution[-1] * 0.05);
      const scale = side === 1 ? armor : boss ? enemy * (this.stage ? 2.8 : 2.4) : enemy;
      for (let i = 0; i < hull.count; i++) {
        const lane = hull.count === 1 ? this.lanes[side]++ % 3 : i;
        const offset = lane === 0 ? 0 : lane === 1 ? 22 : -22;
        const path = (side === 1 ? 0 : laneLength) + side * (i === 0 ? 37 : 16);
        const ship = new Ship(side, hull, path, offset, scale, this.elapsed);
        ship.boss = boss;
        this.ships.push(ship);
      }
      return false;
    });
  }
  strike() {
    if (!this.tech.has("orbital") || !this.wave || this.result || this.strikeCooldown > 0) return false;
    this.strikeCooldown = 32;
    for (const target of [...this.ships, this.fort, this.away]) {
      if (target.side === 1 || !target.hp) continue;
      this.shoot({ x: target.x, y: 0 }, target, target instanceof Ship ? 100 : 60, "strike");
    }
    return true;
  }
  private hatch(carrier: Ship) {
    carrier.hatchedAt = this.elapsed;
    for (const offset of [-46, 0, 46]) {
      const path = carrier.path - (offset === 0 ? 78 : 35);
      this.ships.push(new Ship(-1, fleet[0], path, offset, this.enemyArmor, this.elapsed));
    }
  }
  private shoot(origin: Point, target: Unit, power: number, weapon?: Effect["weapon"]) {
    if (!target.hp) return;
    const side = target.side === 1 ? -1 : 1;
    if (target instanceof Ship && target.link?.hp && weapon !== "strike") power = Math.round(power * 0.75);
    target.hp = Math.max(0, target.hp - power);
    target.flash = 0.1;
    this.effects.push({
      a: { x: origin.x, y: origin.y },
      b: target,
      side,
      age: 0,
      burst: false,
      weapon,
    });
    if (target instanceof Ship && target.boss && target.hp > 0 && target.hp <= target.maxHp / 2 && target.hatchedAt === undefined) {
      this.hatch(target);
    }
    if (target.hp === 0) {
      this.effects.push({
        a: target,
        b: target,
        side,
        age: 0,
        burst: true,
      });
      if (!(target instanceof Ship)) {
        if (target.side === -1) this.credits += 55;
        return;
      }
      if (target.side === -1) this.credits += Math.ceil(target.hull.hp / 25) * (this.tech.has("salvage") ? 2 : 1);
      if (++this.wrecks === 7) {
        if (this.player === "scrap") this.order(fleet[0], 1, 1);
        if (this.mission?.enemy === "scrap") this.order(fleet[0], -1, 1);
        this.wrecks = 0;
      }
      const attacker = side === 1 ? this.player : this.mission?.enemy;
      if (attacker === "hollow") this.evolution[side] = Math.min(6, this.evolution[side] + 1);
    }
  }
  private defend(tower: { reload: number }, origin: Point, side: Side, range: number, power: number, period: number, dt: number) {
    tower.reload -= dt;
    if (tower.reload > 0) return;
    let first: Ship | undefined;
    for (const s of this.ships) {
      if (s.side !== side && s.hp > 0 && !s.cloaked && distance(origin, s) <= range && (!first || side * (s.path - first.path) < 0))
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
      if (other.side === s.side || other.hp <= 0 || other.cloaked) continue;
      const dist = distance(other, s);
      if (dist <= nearest) {
        target = other;
        nearest = dist;
      }
    }
    const core = s.side === 1 ? this.away : this.home;
    if (!target && s.side === 1 && this.fort.hp > 0 && distance(this.fort, s) < s.hull.range + 38) target = this.fort;
    if (!target && distance(s, core) <= s.hull.range + 38) target = core;
    if (target) {
      if (s.reload <= 0) {
        const siege = !(target instanceof Ship) && s.hull === fleet[2];
        const plasma = s.side === 1 && this.tech.has("plasma");
        const upgrade = s.side === 1 && this.upgraded(s.hull);
        const power = s.hull.power * (siege ? 2 : 1);
        this.shoot(s, target, Math.round(power * (1 + (plasma ? 0.2 : 0) + (upgrade ? 0.25 : 0))), plasma ? "plasma" : undefined);
        if (s.side === 1 && s.hull === fleet[1] && this.tech.has("missiles")) this.shoot(s, target, 8, "missile");
        s.reload = s.hull.period;
      }
      return;
    }
    let step = s.hull.speed * dt;
    if (s.side === -1 && this.tech.has("gravity")) step *= 0.8;
    if (s.boss) step *= 0.7;
    for (const other of this.ships) {
      if (other === s || other.side !== s.side || other.hp <= 0 || other.offset !== s.offset) continue;
      const gap = (other.path - s.path) * s.side;
      if (gap > 0) step = Math.min(step, Math.max(0, gap - (s.boss || other.boss ? 72 : 29)));
    }
    s.path += s.side * step;
    Object.assign(s, along(s.path, s.offset));
    if (s.side === 1) this.furthestFront = Math.max(this.furthestFront, s.x);
  }
  tick(dt: number) {
    if (this.result) return;
    const ally = this.mission?.ally;
    if (ally && this.elapsed < reliefTime && this.elapsed + dt >= reliefTime) {
      const flagship = ally === "scrap";
      for (const offset of flagship ? [46] : [-40, 40]) {
        const ship = new Ship(1, flagship ? fleet[2] : fleet[1], laneLength * 0.24, offset, flagship ? 2 : 1.4, reliefTime);
        ship.ally = ally;
        this.ships.push(ship);
      }
    }
    this.elapsed += dt;
    this.strikeCooldown = Math.max(0, this.strikeCooldown - dt);
    this.credits += dt * this.income;
    this.remaining -= dt;
    if (this.remaining <= 0) this.nextWave();
    this.deploy();
    this.effects = this.effects.filter((e) => (e.age += dt) < (e.burst || e.weapon === "strike" ? 0.85 : 0.36));
    this.home.flash -= dt;
    this.away.flash -= dt;
    this.fort.flash -= dt;
    this.repairTime += dt;
    const repair = this.repairTime >= 0.5;
    if (repair) this.repairTime -= 0.5;
    for (const s of this.ships) {
      s.flash -= dt;
      if (s.side === 1) {
        s.cloaked = s.hull === fleet[0] && this.tech.has("cloak") && this.elapsed - s.deployedAt < 6;
        if (repair && this.tech.has("repair") && s.hp > 0 && s.hp < s.maxHp) s.hp++;
      }
      if ((s.side === 1 ? (s.ally ?? this.player) : this.mission?.enemy) === "veyra") {
        s.link = this.ships.find((other) => other !== s && other.side === s.side && other.hp > 0 && distance(other, s) < 90);
      }
    }
    this.defend(this.home, this.home, 1, 183, 8, 0.65, dt);
    this.defend(this.away, this.away, -1, 183, this.stage?.corePower ?? 9, 0.6, dt);
    if (this.fort.hp > 0) this.defend(this.fort, this.fort, -1, 210, this.stage?.fortPower ?? 11, 0.63, dt);
    for (const t of this.stations) if (t.level) this.defend(t, t.site, 1, t.site.range, this.stationPower(t) * t.level, 0.75, dt);
    for (const s of this.ships) if (s.hp > 0) this.advance(s, dt);
    this.ships = this.ships.filter((s) => s.hp > 0);
    if (!this.home.hp) this.result = "Defeat";
    else if (!this.away.hp) this.result = "Victory";
  }
}
