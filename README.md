# Costa Vera — Island Run

An original, single-player, third-person game for WebGL 2 browsers. The roughly 2 km long island uses the shape of Mauritius, not its real streets or distances. Six fictional towns, mountain roads, sea, traffic and a beachfront promenade are open to explore. No game server, account, map keys or paid services are required.

## Play

Start beside the red coupe in Playa Sol. **Press E, the controller's top face button, or Enter on the touchscreen.** Drive straight to the first gold gate. Follow the gold line on the north-up radar, turn left at Ocean Drive and visit all eight gates in order. Slow down ahead of each turn. Each gate earns $250 in game points. The timer starts when you enter the car; pause and the map stop it. Your best completed time is stored in this browser when storage is available.

You can stop, get out, walk around, and get back in the same coupe at any time. After the last gate, explore freely or choose **Restart run** from pause. **Recover** moves you and the car to the start without clearing gates or resetting the timer. Paint changes are cosmetic. Sound is off until you select the speaker. Landscape is recommended on phones.

| Action | Keyboard / mouse | Standard gamepad | Touch |
| --- | --- | --- | --- |
| Walk | WASD or arrows | Left stick | Left pad |
| Look | Drag, Q / C | Right stick | Drag the scenery |
| Sprint / jump | Shift / Space | RB / A | Run / Jump |
| Enter / exit when stopped | E | Y (Triangle) | Enter / Exit |
| Accelerate / reverse | W / S | RT / LT | Gas / pull pad down |
| Steer / brake | A D / Space | Left stick / A | Left pad / Brake |
| Island map / pause | M / Esc | View / Start | Radar / pause icon |
| Recover / repaint | R / P | D-pad up / LB | Pause menu |
| Sound | V | Speaker button in browser | Speaker |

Connect a standard-mapped gamepad and press a button after opening the game. Controller support depends on the browser and OS. This is a browser game, not a native console release. On older devices enable hardware acceleration. Gamepad support generally requires HTTPS or localhost.

## Develop and test

1. Install Node.js 24 with npm. Run `npm ci` in the repository root.
2. Run the **Play Costa Vera** VS Code task or `npm run dev` and open the printed local URL. To debug, use browser developer tools on the development page.
3. Run `npm test` for road connectivity, walking, collisions, car movement, recovery, completion and replay. The full-course steering test removes traffic; another test covers the first gate with live traffic.
4. Run `npm run build`, `npx playwright install chromium` and `npm run test:browser`. The tests start their own preview on port 4173 and exercise keyboard, emulated touch and a simulated Gamepad API in Chromium. To test a public deployment, set `GAME_URL` to the HTTPS site URL **with a trailing slash** first.

## Publish for free

`npm run build` produces a portable static site in **dist**. Publish the **contents** of that directory, including materials, fonts and licenses. Use HTTP(S), not a double-clicked local HTML file. `npm run preview` serves the build locally.

For GitHub Pages, push the project to the `main` branch of your repository and run `npm run deploy` from a Git-authenticated checkout. This rebuilds and publishes only the generated site to `gh-pages`. On first use, open [Pages settings](https://github.com/Chuah020704/GTA/settings/pages) and select **Deploy from a branch → gh-pages → /(root) → Save** if GitHub has not selected it automatically. The expected address for this repository is <https://chuah020704.github.io/GTA/>. Redeploy after source changes. Alternatively, upload the build to a static host such as [Cloudflare Pages Direct Upload](https://developers.cloudflare.com/pages/get-started/direct-upload/).

## Assets and limits

- The avatar, vehicle, facade patterns, scenery and sound synthesis were made for this game. It contains no extracted game files. Materials use scanned textures and environment reflections; models and driving are stylized, not a full-scale real-world simulation. Traffic is non-playable. There are no building interiors, swimming or multiplayer.
- Coastline: public-domain [Natural Earth](https://www.naturalearthdata.com/about/terms-of-use/) 1:10m country outline via world-atlas, simplified and scaled locally. All towns, roads and routes are fictional.
- [Poly Haven CC0](https://polyhaven.com/license) assets: [Asphalt 02](https://polyhaven.com/a/asphalt_02), [Concrete Pavers](https://polyhaven.com/a/concrete_pavers), [Grass Path 2](https://polyhaven.com/a/grass_path_2), [Sand 01](https://polyhaven.com/a/sand_01), [Kloppenheim 06 Pure Sky](https://polyhaven.com/a/kloppenheim_06_puresky). Optimized WebP files are included; `npm run assets` is only for recreating the assets, not regular builds.
- Rendering: Three.js. Icons: Lucide. Fonts: Barlow and Barlow Condensed via Fontsource. Distribution notices are included with the build.