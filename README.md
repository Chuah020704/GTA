# Mauritius — Open Island

An original, single-player, third-person open-world browser game built for WebGL 2. Explore a stylized ~2 km compressed recreation of Mauritius featuring lagoons, mountain passes, coastal boulevards, Mauritian towns, landmarks, traffic, pedestrians, and island wildlife. No game server, account, map API keys, or paid services are required.

## Explore Mauritius

- **Six Mauritian Towns**: Drive and walk across **Flic en Flac**, **Port Louis**, **Grand Baie**, **Curepipe**, **Mahébourg**, and **Belle Mare** (with streets and distances compressed to a ~2 km island scale).
- **Signature Landmarks**: Visit the **Cap Malheureux Red-Roof Chapel**, **Canonniers Lighthouse**, **Port Louis Caudan & Container Harbour**, **Pieter Both**, **Le Morne Brabant**, and **Black River Reserve**.
- **Five Driveable Vehicle Classes**: Enter parked vehicles across the towns or commandeer stopped road traffic at any time:
  - `Moka GT Coupe` — high-speed asphalt sports coupe
  - `Chamarel 4x4 SUV` — all-terrain 4x4 suited for steep slopes and off-road trails
  - `Savanne Touring Sedan` — balanced four-door cruiser
  - `Tamarin Utility Pickup` — rugged highland pickup
  - `Caudan Transit Van` — harbour and commercial delivery van
- **Eight contracts**: Select **West Coast Dispatch**, **Cap Malheureux Run**, **Black River Wildlife Survey**, **East Lagoon Express**, **Tour de Maurice**, **Fresh off the Cart**, **Power Lines** or **Tea by the Lagoon** from Pause (`Esc`). Cash and the best circuit time save locally when browser storage is available. Mission progress is session-only.
- **Shops, power plants and strangers**: Orange bags mark five shops, bolts mark three power plants, and purple bubbles mark four people to talk to. Try **Fresh off the Cart** first: meet Asha on the promenade and collect her order inside the fruit bar. Walk to the back of a venue for service or to the front door to leave. Juice costs Rs 100 for 60 seconds of faster sprinting.
- **Water travel**: Walk into the lagoon to swim, or drive in to float. Cars slow to 7 m/s forward or 4 m/s reverse in water. Brake before exiting to swim alongside. The playable boundary is approximately 145 m offshore; reverse or recover if stuck.
- **Living Island**: Sidewalks and promenades feature **animated NPC pedestrians** who react and step aside for nearby vehicles and horns, alongside **four Mauritian wildlife species** — **Aldabra giant tortoises**, **Rusa deer**, soaring **white-tailed tropicbirds** (*paille-en-queue*), and **coastal dogs**.
- **Dynamic Time of Day & Procedural Audio**: Cycle live lighting across `Morning`, `Noon`, `Golden Sunset`, and `Starlit Night` (complete with vehicle headlights, taillights, streetlamps, and lit town windows). Optional Web Audio synthesis generates class-specific engine tones, a dual-tone vehicle horn, and ambient Indian Ocean lagoon surf.

## Controls

Start on the Flic en Flac promenade beside a parked `Moka GT Coupe`. Walk up to any parked or stopped vehicle and press **E** (`Y` on gamepad, **Enter** on touch) to get behind the wheel. Sound starts muted until toggled. Landscape orientation is recommended on phones.

| Action | Keyboard / mouse | Standard gamepad | Mobile touch |
| --- | --- | --- | --- |
| Walk / move | `WASD` or Arrow keys | Left stick | Virtual joystick |
| Look / camera | Drag canvas, `Q` / `C` | Right stick | Drag scenery |
| Sprint | `Shift` | `RB` | Hold **Run** |
| Jump (on foot) / Brake (driving) | `Space` | `A` (Cross) | **Jump** / **Brake** |
| Talk, shop, use monitors, enter/exit buildings, enter parked cars or take stopped traffic | `E` | `Y` (Triangle) | On-screen action |
| Swim / fast swim | Move / hold `Shift` | Left stick / hold `RB` | Joystick / hold **Fast** |
| Accelerate / reverse | `W` / `S` or `↑` / `↓` | `RT` / `LT` | **Gas** / pull joystick down |
| Steer | `A` / `D` or `←` / `→` | Left stick | Virtual joystick |
| Horn | `H` | `X` (Square) or `L3` | **Horn** |
| Cycle time of day | `T` | D-pad Down | HUD clock button |
| Island atlas | `M` | View / Select | Tap radar minimap |
| Pause & contracts | `Esc` | Start / Menu | Pause button |
| Recover to road / start | `R` | D-pad Up | Pause menu → **Recover** |
| Repaint current vehicle | `P` | `LB` | Pause menu → **Repaint** |
| Toggle sound | `V` | HUD speaker button | HUD speaker button |

