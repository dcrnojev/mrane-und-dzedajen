import { record, settle, territory, type Campaign, type Chapter } from "./campaign";
import type { Voice } from "./portraits";

interface Choice {
  label: string;
  effect: string;
  apply: (c: Campaign) => void;
}
interface Transmission {
  heading: string;
  lines: [Voice, string][];
  choices?: Choice[];
}

const victoryPass = "Kestrel Control, permission to make a completely unnecessary victory pass?";

export const chapters: Record<Chapter, Transmission> = {
  distress: {
    heading: "Another quiet morning",
    lines: [
      [
        "terran",
        "Morning, Commander. Welcome to Kestrel. Two million people, seventeen thousand miners and exactly one decent restaurant.",
      ],
      ["terran", "I’m Mara Vale. Let’s get your flight certification out of the way before someone gives us actual work."],
      ["finn", "Finn here, leading the training flight. If a drone shoots me down, tell the restaurant I died owing them nothing."],
    ],
  },
  patrol: {
    heading: "Flight certification",
    lines: [
      ["finn", victoryPass],
      ["terran", "Denied."],
      ["finn", "Already committed, ma’am."],
      ["terran", "You just rattled every window in the canteen. Congratulations, Commander. He’s yours now."],
    ],
  },
  concession: {
    heading: "Mineral rights",
    lines: [
      ["scrap", "Terran fighters, this is Rook of the Scrapborn Clans. Get your drills off our asteroid."],
      ["terran", "The treaty awards mining rights to whoever established operations first."],
      ["scrap", "Yes. We did. Eighty years ago. You’re standing on them."],
      ["finn", "Captain? There’s a plaque under our landing gear."],
    ],
  },
  salvagers: {
    heading: "Open channel",
    lines: [
      ["scrap", "Tell your pilot I saw him cut his engines and drift under my guns. He gets away with that once."],
      ["finn", "He knows this channel is open, right?"],
      ["scrap", "I do. Next time bring your own asteroid."],
    ],
  },
  frontier: {
    heading: "The overdue freighter",
    lines: [
      [
        "scrap",
        "Enjoy the victory, Commander. While you’re counting prizes, did you pick up a little orange freighter? Sundog. Bent antenna.",
      ],
      ["terran", "She’s a civilian hauler. We let her through yesterday."],
      ["scrap", "My sister flies her. She calls me every morning to complain about the price of fuel."],
      ["scrap", "I’d appreciate the call."],
    ],
  },
  port: {
    heading: "A berth at Port 9",
    lines: [
      ["port", "Nia, Freeports dispatch. Our repair crew got evicted to make room for a third customs office. Got work for them?"],
      ["port", "They can teach your engineers to rebuild a drive at speed, or get our freight line running for you."],
    ],
    choices: [
      { label: "Hire the mechanics", effect: "+3 research for upgrades", apply: (c) => (c.science += 3) },
      { label: "Sign a freight contract", effect: "+5 supplies for fleets and buildings", apply: (c) => (c.supplies += 5) },
    ],
  },
  choir: {
    heading: "A gap in the choir",
    lines: [
      ["veyra", "I am Iri. Our listening post missed the evening roll call. When we called again, every voice answered at once."],
      ["veyra", "Even those we buried last winter. Will you let us listen through your array?"],
    ],
    choices: [
      {
        label: "Share the array",
        effect: "+2 research · Iri offers fleet support",
        apply: (c) => {
          c.science += 2;
          c.relations.veyra = 2;
        },
      },
      { label: "Study the recordings alone", effect: "+4 research for upgrades", apply: (c) => (c.science += 4) },
    ],
  },
  echo: {
    heading: "Two on the scope",
    lines: [
      ["finn", "Control, I’ve got a contact out past Echo. Same speed, same heading. Even my transponder code."],
      ["terran", "Radar reflection. Try a turn."],
      ["finn", "I did. It turned first."],
    ],
  },
  silence: {
    heading: "The Noctis signal",
    lines: [
      ["scrap", "Commander. I need you to listen very carefully. Did you attack our colony at Noctis?"],
      ["terran", "No. All our ships are accounted for."],
      ["scrap", "Then we have a problem. The whole colony went dark. My crews abandoned Echo."],
      ["terran", "Wait. Someone’s transmitting from Noctis."],
      ["hollow", victoryPass],
      ["terran", "Commander… Finn is sitting right here."],
    ],
  },
  alliance: {
    heading: "On the same frequency",
    lines: [
      ["scrap", "I’ve spent half this war learning to shoot down your fighters. I’d like to spend the rest keeping them alive."],
      ["scrap", "Give me a channel on your bridge. Or take the crates on my deck and we’ll fight separately."],
    ],
    choices: [
      {
        label: "Give Rook a channel",
        effect: "Rook offers fleet support · Ceasefire with surviving clans after current orders",
        apply: (c) => {
          c.relations.scrap = 2;
          c.treaty.scrap = territory(c, "scrap").length > 0;
        },
      },
      { label: "Take the crates", effect: "+6 supplies · Existing agreements stay in place", apply: (c) => (c.supplies += 6) },
    ],
  },
  return: {
    heading: "What the Hollow keep",
    lines: [
      [
        "veyra",
        "We call them the Hollow. They take a ship apart and keep its memories. Each time you fight them, the next hull grows stronger.",
      ],
      [
        "terran",
        "Two convoys made it out. Engineers with the carrier scans, and grain ships packed with families. Our tugs can bring one in fast.",
      ],
    ],
    choices: [
      { label: "Berth the engineers first", effect: "+5 research from the scans", apply: (c) => (c.science += 5) },
      { label: "Escort the grain ships first", effect: "+8 supplies from the convoy", apply: (c) => (c.supplies += 8) },
    ],
  },
  rescue: {
    heading: "Close formation",
    lines: [
      ["finn", "I saw that silhouette on my tail and nearly fired. Then they took a hit for me."],
      ["terran", "You can thank them yourself. The channel’s open."],
      ["finn", "Right. Um. If you ever make it to Kestrel, dinner’s on me."],
    ],
  },
  heart: {
    heading: "Clear for approach",
    lines: [
      ["terran", "The carrier broke apart over Noctis. Finn, tell me you see that orange ship coming out of the wreckage."],
      ["finn", "Bent antenna. Sundog. Her captain wants a tow."],
      ["terran", "Are we sure it’s her?"],
      ["finn", "She’s asking what we charge for fuel."],
    ],
  },
};

