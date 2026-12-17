// Very simple circle colliders in a grid, so the player can't walk through trees/houses/walls.
const CELL = 16;
const grid = new Map();
const key = (cx, cz) => cx * 100000 + cz;
export function addCollider(x, z, r) {
  const c = { x, z, r };
  const x0 = Math.floor((x - r) / CELL), x1 = Math.floor((x + r) / CELL);
  const z0 = Math.floor((z - r) / CELL), z1 = Math.floor((z + r) / CELL);
  for (let cx = x0; cx <= x1; cx++) for (let cz = z0; cz <= z1; cz++) {
    const k = key(cx, cz); if (!grid.has(k)) grid.set(k, []); grid.get(k).push(c);
  }
}
export function addWallCollider(x1, z1, x2, z2, thickness) {
  const len = Math.hypot(x2 - x1, z2 - z1), n = Math.max(1, Math.ceil(len / (thickness * 0.8)));
  for (let i = 0; i <= n; i++) addCollider(x1 + (x2 - x1) * i / n, z1 + (z2 - z1) * i / n, thickness / 2 + 0.2);
}
// Push a position (object with x,z) out of any collider. Returns true if it hit something.
export function resolveCollisions(p, radius) {
  const cx = Math.floor(p.x / CELL), cz = Math.floor(p.z / CELL);
  let hit = false;
  for (let i = -1; i <= 1; i++) for (let j = -1; j <= 1; j++) {
    const list = grid.get(key(cx + i, cz + j)); if (!list) continue;
    for (const c of list) {
      const dx = p.x - c.x, dz = p.z - c.z, d = Math.hypot(dx, dz), min = c.r + radius;
      if (d < min && d > 1e-5) { p.x = c.x + dx / d * min; p.z = c.z + dz / d * min; hit = true; }
    }
  }
  return hit;
}
