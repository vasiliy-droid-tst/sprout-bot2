# Sprout Bot

A small puzzle game where you program a garden robot to water every seed. It runs in the browser and works offline. On Android, open it in Chrome and use **⋮ → Add to Home screen** (or **Install app**) to get it as an app.

## Play locally

```
python3 -m http.server 8000
```

Then open http://localhost:8000.

## Publish with GitHub Pages

In the repository, go to Settings → Pages → Build and deployment → Source: **Deploy from a branch**, then choose **main** and **/ (root)**. The game appears at `https://<your-username>.github.io/<repo-name>/`.

## Files

- `js/engine.js`: the game rules (no browser code)
- `js/levels.js`: the 21 levels (open fields)
- `js/render3d.js`: the 3D view (drag to rotate, pinch to zoom), built on three.js
- `js/render.js`: the flat isometric view, used if the phone has no WebGL
- `vendor/three/`: a bundled copy of three.js (MIT licence), so the game works offline
- `js/game.js`: the interface, animation and saved progress
- `tests/test.js`: checks that every level can be solved within its slot limits (`node tests/test.js`)

When you change files, bump `VERSION` in `sw.js` so installed copies pick up the update.
