# 3D Digimon Models (world/models/)

The Digital World prefers a detailed HD GLB, then the voxel GLB, then the sprite billboard if neither model loads.

Each entry in manifest.json retains its voxel file and can add a nested hd object:

    "agumon": { "file": "agumon.glb", "kind": "voxel", "hd": { "file": "hd/agumon.glb", "kind": "hd", "rotationY": 0 } }

- Each GLB should contain its embedded textures. HD files live in world/models/hd/<species_id>.glb.
- HD models should be Y-up and face +Z. Set rotationY (radians) to correct a different front direction, or upAxis to "Z" for Z-up files.
- The loader scales models to the species height and places their feet on the ground. It plays an idle animation when present; otherwise it uses gentle procedural motion.
- Phones use HD only for the nearest 8 visible Digimon within about 24 m (released beyond 28 m). Other Digimon use voxel figures.
- See the **3D model credits** section of the main README and the Kernel Nexus Archive for sources.

The **Models** button switches between 3D figures and sprite billboards.
