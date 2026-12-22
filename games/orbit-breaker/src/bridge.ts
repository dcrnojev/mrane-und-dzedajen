import { siteVersion } from "#shared/ui/version";
import type { Soundtrack } from "./audio";
import { Galaxy } from "./galaxy";
import { portrait } from "./portraits";
import { button, choice, el, element, face, messageBox, paintTitle } from "./display";
import {
  newCampaign,
  territory,
  income,
  build,
  projects,
  destinations,
  move,
  resolveBattle,
  mission,
  objective,
  negotiate,
  endTurn,
  prerequisite,
  unlock,
  type Campaign,
  type Project,
} from "./campaign";
import { branches, factions, promotions, research, rivals, rift, type Faction, type Mission } from "./sector";
import { chapters, answer, ending } from "./story";
import { load, save } from "./save";

export interface Sortie {
  campaign: boolean;
  mission?: Mission;
  player: Faction;
  title: string;
  briefing: string;
}
const panel = el("panel") as HTMLDialogElement;
const inspector = el("inspector");
const hud = el("hud");
const toolbar = el("toolbar");
const sky = el("sky") as HTMLCanvasElement;
const targets = el("targets");
const landing = el("landing");
const modes = el("modes");
const allFactions = Object.keys(factions) as Faction[];

export class Bridge {
  private sound: Soundtrack;
  private launch: (order: Sortie) => void;
  private galaxy = new Galaxy(sky);
  private state = newCampaign();
  private selected = 1;
  private source: number | null = null;
  private routes: number[] = [];
  private count = 1;
  private lastPortrait = 0;
  private autosaved = true;
  private music = 0.65;
  private effects = 0.8;
  muted = false;
  constructor(sound: Soundtrack, launch: (order: Sortie) => void) {
    this.sound = sound;
    this.launch = launch;
    paintTitle(el("wordmark") as HTMLCanvasElement);
    el("title-audio").onclick = () => this.audio();
    el("bridge").addEventListener(
      "click",
      (event) => {
        if (event.target instanceof Element && event.target.closest("button")) this.sound.play("click");
      },
      true,
    );
    this.title();
  }
  draw(t: number) {
    this.galaxy.draw(landing.hidden ? this.state.stars : [], this.selected, this.source, t, this.routes);
    if (panel.open && t - this.lastPortrait > 0.095) {
      for (const canvas of panel.querySelectorAll<HTMLCanvasElement>(".portrait")) portrait(canvas, canvas.dataset.voice as Faction, t);
      this.lastPortrait = t;
    }
  }
  private screen(map: boolean) {
    landing.hidden = map;
    hud.hidden = inspector.hidden = toolbar.hidden = targets.hidden = !map;
    el("bridge").classList.toggle("strategic", map);
    this.sound.setScene(map ? "map" : "title", "terran");
  }
  private window(title: string, closable = true, mode = "") {
    panel.oncancel = (e) => {
      if (!closable) e.preventDefault();
    };
    const heading = element("h2", title);
    heading.id = "panel-title";
    panel.className = mode;
    panel.replaceChildren(heading);
    if (closable) {
      const close = button("×", () => panel.close(), "dismiss");
      close.setAttribute("aria-label", "Close");
      panel.append(close);
    }
    if (!panel.open) panel.showModal();
    panel.scrollTop = 0;
  }
  private confirm(title: string, explanation: string, accept: string, action: () => void) {
    this.window(title);
    panel.append(
      element("p", explanation),
      button(
        accept,
        () => {
          panel.close();
          action();
        },
        "primary",
      ),
      button("Cancel", () => panel.close()),
    );
  }
  private title() {
    panel.close();
    this.screen(false);
    modes.replaceChildren();
    const auto = this.autosaved ? load() : this.state;
    const checkpoint = load("checkpoint");
    const start = () => this.enter(newCampaign());
    if (auto && !auto.result)
      modes.append(
        choice("Continue", "Turn " + auto.turn + " · " + territory(auto).length + " systems", () => this.enter(auto), "primary"),
      );
    modes.append(
      button(
        "New campaign",
        () =>
          auto && !auto.result
            ? this.confirm(
                "Start over?",
                "This replaces the current autosave. Your manual checkpoint stays available.",
                "Start campaign",
                start,
              )
            : start(),
        auto && !auto.result ? "" : "primary",
      ),
      button("Skirmish", () => this.skirmish()),
    );
    if (checkpoint) modes.append(button("Load checkpoint · T" + checkpoint.turn, () => this.restore(checkpoint), "quiet"));
  }
  private restore(c: Campaign) {
    this.confirm("Load checkpoint?", "Your autosave will return to turn " + c.turn + ".", "Load checkpoint", () => this.enter(c));
  }
  private enter(c: Campaign) {
    panel.close();
    this.state = c;
    this.selected = c.encounter?.to ?? c.stars.findIndex((s) => s.owner === "terran");
    this.screen(true);
    this.update();
  }
  private battle(order: Sortie) {
    panel.close();
    this.galaxy.dispose();
    el("bridge").hidden = true;
    this.launch(order);
  }
  private skirmish(player: Faction = "terran", enemy: Faction = "terran") {
    this.window("Skirmish", true, "wide");
    const teams = element("div", "", "teams");
    for (const side of ["Your fleet", "Opposition"]) {
      const left = side === "Your fleet";
      const faction = left ? player : enemy;
      const column = element("div");
      column.append(element("small", side));
      for (const id of allFactions) {
        const btn = button("", () => (left ? this.skirmish(id, enemy) : this.skirmish(player, id)), "team");
        btn.setAttribute("aria-pressed", String(id === faction));
        btn.style.setProperty("--team", factions[id].color);
        btn.append(face(id), element("b", factions[id].name));
        column.append(btn);
      }
      column.append(element("p", !left && faction === "terran" ? "Standard attack waves with balanced escorts." : factions[faction].trait));
      teams.append(column);
    }
    const classic = player === enemy && player === "terran";
    panel.append(
      teams,
      button(
        classic ? "Play classic siege" : "Play skirmish",
        () =>
          this.battle({
            player,
            campaign: false,
            title: "Skirmish",
            briefing: factions[player].name + " vs " + factions[enemy].name + ". " + factions[player].trait,
            mission: classic ? undefined : { enemy, tech: [], strength: 3, defense: 0, boss: false, terrain: -1 },
          }),
        "primary",
      ),
    );
  }
  recordResult(won: boolean) {
    const before = this.state.rank;
    if (resolveBattle(this.state, won)) this.autosaved = save(this.state);
    return this.state.rank > before ? promotions[this.state.rank]![1] : "";
  }
  returnFromBattle(order: Sortie, won: boolean) {
    el("bridge").hidden = false;
    this.galaxy = new Galaxy(sky);
    if (!order.campaign) {
      this.title();
      return;
    }
    if (this.state.encounter) this.recordResult(won);
    this.screen(true);
    this.update();
  }
  mute(muted: boolean) {
    this.muted = muted;
    if (!muted && !this.music && !this.effects) {
      this.music = 0.65;
      this.effects = 0.8;
    }
    this.sound.setVolume(muted ? 0 : this.music, muted ? 0 : this.effects);
  }
  private audio() {
    this.window("Audio");
    for (const key of ["music", "effects"] as const) {
      const line = element("label", key === "music" ? "Music" : "Effects");
      const slider = element("input");
      slider.type = "range";
      slider.min = "0";
      slider.max = "100";
      slider.value = String(this.muted ? 0 : this[key] * 100);
      slider.oninput = () => {
        if (this.muted) this.music = this.effects = 0;
        this[key] = Number(slider.value) / 100;
        this.mute(!this.music && !this.effects);
      };
      slider.onchange = () => this.sound.play("build");
      line.append(slider);
      panel.append(line);
    }
    panel.append(
      button(this.muted ? "Restore sound" : "Mute all", () => {
        this.mute(!this.muted);
        this.audio();
      }),
      button("Done", () => panel.close(), "primary"),
    );
  }
  private update() {
    const c = this.state;
    this.source = null;
    this.routes = [];
    this.autosaved = save(c);
    if (c.encounter) this.selected = c.encounter.to;
    this.render();
    if (c.result) {
      this.window(c.result === "Victory" ? "The sector is yours" : "Signal lost", false);
      this.sound.setScene(c.result === "Victory" ? "victory" : "defeat", "terran");
      panel.append(
        messageBox("terran", ending(c)),
        element("p", "Turn " + c.turn + " · " + territory(c).length + " systems · " + c.tech.length + " technologies"),
        button("Return to title", () => this.title(), "primary"),
      );
      return;
    }
    const chapter = c.events[0];
    if (chapter) {
      const event = chapters[chapter];
      this.window(event.heading, false);
      this.sound.setScene("map", event.voice);
      this.sound.play("transmission");
      panel.append(messageBox(event.voice, event.line));
      event.choices.forEach((option, i) =>
        panel.append(
          choice(option.label, option.effect, () => {
            answer(c, i);
            panel.close();
            this.update();
          }),
        ),
      );
    } else if (c.encounter) this.brief();
    else this.sound.setScene("map", "terran");
  }
  private brief() {
    const c = this.state;
    const { to, from, defending, count } = c.encounter!;
    const task = mission(c);
    const target = c.stars[to]!;
    const team = factions[task.enemy];
    const title = (defending ? "Defend " : "Invade ") + target.name;
    const briefing = (task.boss ? "Destroy the brood carrier and its core. " : "") + team.trait;
    this.window(title, false);
    this.sound.setScene("planning", task.enemy);
    panel.append(
      messageBox(task.enemy, briefing, team.name),
      element(
        "p",
        c.stars[from]!.name +
          " → " +
          target.name +
          " · " +
          count +
          " inbound · Enemy strength " +
          task.strength +
          "/5 · Core support +" +
          task.defense * 60,
      ),
      element(
        "p",
        task.stage === 0
          ? "Build the two + stations for income. Queue fighters and keep launching them until the enemy core falls. Frigates arrive after this battle."
          : promotions[c.rank]![0] +
              " fleet · " +
              ["Patrol", "Light resistance", "Organized resistance", "Heavy resistance"][task.stage!] +
              ". Advance past neutral sites to build. Gold sites deal +3 damage per level.",
      ),
      button("Deploy fleet", () => this.battle({ campaign: true, mission: task, player: "terran", title, briefing }), "primary"),
      button(defending ? "Yield system" : "Abandon attack", () => {
        this.window("Stand down?", false);
        panel.append(
          element("p", defending ? "You will lose " + target.name + " and its defenders." : "Your expedition will be lost."),
          button("Confirm retreat", () => {
            panel.close();
            this.recordResult(false);
            this.update();
          }),
          button("Go back", () => this.brief(), "primary"),
        );
      }),
    );
  }
  private render() {
    const c = this.state;
    const gain = income(c);
    const command = button("☰", () => this.menu(), "menu-key");
    command.setAttribute("aria-label", "Command menu");
    hud.replaceChildren(command, element("b", "Turn " + c.turn, "turn"));
    for (const [label, value, extra] of [
      ["Supply", c.supplies, gain.supplies],
      ["Research", c.science, gain.science],
      ["Orders", c.orders, 0],
    ] as const) {
      const stat = element("div", "", "stat");
      stat.append(element("small", label), element("b", String(value)));
      if (extra) stat.append(element("em", "+" + extra));
      hud.append(stat);
    }
    const end = button(
      "End turn ›",
      () => {
        endTurn(c, (...args) => this.galaxy.travel(...args));
        this.update();
      },
      "primary",
    );
    toolbar.replaceChildren(
      button("Research", () => this.labs()),
      button("Diplomacy", () => this.diplomacy()),
      button("Log", () => this.journal()),
      end,
    );
    targets.replaceChildren();
    for (const [i, s] of c.stars.entries()) {
      const btn = button("", () => this.select(i), "target");
      btn.setAttribute(
        "aria-label",
        s.known
          ? s.name + " · " + (s.owner ? factions[s.owner].name + " · " + s.fleet + (s.fleet === 1 ? " fleet" : " fleets") : "Unclaimed")
          : "Uncharted system " + (i + 1),
      );
      btn.style.left = s.x + "%";
      btn.style.top = s.y + "%";
      targets.append(btn);
    }
    this.details();
  }
  private select(i: number) {
    const c = this.state;
    this.selected = i;
    if (this.source !== null && this.routes.includes(i)) {
      this.count = Math.min(c.stars[this.source]!.fleet, c.stars[i]!.owner === "terran" ? 5 - c.stars[i]!.fleet : 5);
    } else {
      this.source = null;
      this.routes = [];
    }
    this.details();
  }
  private plot(i: number) {
    this.source = i;
    this.selected = i;
    this.routes = destinations(this.state, i);
    this.details();
  }
  private details() {
    const c = this.state;
    const i = this.selected;
    const s = c.stars[i];
    inspector.replaceChildren(
      element("small", "Mission · " + territory(c).length + "/12", "kicker"),
      element("div", objective(c), "objective"),
      button(
        promotions[c.rank]![0] + " · " + (promotions[c.rank + 1] ? "Next " + promotions[c.rank + 1]![0] : "Max rank"),
        () => this.ranks(),
        "rank",
      ),
    );
    if (!this.autosaved) inspector.append(element("strong", "Storage unavailable · Progress unsaved"));
    if (!s) return;
    const heading = element("h3", s.known ? s.name : "Uncharted");
    if (s.known && s.owner) heading.style.color = factions[s.owner].color;
    inspector.append(heading);
    inspector.scrollTop = 0;
    if (!s.known) {
      inspector.append(
        element("p", i === rift && c.turn < 6 ? "No reply from this relay." : "Secure a neighboring system to reveal this sector."),
      );
      return;
    }
    inspector.append(
      element(
        "div",
        s.owner ? factions[s.owner].name + " · " + s.fleet + (s.fleet === 1 ? " fleet" : " fleets") : "Unclaimed system",
        "owner",
      ),
    );
    if (this.source !== null) {
      const from = this.source;
      if (from === i) {
        inspector.append(element("p", "Pick a highlighted destination."));
        for (const j of this.routes) inspector.append(button("→ " + c.stars[j]!.name, () => this.select(j)));
      } else {
        const a = c.stars[from]!;
        const amount = element("div", "", "amount");
        const max = Math.min(a.fleet, s.owner === "terran" ? 5 - s.fleet : 5);
        const change = (delta: number) => {
          this.count += delta;
          this.details();
        };
        amount.append(
          button("−", () => change(-1), "", this.count === 1),
          element("b", this.count + " / " + max),
          button("+", () => change(1), "", this.count === max),
        );
        const verb = !s.owner ? "Claim" : s.owner === "terran" ? "Reinforce" : "Invade";
        inspector.append(
          element("p", "Fleets from " + a.name),
          amount,
          button(
            verb + " " + s.name,
            () => {
              if (move(c, from, i, this.count)) {
                this.galaxy.travel(from, i, "terran");
                this.update();
                this.sound.play("travel");
              }
            },
            "primary",
          ),
        );
      }
      inspector.append(button("Cancel", () => this.select(from), "quiet"));
      return;
    }
    if (s.owner === "terran") {
      const routes = destinations(c, i);
      inspector.append(
        button(
          !c.orders ? "No orders left" : !s.fleet ? "Deploy a fleet first" : !routes.length ? "No open lanes" : "Move fleets →",
          () => this.plot(i),
          "primary",
          !routes.length,
        ),
      );
      for (const key of Object.keys(projects) as Project[]) {
        const [name, cost, detail] = projects[key];
        const done = key === "fleet" ? s.fleet === 5 : s[key];
        const btn = choice(
          name,
          detail,
          () => {
            if (build(c, i, key)) {
              this.update();
              this.sound.play("build");
            }
          },
          "project",
          done || c.supplies < cost,
        );
        btn.append(element("span", done ? "✓" : "◆ " + cost));
        inspector.append(btn);
      }
    } else {
      if (s.owner) inspector.append(element("p", factions[s.owner].trait));
      const origins = c.stars.flatMap((_, j) => (destinations(c, j).includes(i) ? [j] : []));
      if (!origins.length)
        inspector.append(
          element(
            "p",
            !c.orders
              ? "End the turn for more orders."
              : s.owner && s.owner !== "hollow" && c.treaty[s.owner]
                ? "Trade pact active."
                : "Send a fleet from a linked Union system.",
          ),
        );
      for (const from of origins)
        inspector.append(
          button("From " + c.stars[from]!.name + " →", () => {
            this.plot(from);
            this.select(i);
          }),
        );
    }
  }
  private labs() {
    const c = this.state;
    this.window("Research · " + c.science + " available", true, "wide");
    const tree = element("div", "", "tree");
    for (const branch of branches) {
      const line = element("div");
      line.append(element("h3", branch.name));
      for (const id of branch.tech) {
        const [name, description] = research[id];
        const { cost, requires } = prerequisite(id);
        const done = c.tech.includes(id);
        const locked = !!requires && !c.tech.includes(requires);
        const card = choice(
          name,
          description,
          () => {
            if (unlock(c, id)) {
              this.update();
              this.sound.play("research");
              this.labs();
            }
          },
          done ? "learned" : "",
          locked || done || cost > c.science,
        );
        card.append(element("span", done ? "✓ Online" : locked ? "Needs " + research[requires!][0] : "Research · " + cost));
        line.append(card);
      }
      tree.append(line);
    }
    panel.append(
      tree,
      button("Back to sector", () => panel.close(), "primary"),
    );
  }
  private diplomacy() {
    const c = this.state;
    this.window("Diplomacy");
    panel.append(
      element("p", "A trade pact prevents mutual attacks and earns 1 supply per turn. Send aid once per faction each turn to build trust."),
    );
    for (const f of rivals) {
      const known = c.stars.some((s) => s.owner === f && s.known);
      if (!known) {
        panel.append(element("p", territory(c, f).length ? "Signal out of range" : factions[f].name + " · Disbanded"));
        continue;
      }
      const trust = c.relations[f];
      panel.append(
        messageBox(f, c.treaty[f] ? "Pact active · Trade lanes open" : "Trust " + trust + " · " + factions[f].trait, factions[f].name),
      );
      const act = (action: "war" | "gift" | "peace") => {
        if (negotiate(c, f, action)) {
          this.update();
          this.diplomacy();
        }
      };
      if (c.treaty[f]) panel.append(button("Break pact", () => act("war")));
      else
        panel.append(
          button("Send aid · 3 supply", () => act("gift"), "", c.gifts.includes(f) || c.supplies < 3 || trust >= 2),
          button("Sign pact · 1 trust", () => act("peace"), "primary", trust < 1),
        );
    }
    if (c.turn >= 6) panel.append(messageBox("hollow", "No response to diplomatic channels.", "The Hollow"));
  }
  private ranks() {
    const c = this.state;
    this.window("Fleet promotions");
    panel.append(
      element("p", "Frigates arrive after Kestrel. Each battle you win after that earns one promotion. Defeats never cost you a rank."),
    );
    promotions.forEach(([title, details], i) => {
      const row = element("div", "", "entry");
      row.append(element("b", (i <= c.rank ? "✓ " : i === c.rank + 1 ? "Next · " : "") + title), element("small", details));
      panel.append(row);
    });
  }
  private journal() {
    this.window("Flight log");
    panel.append(element("p", objective(this.state)), ...this.state.log.map((line) => element("div", line, "entry")));
  }
  private menu() {
    const c = this.state;
    this.window("Command");
    const checkpoint = load("checkpoint");
    panel.append(
      element(
        "p",
        "Use two movement orders each turn. Claim linked systems or invade a rival to start a siege. A larger attacking group adds core health. Supplies pay for fleets and buildings. Spend research to unlock permanent upgrades.",
      ),
      element("p", "Win by holding seven systems including Noctis and clearing the Hollow. Lose your last system and the campaign ends."),
      element("small", this.autosaved ? "Autosaved · Battles reload from deployment" : "Storage unavailable · Not saved"),
      button("Save checkpoint", () => {
        if (save(c, "checkpoint")) this.menu();
        else this.window("Storage unavailable");
      }),
    );
    if (checkpoint) panel.append(button("Load checkpoint · T" + checkpoint.turn, () => this.restore(checkpoint)));
    panel.append(
      button("Audio", () => this.audio()),
      button("Return to title", () => this.title()),
      button("Resume", () => panel.close(), "primary"),
      element("small", siteVersion),
    );
  }
}
