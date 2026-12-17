// ======= WORLD LAYOUT =======
// Change numbers here to move things around. All units are roughly metres.
export const WORLD_SIZE = 1400;      // the world is 1.4 km x 1.4 km
export const HALF = WORLD_SIZE / 2;
export const SEGMENTS = 240;         // terrain grid resolution
export const WATER_LEVEL = 0;

export const CASTLE = { x: 0, z: -90, r: 52, height: 30, half: 34 };

export const VILLAGES = [
  { name: 'Oakvale', x: -190, z: 150, r: 55, houses: 9, windmill: true },
  { name: 'Riverford', x: 320, z: 150, r: 48, houses: 7, windmill: false },
];

export const LAKE = { x: -330, z: -120, rx: 110, rz: 80 };

// The river winds north-to-south; this gives its centre x for a given z
export function riverX(z) { return 175 + 50 * Math.sin(z / 95) + 20 * Math.sin(z / 37); }
export const RIVER = { zStart: -470, width: 14 };

export const MOUNTAINS = [
  { x: -120, z: -470, r: 110, h: 150 },
  { x: 140, z: -540, r: 95, h: 120 },
  { x: -440, z: -410, r: 120, h: 135 },
  { x: 440, z: -330, r: 100, h: 110 },
  { x: 480, z: 390, r: 90, h: 95 },
  { x: -470, z: 430, r: 100, h: 100 },
];

const BZ = 40, BX = riverX(BZ);
export const BRIDGE = { x1: BX - 26, z1: BZ, x2: BX + 26, z2: BZ, width: 5 };

// Roads are lists of [x, z] points
export const ROADS = [
  [[-190, 150], [-140, 115], [-80, 60], [-30, 20], [-6, -20], [0, CASTLE.z + CASTLE.half + 6]],
  [[-30, 20], [40, 36], [BRIDGE.x1, BZ], [BRIDGE.x2, BZ], [265, 95], [320, 150]],
  [[-190, 150], [-245, 85], [-290, 10], [-310, -30]],
];

// Pastures (fenced fields) for animals
export const PASTURES = [
  { x: -265, z: 215, r: 28, animal: 'sheep', count: 14 },
  { x: 385, z: 225, r: 26, animal: 'cow', count: 8 },
  { x: 60, z: 140, r: 30, animal: 'horse', count: 6 },
];
