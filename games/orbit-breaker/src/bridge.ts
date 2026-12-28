import { siteVersion } from "#shared/ui/version";
import type { Soundtrack } from "./audio";
import { guidance } from "./guidance";
import { Galaxy } from "./galaxy";
import { playTransmission } from "./cinematic";
import { portrait, voices, type Voice } from "./portraits";
import { button, choice, el, element, face, messageBox, paintTitle } from "./display";
import {
  newCampaign,
  act,
  available,
  firstLanding,
  type Chapter,
  territory,
  income,
  build,
  coalition,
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
import { colony, opal, port, branches, factions, promotions, research, rivals, rift, type Faction, type Mission } from "./sector";
import type { Hull } from "./battle";
import { layouts, type Layout } from "./layouts";
import { dispatch } from "./dispatch";
import { chapters, answer, ending, rookHail } from "./story";
import { load, save } from "./save";

export interface Sortie {
  campaign: boolean;
  layout?: Layout;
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
const engagements = {
  Siege: "Start with two sites",
  Invasion: "Command a mothership",
  Convoy: "Escort two freighters",
};

export class Bridge {
  private sound: Soundtrack;
  private launch: (order: Sortie) => void;
  private galaxy = new Galaxy(sky);
  private state = newCampaign();
  private selected = 1;
  private source: number | null = null;
  private routes: number[] = [];
  private guideFocus?: number;
  private count = 1;
  private lastCall?: Chapter;
  private advanceRadio?: (time: number) => void;
  private outcome = "";
  private arrival?: [number, number];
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
    this.galaxy.draw(landing.hidden ? this.state.stars : [], this.selected, this.source, t, this.routes, this.guideFocus);
    if (!landing.hidden && !panel.open) return;
    if (t - this.lastPortrait > 0.095) {
      if (!panel.open) this.advanceRadio?.(t);
      for (const canvas of (panel.open ? panel : inspector).querySelectorAll<HTMLCanvasElement>(".portrait"))
        portrait(canvas, canvas.dataset.voice as Voice, t);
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
    if (auto && !auto.result) {
      const owned = territory(auto).length;
      modes.append(
        choice("Continue", "Turn " + auto.turn + " · " + owned + (owned === 1 ? " system" : " systems"), () => this.enter(auto), "primary"),
      );
    }
    if (auto?.result === "Victory") modes.append(button("Epilogue", () => this.enter(auto)));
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
    this.outcome = "";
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
  private skirmish(
    player: Faction = "terran",
    enemy: Faction = "terran",
    layout: Layout = layouts[0],
    mode: keyof typeof engagements = "Siege",
  ) {
    this.window("Skirmish", true, "wide skirmish");
    const teams = element("div", "", "teams");
    for (const side of ["Your fleet", "Opposition"]) {
      const left = side === "Your fleet";
      const faction = left ? player : enemy;
      const column = element("div");
      column.append(element("small", side));
      for (const id of allFactions) {
        const btn = button("", () => this.skirmish(left ? id : player, left ? enemy : id, layout, mode), "team");
        btn.setAttribute("aria-pressed", String(id === faction));
        btn.style.setProperty("--team", factions[id].color);
        btn.append(face(id), element("b", factions[id].name));
        column.append(btn);
      }
      column.append(element("p", !left && faction === "terran" ? "Standard attack waves with balanced escorts." : factions[faction].trait));
      teams.append(column);
    }
    const maps = element("div", "", "routes");
    const modes = element("div", "", "engagements");
    const play = button(
      "",
      () => {
        const classic = player === enemy && player === "terran" && mode === "Siege";
        this.battle({
          player,
          layout,
          campaign: false,
          title: layout.name,
          briefing: layout.name + " · " + factions[player].name + " vs " + factions[enemy].name + ". " + factions[player].trait,
          mission: classic
            ? undefined
            : {
                enemy,
                tech: [],
                strength: 3,
                defense: 0,
                boss: false,
                terrain: -1,
                invasion: mode === "Invasion",
                convoy: mode === "Convoy",
              },
        });
      },
      "primary",
    );
    const update = () => {
      layouts.forEach((map, i) => maps.children[i]!.setAttribute("aria-pressed", String(map === layout)));
      Object.keys(engagements).forEach((name, i) => modes.children[i]!.setAttribute("aria-pressed", String(mode === name)));
      play.textContent =
        mode === "Convoy"
          ? "Escort convoy"
          : mode === "Invasion"
            ? "Launch invasion"
            : layout === layouts[0] && player === enemy && player === "terran"
              ? "Play classic siege"
              : "Play skirmish";
    };
    for (const map of layouts) {
      const option = button(map.name, () => {
        layout = map;
        update();
      });
      const chart = element("canvas");
      chart.width = 240;
      chart.height = 110;
      const g = chart.getContext("2d")!;
      g.scale(0.2, 0.2);
      g.strokeStyle = "#b5baff";
      g.lineWidth = 12;
      g.beginPath();
      for (const point of map.route) g.lineTo(point.x, point.y);
      g.stroke();
      for (const site of map.sites) {
        g.fillStyle = site === map.fort ? "#ff7987" : "#b59aff";
        g.beginPath();
        g.arc(site.x, site.y, site.radius, 0, Math.PI * 2);
        g.fill();
      }
      option.prepend(chart);
      maps.append(option);
    }
    for (const name of Object.keys(engagements) as (keyof typeof engagements)[]) {
      modes.append(
        choice(name, engagements[name], () => {
          mode = name;
          update();
        }),
      );
    }
    update();
    panel.append(teams, maps, modes, play);
  }
  recordResult(won: boolean, lead?: Hull["name"]) {
    const before = this.state.rank;
    const { from, to, defending } = this.state.encounter!;
    this.arrival = won && !defending ? [from, to] : undefined;
    this.outcome = before
      ? this.state.stars[to]!.name + (won ? (defending ? " defended" : " secured") : defending ? " lost" : " · Attack repelled")
      : "";
    if (resolveBattle(this.state, won, lead)) this.autosaved = save(this.state);
    const reward = this.state.rank > before ? promotions[this.state.rank]![1] : "";
    if (this.outcome && reward) this.outcome += " · " + reward;
    return reward;
  }
  returnFromBattle(order: Sortie, won: boolean) {
    el("bridge").hidden = false;
    this.galaxy = new Galaxy(sky);
    if (!order.campaign) {
      this.title();
      return;
    }
    if (this.state.encounter) this.recordResult(won);
    if (this.arrival) this.galaxy.travel(...this.arrival, "terran");
    this.arrival = undefined;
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
    this.sound.setScene(c.result === "Victory" ? "victory" : c.result === "Defeat" ? "defeat" : "map", c.invasion ? "hollow" : "terran");
    const last = c.inbox.at(-1);
    if (last && last !== this.lastCall) {
      this.lastCall = last;
      if (!c.read.includes(last)) this.sound.play("transmission");
    }
  }
  private openMessage(id: Chapter) {
    const c = this.state;
    if (!c.read.includes(id)) {
      c.read.push(id);
      this.autosaved = save(c);
      this.render();
    }
    const event = chapters[id];
    this.sound.play("transmission");
    if (id === "silence" || id === "heart") {
      this.window(event.heading, true, "cinematic");
      playTransmission(panel, id, () => panel.close());
      return;
    }
    this.window(event.heading);
    for (const [speaker, line] of event.lines) panel.append(messageBox(speaker, line));
    const selected = c.answered[id];
    if (selected !== undefined) panel.append(element("p", "Your reply · " + event.choices![selected]!.label));
    if (!c.result && c.events.includes(id)) {
      panel.append(element("small", "Reply now or come back any time."));
      event.choices?.forEach((option, i) =>
        panel.append(
          choice(option.label, option.effect, () => {
            if (answer(c, id, i)) {
              panel.close();
              this.update();
            }
          }),
        ),
      );
    }
    panel.append(
      button("All communications", () => this.inbox()),
      button("Back to sector", () => panel.close(), "primary"),
    );
  }
  private inbox() {
    const c = this.state;
    this.window("Communications");
    for (const id of [...c.inbox].reverse()) {
      const event = chapters[id];
      const unread = !c.read.includes(id);
      const status =
        c.events.includes(id) && !c.result
          ? "Reply available"
          : c.answered[id] !== undefined
            ? "Answered"
            : id === "silence" || id === "heart"
              ? "Play recording"
              : "Transcript";
      const [voice] = event.lines[0]!;
      const row = choice(event.heading, voices[voice].speaker + " · " + status, () => this.openMessage(id), unread ? "unread" : "");
      if (unread) row.prepend(element("span", "NEW"));
      panel.append(row);
    }
    panel.append(button("Flight log", () => this.journal()));
  }
  private radio(id: Chapter, index = 0) {
    const { lines } = chapters[id];
    const link = button("", () => this.openMessage(id), "radio");
    const speak = () => {
      const [voice, line] = lines[index]!;
      const content = element("span");
      const label = element("b", voices[voice].speaker + " ›");
      label.style.color = voices[voice].color;
      content.append(label, element("small", line));
      link.replaceChildren(face(voice), content);
    };
    speak();
    inspector.append(link);
    if (id !== "distress" && id !== "concession") return;
    let next = 0;
    this.advanceRadio = (time) => {
      if (!next) next = time + 7;
      if (time < next) return;
      index++;
      speak();
      if (index === lines.length - 1) this.advanceRadio = undefined;
      else next = time + 6;
    };
  }
  private deploy() {
    const c = this.state;
    const task = mission(c);
    const title = !c.rank ? "Flight training" : objective(c);
    const briefing = !c.rank
      ? "Run a drill against simulated targets. Your home is safe."
      : dispatch(c.stars[c.encounter!.to]!.name) +
        " " +
        (task.boss ? "Destroy the brood carrier and its core. " : "") +
        factions[task.enemy].trait;
    this.battle({ campaign: true, mission: task, player: "terran", title, briefing });
  }
  private render() {
    const c = this.state;
    const gain = income(c);
    const command = button("☰", () => this.menu(), "menu-key");
    command.setAttribute("aria-label", "Command menu");
    hud.replaceChildren(command, element("b", !c.rank ? "Terran Union" : "Turn " + c.turn, "turn"));
    const lesson = guidance(c);
    const openingBattle = !!c.encounter && c.encounter.to === opal && c.rank === 1 && !c.guidance && c.turn <= 3;
    this.guideFocus = openingBattle ? opal : lesson?.focus;
    inspector.classList.toggle("guided", this.guideFocus !== undefined);
    if (this.guideFocus !== undefined) this.selected = this.guideFocus;
    if (!c.rank) hud.append(element("small", "Kestrel · Local orbit", "kicker"));
    else
      for (const [label, value, extra, detail] of [
        [
          "Supply",
          c.supplies,
          gain.supplies,
          "Pay for new fleets, buildings and aid. Every system adds one supply per turn. Refineries add two more.",
        ],
        [
          "Research",
          c.science,
          gain.science,
          "Spend research on permanent upgrades in the tech tree. Earn two per turn, plus one per lab.",
        ],
        [
          "Orders",
          c.orders,
          0,
          "An order is one move between worlds. You can move several fleets together for one order. End your turn to refresh both orders.",
        ],
      ] as const) {
        if (openingBattle || (lesson && lesson.resource !== label) || (c.rank < 2 && label === "Research")) continue;
        const stat = button(
          "",
          () => {
            this.window(label);
            panel.append(element("p", detail), element("p", extra ? "Next turn · +" + extra : "Two orders per turn"));
          },
          "stat",
        );
        stat.append(element("small", label), element("b", String(value)));
        if (extra) stat.append(element("em", "+" + extra));
        hud.append(stat);
      }
    const unread = c.inbox.filter((id) => !c.read.includes(id) && (chapters[id].choices || id === "silence" || id === "heart")).length;
    toolbar.replaceChildren(button("Comms" + (unread ? " " + unread : ""), () => this.inbox(), unread ? "notice" : ""));
    const followGuide = () => {
      if (!lesson || !lesson.run(c, (...args) => this.galaxy.travel(...args))) return;
      this.outcome = "";
      this.update();
      this.sound.play(lesson.sound);
    };
    if (c.result) {
      toolbar.append(button("Return to title", () => this.title(), "primary"));
    } else if (c.encounter) {
      toolbar.append(button(!c.rank ? "Start training ›" : "Begin battle ›", () => this.deploy(), "primary"));
    } else if (lesson) {
      toolbar.append(button(lesson.action, followGuide, "primary"));
    } else {
      if (c.rank >= 2)
        toolbar.append(
          button("Research", () => this.labs()),
          button("Diplomacy", () => this.diplomacy()),
        );
      toolbar.append(
        button(
          "End turn ›",
          () => {
            this.outcome = "";
            endTurn(c, (...args) => this.galaxy.travel(...args));
            this.update();
          },
          "primary",
        ),
      );
    }
    targets.replaceChildren();
    for (const [i, s] of c.stars.entries()) {
      if (this.guideFocus !== undefined) {
        if (i === opal && firstLanding(c)) {
          const marker = button("", followGuide, "target");
          marker.setAttribute("aria-label", "Opal · Send Finn’s fighters");
          marker.style.left = s.x + "%";
          marker.style.top = s.y + "%";
          targets.append(marker);
        }
        continue;
      }
      if (!c.rank && i !== colony) continue;
      const btn = button("", () => this.select(i), c.rank ? "target" : "target homeworld");
      btn.setAttribute(
        "aria-label",
        s.known
          ? s.name + " · " + (s.owner ? factions[s.owner].name + " · " + s.fleet + (s.fleet === 1 ? " fleet" : " fleets") : "Unclaimed")
          : "Uncharted system " + (i + 1),
      );
      btn.style.left = (c.rank ? s.x : 50) + "%";
      btn.style.top = (c.rank ? s.y : 50) + "%";
      targets.append(btn);
    }
    if (lesson) {
      this.advanceRadio = undefined;
      inspector.scrollTop = 0;
      inspector.replaceChildren(
        element("small", act(c), "kicker"),
        element("div", lesson.title, "objective"),
        messageBox("terran", lesson.line),
      );
      if (!this.autosaved) inspector.append(element("strong", "Storage unavailable · Progress unsaved"));
      if (!firstLanding(c) && c.turn < 3)
        inspector.append(
          button(
            "Skip guidance",
            () => {
              c.guidance = "skipped";
              this.update();
            },
            "quiet",
          ),
        );
      return;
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
    this.advanceRadio = undefined;
    inspector.replaceChildren(element("small", act(c), "kicker"), element("div", objective(c), "objective"));
    inspector.scrollTop = 0;
    if (!this.autosaved) inspector.append(element("strong", "Storage unavailable · Progress unsaved"));
    if (!c.rank) {
      inspector.append(element("h3", "Kestrel"), element("div", "One station · Fighter wing", "owner"));
      this.radio("distress");
      inspector.append(element("p", "Practice with target drones. Take your time and retry as often as you like."));
      return;
    }
    if (c.result) {
      inspector.append(element("h3", c.result === "Victory" ? "Homeward" : "Signal lost"));
      if (c.result === "Victory") inspector.append(button("Play final transmission", () => this.openMessage("heart"), "primary"));
      inspector.append(
        element("p", ending(c)),
        element(
          "small",
          "Turn " +
            c.turn +
            " · " +
            territory(c).length +
            " Union systems · " +
            (coalition(c) - territory(c).length) +
            " allied · " +
            c.tech.length +
            " technologies",
        ),
      );
      return;
    }
    if (!s) return;
    if (c.encounter) {
      const { to, from, count, defending } = c.encounter;
      const task = mission(c);
      const disputed = to === opal && !c.inbox.includes("salvagers");
      if (this.guideFocus === opal) {
        if (disputed) this.radio("concession");
        inspector.append(
          messageBox(
            "terran",
            disputed
              ? "Finn’s at Opal. Build on both + sites, then keep launching fighters until Rook’s core falls."
              : "Take back Opal. Both station sites are yours to build on. Send fighters as soon as the credits come in.",
          ),
        );
        return;
      }
      if (disputed) this.radio("concession");
      inspector.append(
        element("p", c.stars[from]!.name + " → " + c.stars[to]!.name + " · " + count + " inbound · " + factions[task.enemy].name),
      );
      if (disputed)
        inspector.append(element("p", "Protect Opal’s miners. Build both + stations and keep launching fighters. Win to unlock frigates."));
      else {
        inspector.append(
          element(
            "small",
            "Enemy strength " + task.strength + "/5 · " + (task.invasion ? "Mothership" : "Core") + " +" + task.defense * 60,
          ),
          element("p", dispatch(c.stars[to]!.name)),
          element("small", task.invasion ? "Launch ships first. Advance to claim construction sites." : "Two construction sites secured."),
          element("p", factions[task.enemy].trait),
        );
        if (task.enemy === "hollow")
          inspector.append(
            element(
              "small",
              "Adaptation · +" + c.adaptation * 5 + "% hull" + (task.ally ? " · " + factions[task.ally].speaker + " inbound" : ""),
            ),
          );
        if (task.boss)
          inspector.append(
            element("p", "Destroy both the brood carrier and its core. Bring plasma guns, hull upgrades and allied support."),
          );
        if (task.enemy === "scrap") inspector.append(messageBox("scrap", rookHail(c)));
      }
      inspector.append(
        button(
          defending ? "Yield system" : "Abandon attack",
          () =>
            this.confirm(
              "Stand down?",
              defending ? "You will lose " + c.stars[to]!.name + " and its defenders." : "Your expedition will be lost.",
              "Confirm retreat",
              () => {
                this.recordResult(false);
                this.update();
              },
            ),
          "quiet",
        ),
      );
      return;
    }
    if (this.source === null) {
      if (c.turn === 3 && c.guidance === "completed" && !c.invasion && c.orders === 2 && c.rank === 2)
        inspector.append(
          messageBox("terran", "Choose a blue world, then Move fleets. To send two fleets together, build a second fleet there first."),
        );
      else if (c.invasion && !c.read.includes("silence"))
        inspector.append(choice("▶ The Noctis signal", "Emergency channel · Play recording", () => this.openMessage("silence"), "signal"));
      else if (c.inbox.includes("heart") && !c.read.includes("heart"))
        inspector.append(button("▶ Clear for approach", () => this.openMessage("heart"), "notice"));
      else if (c.inbox.includes("echo") && !c.read.includes("echo") && !c.invasion) this.radio("echo");
      else if (!c.invasion && c.rank === 2 && !c.read.includes("frontier")) this.radio("frontier");
      else if (c.rank === 1 && !c.read.includes("salvagers")) this.radio("salvagers");
      else if (c.invasion && c.events.includes("alliance") && !c.read.includes("alliance")) this.radio("alliance");
      else if (c.inbox.includes("rescue") && !c.read.includes("rescue")) this.radio("rescue");
      else if (c.events.includes("return") && !c.read.includes("return")) this.radio("return");
      if (this.outcome) inspector.append(element("small", this.outcome, "outcome"));
      inspector.append(
        button(
          promotions[c.rank]![0] + " · " + (promotions[c.rank + 1] ? "Next " + promotions[c.rank + 1]![0] : "Max rank"),
          () => this.ranks(),
          "rank",
        ),
      );
    }
    const heading = element("h3", s.known ? s.name : "Uncharted");
    if (s.known && s.owner) heading.style.color = factions[s.owner].color;
    inspector.append(heading);
    inspector.scrollTop = 0;
    if (!s.known) {
      inspector.append(
        element("p", i === rift && !c.invasion ? "No reply from this relay." : "Secure a neighboring system to reveal this sector."),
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
    if (s.abandoned) inspector.append(element("p", "Evacuation complete. Empty docks and wreckage surround the relay."));
    if (i === port && c.inbox.includes("port")) inspector.append(button("Freeports · Dockmaster Nia", () => this.openMessage("port")));
    if (this.source !== null) {
      const from = this.source;
      if (from === i) {
        inspector.append(element("p", "Pick a highlighted world. Move to an empty one to claim it, or an enemy one to fight."));
        for (const j of this.routes) inspector.append(button("→ " + c.stars[j]!.name, () => this.select(j)));
      } else {
        const a = c.stars[from]!;
        const max = Math.min(a.fleet, s.owner === "terran" ? 5 - s.fleet : 5);
        if (max === 1) {
          inspector.append(element("p", "Send 1 fleet from " + a.name + "."));
          if (a.fleet === 1) inspector.append(element("small", "This leaves no fleets at " + a.name + "."));
        } else {
          const amount = element("div", "", "amount");
          const change = (delta: number) => {
            this.count += delta;
            this.details();
          };
          amount.append(
            button("−", () => change(-1), "", this.count === 1),
            element("b", this.count + " / " + max),
            button("+", () => change(1), "", this.count === max),
          );
          inspector.append(
            element("p", "How many fleets from " + a.name + "?"),
            amount,
            element(
              "small",
              "One fleet can take a world. " +
                (s.owner && s.owner !== "terran"
                  ? "Extra fleets add 60 health each to your base, up to 180."
                  : "Any fleets you leave behind can defend " + a.name + "."),
            ),
          );
        }
        const verb = !s.owner ? "Claim" : s.owner === "terran" ? "Reinforce" : "Invade";
        inspector.append(
          button(
            verb + " " + s.name,
            () => {
              if (move(c, from, i, this.count)) {
                this.outcome = "";
                if (!c.encounter || c.encounter.defending) this.galaxy.travel(from, i, "terran");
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
          !c.orders ? "No orders left" : !s.fleet ? "Build a fleet here first" : !routes.length ? "No open lanes" : "Move fleets →",
          () => this.plot(i),
          "primary",
          !routes.length,
        ),
      );
      inspector.append(
        element(
          "small",
          "Supplies buy fleets and buildings. Each world earns " + (c.tech.includes("trade") ? "two" : "one") + " per turn.",
          "budget",
        ),
      );
      for (const key of Object.keys(projects) as Project[]) {
        if (key === "lab" && c.rank < 2) continue;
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
    panel.append(
      element(
        "p",
        "Spend research on permanent upgrades. Labs increase research income." + (c.invasion ? " Experimental research is online." : ""),
      ),
    );
    for (const branch of branches) {
      if (!available(c, branch.tech[0]!)) continue;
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
      element(
        "p",
        "Pacts stop attacks, open allied lanes and earn one supply each turn. Allied worlds count toward your objective. Send aid once a turn to improve relations.",
      ),
    );
    for (const f of rivals) {
      const known = c.stars.some((s) => s.owner === f && s.known);
      if (!known) {
        panel.append(element("p", territory(c, f).length ? "Signal out of range" : factions[f].name + " · Disbanded"));
        continue;
      }
      const relations = c.relations[f];
      panel.append(
        messageBox(
          f,
          c.treaty[f]
            ? "Pact active · Trade lanes open"
            : relations >= 1
              ? "Friendly · Fleet support ready"
              : relations === 0
                ? "Neutral · One aid shipment to a pact"
                : "Hostile · " + (1 - relations) + " aid shipments to a pact",
          factions[f].name,
        ),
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
          button("Send aid · 3 supply", () => act("gift"), "", c.gifts.includes(f) || c.supplies < 3 || relations >= 2),
          button("Sign trade pact", () => act("peace"), "primary", relations < 1),
        );
    }
    if (c.invasion) panel.append(messageBox("hollow", "No response to diplomatic channels.", "The Hollow"));
  }
  private ranks() {
    const c = this.state;
    this.window("Fleet promotions");
    panel.append(
      element(
        "p",
        "Frigates arrive after your first live victory. Each battle you win after that earns one promotion. Defeats never cost you a rank.",
      ),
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
    if (!c.rank && c.encounter) panel.append(button("Start training ›", () => this.deploy(), "primary"));
    panel.append(button("Flight log", () => this.journal()));
    if (this.guideFocus !== undefined)
      panel.append(element("p", "Follow Mara’s instructions and use the bright button below the map when you’re ready."));
    else if (!c.rank)
      panel.append(element("p", "Start training when ready. Build one station and launch two fighter groups against simulated targets."));
    else
      panel.append(
        element(
          "p",
          "A fleet is a group of ships. The number beside a world counts its fleets. Move between linked worlds twice each turn. Extra attacking fleets strengthen your base. Supplies pay for fleets and buildings. Spend research to unlock permanent upgrades.",
        ),
      );
    if (c.invasion)
      panel.append(
        element("p", "Hold seven systems with allies, take Noctis and clear the Hollow. Losing your last planet ends the campaign."),
      );
    panel.append(
      element("small", this.autosaved ? "Autosaved · Battles restart from the map" : "Storage unavailable · Not saved"),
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
