import * as THREE from 'three';
import { getHeight, colourAt } from './terrain.js';
import { HALF, CASTLE, VILLAGES, WATER_LEVEL } from './config.js';

// Minimap (whole world), compass strip and FPS counter
export function createHUD(camera) {
  const mini = document.getElementById('minimap'), mctx = mini.getContext('2d');
  const comp = document.getElementById('compass'), cctx = comp.getContext('2d');
  const fpsEl = document.getElementById('fps');
  const SZ = 200;
  const base = document.createElement('canvas'); base.width = base.height = SZ;
  const bctx = base.getContext('2d'); const img = bctx.createImageData(SZ, SZ);
  const c = new THREE.Color();
  for (let j = 0; j < SZ; j++) for (let i = 0; i < SZ; i++) {
    const x = -HALF + (i + 0.5) / SZ * HALF * 2, z = -HALF + (j + 0.5) / SZ * HALF * 2;
    const h = getHeight(x, z);
    if (h < WATER_LEVEL - 0.2) c.set(0x3f86b5);
    else {
      const e = 3, dx = getHeight(x + e, z) - getHeight(x - e, z), dz = getHeight(x, z + e) - getHeight(x, z - e);
      const ny = 1 / Math.sqrt(1 + (dx * dx + dz * dz) / (4 * e * e));
      colourAt(x, z, h, ny, c);
      const shade = 0.85 + 0.25 * Math.max(-1, Math.min(1, (-dx - dz) / 6));
      c.multiplyScalar(shade);
    }
    c.convertLinearToSRGB();
    const k = (j * SZ + i) * 4;
    img.data[k] = c.r * 255; img.data[k + 1] = c.g * 255; img.data[k + 2] = c.b * 255; img.data[k + 3] = 255;
  }
  bctx.putImageData(img, 0, 0);
  const toMap = (x, z) => [(x + HALF) / (HALF * 2) * SZ, (z + HALF) / (HALF * 2) * SZ];
  bctx.fillStyle = '#5a5550'; bctx.strokeStyle = '#fff'; bctx.lineWidth = 1;
  let [cx, cz] = toMap(CASTLE.x, CASTLE.z); bctx.fillRect(cx - 5, cz - 5, 10, 10); bctx.strokeRect(cx - 5, cz - 5, 10, 10);
  bctx.font = 'bold 9px sans-serif'; bctx.fillStyle = '#fff';
  bctx.fillText('Castle', cx + 7, cz + 3);
  for (const v of VILLAGES) { const [vx, vz] = toMap(v.x, v.z); bctx.fillStyle = '#c9a55a'; bctx.beginPath(); bctx.arc(vx, vz, 4, 0, 7); bctx.fill(); bctx.stroke(); bctx.fillStyle = '#fff'; bctx.fillText(v.name, vx + 6, vz + 3); }

  const dir = new THREE.Vector3();
  let frames = 0, last = performance.now(); const hud = { fps: 0 };
  let mapT = 0;
  hud.update = (dt, markers, playerPos) => {
    frames++; const acc = (performance.now() - last) / 1000;
    if (acc > 0.5) { hud.fps = Math.round(frames / acc); last = performance.now(); fpsEl.textContent = hud.fps + ' FPS'; frames = 0; }
    camera.getWorldDirection(dir);
    const heading = Math.atan2(dir.x, -dir.z); // 0 = north (-z)
    mapT += dt;
    if (mini.style.display !== 'none' && mapT > 0.15) {
      mapT = 0;
      mctx.clearRect(0, 0, SZ, SZ); mctx.drawImage(base, 0, 0);
      for (const m of markers) { const [x, z] = toMap(m.x, m.z); mctx.fillStyle = m.c; mctx.beginPath(); mctx.arc(x, z, m.r || 2.5, 0, 7); mctx.fill(); }
      const [px, pz] = toMap(playerPos.x, playerPos.z);
      mctx.save(); mctx.translate(px, pz); mctx.rotate(heading);
      mctx.fillStyle = '#ffeb3b'; mctx.strokeStyle = '#000'; mctx.beginPath(); mctx.moveTo(0, -7); mctx.lineTo(5, 5); mctx.lineTo(0, 2); mctx.lineTo(-5, 5); mctx.closePath(); mctx.fill(); mctx.stroke();
      mctx.restore();
    }
    // compass
    const W = comp.width, H = comp.height; cctx.clearRect(0, 0, W, H);
    const deg = (heading * 180 / Math.PI + 360) % 360;
    cctx.font = 'bold 13px sans-serif'; cctx.textAlign = 'center';
    const labels = { 0: 'N', 45: 'NE', 90: 'E', 135: 'SE', 180: 'S', 225: 'SW', 270: 'W', 315: 'NW' };
    for (let a = 0; a < 360; a += 15) {
      let d = a - deg; if (d > 180) d -= 360; if (d < -180) d += 360;
      if (Math.abs(d) > 75) continue;
      const x = W / 2 + d * (W / 150);
      cctx.fillStyle = a === 0 ? '#ff6b5b' : '#fff';
      if (labels[a] !== undefined) cctx.fillText(labels[a], x, 18); else cctx.fillRect(x - 0.5, 8, 1, 6);
    }
    cctx.fillStyle = '#ffeb3b'; cctx.fillRect(W / 2 - 1, 0, 2, 6);
  };
  return hud;
}
