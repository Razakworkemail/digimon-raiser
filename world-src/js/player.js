import * as THREE from 'three';
import { getGroundHeight } from './terrain.js';
import { resolveCollisions } from './colliders.js';
import { HALF, WATER_LEVEL } from './config.js';
import { mat } from './materials.js';

// Third-person Tamer: a small low-poly person, camera orbits behind.
export function createPlayer(scene, camera, input) {
  const root = new THREE.Group();
  const jacket = mat('#2f6fb3'), pants = mat('#2b2f3a'), skin = mat('#e2b48c'), cap = mat('#d8453a'), shoe = mat('#3a2a20'), goggle = mat('#f2c94c');
  const add = (geo, m, x, y, z) => { const o = new THREE.Mesh(geo, m); o.position.set(x, y, z); o.castShadow = true; root.add(o); return o; };
  const body = add(new THREE.CylinderGeometry(0.32, 0.36, 0.75, 10), jacket, 0, 1.05, 0);
  const head = add(new THREE.SphereGeometry(0.26, 12, 10), skin, 0, 1.68, 0);
  add(new THREE.CylinderGeometry(0.27, 0.28, 0.14, 12), cap, 0, 1.86, 0);
  add(new THREE.BoxGeometry(0.34, 0.04, 0.26), cap, 0, 1.81, 0.2);
  add(new THREE.BoxGeometry(0.36, 0.07, 0.06), goggle, 0, 1.92, 0.12);
  const legL = new THREE.Group(), legR = new THREE.Group(), armL = new THREE.Group(), armR = new THREE.Group();
  for (const [g, x] of [[legL, -0.14], [legR, 0.14]]) {
    g.position.set(x, 0.7, 0); root.add(g);
    const l = new THREE.Mesh(new THREE.BoxGeometry(0.16, 0.62, 0.18), pants); l.position.y = -0.31; l.castShadow = true; g.add(l);
    const s = new THREE.Mesh(new THREE.BoxGeometry(0.18, 0.1, 0.26), shoe); s.position.set(0, -0.64, 0.04); g.add(s);
  }
  for (const [g, x] of [[armL, -0.42], [armR, 0.42]]) {
    g.position.set(x, 1.38, 0); root.add(g);
    const a = new THREE.Mesh(new THREE.BoxGeometry(0.13, 0.6, 0.15), jacket); a.position.y = -0.28; a.castShadow = true; g.add(a);
    const h = new THREE.Mesh(new THREE.SphereGeometry(0.08, 8, 6), skin); h.position.y = -0.6; g.add(h);
  }
  scene.add(root);

  const p = { root, pos: root.position, yaw: Math.PI, pitch: 0.32, dist: 8, heading: Math.PI, vy: 0, onGround: true, moving: false, speed: 0, walkT: 0 };
  const fwd = new THREE.Vector3(), right = new THREE.Vector3(), dir = new THREE.Vector3(), tgt = new THREE.Vector3(), camPos = new THREE.Vector3();

  p.place = (x, z, facing) => { p.pos.set(x, getGroundHeight(x, z), z); if (facing !== undefined) { p.yaw = facing + Math.PI; p.heading = facing; } p.vy = 0; };
  p.forward = (out) => out.set(-Math.sin(p.yaw), 0, -Math.cos(p.yaw));

  p.update = (dt) => {
    // camera orbit from look input
    p.yaw -= input.look.dx * 0.005; p.pitch += input.look.dy * 0.004; input.look.dx = input.look.dy = 0;
    p.pitch = Math.max(-0.15, Math.min(1.2, p.pitch));
    if (input.zoom) { p.dist = Math.max(3.5, Math.min(22, p.dist + input.zoom * 1.2)); input.zoom = 0; }

    const mv = input.move();
    fwd.set(-Math.sin(p.yaw), 0, -Math.cos(p.yaw));
    right.set(Math.cos(p.yaw), 0, -Math.sin(p.yaw));
    dir.set(0, 0, 0).addScaledVector(fwd, mv.y).addScaledVector(right, mv.x);
    const amt = Math.min(1, dir.length());
    const pos = p.pos;
    p.moving = amt > 0.05;
    if (p.moving) {
      dir.normalize();
      const sp = (mv.run ? 12 : 5.5) * amt;
      p.speed = sp;
      const nx = pos.x + dir.x * sp * dt, nz = pos.z + dir.z * sp * dt;
      const deep = (x, z) => getGroundHeight(x, z) < WATER_LEVEL - 1.1;
      if (!deep(nx, pos.z)) pos.x = nx;
      if (!deep(pos.x, nz)) pos.z = nz;
      const want = Math.atan2(dir.x, dir.z);
      const diff = Math.atan2(Math.sin(want - p.heading), Math.cos(want - p.heading));
      p.heading += diff * Math.min(1, dt * 12);
    } else p.speed = 0;
    resolveCollisions(pos, 0.45);
    pos.x = Math.max(-HALF + 5, Math.min(HALF - 5, pos.x));
    pos.z = Math.max(-HALF + 5, Math.min(HALF - 5, pos.z));
    p.vy -= 25 * dt;
    if (input.jump && p.onGround && input.enabled) { p.vy = 8; p.onGround = false; }
    input.jump = false;
    pos.y += p.vy * dt;
    const g = Math.max(getGroundHeight(pos.x, pos.z), WATER_LEVEL - 1.1);
    if (pos.y <= g) { pos.y = g; p.vy = 0; p.onGround = true; }
    root.rotation.y = p.heading;

    // walk animation
    if (p.moving) p.walkT += dt * (p.speed > 7 ? 13 : 9); else p.walkT *= 0.85;
    const sw = Math.sin(p.walkT) * (p.moving ? 0.7 : 0);
    legL.rotation.x = sw; legR.rotation.x = -sw; armL.rotation.x = -sw * 0.8; armR.rotation.x = sw * 0.8;
    body.position.y = 1.05 + Math.abs(Math.sin(p.walkT)) * 0.04; head.position.y = body.position.y + 0.63;

    // camera
    tgt.set(pos.x, pos.y + 1.6, pos.z);
    const cd = Math.cos(p.pitch) * p.dist;
    camPos.set(tgt.x + Math.sin(p.yaw) * cd, tgt.y + Math.sin(p.pitch) * p.dist, tgt.z + Math.cos(p.yaw) * cd);
    const cg = getGroundHeight(camPos.x, camPos.z) + 0.6;
    if (camPos.y < cg) camPos.y = cg;
    camera.position.lerp(camPos, Math.min(1, dt * 10));
    camera.lookAt(tgt);
  };
  return p;
}
