import { test } from "node:test";
import assert from "node:assert/strict";
import "./resolve.mjs";
const {
  newCampaign,
  ready,
  endTurn,
  move,
  build,
  unlock,
  mission,
  resolveBattle,
  income,
  destinations,
  negotiate,
  territory,
  signalDue,
  coalition,
} = await import("../src/campaign.ts");
const { sector, rift, colony, opal, cinder, port, echo, research, branches } = await import("../src/sector.ts");
const { guidance } = await import("../src/guidance.ts");
const { answer, ending, rookHail } = await import("../src/story.ts");
const { save, load } = await import("../src/save.ts");
const { Battle, fleet } = await import("../src/battle.ts");

function opening() {
  const c = newCampaign();
  assert.ok(resolveBattle(c, true));
  assert.ok(move(c, colony, opal, 2));
  assert.ok(resolveBattle(c, true));
  return c;
}

function border() {
  const c = opening();
  assert.ok(move(c, colony, 2, 1));
  assert.ok(endTurn(c));
  assert.ok(move(c, opal, 0, 1));
  return c;
}

function alliance() {
  const c = border();
  for (const rival of ["scrap", "veyra"]) {
    assert.ok(negotiate(c, rival, "gift"));
    assert.ok(negotiate(c, rival, "peace"));
  }
  return c;
}

