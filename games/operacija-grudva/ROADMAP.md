# Operacija Grudva roadmap

A top-down stealth game in the Tuzla salt works. Steal the lump of salt from the Muzej soli and get back to the bike.
Everything so far has only had scripted test walks: the first job is playing it and tuning it.

## Suggested order

1. **Play it and tune the difficulty**: guard speeds and view (`speedByMode`, `viewRange`, `halfViewAngle` in
   `src/guards.ts`), footstep noise (`walkNoise`, `sneakNoise` in `src/player.ts`) and the alarm length
   (`alarmSeconds` in `src/security.ts`).
2. **Make the place look like Tuzla**, from photos: the real Kreka works, the chimney, the museum front. The layout
   is the ASCII map in `src/level.ts`; the meshes are built in `src/world.ts`.
3. **More levels**, such as the Pannonian salt lakes or the old Tušanj mine underground.
4. **Music**: a quiet sneaking loop and a tense alarm loop (`src/sound.ts`).

## Ideas

- **Hiding spots**: an empty salt sack or a brine barrel to crouch in while a guard walks past.
- **Doors and keycards** inside the factory, and a shortcut through the old pump station.
- **Guards who talk**: short lines over their heads ("Opet ta mačka...") when they give up a search.
- **A map screen** on pause, showing the buildings and where the key and the lump are.
- **Dogs** that follow the player's scent trail through the yard.

## Testing tips

On the dev server, `?at=col,row` starts on any tile and `&key` starts with the museum key, e.g.
`http://localhost:5173/games/operacija-grudva/?at=26,12&key`.
