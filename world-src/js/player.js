import * as THREE from 'three';
import { getGroundHeight } from './terrain.js';
import { resolveCollisions } from './colliders.js';
import { HALF, WATER_LEVEL } from './config.js';
import { mat } from './materials.js';

// Tamer controller: First-Person POV by default, toggleable to Third-Person (V key / button).
export function createPlayer(scene, camera, input) {
  const root = new THREE.Group();
  const jacket = mat('#2f6fb3'), pants = mat('#2b2f3a'), skin = mat('#e2b48c'), cap = mat('#d8453a'), shoe = mat('#3a2a20'), goggle = mat('#f2c94c');
  const add = (geo, m, x, y, z) => { const o = new THREE.Mesh(geo, m); o.position.set(x, y, z); o.castShadow = true; root.add(o); return o; };
  add(new THREE.CylinderGeometry(0.32, 0.36, 0.75, 10), jacket, 0, 1.05, 0);
  add(new THREE.SphereGeometry(0.26, 12, 10), skin, 0, 1.68, 0);
  add(new THREE.CylinderGeometry(0.27, 0.28, 0.14, 12), cap, 0, 1.86, 0);
  add(new THREE.BoxGeometry(0.34, 0.04, 0.26), cap, 0, 1.81, 0.2);
  add(new THREE.BoxGeometry(0.36, 0.07, 0.06), goggle, 0, 1.92, 0.12);
  const legL = new THREE.Group(), legR = new THREE.Group();
  legL.position.set(-0.14, 0.68, 0); legR.position.set(0.14, 0.68, 0);
  for (const lg of [legL, legR]) {
    const l = new THREE.Mesh(new THREE.CylinderGeometry(0.1, 0.09, 0.64, 8), pants); l.position.y = -0.32; lg.add(l);
    const sh = new THREE.Mesh(new THREE.BoxGeometry(0.18, 0.12, 0.28), shoe); sh.position.set(0, -0.62, 0.05); lg.add(sh);
    root.add(lg);
  }
  const armL = new THREE.Group(), armR = new THREE.Group();
  armL.position.set(-0.4, 1.35, 0); armR.position.set(0.4, 1.35, 0);
  for (const ar of [armL, armR]) {
    const a = new THREE.Mesh(new THREE.CylinderGeometry(0.08, 0.07, 0.56, 8), jacket); a.position.y = -0.28; ar.add(a);
    root.add(ar);
  }
  scene.add(root);

  const pos = new THREE.Vector3(0, 1, 20);
  let vy = 0, grounded = true, yaw = 0, pitch = -0.06, camDist = 6.2, walkCycle = 0;
  let mode = 'fp'; // 'fp' (First-Person POV default) | 'tp' (Third-Person)
  let groundFn = getGroundHeight;
  let useWorldColliders = true;
  let boundHalf = HALF - 18;
  root.visible = false; // hidden in first-person POV

  function setMode(m) {
    mode = m === 'tp' ? 'tp' : 'fp';
    root.visible = mode === 'tp';
    const btn = document.getElementById('viewBtn');
    if (btn) btn.textContent = mode === 'fp' ? '👁 POV: 1st Person' : '👁 POV: 3rd Person';
  }
  function toggleView() { setMode(mode === 'fp' ? 'tp' : 'fp'); return mode; }

  function setTerrainContext({ getGround, colliders = true, half = HALF - 18 }) {
    groundFn = getGround || getGroundHeight;
    useWorldColliders = colliders;
    boundHalf = half;
  }

  function place(x, z, facingYaw = 0) {
    const y = groundFn(x, z);
    pos.set(x, y, z);
    yaw = facingYaw;
    vy = 0;
    grounded = true;
    root.position.copy(pos);
    root.rotation.y = yaw;
  }

  const tmp = new THREE.Vector3();
  function update(dt) {
    if (input.enabled) {
      yaw -= input.look.dx * 0.0042;
      const minP = mode === 'fp' ? -1.15 : -0.9;
      const maxP = mode === 'fp' ? 1.05 : 0.48;
      pitch = Math.max(minP, Math.min(maxP, pitch - input.look.dy * 0.0038));
      if (mode === 'tp') camDist = Math.max(3.2, Math.min(14, camDist + input.zoom * 0.7));
    }
    input.look.dx = input.look.dy = input.zoom = 0;

    let mx = 0, mz = 0;
    if (input.enabled) {
      if (input.keys.KeyW || input.keys.ArrowUp) mz += 1;
      if (input.keys.KeyS || input.keys.ArrowDown) mz -= 1;
      if (input.keys.KeyA || input.keys.ArrowLeft) mx -= 1;
      if (input.keys.KeyD || input.keys.ArrowRight) mx += 1;
      if (input.joy.active) { mx += input.joy.x; mz -= input.joy.y; }
    }
    const len = Math.hypot(mx, mz);
    const sprinting = !!(input.keys.ShiftLeft || input.keys.ShiftRight);
    const speed = sprinting ? 4.2 : 1.5;

    if (len > 0.02) {
      mx /= Math.max(1, len); mz /= Math.max(1, len);
      const sin = Math.sin(yaw), cos = Math.cos(yaw);
      const vx = (-sin * mz + cos * mx) * speed;
      const vz = (-cos * mz - sin * mx) * speed;
      pos.x += vx * dt;
      pos.z += vz * dt;
      if (mode === 'tp') {
        const targetYaw = Math.atan2(vx, vz);
        let diff = targetYaw - root.rotation.y;
        while (diff > Math.PI) diff -= Math.PI * 2;
        while (diff < -Math.PI) diff += Math.PI * 2;
        root.rotation.y += diff * Math.min(1, dt * 12);
      } else {
        root.rotation.y = yaw + Math.PI;
      }
      walkCycle += dt * (sprinting ? 11.5 : 6.2);
    } else {
      walkCycle *= 0.85;
    }

    pos.x = Math.max(-boundHalf, Math.min(boundHalf, pos.x));
    pos.z = Math.max(-boundHalf, Math.min(boundHalf, pos.z));
    if (useWorldColliders) resolveCollisions(pos, 0.55);

    const gh = groundFn(pos.x, pos.z);
    if (input.jump && grounded && input.enabled) { vy = 5.4; grounded = false; }
    input.jump = false;
    vy -= 14.5 * dt;
    pos.y += vy * dt;
    if (pos.y <= gh) { pos.y = gh; vy = 0; grounded = true; }

    root.position.copy(pos);
    const sw = Math.sin(walkCycle) * (len > 0.02 ? 0.55 : 0);
    legL.rotation.x = sw; legR.rotation.x = -sw;
    armL.rotation.x = -sw * 0.7; armR.rotation.x = sw * 0.7;

    if (mode === 'fp') {
      const bob = (len > 0.02 && grounded) ? Math.sin(walkCycle * 2) * 0.042 : 0;
      camera.position.set(pos.x, pos.y + 1.65 + bob, pos.z);
      const lookX = pos.x - Math.sin(yaw) * Math.cos(pitch) * 10;
      const lookY = pos.y + 1.65 + bob + Math.sin(pitch) * 10;
      const lookZ = pos.z - Math.cos(yaw) * Math.cos(pitch) * 10;
      camera.lookAt(lookX, lookY, lookZ);
    } else {
      const cx = pos.x + Math.sin(yaw) * Math.cos(pitch) * camDist;
      const cz = pos.z + Math.cos(yaw) * Math.cos(pitch) * camDist;
      let cy = pos.y + 2.0 - Math.sin(pitch) * camDist;
      const cg = groundFn(cx, cz) + 0.6;
      if (cy < cg) cy = cg;
      camera.position.set(cx, cy, cz);
      tmp.set(pos.x, pos.y + 1.55, pos.z);
      camera.lookAt(tmp);
    }
  }

  return {
    pos,
    get yaw() { return yaw; },
    get mode() { return mode; },
    setMode,
    toggleView,
    setTerrainContext,
    place,
    update,
  };
}
