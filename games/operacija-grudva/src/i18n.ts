import type { SecurityStatus } from "./security";

export type Language = "hr" | "en";

export const languageNames: Record<Language, string> = { hr: "Hrvatski", en: "English" };

export interface WinStats {
  time: string;
  alarms: number;
  timesCaught: number;
  rank: "ghost" | "fox" | "tourist";
}

export interface Texts {
  hint: string;
  status: Record<SecurityStatus, string>;
  sneakingSuffix: string;
  keyItem: string;
  lumpItem: string;
  objectiveFindKey: string;
  objectiveTakeLump: string;
  objectiveEscape: string;
  keyFound: string;
  doorOpened: string;
  doorLocked: string;
  lumpTaken: string;
  caught: string;
  soundOn: string;
  soundOff: string;
  briefingTitle: string;
  briefing(usesTouch: boolean): string[];
  start: string;
  pauseTitle: string;
  pauseBody: string;
  resume: string;
  winTitle: string;
  win(stats: WinStats): string[];
  playAgain: string;
  sneakButton: string;
  sneakButtonLabel: string;
  throwButton: string;
  throwButtonLabel: string;
  pauseButtonLabel: string;
  languageLabel: string;
}

export const texts: Record<Language, Texts> = {
  hr: {
    hint: "WASD ili strelice: hodaj · Shift: šuljaj se · Space: baci kamenčić soli · P: pauza · M: zvuk",
    status: { hidden: "SKRIVEN", suspicious: "SUMNJA", alert: "UZBUNA" },
    sneakingSuffix: " · šuljaš se",
    keyItem: "🔑 ključ",
    lumpItem: "🧂 Grudva",
    objectiveFindKey: "Nađi ključ muzeja u portirnici (jugoistok)",
    objectiveTakeLump: "Otključaj Muzej soli (sjever) i uzmi Grudvu",
    objectiveEscape: "Bježi s Grudvom do bicikla u Slanoj banji (jugozapad)",
    keyFound: "Ključ muzeja!",
    doorOpened: "Vrata muzeja su otključana.",
    doorLocked: "Zaključano. Ključ je u portirnici.",
    lumpTaken: "Grudva je tvoja! Čuvari su sad oprezniji.",
    caught: "UHVAĆEN! Probaj ponovo.",
    soundOn: "Zvuk uključen",
    soundOff: "Zvuk isključen",
    briefingTitle: "OPERACIJA GRUDVA",
    briefing: (usesTouch) => [
      "Tuzla, noć. Grad je ime dobio po soli, a ispod njega je ima toliko da se tlo polako sliježe.",
      "U Muzeju soli, usred stare Solane, čuva se Grudva: najslavnija grudva soli na Balkanu. Noćas je tvoja.",
      "Uđi kroz rupu u ogradi kod Slane banje. Ključ muzeja je u portirnici kod glavne kapije. Uzmi Grudvu i vrati se do bicikla.",
      `Čuvari vide samo ono što obasjaju. Šuljaj se ${usesTouch ? "tipkom Šuljaj" : "držeći Shift"} pa te sakriju i niske gomile soli i sanduci. Kamenčićem soli (${usesTouch ? "tipka Baci" : "Space"}) ih pošalji na krivu stranu. Šljunak i slanica su bučni.`,
    ],
    start: "Kreni",
    pauseTitle: "PAUZA",
    pauseBody: "Čuvari čekaju.",
    resume: "Nastavi",
    winTitle: "GRUDVA JE TVOJA!",
    win: ({ time, alarms, timesCaught, rank }) => [
      "Pedale, mrak i pola kile najslavnije soli na Balkanu u ruksaku.",
      `Vrijeme: ${time}   Uzbune: ${alarms}   Uhvaćen: ${timesCaught}`,
      `Rang: ${{ ghost: "Slani duh", fox: "Lisica iz Kreke", tourist: "Glasni turist" }[rank]}`,
    ],
    playAgain: "Igraj ponovo",
    sneakButton: "Šuljaj",
    sneakButtonLabel: "Šuljanje uključi ili isključi",
    throwButton: "Baci",
    throwButtonLabel: "Baci kamenčić soli",
    pauseButtonLabel: "Pauza",
    languageLabel: "Jezik",
  },
  en: {
    hint: "WASD or arrows: walk · Shift: sneak · Space: throw a salt pebble · P: pause · M: sound",
    status: { hidden: "HIDDEN", suspicious: "SUSPICIOUS", alert: "ALERT" },
    sneakingSuffix: " · sneaking",
    keyItem: "🔑 key",
    lumpItem: "🧂 Grudva",
    objectiveFindKey: "Find the museum key in the gatehouse (southeast)",
    objectiveTakeLump: "Unlock the Salt Museum (north) and take the Grudva",
    objectiveEscape: "Escape with the Grudva to your bike in Slana banja (southwest)",
    keyFound: "The museum key!",
    doorOpened: "The museum door is unlocked.",
    doorLocked: "Locked. The key is in the gatehouse.",
    lumpTaken: "The Grudva is yours! The guards are warier now.",
    caught: "CAUGHT! Try again.",
    soundOn: "Sound on",
    soundOff: "Sound off",
    briefingTitle: "OPERATION GRUDVA",
    briefing: (usesTouch) => [
      "Tuzla, night. The city is named after salt, and there is so much of it underground that the ground slowly sinks.",
      "The Salt Museum, in the middle of the old salt works, keeps the Grudva: the most famous lump of salt in the Balkans. Tonight it is yours.",
      "Get in through the hole in the fence by Slana banja park. The museum key is in the gatehouse by the main gate. Take the Grudva and get back to your bike.",
      `Guards only see what their torches light up. Sneak (${usesTouch ? "the Sneak button" : "hold Shift"}) and even low salt piles and crates hide you. Throw a salt pebble (${usesTouch ? "the Throw button" : "Space"}) to send them the wrong way. Gravel and brine are loud.`,
    ],
    start: "Go",
    pauseTitle: "PAUSED",
    pauseBody: "The guards are waiting.",
    resume: "Resume",
    winTitle: "THE GRUDVA IS YOURS!",
    win: ({ time, alarms, timesCaught, rank }) => [
      "Pedals, darkness and half a kilo of the most famous salt in the Balkans in your backpack.",
      `Time: ${time}   Alarms: ${alarms}   Caught: ${timesCaught}`,
      `Rank: ${{ ghost: "Salt Ghost", fox: "Fox of Kreka", tourist: "Loud Tourist" }[rank]}`,
    ],
    playAgain: "Play again",
    sneakButton: "Sneak",
    sneakButtonLabel: "Toggle sneaking",
    throwButton: "Throw",
    throwButtonLabel: "Throw a salt pebble",
    pauseButtonLabel: "Pause",
    languageLabel: "Language",
  },
};

const storageKey = "operacija-grudva-language";

/** The saved choice, else Croatian for browsers set to a language of the region, else English. */
export function initialLanguage(): Language {
  try {
    const saved = localStorage.getItem(storageKey);
    if (saved === "hr" || saved === "en") return saved;
  } catch {
    // Storage can be unavailable, e.g. in private mode or a sandboxed frame.
  }
  const regional = ["hr", "bs", "sr", "sh", "cnr"];
  return navigator.languages.some((tag) => regional.includes(tag.toLowerCase().split("-")[0] ?? "")) ? "hr" : "en";
}

export function saveLanguage(language: Language): void {
  try {
    localStorage.setItem(storageKey, language);
  } catch {
    // Not remembered when storage is unavailable; the game still plays.
  }
}
