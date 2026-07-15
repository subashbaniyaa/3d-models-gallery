# 3D Model Gallery

A unified gallery of three interactive 3D viewers, all in one repo. No build step — Three.js loads from CDN.

## How to run

The workflow **Start application** runs `python3 -m http.server ${PORT:-3000}` from the repo root.

## Structure

```
index.html              ← gallery landing page
style.css               ← gallery styles
triceratops/
  index.html            ← animated skeleton viewer
  viewer.js
  style.css
titan/
  index.html            ← female titan viewer
  script.js
  style.css
mac/
  index.html            ← animated MacBook viewer (GSAP)
  script.js
  style.css
assets/
  triceratops.glb       ← triceratops model (Draco compressed)
  triceratops-preview.png
  titan.glb             ← female titan model
  titan-preview.png
  prometheus.png        ← titan favicon
  mac-noUv.glb          ← MacBook model
  ichigo.gif            ← animated screen texture
  keyboard-overlay.png  ← keyboard alpha map
  mac-preview.png
```

## Stack

- Three.js (CDN) — renderer, scene, lighting, shadows, controls
- DRACOLoader — compressed model decoding (triceratops)
- RoomEnvironment / PMREMGenerator — IBL for PBR materials (titan)
- GSAP — opening animation timeline (mac)
- gifuct-js — animated GIF decoding for screen texture (mac)

## Adding a new model

1. Drop the `.glb` in `assets/`
2. Create a new subfolder (e.g. `dragon/`) with `index.html`, `script.js`, `style.css` — copy the titan viewer as a template
3. Add a card to `index.html`

## User preferences

_Populate as you build — explicit user instructions worth remembering across sessions._
