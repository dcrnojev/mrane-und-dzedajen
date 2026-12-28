import { test } from "node:test";
import assert from "node:assert/strict";
import "./resolve.mjs";
import { factions } from "../src/sector.ts";
import { layouts, missionLayout } from "../src/layouts.ts";

const { Battle, Ship, fleet, laneLength } = await import("../src/battle.ts");
const duel = { enemy: "terran", strength: 3, defense: 0, tech: [], terrain: -1, boss: false };
const [fighters, frigate, dreadnought] = fleet;
function advance(battle, seconds) {
  for (let i = 0; i < 60 * seconds && !battle.result; i++) battle.tick(1 / 60);
}

test("the wave preview counts the ships that actually arrive, including scouts, escorts and the carrier", () => {
  for (const [options, expected] of [
    [duel, [fighters, fighters, fighters, fighters, fighters, fighters]],
    [{ ...duel, stage: 1 }, [fighters, fighters, fighters]],
    [{ ...duel, enemy: "veyra" }, [fighters, fighters, fighters, frigate]],
    [{ ...duel, boss: true, stage: 3 }, [dreadnought, fighters, fighters, fighters, fighters, fighters, fighters]],
  ]) {
    const b = new Battle(options);
    const preview = b.upcoming;
    assert.deepEqual(
      preview.flatMap(({ hull }) => Array(hull.count).fill(hull)),
      expected,
    );
    assert.equal(
      preview.some((order) => order.boss),
      options.boss,
    );
    advance(b, 4);
    assert.deepEqual(
      b.ships.map((s) => s.hull),
      expected,
    );
    assert.notEqual(b.upcoming, preview);
    assert.ok(!b.upcoming.some((order) => order.boss));
  }
});

test("an invading fleet secures its first site and the mothership advances the launch point", () => {
  for (const layout of layouts) {
    const b = new Battle({ ...duel, invasion: true }, "terran", layout);
    assert.ok(b.stations.every((station) => !b.build(station)));
    assert.ok(b.buy(fighters));
    const origin = b.home.x;
    advance(b, 2);
    assert.ok(b.build(b.stations[0]));
    advance(b, 4);
    assert.ok(b.home.x > origin && b.home.x < b.stations[0].site.x);
    assert.ok(b.buy(frigate));
    b.tick(1 / 60);
    assert.ok(b.ships.find((s) => s.side === 1 && s.hull === frigate).x > b.home.x);
  }
});

test("boost runs on simulation time and replenishes once at the next wave", () => {
  const b = new Battle();
  assert.ok(!b.boost());
  b.buy(fighters);
  b.tick(1 / 60);
  assert.ok(b.boost() && !b.boost());
  const ship = b.ships[0];
  const path = ship.path;
  advance(b, 1);
  assert.ok(Math.abs(ship.path - path - 85 * 1.75) < 0.001);
  advance(b, 3.1);
  assert.equal(b.boostTime, 0);
  assert.ok(!b.boost());
  advance(b, 17);
  assert.equal(b.wave, 2);
  assert.ok(b.boost());
});

test("Noctis requires both targets even when orbital fire takes the core first", () => {
  for (const coreFirst of [true, false]) {
    const b = new Battle({ ...duel, boss: true, stage: 3, tech: ["orbital"] });
    advance(b, 1);
    const carrier = b.ships.find((s) => s.boss);
    const [first, last] = coreFirst ? [b.away, carrier] : [carrier, b.away];
    first.hp = 1;
    assert.ok(b.strike());
    b.tick(1 / 60);
    assert.equal(first.hp, 0);
    assert.equal(b.result, null);
    last.hp = 0;
    b.tick(1 / 60);
    assert.equal(b.result, "Victory");
  }
});

test("classic opening keeps the same budget, fort, waves and defeat state", () => {
  const b = new Battle();
  assert.equal(b.credits, 240);
  assert.equal(b.income, 5);
  assert.equal(b.build(b.stations[5]), false);
  advance(b, 2);
  assert.equal(b.ships.length, 6);
  assert.ok(b.ships.every((s) => s.hull === fighters && s.side === -1));
  assert.equal(b.strike(), false);
  advance(b, 90);
  assert.equal(b.result, "Defeat");
  assert.equal(b.buy(frigate), false);
  assert.equal(b.build(b.stations[0]), false);
});

