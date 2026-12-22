import { test } from "node:test";
import assert from "node:assert/strict";
import { registerHooks } from "node:module";

registerHooks({
  resolve(id, context, next) {
    if (id.startsWith("./") && !id.includes(".", 1) && context.parentURL?.endsWith(".ts")) return next(id + ".ts", context);
    return next(id, context);
  },
});
const { newCampaign, ready, endTurn, move, build, unlock, mission, resolveBattle, income, destinations, negotiate, territory } =
  await import("../src/campaign.ts");
const { sector, rift, research, branches } = await import("../src/sector.ts");
const { answer, ending } = await import("../src/story.ts");
const { save, load } = await import("../src/save.ts");
const { Battle, fleet } = await import("../src/battle.ts");

function opening() {
  const c = newCampaign();
  assert.ok(answer(c, 0));
  assert.ok(resolveBattle(c, true));
  assert.ok(answer(c, 0));
  return c;
}
function clearEvents(c) {
  while (c.events.length) assert.ok(answer(c, 0));
}
function advance(c) {
  assert.ok(endTurn(c));
  clearEvents(c);
  if (c.encounter) assert.ok(resolveBattle(c, true));
  clearEvents(c);
}

test("all systems can be reached along two-way lanes, each research project has one branch", () => {
  const stars = sector();
  const reached = new Set([0]);
  for (const i of reached)
    for (const j of stars[i].links) {
      assert.ok(stars[j].links.includes(i));
      reached.add(j);
    }
  assert.equal(reached.size, 12);
  assert.deepEqual(branches.flatMap((b) => b.tech).sort(), Object.keys(research).sort());
});
test("distress call blocks strategic actions and the opening defense is consequential", () => {
  const c = newCampaign();
  assert.equal(ready(c), false);
  assert.ok(!endTurn(c) && !move(c, 1, 4, 1) && !unlock(c, "plasma") && !build(c, 1, "lab"));
  assert.equal(resolveBattle(c, true), false);
  answer(c, 1);
  assert.equal(c.science, 6);
  assert.equal(mission(c).enemy, "scrap");
  resolveBattle(c, false);
  assert.equal(territory(c).length, 2);
  assert.equal(c.stars[1].owner, "scrap");
  assert.equal(resolveBattle(c, false), false);
  answer(c, 1);
  assert.equal(c.relations.scrap, -2);
  assert.equal(c.supplies, 12);
});
test("neutral landings cannot skip ship tiers and the last lost expedition gets a reserve", () => {
  const c = opening();
  assert.equal(c.rank, 1);
  assert.ok(move(c, 1, 3, 2));
  assert.equal(c.rank, 1);
  assert.ok(move(c, 3, 4, 1));
  assert.equal(mission(c).stage, 1);
  assert.ok(resolveBattle(c, true));
  assert.equal(c.rank, 2);
  assert.ok(endTurn(c));
  clearEvents(c);
  for (const s of territory(c)) s.fleet = 0;
  assert.ok(build(c, 4, "fleet"));
  assert.ok(move(c, 4, 6, 1));
  assert.equal(mission(c).stage, 2);
  assert.ok(resolveBattle(c, false));
  assert.equal(c.rank, 2);
  assert.equal(
    territory(c).reduce((total, s) => total + s.fleet, 0),
    1,
  );
});
test("orders, fleet capacity and spending cannot be bypassed", () => {
  const c = opening();
  assert.ok(!move(c, 1, 6, 2) && !move(c, 1, 3, 4) && !move(c, 1, 3, 0.5));
  assert.ok(move(c, 1, 3, 2));
  assert.equal(c.stars[3].owner, "terran");
  assert.equal(c.stars[1].fleet, 1);
  assert.ok(move(c, 2, 5, 1));
  assert.equal(c.orders, 0);
  assert.ok(!move(c, 2, 1, 1));
  assert.equal(c.events[0], "choir");
  assert.ok(!build(c, 1, "lab"));
  answer(c, 0);
  assert.ok(build(c, 1, "lab"));
  assert.ok(!build(c, 1, "lab") && !build(c, 2, "mine"));
  assert.deepEqual(income(c), { supplies: 5, science: 3 });
  advance(c);
  assert.equal(c.supplies, 6);
  assert.equal(c.science, 8);
  assert.equal(c.orders, 2);
});
test("tier costs, warp, trade pacts and breaking peace affect eligible targets", () => {
  const c = opening();
  c.science = 30;
  assert.ok(!unlock(c, "warp") && unlock(c, "cloak") && unlock(c, "warp"));
  assert.equal(c.science, 22);
  assert.ok(!unlock(c, "warp"));
  assert.ok(destinations(c, 0).includes(4));
  assert.ok(negotiate(c, "scrap", "peace"));
  assert.ok(!destinations(c, 0).includes(4));
  assert.equal(income(c).supplies, 4);
  assert.ok(negotiate(c, "scrap", "war"));
  assert.ok(!negotiate(c, "scrap", "peace"));
  assert.ok(negotiate(c, "scrap", "gift"));
  assert.ok(!negotiate(c, "scrap", "gift"));
  assert.ok(move(c, 0, 4, 1));
  assert.ok(!endTurn(c));
  resolveBattle(c, false);
  assert.equal(c.stars[0].fleet, 0);
  assert.equal(c.stars[4].owner, "scrap");
});
test("the Hollow arrives once and can consume its neighbors, a passive Union can fall", () => {
  const c = opening();
  while (c.turn < 5) advance(c);
  assert.equal(c.stars[rift].known, false);
  advance(c);
  assert.equal(c.stars[rift].owner, "hollow");
  assert.equal(c.stars[rift].known, true);
  for (let i = 0; i < 50 && !c.result; i++) {
    endTurn(c);
    clearEvents(c);
    if (c.encounter) resolveBattle(c, false);
    clearEvents(c);
  }
  assert.equal(c.result, "Defeat");
  assert.equal(territory(c).length, 0);
  assert.ok(!endTurn(c));
});
test("a full campaign can be won through real sieges with no cheats or skipped encounters", () => {
  const c = newCampaign();
  let boss = false;
  const ranks = new Set();
  for (let step = 0; step < 150 && !c.result; step++) {
    clearEvents(c);
    if (c.result) break;
    if (c.encounter) {
      const config = mission(c);
      boss ||= config.boss;
      ranks.add(config.rank);
      const b = new Battle(config);
      for (const i of [2, 3, 2, 3, 0]) b.build(b.stations[i]);
      const hull = fleet[config.rank >= 3 ? 2 : config.rank >= 1 ? 1 : 0];
      for (let tick = 0; tick < 60 * 200 && !b.result; tick++) {
        if (b.credits >= hull.price) b.buy(hull);
        if (tick % 60 === 0) b.strike();
        b.tick(1 / 60);
      }
      assert.ok(b.result);
      resolveBattle(c, b.result === "Victory");
      continue;
    }
    for (const id of [
      "mining",
      "plasma",
      "armor",
      "missiles",
      "orbital",
      "shields",
      "repair",
      "cloak",
      "warp",
      "gravity",
      "salvage",
      "trade",
    ])
      unlock(c, id);
    if (c.turn === 1) build(c, 1, "lab");
    const orders = c.stars.flatMap((s, from) =>
      s.owner === "terran" ? s.links.filter((to) => c.stars[to].known && c.stars[to].owner !== "terran").map((to) => ({ from, to })) : [],
    );
    orders.sort((a, b) => a.to - b.to);
    const order = orders[0];
    if (!order || !c.orders) {
      assert.ok(endTurn(c));
      continue;
    }
    const { from, to } = order;
    const origin = c.stars[from];
    if (!origin.fleet && !build(c, from, "fleet")) {
      assert.ok(endTurn(c));
      continue;
    }
    assert.ok(move(c, from, to, origin.fleet));
  }
  assert.ok(boss);
  assert.deepEqual([...ranks], [0, 1, 2, 3, 4, 5]);
  assert.equal(c.answered.heart, 0);
  assert.equal(c.result, "Victory");
  assert.ok(ending(c).includes("Kestrel"));
  assert.ok(territory(c).length >= 7);
});
test("saves preserve pending combat, reject corruption and survive disabled storage", () => {
  const values = new Map();
  Object.defineProperty(globalThis, "localStorage", {
    writable: true,
    configurable: true,
    value: { getItem: (k) => values.get(k), setItem: (k, v) => values.set(k, v) },
  });
  const c = opening();
  save(c, "checkpoint");
  move(c, 1, 4, 2);
  save(c);
  assert.deepEqual(load(), c);
  assert.equal(load("checkpoint").encounter, null);
  c.encounter.to = 99;
  save(c);
  assert.equal(load(), null);
  for (const key of values.keys()) values.set(key, "{");
  assert.equal(load(), null);
  globalThis.localStorage = undefined;
  assert.equal(save(c), false);
  assert.equal(load(), null);
});