export function answer(c: Campaign, chapter: Chapter, index: number) {
  const pending = c.events.indexOf(chapter);
  if (pending < 0 || c.result || c.answered[chapter] !== undefined || !Number.isInteger(index)) return false;
  const choice = chapters[chapter].choices?.[index];
  if (!choice) return false;
  choice.apply(c);
  c.answered[chapter] = index;
  c.events.splice(pending, 1);
  settle(c);
  record(c, chapters[chapter].heading + " · " + choice.label);
  return true;
}

export function rookHail(c: Campaign) {
  const clash = c.lastClash;
  if (!clash) return "I brought the deed this time. Did you bring a pen?";
  const place = c.stars[clash.system]!.name;
  if (!clash.won) return "Did the Union really send you back after " + place + "? I wish my bosses were that forgiving.";
  if (c.encounter?.defending && c.encounter.to === clash.system)
    return "You left my mining crews on " + place + ". I’m here to pick them up.";
  switch (clash.lead) {
    case "Fighters":
      return "Fighters first again? My gunners still see those little blue lights from " + place + " when they close their eyes.";
    case "Frigate":
      return "A frigate up front, just like " + place + "? I’ve had a week to think about that one.";
    case "Dreadnought":
      return "That dreadnought you sent first at " + place + " has a parking ticket. I’m here to collect.";
    default:
      return "Enjoy your victory at " + place + ". You’re paying for the next one.";
  }
}

export function ending(c: Campaign) {
  if (c.result === "Defeat")
    return "The last Union relay goes dark. A mining tug slips through the blockade. Mara counts the escape pods twice. On the third count, Finn answers.";

  const homecoming =
    c.answered.port === 0
      ? "Nia’s mechanics straighten the Sundog’s antenna. By morning, her captain is calling Rook to complain about fuel prices."
      : c.answered.port === 1
        ? "Nia gives the Sundog the first freight run out of Noctis. Her captain calls Rook to complain about the pay."
        : "The first civilian ship out of Noctis is the Sundog. Rook gets his morning call.";
  const peace = c.treaty.scrap
    ? "Rook sends a peace delegation and a bill for eighty years of mining rights."
    : c.treaty.veyra
      ? "At roll call, Iri leaves a moment of silence for the voices that belong to the dead."
      : "For the first time in years, the trade lanes are quiet.";
  return homecoming + " " + peace + " Finn requests one last victory pass over Kestrel. This time Mara says yes.";
}
