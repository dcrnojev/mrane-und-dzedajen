import { record, settle, type Campaign, type Chapter } from "./campaign";
import type { Faction } from "./sector";

interface Choice {
  label: string;
  effect: string;
  apply: (c: Campaign) => void;
}
interface Transmission {
  voice: Faction;
  heading: string;
  line: string;
  choices: Choice[];
}

export const chapters: Record<Chapter, Transmission> = {
  distress: {
    voice: "terran",
    heading: "A bad day for ore",
    line: "Kestrel just filed a claim for a missing moon. Now the miners say it’s moving under its own power. Scrapborn engines, closing fast. We have time for one launch before they hit.",
    choices: [
      { label: "Launch the rescue tug", effect: "+1 clan trust · Survivors aboard", apply: (c) => c.relations.scrap++ },
      { label: "Launch a probe", effect: "+3 research · Scan their wake", apply: (c) => (c.science += 3) },
    ],
  },
  salvagers: {
    voice: "scrap",
    heading: "A very crowded lifeboat",
    line: "That moon had twelve thousand people inside. And a bakery. We didn’t come for your ore, Captain. Something ate the light behind us. Give my people a berth and I’ll give you its heading.",
    choices: [
      {
        label: "Open the docks",
        effect: "+2 clan trust · Reveal Echo",
        apply: (c) => {
          c.relations.scrap = Math.min(2, c.relations.scrap + 2);
          c.stars[10]!.known = true;
        },
      },
      {
        label: "Seize the cargo",
        effect: "+6 supplies · Clans hostile",
        apply: (c) => {
          c.supplies += 6;
          c.relations.scrap = -2;
        },
      },
    ],
  },
  choir: {
    voice: "veyra",
    heading: "The thirteenth voice",
    line: "Each sun in this sector sings a note. Last night we heard a thirteenth. It sang back in the voice of a dead pilot. Will you share your frequencies?",
    choices: [
      {
        label: "Link the arrays",
        effect: "Veyra trust secured · +2 research",
        apply: (c) => {
          c.relations.veyra = 2;
          c.science += 2;
        },
      },
      {
        label: "Jam the signal",
        effect: "+2 fleets at your first base · Veyra hostile",
        apply: (c) => {
          c.relations.veyra = -2;
          const s = c.stars.find((s) => s.owner === "terran")!;
          s.fleet = Math.min(5, s.fleet + 2);
        },
      },
    ],
  },
  silence: {
    voice: "hollow",
    heading: "Noctis has gone silent",
    line: "WE REMEMBER YOUR SHAPE. WE REMEMBER YOUR HUNGER. LEAVE THE DOOR OPEN. WE ARE ALMOST HOME.",
    choices: [
      {
        label: "Trace the transmission",
        effect: "Reveal the sector · +3 research",
        apply: (c) => {
          for (const s of c.stars) s.known = true;
          c.science += 3;
        },
      },
      {
        label: "Raise the perimeter",
        effect: "Bastions at all Union worlds",
        apply: (c) => {
          for (const s of c.stars) if (s.owner === "terran") s.fort = true;
        },
      },
    ],
  },
  return: {
    voice: "terran",
    heading: "A knock from inside",
    line: "A distress beacon is still transmitting from the belly of that carrier. Someone in there keeps tapping out the first six bars of the Union anthem. Our anthem has five.",
    choices: [
      { label: "Decode the sixth bar", effect: "+5 research · Seek survivors", apply: (c) => (c.science += 5) },
      { label: "Arm the fleet", effect: "+8 supplies · Prepare a blockade", apply: (c) => (c.supplies += 8) },
    ],
  },
  heart: {
    voice: "terran",
    heading: "The light comes back",
    line: "The carrier cracked open like a seed. Inside it, whole streets under glass. For a moment I could see people at their windows. The signal has stopped.",
    choices: [
      { label: "Bring them home", effect: "+4 supplies · Start the evacuation", apply: (c) => (c.supplies += 4) },
      { label: "Preserve the archive", effect: "+5 research · Keep the recordings", apply: (c) => (c.science += 5) },
    ],
  },
};
export function answer(c: Campaign, index: number) {
  const event = c.events[0];
  if (!event || c.result) return false;
  const choice = chapters[event].choices[index];
  if (!choice) return false;
  choice.apply(c);
  c.answered[event] = index;
  c.events.shift();
  settle(c);
  record(c, chapters[event].heading + " · " + choice.label);
  return true;
}
export function ending(c: Campaign) {
  if (c.result === "Defeat")
    return "Your last relay goes dark. A mining tug slips past the blockade carrying the Union archives. Somewhere beyond this chart, a pilot starts drawing a new map.";
  const rescue = c.answered.distress === 0 && c.answered.salvagers === 0 && c.answered.heart === 0;
  const ally = c.treaty.veyra
    ? c.answered.return === 0
      ? "Iri teaches the Veyra choir the sixth bar."
      : "Iri names a new constellation after the Kestrel miners."
    : c.treaty.scrap
      ? "Rook opens a bakery on the bridge of his flagship."
      : "For the first time in years, the trade lanes are quiet.";
  const signal =
    c.answered.heart === 0
      ? "A thousand voices answer the rescue call."
      : "One recording survives, a lullaby from the far side of the rift.";
  return (
    (rescue ? "The tug you launched at Kestrel leads the survivors home. " : "The last lights of Noctis flicker back on. ") +
    signal +
    " " +
    ally
  );
}