function fight(c) {
  const b = new Battle(mission(c));
  if (b.training) {
    assert.ok(b.build(b.stations[0]));
    assert.ok(b.buy(fleet[0]) && b.buy(fleet[0]));
  } else {
    for (const i of [2, 2, 0]) b.build(b.stations[i]);
  }
  const hull = fleet.filter((h) => b.canLaunch(h)).at(-1);
  for (let tick = 0; tick < 60 * 200 && !b.result; tick++) {
    if (!b.training && b.credits >= hull.price) b.buy(hull);
    if (tick % 60 === 0) b.strike();
    b.tick(1 / 60);
  }
  assert.ok(b.result);
  assert.ok(resolveBattle(c, b.result === "Victory", b.firstOrder));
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
test("training starts at Kestrel alone and can be retried without losing assets or earning promotions", () => {
  const c = newCampaign();
  assert.deepEqual(
    c.stars.filter((s) => s.known),
    [c.stars[colony]],
  );
  assert.deepEqual(territory(c), [c.stars[colony]]);
  assert.equal(mission(c).stage, 0);
  assert.deepEqual(c.events, []);
  assert.equal(ready(c), false);
  assert.ok(!endTurn(c) && !move(c, colony, opal, 1) && !unlock(c, "plasma") && !build(c, colony, "lab"));
  const before = structuredClone(c);
  assert.ok(resolveBattle(c, false));
  assert.deepEqual(c, before);
  assert.ok(resolveBattle(c, true));
  assert.equal(c.rank, 1);
  assert.ok(ready(c));
  assert.ok(!resolveBattle(c, true) && !endTurn(c) && !build(c, colony, "lab") && !unlock(c, "plasma"));
  assert.deepEqual(destinations(c, colony), [opal]);
  assert.ok(!move(c, colony, cinder, 1) && !move(c, colony, opal, 4) && !move(c, colony, opal, 0.5));
});

test("losing the patrol at Opal leaves the homeworld playable and frigates locked until a real victory", () => {
  const c = newCampaign();
  resolveBattle(c, true);
  assert.ok(move(c, colony, opal, 3));
  assert.equal(c.rank, 1);
  assert.equal(mission(c).enemy, "scrap");
  assert.equal(mission(c).stage, 1);
  assert.deepEqual(c.inbox, ["distress", "patrol", "concession"]);
  assert.ok(resolveBattle(c, false));
  assert.equal(c.stars[opal].owner, "scrap");
  assert.equal(c.stars[colony].fleet, 1);
  assert.equal(c.rank, 1);
  assert.ok(!negotiate(c, "scrap", "gift") && !unlock(c, "plasma"));
  assert.ok(move(c, colony, opal, 1));
  assert.ok(resolveBattle(c, true));
  assert.equal(c.rank, 2);
  assert.equal(c.inbox.filter((id) => id === "salvagers").length, 1);
  assert.ok(unlock(c, "plasma"));
});

test("Rook remembers the opening ship and the result of the previous fight", () => {
  const c = opening();
  assert.ok(move(c, colony, cinder, 1));
  assert.ok(resolveBattle(c, true, "Frigate"));
  assert.match(rookHail(c), /frigate.*Cinder/i);
  assert.ok(endTurn(c));
  assert.ok(move(c, cinder, 6, 1));
  assert.ok(resolveBattle(c, false, "Fighters"));
  assert.match(rookHail(c), /send you back after Rust/i);
});

test("Mara sends one group to Opal and each lesson spends exactly what the player approved", () => {
  const c = newCampaign();
  assert.equal(guidance(c), undefined);
  resolveBattle(c, true);
  const routes = [];
  const follow = () => {
    const lesson = guidance(c);
    assert.ok(lesson);
    assert.ok(lesson.run(c, (...route) => routes.push(route)));
  };
  follow();
  assert.deepEqual(routes, [[colony, opal, "terran"]]);
  assert.equal(c.stars[colony].fleet, 2);
  assert.equal(c.stars[opal].fleet, 1);
  assert.equal(guidance(c), undefined);
  resolveBattle(c, true);
  assert.equal(c.supplies, 6);
  follow();
  assert.ok(c.stars[opal].mine);
  assert.equal(c.supplies, 2);
  follow();
  assert.equal(c.stars[0].owner, "terran");
  assert.equal(c.orders, 0);
  follow();
  assert.equal(c.turn, 2);
  assert.equal(c.supplies, 7);
  follow();
  assert.deepEqual(c.tech, ["plasma"]);
  assert.equal(c.science, 2);
  follow();
  assert.ok(c.stars[colony].lab);
  assert.equal(c.supplies, 2);
  follow();
  assert.equal(c.turn, 3);
  assert.equal(c.science, 5);
  follow();
  assert.equal(c.guidance, "completed");
  assert.equal(guidance(c), undefined);
  assert.ok(destinations(c, colony).length);
});

test("Mara offers a retry after a loss and yields control when guidance is skipped", () => {
  const c = newCampaign();
  resolveBattle(c, true);
  guidance(c).run(c, () => {});
  resolveBattle(c, false);
  assert.ok(guidance(c).run(c, () => {}));
  assert.equal(c.encounter.to, opal);
  resolveBattle(c, false);
  assert.ok(guidance(c).run(c, () => {}));
  assert.equal(c.turn, 2);
  assert.ok(guidance(c).run(c, () => {}));
  resolveBattle(c, true);
  assert.ok(guidance(c));
  c.guidance = "skipped";
  assert.equal(guidance(c), undefined);
  assert.ok(ready(c));
});

test("a neutral landing uses an order without granting a rank, supplies and research accrue on the next turn", () => {
  const c = opening();
  assert.equal(c.orders, 1);
  assert.equal(c.stars[colony].fleet, 1);
  assert.ok(move(c, colony, 2, 1));
  assert.equal(c.orders, 0);
  assert.equal(c.rank, 2);
  assert.ok(!move(c, 2, port, 1));
  assert.ok(build(c, colony, "lab"));
  assert.ok(!build(c, colony, "lab") && !build(c, 2, "mine"));
  assert.deepEqual(income(c), { supplies: 3, science: 3 });
  assert.ok(endTurn(c));
  assert.equal(c.supplies, 4);
  assert.equal(c.science, 6);
  assert.equal(c.orders, 2);
});

test("optional dispatches can be deferred, answered out of order during a battle and redeemed only once", () => {
  const c = border();
  assert.ok(c.events.includes("port") && c.events.includes("choir"));
  assert.ok(move(c, 2, port, 1));
  const order = structuredClone(c.encounter);
  assert.ok(order);
  assert.ok(!answer(c, "alliance", 0) && !answer(c, "patrol", 0) && !answer(c, "port", 2));
  const { supplies, science } = c;
  assert.ok(answer(c, "choir", 0));
  assert.equal(c.science, science + 2);
  assert.equal(c.relations.veyra, 2);
  assert.deepEqual(c.encounter, order);
  assert.ok(resolveBattle(c, true));
  assert.ok(answer(c, "port", 1));
  assert.ok(!answer(c, "port", 0) && !answer(c, "port", 1));
  assert.equal(c.supplies, supplies + 5);
  assert.equal(c.science, science + 2);
  assert.deepEqual(c.events, []);
});

test("aid is limited, pacts prevent attacks, and ending one permits war", () => {
  const c = opening();
  assert.ok(destinations(c, colony).includes(cinder));
  assert.ok(!negotiate(c, "veyra", "gift") && !negotiate(c, "scrap", "peace"));
  assert.ok(negotiate(c, "scrap", "gift"));
  assert.ok(!negotiate(c, "scrap", "gift"));
  assert.ok(negotiate(c, "scrap", "peace"));
  assert.ok(!destinations(c, colony).includes(cinder));
  assert.equal(income(c).supplies, 3);
  assert.ok(negotiate(c, "scrap", "war"));
  assert.ok(!negotiate(c, "scrap", "peace"));
  assert.ok(move(c, colony, cinder, 1));
  assert.ok(!endTurn(c));
  assert.ok(resolveBattle(c, false));
  assert.equal(c.stars[colony].fleet, 0);
  assert.equal(c.stars[cinder].owner, "scrap");
});

test("the turn counter alone cannot start the invasion and a passive Union can fall", () => {
  const c = opening();
  while (c.turn < 8) {
    assert.ok(endTurn(c));
    if (c.encounter) assert.ok(resolveBattle(c, true));
  }
  assert.equal(c.invasion, null);
  assert.equal(c.stars[rift].known, false);
  for (let i = 0; i < 50 && !c.result; i++) {
    assert.ok(endTurn(c));
    if (c.encounter) assert.ok(resolveBattle(c, false));
  }
  assert.equal(c.result, "Defeat");
  assert.equal(territory(c).length, 0);
  assert.ok(!endTurn(c));
});

test("a disputed frontier can trigger the signal through diplomacy, with a full turn before Hollow expansion", () => {
  const c = alliance();
  assert.equal(c.rank, 2);
  assert.ok(coalition(c) >= 5 && territory(c).length < 5);
  while (c.turn < 4) {
    assert.ok(!signalDue(c) && !unlock(c, "cloak"));
    assert.ok(endTurn(c));
    assert.equal(c.invasion, null);
  }
  assert.ok(signalDue(c));
  assert.ok(endTurn(c));
  assert.equal(c.invasion, 5);
  assert.equal(c.encounter, null);
  assert.deepEqual(territory(c, "hollow"), [c.stars[rift]]);
  assert.ok(c.stars[echo].abandoned);
  assert.ok(c.inbox.includes("silence") && !c.inbox.includes("return"));
  assert.ok(!destinations(c, 0).includes(2));
  assert.ok(!unlock(c, "warp") && unlock(c, "cloak") && unlock(c, "warp"));
  assert.ok(destinations(c, 0).includes(2));
  assert.equal(c.science, 3);
  assert.ok(!unlock(c, "warp"));
  assert.ok(endTurn(c));
  assert.equal(c.stars[echo].owner, "hollow");
  assert.ok(!c.stars[echo].abandoned);
  assert.ok(c.inbox.includes("return"));
  assert.ok(!signalDue(c));
  assert.equal(c.invasion, 5);
});

test("allied passage reaches Noctis, allies send relief and surviving Hollow adapt", () => {
  const c = alliance();
  for (let i = 0; i < 3; i++) assert.ok(endTurn(c));
  assert.ok(destinations(c, opal).includes(rift));
  assert.ok(unlock(c, "plasma") && unlock(c, "armor"));
  assert.ok(move(c, opal, rift, 1));
  assert.equal(mission(c).ally, "scrap");
  assert.equal(mission(c).adaptation, 0);
  assert.ok(resolveBattle(c, false));
  assert.ok(!c.inbox.includes("rescue"));
  assert.ok(move(c, 2, rift, 1));
  assert.equal(mission(c).adaptation, 1);
  fight(c);
  assert.ok(c.inbox.includes("rescue") && c.inbox.includes("heart"));
  assert.equal(c.result, "Victory");
  assert.ok(!answer(c, "alliance", 0));
});

test("a late alliance cannot end the campaign before a pending defense is resolved", () => {
  const c = alliance();
  for (let turn = 0; turn < 3; turn++) assert.ok(endTurn(c));
  assert.ok(move(c, opal, echo, 1));
  for (const rival of ["scrap", "veyra"]) assert.ok(negotiate(c, rival, "war"));
  assert.ok(move(c, echo, rift, 1));
  assert.ok(resolveBattle(c, true));
  assert.equal(coalition(c), 6);

  assert.ok(endTurn(c));
  assert.ok(c.encounter.defending);
  assert.ok(answer(c, "alliance", 0));
  assert.ok(coalition(c) >= 7);
  assert.equal(c.result, null);
  assert.ok(resolveBattle(c, true));
  assert.equal(c.result, "Victory");
});

test("a full campaign can be won through real sieges while ignoring every dispatch", () => {
  const c = newCampaign();
  let boss = false;
  const ranks = new Set();
  for (let step = 0; step < 150 && !c.result; step++) {
    if (c.encounter) {
      const config = mission(c);
      boss ||= config.boss;
      ranks.add(config.rank);
      fight(c);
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
  assert.deepEqual([...ranks], [0, 1, 2, 3, 4, 5, 6]);
  assert.deepEqual(c.answered, {});
  assert.ok(c.inbox.includes("heart") && c.events.includes("alliance"));
  assert.equal(c.result, "Victory");
  assert.ok(ending(c).includes("Kestrel"));
  assert.ok(territory(c).length >= 7);
});

function mockStorage(t) {
  const values = new Map();
  const original = Object.getOwnPropertyDescriptor(globalThis, "localStorage");
  t.after(() => {
    if (original) Object.defineProperty(globalThis, "localStorage", original);
    else delete globalThis.localStorage;
  });
  Object.defineProperty(globalThis, "localStorage", {
    writable: true,
    configurable: true,
    value: { getItem: (k) => values.get(k) ?? null, setItem: (k, v) => values.set(k, v) },
  });
  return values;
}

test("Mara’s lessons, diplomacy and real battles carry a reloaded campaign through the final act", (t) => {
  mockStorage(t);
  let c = newCampaign();
  function resume(slot = "auto") {
    assert.ok(save(c, slot));
    const restored = load(slot);
    assert.deepEqual(restored, c);
    c = restored;
  }

  fight(c);
  for (let step = 0; step < 12 && guidance(c); step++) {
    assert.ok(guidance(c).run(c, () => {}));
    resume();
    if (c.encounter) {
      assert.equal(mission(c).invasion, false);
      fight(c);
    }
  }
  assert.equal(c.guidance, "completed");
  assert.ok(negotiate(c, "scrap", "gift"));
  assert.ok(negotiate(c, "scrap", "peace"));
  assert.ok(answer(c, "choir", 0));
  assert.ok(negotiate(c, "veyra", "peace"));
  assert.ok(endTurn(c) && endTurn(c));
  assert.ok(answer(c, "port", 0));
  for (const tech of ["armor", "missiles", "orbital"]) assert.ok(unlock(c, tech));
  resume("checkpoint");

  assert.ok(endTurn(c));
  assert.ok(move(c, opal, rift, 1));
  resume();
  assert.ok(mission(c).invasion && mission(c).boss);
  fight(c);
  assert.ok(c.inbox.includes("heart"));
  assert.equal(c.result, null);
  assert.ok(move(c, colony, echo, 1));
  fight(c);
  resume();
  assert.equal(c.result, "Victory");
  assert.match(ending(c), /Nia’s mechanics/);
  assert.equal(load("checkpoint").turn, c.invasion);
});

test("watching the final transmission after upgrading a completed campaign keeps the autosave readable", (t) => {
  const values = mockStorage(t);
  const previous = newCampaign();
  previous.rank = 4;
  previous.turn = 8;
  previous.result = "Victory";
  previous.encounter = null;
  for (const star of previous.stars.slice(0, 6)) star.owner = "terran";
  previous.stars[rift].owner = "terran";
  values.set("orbit-breaker.v1.auto", JSON.stringify(previous));
  const c = load();
  assert.ok(c.inbox.includes("heart"));
  c.read.push("heart");
  assert.ok(save(c));
  assert.deepEqual(load(), c);

  const stale = { ...c, inbox: c.inbox.filter((id) => id !== "heart") };
  values.set("orbit-breaker.v2.auto", JSON.stringify(stale));
  assert.deepEqual(load(), c);
});

test("saves preserve training, pending combat and dispatches, reject corruption and survive disabled storage", (t) => {
  const values = mockStorage(t);
  const previous = newCampaign();
  previous.stars[0].owner = previous.stars[2].owner = "terran";
  previous.stars[0].fleet = 1;
  previous.stars[2].fleet = 2;
  previous.stars[rift].owner = null;
  previous.stars[rift].fleet = 0;
  previous.encounter = { from: cinder, to: colony, count: 1, defending: true };
  previous.events = ["distress"];
  for (const key of ["inbox", "read", "adaptation", "invasion"]) delete previous[key];
  for (const s of previous.stars) delete s.abandoned;
  const legacy = JSON.stringify(previous);
  values.set("orbit-breaker.v1.auto", legacy);
  const upgraded = load();
  assert.equal(upgraded.rank, 1);
  assert.deepEqual(upgraded.encounter, previous.encounter);
  assert.equal(mission(upgraded).stage, 1);
  assert.equal(territory(upgraded).length, 3);
  assert.ok(resolveBattle(upgraded, true));

  const training = newCampaign();
  assert.ok(save(training));
  assert.deepEqual(load(), training);
  assert.equal(values.get("orbit-breaker.v1.auto"), legacy);
  assert.ok(values.has("orbit-breaker.v2.auto"));
  const c = border();
  c.read.push("port");
  assert.ok(save(c, "checkpoint"));
  assert.ok(move(c, 2, port, 1));
  assert.ok(save(c));
  assert.deepEqual(load(), c);
  assert.equal(load("checkpoint").encounter, null);
  c.encounter.to = 99;
  save(c);
  assert.equal(load(), null);
  training.events.push("distress");
  save(training);
  assert.equal(load(), null);
  for (const key of values.keys()) values.set(key, "{");
  assert.equal(load(), null);
  globalThis.localStorage = undefined;
  assert.equal(save(c), false);
  assert.equal(load(), null);
});
