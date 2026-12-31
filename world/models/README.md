# Custom GLB Skins (`world/models/`)

By default, every Digimon in the 3D Digital World renders as a camera-facing transparent V-Pet sprite billboard.

To give any Digimon (partner, wild species, Royal Knight, or Host) a real 3D `.glb` skin:

1. Place your `.glb` file in `world/models/` — for example `world/models/agumon.glb` or `world/models/gallantmon.glb`.
2. Register it in `world/models/manifest.json`:
   ```json
   {
     "version": 1,
     "models": {
       "agumon": { "file": "agumon.glb", "scale": 1.0, "yOffset": 0.0 },
       "gallantmon": { "file": "gallantmon.glb", "scale": 1.4, "yOffset": 0.0 }
     }
   }
   ```
3. Commit and push (or refresh locally). The world loads the GLB with Three.js `GLTFLoader` and automatically falls back to the sprite billboard if the file is missing or fails to load.

**Note:** No third-party fan-made Digimon GLB files are bundled in this repo to avoid copyright/licence issues. You can drop in your own Blender/Meshy/Tripo exports anytime.
