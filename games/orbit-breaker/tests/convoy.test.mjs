import { test } from "node:test";
import assert from "node:assert/strict";
import "./resolve.mjs";
import { factions } from "../src/sector.ts";
import { layouts } from "../src/layouts.ts";

const { Battle, Ship, fleet } = await import("../src/battle.ts");
const [fighters, frigate, dreadnought] = fleet;
const convoy = { convoy: true, enemy: "terran", strength: 3, defense: 0, tech: [], terrain: -1, boss: false };

function advance(battle, seconds) {
  for (let frame = 0; frame < 60 * seconds && !battle.result; frame++) battle.tick(1 / 60);
}

function escort(battle, orders) {
  let next = 0;
  for (let turn = 0; turn < 45 && !battle.result; turn++) {
    if (battle.buy(orders[next])) next = (next + 1) % orders.length;
    advance(battle, 2);
  }
  return battle.result;
}

test("freighters launch on battle time and pass blocked escorts without shooting or taking their boost", () => {
  const b = new Battle(convoy);
  assert.equal(b.nextFreighter, 6);
  advance(b, 5);
  assert.ok(!b.ships.some((s) => s.freighter));
  advance(b, 2);
  const miner = b.ships.find((s) => s.freighter);
  assert.ok(Math.abs(b.nextFreighter - 17) < 0.001);
  const escort = new Ship(1, frigate, miner.path + 30, miner.offset, 1, b.elapsed);
  const attacker = new Ship(-1, frigate, miner.path + 60, miner.offset, 1, b.elapsed);
  escort.reload = 3;
  b.ships.push(escort, attacker);
  assert.ok(b.boost());
  const start = miner.path;
  advance(b, 1);
  assert.ok(miner.path > escort.path);
  assert.ok(Math.abs(miner.path - start - 32) < 0.001);
  assert.equal(miner.reload, 0);
});

test("losing one freighter leaves a chance for the other two, even with a full-health gate", () => {
  const b = new Battle(convoy);
  assert.equal(escort(b, [dreadnought]), "Victory");
  assert.equal(b.lost, 1);
  assert.equal(b.delivered, 2);
  assert.equal(b.nextFreighter, null);
  assert.equal(b.away.hp, b.away.maxHp);
  assert.ok(!b.ships.some((ship) => ship.freighter));
});

test("the extraction gate is immune to orbital fire and the escort also works from a mothership", () => {
  const b = new Battle({ ...convoy, invasion: true, tech: ["orbital"] });
  const start = b.home.x;
  assert.ok(b.buy(frigate));
  advance(b, 2);
  assert.ok(b.strike());
  assert.equal(escort(b, [frigate]), "Victory");
  assert.ok(b.home.x > start);
  assert.equal(b.away.hp, b.away.maxHp);
  assert.equal(b.delivered, 2);
});

test("a second loss or a destroyed home ends the escort immediately", () => {
  const b = new Battle(convoy);
  advance(b, 42);
  assert.equal(b.result, "Defeat");
  assert.equal(b.lost, 2);
  assert.ok(b.home.hp && b.nextFreighter > 0);
  const siege = new Battle(convoy);
  siege.home.hp = 0;
  siege.tick(1 / 60);
  assert.equal(siege.result, "Defeat");
  assert.equal(siege.lost, 0);
});

for (const layout of layouts) {
  test(layout.name + " requires escorts and allows every faction matchup to deliver two freighters", () => {
    for (const player of Object.keys(factions)) {
      for (const enemy of Object.keys(factions)) {
        const start = () => new Battle({ ...convoy, enemy }, player, layout);
        const idle = start();
        advance(idle, 90);
        assert.equal(idle.result, "Defeat", player + " vs " + enemy);
        const won = [[frigate], [dreadnought], [frigate, fighters]].some((orders) => {
          const b = start();
          return escort(b, orders) === "Victory" && b.delivered === 2;
        });
        assert.ok(won, player + " vs " + enemy);
      }
    }
  });
}