Connect a standard-mapped gamepad and press any button after opening the page. Gamepad support depends on the browser, OS, and secure context (`HTTPS` or `localhost`). Enable hardware acceleration on older devices.

## Develop and test

1. Install **Node.js 24** with npm and run `npm ci` in the repository root.
2. Run the **Play Mauritius** VS Code task or `npm run dev`, then open `http://127.0.0.1:5173/`.
3. Run `npm test` to execute the headless simulation suite (road graph connectivity, walking, collisions, all 5 vehicle classes, traffic commandeering, NPCs, wildlife, multi-mode contracts, recovery, and time-trial completion).
4. Run `npm run build`, `npx playwright install chromium`, and `npm run test:browser`. Playwright launches the built site on port `4173` and verifies keyboard, emulated mobile touch, and simulated Gamepad API play in Chromium. Set `GAME_URL` (with a trailing slash) to test a live HTTPS deployment.

## Publish

`npm run build` compiles TypeScript and outputs a self-contained static bundle with relative asset paths in `dist/`. Serve `dist/` over HTTP(S) (`npm run preview` locally) rather than opening `index.html` via `file://`.

To publish to GitHub Pages, push your changes to `main` and run `npm run deploy` from a Git-authenticated checkout. This builds `dist/` and publishes it cleanly (with `.nojekyll` and synced dotfiles) to the `gh-pages` branch. In repository [Pages settings](https://github.com/Chuah020704/GTA/settings/pages), ensure **Deploy from a branch → gh-pages → /(root)** is selected. The live deployment URL for this repository is <https://chuah020704.github.io/GTA/>. You can also upload `dist/` directly to hosts such as Cloudflare Pages or Netlify.

## Assets and limits

- All character, vehicle, building, landmark, wildlife, and procedural Web Audio implementations were created specifically for this project with no extracted commercial game assets.
- Streets, elevations and town layouts are stylized to fit a ~2 km island. Only marked venues have interiors. The game is single-player. Vehicle contact stops the car and prompts walkers to move aside.
- Desktop hardware defaults to planar lagoon reflections, volumetric fog and speed-dependent motion blur. Touch devices and software renderers default to lighter effects. Use [full effects](https://chuah020704.github.io/GTA/?effects=full) or [low effects](https://chuah020704.github.io/GTA/?effects=low) to override auto-detection.
- Coastline geometry is derived from public-domain [Natural Earth](https://www.naturalearthdata.com/about/terms-of-use/) 1:10m country outline data, simplified and scaled locally.
- Surface and sky textures from [Poly Haven (CC0)](https://polyhaven.com/license): [Rock Face 03](https://polyhaven.com/a/rock_face_03) (`rock_face_03`), [Asphalt 02](https://polyhaven.com/a/asphalt_02), [Concrete Pavers](https://polyhaven.com/a/concrete_pavers), [Grass Path 2](https://polyhaven.com/a/grass_path_2), [Sand 01](https://polyhaven.com/a/sand_01), and [Kloppenheim 06 Pure Sky](https://polyhaven.com/a/kloppenheim_06_puresky). Optimized WebP textures are committed in `public/materials/`; `npm run assets` is only needed if regenerating textures from source.
- Rendering: [Three.js](https://threejs.org/). Icons: [Lucide](https://lucide.dev/). Typography: Barlow and Barlow Condensed via [Fontsource](https://fontsource.org/). Third-party license notices are bundled with the build.