import {
  build,
  destinations,
  endTurn,
  firstLanding,
  income,
  move,
  prerequisite,
  projects,
  unlock,
  type Campaign,
  type Transit,
} from "./campaign";
import { colony, haven, opal } from "./sector";

interface Lesson {
  focus: number;
  title: string;
  line: string;
  action: string;
  resource?: "Supply" | "Research" | "Orders";
  sound: "travel" | "build" | "research" | "click";
  run: (c: Campaign, travel: Transit) => boolean;
}

function send(c: Campaign, to: number, travel: Transit) {
  if (!move(c, colony, to, 1)) return false;
  travel(colony, to, "terran");
  return true;
}

export function guidance(c: Campaign): Lesson | undefined {
  if (c.result || c.encounter || c.rank === 0) return;
  if (firstLanding(c))
    return {
      focus: opal,
      title: "A call from Opal",
      line: "Commander, the miners at Opal spotted unidentified ships. Send Finn and his fighters to investigate. I’ll keep the rest here at Kestrel.",
      action: "Send fighters to Opal",
      sound: "travel",
      run: (state, travel) => send(state, opal, travel),
    };
  if (c.guidance || c.turn > 3 || c.rank > 2) return;
  const home = c.stars[colony]!;
  const mine = c.stars[opal]!;
  if (home.owner !== "terran") return;
  if (c.rank === 1 && mine.owner === "scrap") {
    if (destinations(c, colony).includes(opal))
      return {
        focus: opal,
        title: "Regroup at Kestrel",
        line: "We lost Opal, but everyone made it home. Let’s try again. Build both stations first, then keep launching fighters.",
        action: "Retake Opal",
        sound: "travel",
        run: (state, travel) => send(state, opal, travel),
      };
    if (!c.orders) return finishTurn(colony, "We’ve used both moves. End this turn and we can send help to Opal again.");
    return;
  }
  if (mine.owner !== "terran") return;
  const cost = projects.mine[1];
  if (c.turn === 1 && !mine.mine && c.supplies >= cost)
    return {
      focus: opal,
      title: "Opal is safe",
      line: "The miners want to rebuild. We spend supplies on our worlds. A refinery here will earn us two extra supplies every turn.",
      action: "Build refinery · " + cost + " supplies",
      resource: "Supply",
      sound: "build",
      run: (state) => build(state, opal, "mine"),
    };
  if (c.turn === 1 && !c.stars[haven]!.owner && destinations(c, colony).includes(haven))
    return {
      focus: haven,
      title: "Open the lane to Haven",
      line: "We get two moves each turn. Opal took one. Let’s use the other to settle Haven. It’s unclaimed, so there’s no fighting.",
      action: "Settle Haven",
      resource: "Orders",
      sound: "travel",
      run: (state, travel) => send(state, haven, travel),
    };
  if (c.turn === 1)
    return finishTurn(
      opal,
      "End the turn to collect " + income(c).supplies + " supplies and get two fresh moves. The other commanders will move too.",
    );
  const research = prerequisite("plasma").cost;
  if (c.turn === 2 && !c.tech.length && c.science >= research)
    return {
      focus: colony,
      title: "A gift from engineering",
      line: "Our labs earn research each turn. Spend some on plasma guns and all our ships will hit 20% harder in every battle.",
      action: "Plasma guns · " + research + " research",
      resource: "Research",
      sound: "research",
      run: (state) => unlock(state, "plasma"),
    };
  if (c.turn === 2 && !home.lab && c.supplies >= projects.lab[1])
    return {
      focus: colony,
      title: "Expand the lab",
      line: "That upgrade is permanent. A lab on Kestrel will earn one more research point every turn. We can pay for it with supplies from Opal.",
      action: "Build lab · " + projects.lab[1] + " supplies",
      resource: "Supply",
      sound: "build",
      run: (state) => build(state, colony, "lab"),
    };
  if (c.turn === 2)
    return finishTurn(
      colony,
      "Our crews are ready. We can end the turn without using every move. Next I’ll show you how to command several groups at once.",
    );
  return {
    focus: colony,
    title: "Your command",
    line: "A fleet is a group of ships that moves together. I’ll mark each world with the number of fleets stationed there. Ours are blue.",
    action: "Show fleets",
    sound: "click",
    run: (state) => {
      state.guidance = "completed";
      return true;
    },
  };
}

function finishTurn(focus: number, line: string): Lesson {
  return { focus, title: "Back to the bridge", line, action: "End turn", sound: "click", run: endTurn };
}