test("garrison, local batteries and mining apply to the selected world and asteroid levels", () => {
  const b = new Battle({ ...duel, terrain: 2, defense: 2, tech: ["shields", "mining"] });
  assert.equal(b.home.hp, 820);
  assert.equal(b.stationPower(b.stations[2]), 7);
  assert.equal(b.stationPower(b.stations[3]), 4);
  assert.ok(b.build(b.stations[2]));
  assert.ok(b.build(b.stations[2]));
  assert.ok(!b.build(b.stations[2]));
  assert.ok(b.build(b.stations[0]));
  assert.equal(b.income, 13);
  assert.equal(b.credits, 15);
});

test("choosing a role spends the quoted price once and upgrades keep the same trade-off", () => {
  const b = new Battle({ ...duel, terrain: 2, tech: ["mining"] });
  const rock = b.stations[2],
    planet = b.stations[0];
  assert.ok(b.build(rock, "Refinery"));
  assert.equal(b.credits, 180);
  assert.equal(b.income, 9);
  assert.equal(b.stationPower(rock), 4);
  assert.ok(!b.build(rock, "Battery"));
  assert.ok(b.build(planet, "Battery"));
  assert.equal(b.stationPower(planet), 15);
  assert.equal(b.income, 10);
  assert.ok(b.build(rock));
  assert.equal(b.income, 14);
  assert.equal(b.credits, 15);
  assert.ok(!b.build(planet));
  const patrol = new Battle({ ...duel, rank: 1 });
  assert.ok(!patrol.build(patrol.stations[0], "Battery"));
  assert.equal(patrol.credits, 240);
});

test("a fighter blocked by a firing dreadnought changes lane to get within range", () => {
  const b = new Battle();
  const lead = new Ship(1, dreadnought, 500, 0, 100, 0);
  const escort = new Ship(1, fighters, 471, 0, 100, 0);
  const target = new Ship(-1, dreadnought, 640, 0, 100, 0);
  b.ships.push(lead, escort, target);
  b.remaining = 30;
  advance(b, 9);
  assert.equal(escort.path, 471);
  advance(b, 3);
  assert.notEqual(escort.offset, 0);
  assert.ok(escort.path > lead.path && escort.reload > 0);
});

test("orbital fire bypasses linked shields, pays salvage once and recharges in battle time", () => {
  const b = new Battle({ ...duel, enemy: "veyra", tech: ["orbital", "salvage"] });
  assert.ok(!b.strike());
  b.buy(frigate);
  advance(b, 1);
  const before = b.credits;
  assert.ok(b.strike());
  assert.ok(!b.strike());
  assert.equal(b.credits - before, 6);
  assert.equal(b.away.hp, 440);
  assert.equal(b.fort.hp, 265);
  assert.equal(b.home.hp, 500);
  assert.equal(b.ships.find((s) => s.side === 1).hp, frigate.hp);
  advance(b, 31);
  assert.ok(!b.strike());
  advance(b, 1.1);
  assert.ok(b.strike());
});

test("phase cloak expires, armor raises the repair limit and gravity slows the other side only", () => {
  const b = new Battle({ ...duel, tech: ["armor", "repair", "cloak", "gravity"] });
  b.buy(fighters);
  advance(b, 1);
  const ship = b.ships.find((s) => s.side === 1);
  assert.equal(ship.maxHp, 29);
  assert.ok(ship.cloaked);
  assert.ok(Math.abs(ship.path - 122) < 0.001);
  assert.ok(Math.abs(laneLength - b.ships.find((s) => s.side === -1).path - 105) < 0.001);
  ship.hp = 25;
  advance(b, 1);
  assert.equal(ship.hp, 27);
  advance(b, 4.1);
  assert.ok(!ship.cloaked);
  assert.equal(ship.hp, 29);
});

