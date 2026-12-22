# Mrane und Dzedajen

A collection of small browser games made by friends. One menu page links to every game, and all games share one toolchain
(Vite, TypeScript, three.js) and one shared code folder, so a new game starts from working bones instead of from zero.

## Quick start

Needs Node 22.18 or newer and Git LFS (bundled with Git for Windows; run `git lfs install` once per machine).

```sh
npm install
npm run dev                          # menu at http://localhost:5173/
npm run new-game space-race "Space Race"
```

The new game appears in the menu on reload. Edit `games/space-race/src/main.ts` and the page hot-reloads.

| Command            | What it does                                                 |
| ------------------ | ------------------------------------------------------------ |
| `npm run dev`      | Dev server with hot reload                                   |
| `npm run new-game` | Copies `templates/game/` to `games/<id>/`                    |
| `npm run check`    | Type-checks everything and checks formatting (run before PR) |
| `npm run format`   | Formats the repo with Prettier                               |
| `npm run build`    | Type-checks and builds the static site into `dist/`          |
| `npm run preview`  | Serves `dist/` the way it will run when hosted               |

## How it fits together

- **Every game is its own page** at `games/<id>/index.html`. Opening a game is a full page load, so games can't leak
  state, memory or event listeners into each other, and each one can be as messy inside as it needs to be.
- **The build finds games by folder**: `vite.config.ts` adds every folder under `games/` as a page, and the menu lists
  every `games/*/game.json`. Nothing to register by hand.
- **`shared/` is code more than one game uses**, imported as `#shared/<folder>/<file>` (mapped in `package.json`).
  Games import from `shared/`; `shared/` never imports from a game, and games never import from each other.
- **`templates/game/` is what every new game starts from.** It is type-checked with the rest of the repo, so it never
  rots. Improve the template when every future game should get the improvement.

## Hosting

Every push to `main` builds the site and publishes it to GitHub Pages (`.github/workflows/deploy.yml`), so the newest
version of every game is always playable at the repo's Pages link.

The menu and each game's pause screen show the deploy they came from, such as `v24 · cb280d5`: the workflow's run number
and the commit. Anywhere else they show `dev`.

## Install on a phone

Open the HTTPS site in Chrome on Android and choose **Install and create shortcut → Install** from the menu.
On iPhone, use **Share → Add to Home Screen** in Safari and enable **Open as Web App** if offered.
The installed app opens the game menu. Once the first download finishes, the games also work offline.

The Vite plugin in `scripts/pwa.ts` adds the same manifest to every page and generates `dist/sw.js` from the built files.
Use `npm run build` and `npm run preview` to test offline play on localhost. The dev server skips worker registration.
Pages load from the network first, so a deploy shows up on the next page load. Offline play uses the last downloaded
version, which is replaced once all open game and menu windows are closed.

## Mobile performance checks

Start with the least powerful phone available. Use a phone-sized browser viewport with a high device pixel
ratio for repeatable comparisons. A desktop browser cannot establish a phone's memory limit.

1. Compare a fresh load and a repeat load of the same scene. Check time to first playable frame, the size of
   changed files in `dist/` and the largest allocations during startup. The offline install downloads every game.
2. Count pixels as well as file bytes. A 4096 × 384 RGBA canvas needs about 6 MiB before temporary copies or
   GPU textures. Halving both dimensions brings that to 1.5 MiB. Check the first canvas size before the game starts.
3. Compare frame times during the same busy stretch of play. Check readability, rotate the screen and try
   pause, resume, quality changes and restart. Watch for lost graphics contexts or memory growth across repeats.
4. Record the device, browser, viewport, quality and what was measured. For a reported crash, retest the
   affected device and scene when available and flag any remaining gaps.

## Models from Blender

- Keep the `.blend` source in the game's `assets-src/` and export to `assets/` as **glTF Binary (`.glb`)**, with
  "Apply Modifiers" on, +Y up, and 1 Blender unit = 1 metre.
- Import the file in code to get its URL: `import robotUrl from "../assets/robot.glb";`, then load it with three's
  `GLTFLoader`. Vite fingerprints the file name so browsers never cache a stale model.
- Source files (`.blend`, `.psd`, `.wav` and similar, listed in `.gitattributes`) are stored in Git LFS; exported
  runtime files (`.glb`, `.webp`, `.ogg`) stay in plain Git.
- Big models: compress with [glTF Transform](https://gltf-transform.dev/) and register `MeshoptDecoder` on the loader:
  `npx @gltf-transform/cli optimize in.glb out.glb --compress meshopt`.

## Credits and license

All rights reserved: the code and original assets may be viewed and played here, but not reused elsewhere without
permission. See [LICENSE](LICENSE). Third-party assets are listed per game in `games/<id>/CREDITS.md` with their own
licenses.
