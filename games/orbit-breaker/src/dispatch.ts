const reports: Record<string, string> = {
  Haven: "Lt. Venn · The orchard domes are full of evacuees. Keep the fight above the frost line.",
  Kestrel: "Mara · That blue light is the restaurant. Finn booked a table for the entire wing.",
  Mirren: "Capt. Sol · The ice mirrors double every contact. Trust your instruments.",
  Opal: "Finn · The guild says the cracked moon is still under warranty. Keep the drills clear.",
  Cinder: "Chief Dax · Follow the slag barges in. The foundries give us cover.",
  "Port 9": "Dockmaster Nia · Berth nine is clear. Whoever parked a cruiser across eight owes me a tug.",
  Rust: "Lt. Osa · Those wrecks still have power. Watch for heat between the ribs.",
  Sable: "Scout Ren · We lost the beacon in the dust. Fly by the pulse of the guns.",
  Lyra: "Warden Tali · The listening posts can hear a hatch close from orbit. We’ve lost surprise.",
  Aster: "Capt. Neri · That silver band is a seed vault. Give it a wide berth.",
  Echo: "Chief Enna · The evacuation buoys are still calling roll. Follow them home.",
  Noctis: "Mara · Every light down there used to be a city. Bring our people back.",
};

export function dispatch(system: string) {
  return reports[system] ?? "";
}