test("linked Veyra share protection against plasma guns and the follow-up missile", () => {
  const b = new Battle({ ...duel, enemy: "veyra", tech: ["plasma", "missiles"] });
  const target = new Ship(-1, frigate, 550, 0, 1, 0);
  b.ships.push(new Ship(1, frigate, 500, 0, 1, 0), target, new Ship(-1, frigate, 600, 0, 1, 0));
  b.tick(1 / 60);
  assert.ok(target.link);
  assert.equal(target.hp, 107);
  assert.deepEqual(
    b.effects.filter((e) => e.side === 1).map((e) => e.weapon),
    ["plasma", "missile"],
  );
});

test("Scrapborn recycle seven wrecks into a squadron and Hollow fighters evolve with each kill", () => {
  for (const player of ["scrap", "hollow"]) {
    const b = new Battle({ ...duel, tech: ["orbital"] }, player);
    advance(b, 2);
    b.ships.push(new Ship(-1, fighters, 600, 0, 1, 0));
    b.strike();
    if (player === "hollow") b.buy(fighters);
    advance(b, 2);
    assert.equal(b.ships.length, 3);
    assert.ok(b.ships.every((s) => s.side === 1 && s.maxHp === (player === "hollow" ? 30 : 23)));
  }
});

function siege(b, orders, homePlanet = false) {
  assert.ok(b.build(b.stations[2]) && b.build(b.stations[2]));
  if (homePlanet) assert.ok(b.build(b.stations[0]));
  let i = 0;
  for (let turn = 0; turn < 310 && !b.result; turn++) {
    if (b.controls(b.stations[3])) b.build(b.stations[3]);
    if (b.buy(orders[i % orders.length])) i++;
    advance(b, 0.5);
  }
  return b.result;
}

test("the drill and first patrol keep the original route before the campaign opens up", () => {
  const patrol = { ...duel, terrain: 4, rank: 1, stage: 1 };
  assert.equal(missionLayout({ ...patrol, rank: 0, stage: 0 }), layouts[0]);
  assert.equal(missionLayout(patrol), layouts[0]);
  assert.notEqual(missionLayout({ ...patrol, rank: 2 }), layouts[0]);
  assert.equal(missionLayout({ ...patrol, boss: true, stage: 3, rank: 6 }), layouts[2]);
});

for (const layout of layouts) {
  test(layout.name + " connects the cores and puts every station within range of passing ships", () => {
    const b = new Battle(undefined, "terran", layout);
    const distance = (a, b) => Math.hypot(a.x - b.x, a.y - b.y);
    assert.equal(distance(b.home, layout.along(0)), 0);
    assert.equal(distance(b.away, layout.along(layout.laneLength)), 0);
    assert.equal(b.stations.filter((station) => b.blocked(station)).length, 1);
    assert.equal(distance(b.fort, layout.fort), 0);
    for (const { site } of b.stations) {
      const gap = Math.min(...layout.route.map((point) => distance(site, point)));
      assert.ok(gap > site.radius + 22 && gap < site.range, site.kind);
      if (site.fort) assert.ok(gap < fighters.range + 38);
    }
    // Territory control follows the furthest x coordinate reached by the fleet.
    assert.ok(layout.route.every((point, i, route) => !i || point.x > route[i - 1].x));
  });

  test(layout.name + " has a winning opening for every Skirmish matchup", () => {
    const openings = [
      [dreadnought],
      [frigate],
      [fighters, dreadnought],
      [dreadnought, fighters, frigate],
      [frigate, dreadnought],
      [fighters, frigate, dreadnought],
    ];
    for (const player of Object.keys(factions))
      for (const enemy of Object.keys(factions)) {
        const won = openings.some((orders) =>
          [false, true].some((planet) => siege(new Battle({ ...duel, enemy }, player, layout), orders, planet) === "Victory"),
        );
        assert.ok(won, player + " vs " + enemy);
      }
  });
}

