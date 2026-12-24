# 👟 Shoe Thrower

> **"Practice throwing shoes at bad people."**

A turn-based 3D shoe-throwing game in a pixel-art press conference room, built with TypeScript and Three.js. It's inspired by journalist Muntadhar al-Zaidi throwing his shoes at a press conference in Baghdad in December 2008.

**Play it online:** https://dnxjcui.github.io/shoes/ (keyboard required, best on desktop)

## 🕹️ How to Play

You're a cat standing in the center aisle of a packed press room. Your target is at the podium. Knock off all three of his hearts before he knocks off yours.

### Controls

| Input | Action |
|-------|--------|
| **A / D** or **← / →** | Move left/right (aim on your turn, dodge on his) |
| **Space** | Start the game / throw a shoe / play again |
| **K** | Switch between first-person and stage camera |

### Rules

- **Your turn:** you get 2 shoes. The target wanders behind his podium, so line up before you throw. Shoes that hit the podium are blocked, and 20% of the time he ducks.
- **His turn:** the camera swings around to the stage and he throws 2 shoes back. 60% are aimed straight at you, but you can still move out of the way.
- **Hearts and rounds:** 3 hearts each, 3 rounds.
- **Winning:** knock him out before the rounds run out.
- **Losing:** run out of hearts, or reach the end of round 3 without knocking him out.

## 🚀 Running Locally

Requires **Node.js 20.19+** (needed by Vite 7) and a browser with WebGL.

```bash
git clone https://github.com/dnxjcui/shoes.git
cd shoes
npm install
npm run dev
```

The game runs at http://localhost:5173.

```bash
npm run build     # type-check and build to dist/
npm run preview   # serve the production build
```

In dev mode the game instance is exposed as `window.game` for debugging in the browser console. Production builds strip it.

## 🌐 Deployment

The game is published as a GitHub Pages project site at `dnxjcui.github.io/shoes/`. The workflow in `.github/workflows/deploy.yml` builds and deploys `dist/` on every push to `master`. Vite's `base` is set to `/shoes/` in `vite.config.ts`, and asset URLs use `import.meta.env.BASE_URL`, so the game works under that subpath.

## 🏗️ Project Structure

```
src/
├── main.ts              # Bootstraps the game and runs the animation loop
├── style.css            # Fullscreen canvas and HUD styles
├── core/
│   ├── Game.ts          # Game state, turns, cameras, shoes, hit detection, target model
│   ├── Hud.ts           # Hearts, round, shoes left, banners, title and end screens
│   └── Input.ts         # Keyboard input (buffers taps so none are missed)
└── scene/
    ├── PressRoom.ts     # The room: walls, stage, flags, chairs, seated audience
    └── PixelArt.ts      # Procedural pixel-art textures (shoes, people, walls, flags...)
public/
├── models/bush/         # Low-poly character model (glTF) and its license
└── sprites/player.jpg   # Cat sprite (background removed at load time)
```

Almost everything you see is drawn in code. The room, the ~110 audience members and the shoes are generated at startup in `src/scene/`, so there are no image files for them. The audience uses a fixed random seed, so it looks the same on every load.

## 🎛️ Tuning

Gameplay numbers are constants at the top of `src/core/Game.ts`:

| Constant | Default | What it does |
|----------|---------|--------------|
| `MAX_HEALTH` | 3 | Hearts per side |
| `MAX_ROUNDS` | 3 | Rounds before the game ends |
| `SHOES_PER_TURN` | 2 | Shoes each side throws per turn |
| `BUSH_ACCURACY` | 0.6 | Chance the target aims straight at you |
| `BUSH_DUCK_CHANCE` | 0.2 | Chance the target ducks a shoe |
| `CAT_LIMIT_X` / `BUSH_LIMIT_X` | 1.2 / 1.3 | How far each side can move from center |
| `THROW_COOLDOWN_SECONDS` | 0.5 | Minimum time between your throws |

The target also picks a new spot behind the podium every 1.2–3.2 seconds on your turn; that timing is in `updateBush()`.

## 🛠️ Tech

- **Three.js** for rendering, with nearest-neighbor textures for a PS1 / 16-bit look
- **GSAP** for camera transitions, ducking and hit reactions
- **Vite** and **TypeScript**

## 🐛 Known Limitations

- **Keyboard only.** Phones and tablets can't play yet.
- **Bundle size.** The production bundle is about 680 kB (185 kB gzipped), mostly Three.js, so Vite prints a chunk-size warning on build.

## 🎨 Credits

- Character model based on ["Low Poly Fox Mulder XFiles PS1 Style"](https://sketchfab.com/3d-models/low-poly-fox-mulder-xfiles-ps1-style-789838d3231a49039037eb530da05f18) by [BitHack](https://sketchfab.com/bithack), licensed under [CC-BY-4.0](http://creativecommons.org/licenses/by/4.0/). Texture repainted. This credit must stay; it's also shown on the title screen.

## 📝 License

Licensed under the Apache License 2.0. See [LICENSE](LICENSE).
