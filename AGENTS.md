# Agent instructions

Instructions for AI coding agents (Claude Code, Codex, Cursor and others) working in this repo. Read `README.md` first
for the layout and commands; this file holds the rules.

## Stack

- Vite multi-page site, TypeScript (strict), three.js. Each game is a page at `games/<id>/`; the menu is `index.html`
  plus `menu/`.
- three.js extras come from `three/addons/...` (loaders, controls). Check there before adding a package.
- Don't add a dependency for something three.js, the browser or a few lines of code already do. When a game needs a
  new library (physics, audio), add it to the root `package.json`, not per game.

## Where code goes

- **A new game starts from the template**: `npm run new-game <id> "<Title>"`. Never hand-build a game folder or copy
  another game's folder.
- **Every game has the same shape**: `index.html`, `game.json` (menu card), `CREDITS.md`, `src/main.ts` as the entry,
  `assets/` for files the game loads, `assets-src/` for source files (`.blend`) that are not loaded at runtime. Split
  `src/` into more files as the game grows; one logical unit per file.
- **Game-specific code stays in its game.** Only `shared/` may be imported across games. A game never imports from
  another game, and `shared/` never imports from a game.
- **Search `shared/` before writing a helper.** If it already does the job, use it; if it almost does, extend it.
- **Promote on the second use, not the first.** When a second game needs something that lives in another game, move it
  into `shared/` in the same change and switch the first game over to it. Never copy-paste code between games.
- **A change to `shared/` must keep every game working.** Find its callers across `games/` and `templates/`, update
  them in the same change, and run `npm run build`.
- Improve `templates/game/` only for things every future game should start with. Existing games are not updated
  retroactively unless asked.

## Assets

- Models are glTF Binary (`.glb`) exported from Blender into the game's `assets/`; the `.blend` lives in `assets-src/`.
  Import an asset in code to get its URL (`import robotUrl from "../assets/robot.glb";`) instead of hardcoding a path.
- Source formats (`.blend`, `.psd`, `.wav` and the rest listed in `.gitattributes`) go through Git LFS. Never add a
  format the games load at runtime to LFS: the Pages build checks out without LFS and would ship pointer files.
- Keep committed assets small: compress large models (see README) and prefer `.webp`/`.ogg` over `.png`/`.wav` for
  textures and sound. Large binaries bloat the repo for everyone, forever.
- **Every third-party asset gets a line in the game's `CREDITS.md`** (file, author, source URL, license). Only use
  licenses that allow redistribution in a public repo (CC0, CC BY, MIT and similar). No ripped assets from commercial
  games.

## Game performance

- **Optimize code and assets for target devices.** Compare load time, frame time, CPU and GPU work, and peak and
  sustained memory use in the same scene. Preserve gameplay cues and readability.
- Weigh measured gains against what players notice at play size and in motion. Favor substantial gains when the
  visual difference is minor. When full fidelity is essential, explain why and still optimize the implementation.
- Design for reliable startup and smooth play on lower-resource phones. Keep source masters intact.
- Check both download size and peak memory. Include decoded assets, temporary canvases, textures and render
  targets. Apply quality limits before allocation, reuse static work and release resources when effects turn off.
- For changes that affect loading or rendering, follow the mobile checks in `README.md`. Compare the affected
  scene before and after and distinguish browser emulation from results on a physical phone.

## Code conventions

- TypeScript strict; no `any`, no `@ts-ignore`. Fix the type instead.
- Keyboard input goes through `#shared/input/keyboard` and uses physical key codes (`KeyW`), so every keyboard layout
  plays the same.
- Frame updates take a delta in seconds and scale movement by it, so speed doesn't depend on frame rate.
- When a game removes three.js objects mid-game, call `dispose()` on their geometries, materials and textures.
- Names say what something holds or does; comments only explain what the code can't.
- Formatting is Prettier's job: run `npm run format`, don't hand-format.

## Before calling work done

- `npm run check` and `npm run build` both pass.
- Open the changed game (or the menu) in `npm run dev` and look at it. A green build doesn't prove a game plays.

## Branches and pull requests

Several people and their agents work here at once. For work on a branch:

- **Rebase onto the latest `main` before opening a pull request, and again right before merging**: `git fetch origin`,
  then `git rebase origin/main`. Don't merge `main` into the branch.
- After a rebase, run `npm run check` and `npm run build` again, even without conflicts. Code can break without one:
  a file moved on one side may still be imported at its old path on the other.
- Resolve a conflict by keeping what both sides meant to do. Ask when that isn't clear; never drop the other side's
  work to get past it.
- Push a rebased branch with `git push --force-with-lease`, and only your own branch. Never force-push `main`.