test("the brood carrier hatches a single escort at half hull, after the strike lands", () => {
  const b = new Battle({ ...duel, enemy: "hollow", tech: ["orbital"], boss: true });
  advance(b, 1);
  const carrier = b.ships.find((ship) => ship.boss);
  carrier.hp = carrier.maxHp / 2 + 100;
  assert.ok(b.strike());
  advance(b, 0.1);
  assert.equal(carrier.hp, carrier.maxHp / 2);
  assert.equal(b.ships.filter((s) => s.hull === fighters).length, 3);
  b.strikeCooldown = 0;
  assert.ok(b.strike());
  advance(b, 0.1);
  assert.equal(b.ships.length, 1);
});

test("the strongest Hollow siege deploys one carrier and a researched fleet can break through", () => {
  const boss = { ...duel, enemy: "hollow", strength: 5, boss: true, terrain: 3, rank: 6, stage: 3, adaptation: 3 };
  const idle = new Battle(boss);
  advance(idle, 22);
  assert.equal(idle.ships.filter((s) => s.boss).length, 1);
  advance(idle, 60);
  assert.equal(idle.result, "Defeat");
  assert.equal(siege(new Battle({ ...boss, tech: ["plasma", "armor", "mining"] }), [dreadnought]), "Victory");
  assert.equal(siege(new Battle({ ...boss, rank: 4, ally: "scrap", tech: ["mining"] }), [dreadnought]), "Victory");
});

test("the drill has one station, no fort, and the two guided orders suffice without extra input", () => {
  const b = new Battle({ ...duel, rank: 0, stage: 0, terrain: 0, strength: 1 });
  assert.equal(b.fort.hp, 0);
  assert.equal(b.buy(fighters), false);
  assert.ok(b.stations.slice(1).every((s) => !b.controls(s) && !b.build(s)));
  assert.ok(b.build(b.stations[0]));
  assert.ok(!b.build(b.stations[0]));
  assert.ok(!b.buy(frigate) && !b.buy(dreadnought));
  assert.ok(b.buy(fighters) && b.buy(fighters));
  assert.equal(b.pending, 2);
  advance(b, 28);
  assert.equal(b.result, "Victory");
});

test("allies warp in once during combat and fight in their own ships", () => {
  for (const ally of ["scrap", "veyra"]) {
    const b = new Battle({ ...duel, enemy: "hollow", stage: 2, rank: 4, ally });
    advance(b, 11);
    assert.ok(!b.ships.some((s) => s.side === 1));
    advance(b, 2);
    const relief = b.ships.filter((s) => s.side === 1);
    assert.ok(relief.every((s) => s.ally === ally));
    if (ally === "scrap") {
      assert.equal(relief.length, 1);
      assert.equal(relief[0].hull, dreadnought);
      assert.ok(relief[0].maxHp > dreadnought.hp);
    } else {
      assert.equal(relief.length, 2);
      assert.ok(relief.every((s) => s.hull === frigate && s.link));
    }
    b.ships = [];
    advance(b, 20);
    assert.ok(!b.ships.some((s) => s.side === 1));
  }
});

test("the Hollow adapt between battles without toughening cores or other factions", () => {
  for (const enemy of ["hollow", "scrap"]) {
    const b = new Battle({ ...duel, enemy, adaptation: 3 });
    advance(b, 1);
    assert.equal(b.ships[0].maxHp, enemy === "hollow" ? 26 : 23);
    assert.equal(b.away.hp, 500);
  }
});

test("promotions gate orders, upgrades, site access and veteran ships independently of credits", () => {
  const patrol = new Battle({ ...duel, rank: 1, stage: 1 });
  assert.ok(!patrol.buy(frigate) && !patrol.buy(dreadnought));
  assert.ok(patrol.build(patrol.stations[2]));
  assert.ok(!patrol.build(patrol.stations[2]));
  assert.equal(patrol.credits, 180);
  assert.ok(patrol.buy(fighters));
  const escort = new Battle({ ...duel, rank: 2, stage: 1 });
  assert.ok(escort.buy(frigate) && !escort.buy(dreadnought));
  const veterans = new Battle({ ...duel, rank: 3, stage: 2 });
  assert.ok(veterans.build(veterans.stations[2]) && veterans.build(veterans.stations[2]));
  assert.deepEqual(
    veterans.stations.map((s) => veterans.levelLimit(s)),
    [2, 2, 2, 0, 0, 0],
  );
  assert.ok(veterans.buy(fighters));
  veterans.tick(1 / 60);
  assert.equal(veterans.ships[0].maxHp, 29);
  const siege = new Battle({ ...duel, rank: 4, stage: 2 });
  assert.ok(siege.buy(dreadnought));
  assert.deepEqual(
    siege.stations.map((s) => siege.levelLimit(s)),
    [2, 2, 2, 2, 0, 0],
  );
  const vanguard = new Battle({ ...duel, rank: 5, stage: 3 });
  assert.deepEqual(
    fleet.map((h) => vanguard.upgraded(h)),
    [true, true, false],
  );
  assert.ok(vanguard.stations.every((s) => vanguard.levelLimit(s) === 2));
  const flagship = new Battle({ ...duel, rank: 6, stage: 3 });
  assert.ok(fleet.every((h) => flagship.upgraded(h)));
  const classic = new Battle();
  assert.ok(fleet.every((h) => classic.canLaunch(h) && !classic.upgraded(h)));
  assert.ok(!classic.build(classic.stations[3]));
  assert.equal(classic.credits, 240);
});

test("forward sites need a friendly advance and the hostile moon also requires its fort to fall", () => {
  const b = new Battle({ ...duel, rank: 5, stage: 3 });
  assert.deepEqual(
    b.stations.map((s) => b.controls(s)),
    [true, false, true, false, false, false],
  );
  assert.ok(!b.build(b.stations[1]));
  assert.equal(b.credits, 240);
  b.ships.push(new Ship(-1, fighters, laneLength / 2, 0, 1, 0));
  b.tick(1 / 60);
  assert.ok(!b.controls(b.stations[1]));
  b.ships = [new Ship(1, fighters, laneLength / 2, 0, 1, 0)];
  b.tick(1 / 60);
  b.ships = [];
  assert.ok(b.build(b.stations[1]));
  assert.ok(!b.build(b.stations[3]));
  b.fort.hp = 0;
  assert.ok(!b.controls(b.stations[5]));
  b.ships = [new Ship(1, fighters, laneLength - 170, 0, 1, 0)];
  b.tick(1 / 60);
  assert.ok(b.controls(b.stations[5]));
  b.fort.hp = 100;
  assert.ok(!b.controls(b.stations[5]));
});

test("the first patrol is winnable from either station with modestly spaced fighter orders", () => {
  for (const site of [0, 2]) {
    const b = new Battle({ ...duel, rank: 1, stage: 1, terrain: 2, enemy: "scrap", strength: 1, defense: 3 });
    assert.ok(b.build(b.stations[site]));
    for (let i = 0; i < 15 && !b.result; i++) {
      advance(b, 6);
      b.buy(fighters);
    }
    assert.equal(b.result, "Victory");
  }
});

test("an early mixed escort and two different flagship fleets can win without a full tech tree", () => {
  const escort = new Battle({ ...duel, rank: 2, stage: 1, enemy: "scrap", strength: 2, terrain: 3 });
  escort.build(escort.stations[2]);
  let order = fighters;
  for (let turn = 0; turn < 60 && !escort.result; turn++) {
    if (escort.buy(order)) order = order === fighters ? frigate : fighters;
    advance(escort, 2);
  }
  assert.equal(escort.result, "Victory");
  for (const hull of [dreadnought, frigate]) {
    const b = new Battle({
      ...duel,
      enemy: "hollow",
      boss: true,
      rank: 6,
      stage: 3,
      terrain: 3,
      strength: 5,
      defense: 1,
      tech: ["mining"],
    });
    b.build(b.stations[2]);
    b.build(b.stations[2]);
    for (let turn = 0; turn < 150 && !b.result; turn++) {
      b.build(b.stations[3]);
      b.buy(hull);
      advance(b, hull === frigate ? 2 : 1);
    }
    assert.equal(b.result, "Victory");
  }
});
