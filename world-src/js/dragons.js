import * as THREE from 'three';
import { getHeight } from './terrain.js';
import { CASTLE, MOUNTAINS } from './config.js';
import { mat } from './materials.js';

export const dragons = [];

function wingGeometry(len) {
  // a bat-like wing membrane in the XZ plane (x = out from the body, -z = trailing edge)
  const pts = [[0, 0.8], [len * 0.45, 1.4], [len, 0.6], [len * 0.82, -1.6], [len * 0.62, -2.6], [len * 0.4, -1.9], [len * 0.22, -3.2], [0, -2.2]];
  const s = new THREE.Shape(); s.moveTo(pts[0][0], pts[0][1]);
  for (let i = 1; i < pts.length; i++) s.lineTo(pts[i][0], pts[i][1]);
  const g = new THREE.ShapeGeometry(s); g.rotateX(Math.PI / 2); // into XZ plane (y up)
  g.scale(1, 1, -1);
  return g;
}

function makeDragon(colour, belly, scale) {
  const root = new THREE.Group();
  const body = new THREE.Group(); root.add(body);
  const M = mat(colour), B = mat(belly), DARKM = mat(0x1b1410), MEM = mat(new THREE.Color(colour).multiplyScalar(0.7).getHex(), { side: THREE.DoubleSide });
  const torso = new THREE.Mesh(new THREE.SphereGeometry(1, 8, 6), M); torso.scale.set(1.6, 1.3, 3.6); body.add(torso);
  const bellyM = new THREE.Mesh(new THREE.SphereGeometry(1, 8, 6), B); bellyM.scale.set(1.3, 1.0, 3.0); bellyM.position.y = -0.45; body.add(bellyM);
  // spikes along the back
  for (let i = 0; i < 6; i++) { const sp = new THREE.Mesh(new THREE.ConeGeometry(0.25, 0.8, 4), DARKM); sp.position.set(0, 1.25 - Math.abs(i - 2.5) * 0.08, 2.2 - i * 0.9); sp.rotation.x = -0.4; body.add(sp); }
  // neck chain + head
  const neck = [];
  let parent = body, z = 3.0, y = 0.6;
  for (let i = 0; i < 4; i++) {
    const seg = new THREE.Group(); seg.position.set(0, i === 0 ? y : 0.35, i === 0 ? z : 1.0); parent.add(seg);
    const m = new THREE.Mesh(new THREE.CylinderGeometry(0.55 - i * 0.07, 0.65 - i * 0.07, 1.3, 7).rotateX(Math.PI / 2 - 0.35), M); m.position.z = 0.5; seg.add(m);
    neck.push(seg); parent = seg;
  }
  const head = new THREE.Group(); head.position.set(0, 0.3, 1.2); parent.add(head);
  const skull = new THREE.Mesh(new THREE.BoxGeometry(0.9, 0.7, 1.4), M); head.add(skull);
  const snout = new THREE.Mesh(new THREE.BoxGeometry(0.7, 0.45, 1.0), M); snout.position.set(0, -0.1, 1.1); head.add(snout);
  const jaw = new THREE.Mesh(new THREE.BoxGeometry(0.6, 0.2, 1.4), B); jaw.position.set(0, -0.42, 0.75); head.add(jaw);
  for (const s of [-1, 1]) {
    const horn = new THREE.Mesh(new THREE.ConeGeometry(0.14, 1.1, 5), mat(0xe8dcc0)); horn.position.set(s * 0.3, 0.45, -0.6); horn.rotation.x = -1.1; horn.rotation.z = s * 0.25; head.add(horn);
    const eye = new THREE.Mesh(new THREE.BoxGeometry(0.1, 0.12, 0.2), new THREE.MeshBasicMaterial({ color: 0xffd23a })); eye.position.set(s * 0.46, 0.12, 0.25); head.add(eye);
  }
  // tail chain
  const tail = []; parent = body;
  for (let i = 0; i < 7; i++) {
    const seg = new THREE.Group(); seg.position.set(0, i === 0 ? 0.1 : 0, i === 0 ? -3.2 : -1.25); parent.add(seg);
    const m = new THREE.Mesh(new THREE.CylinderGeometry(0.55 - i * 0.07, 0.62 - i * 0.07, 1.35, 6).rotateX(Math.PI / 2), M); m.position.z = -0.6; seg.add(m);
    tail.push(seg); parent = seg;
  }
  const tip = new THREE.Mesh(new THREE.ConeGeometry(0.45, 1.0, 4).rotateX(-Math.PI / 2), DARKM); tip.position.z = -1.4; tip.scale.x = 0.3; parent.add(tip);
  // wings: shoulder pivot + outer wing pivot at the elbow
  const wings = [];
  for (const s of [-1, 1]) {
    const shoulder = new THREE.Group(); shoulder.position.set(s * 1.1, 0.9, 1.0); body.add(shoulder);
    const side = new THREE.Group(); side.scale.x = s; shoulder.add(side);
    const inner = new THREE.Mesh(wingGeometry(5), MEM); side.add(inner);
    const bone = new THREE.Mesh(new THREE.CylinderGeometry(0.12, 0.18, 5, 5).rotateZ(Math.PI / 2).translate(2.5, 0, 0.4), M); side.add(bone);
    const elbow = new THREE.Group(); elbow.position.set(4.8, 0, 0.2); side.add(elbow);
    const outer = new THREE.Mesh(wingGeometry(6.5), MEM); outer.scale.set(1, 1, 0.9); elbow.add(outer);
    const bone2 = new THREE.Mesh(new THREE.CylinderGeometry(0.08, 0.12, 6.5, 5).rotateZ(Math.PI / 2).translate(3.25, 0, 0.3), M); elbow.add(bone2);
    wings.push({ shoulder, elbow, s });
  }
  // legs
  const legs = [];
  for (const [sx, sz] of [[-1, 1.6], [1, 1.6], [-1, -1.8], [1, -1.8]]) {
    const p = new THREE.Group(); p.position.set(sx * 1.0, -0.6, sz); body.add(p);
    const l = new THREE.Mesh(new THREE.CylinderGeometry(0.22, 0.28, 1.8, 6).translate(0, -0.9, 0), M); p.add(l);
    const foot = new THREE.Mesh(new THREE.BoxGeometry(0.5, 0.25, 0.8), DARKM); foot.position.set(0, -1.8, 0.2); p.add(foot);
    legs.push(p);
  }
  root.traverse(o => { if (o.isMesh) o.castShadow = true; });
  root.scale.setScalar(scale);
  return { root, body, wings, neck, head, tail, legs, jaw };
}

// Flight path: an ellipse with a vertical wave, around a centre point
function pathPoint(d, t, out) {
  const a = d.phase + t * d.speed;
  out.set(d.c.x + Math.cos(a) * d.rx, d.alt + Math.sin(a * 2) * d.wave, d.c.z + Math.sin(a) * d.rz);
  return out;
}

export function buildDragons(scene) {
  const peak = MOUNTAINS[0];
  const defs = [
    { colour: 0xa8281e, belly: 0xe0a060, scale: 1.4, c: { x: -120, z: -430 }, rx: 150, rz: 110, alt: 120, wave: 12, speed: 0.12, phase: 0, lands: true },
    { colour: 0x2f7a3a, belly: 0xc8d080, scale: 1.1, c: { x: -150, z: -380 }, rx: 220, rz: 140, alt: 170, wave: 20, speed: -0.09, phase: 2 },
    { colour: 0xc89a28, belly: 0xf0e0a0, scale: 1.0, c: { x: 250, z: -300 }, rx: 180, rz: 200, alt: 150, wave: 15, speed: 0.1, phase: 4 },
  ];
  for (const d of defs) {
    const dr = makeDragon(d.colour, d.belly, d.scale);
    Object.assign(dr, d);
    dr.state = 'fly'; dr.stateT = 0; dr.flyTime = 0; dr.pos = new THREE.Vector3(); dr.heading = 0; dr.bank = 0;
    if (d.lands) { dr.peak = new THREE.Vector3(peak.x, 0, peak.z); dr.peak.y = getHeight(peak.x, peak.z) + 2.6 * d.scale; dr.nextLand = 35; }
    pathPoint(dr, 0, dr.pos); dr.root.position.copy(dr.pos);
    scene.add(dr.root); dragons.push(dr);
  }
  return dragons;
}

const P = new THREE.Vector3(), Q = new THREE.Vector3();
const ease = (x) => x * x * (3 - 2 * x);
function faceTowards(d, from, to, dt, bankAmt = 1) {
  const want = Math.atan2(to.x - from.x, to.z - from.z);
  const diff = Math.atan2(Math.sin(want - d.heading), Math.cos(want - d.heading));
  d.heading += diff * Math.min(1, dt * 2.5);
  d.bank += (-diff * 2.5 * bankAmt - d.bank) * Math.min(1, dt * 2);
  d.bank = Math.max(-0.7, Math.min(0.7, d.bank));
  const climb = Math.atan2(to.y - from.y, Math.hypot(to.x - from.x, to.z - from.z) + 1e-4);
  const targetPitch = Math.max(-0.45, Math.min(0.45, -climb * 0.8));
  d.pitch = (d.pitch || 0) + (targetPitch - (d.pitch || 0)) * Math.min(1, dt * 2);
}

export function updateDragons(dt, t) {
  for (const d of dragons) {
    d.flyTime += dt;
    let flap = 1, landed = 0;
    if (d.state === 'fly') {
      pathPoint(d, d.flyTime, P); pathPoint(d, d.flyTime + 0.4, Q);
      faceTowards(d, P, Q, dt);
      d.pos.copy(P);
      if (d.lands && d.flyTime > d.nextLand) { d.state = 'approach'; d.stateT = 0; d.from = d.pos.clone(); }
    } else if (d.state === 'approach') {
      d.stateT += dt; const k = Math.min(1, d.stateT / 9), e = ease(k);
      P.lerpVectors(d.from, d.peak, e); P.y += Math.sin(k * Math.PI) * 25;
      faceTowards(d, d.pos, P.clone().add(P.clone().sub(d.pos)), dt, 0.5);
      d.pos.copy(P); flap = 1 - e * 0.3; landed = Math.max(0, (k - 0.8) * 5);
      if (k >= 1) { d.state = 'landed'; d.stateT = 0; }
    } else if (d.state === 'landed') {
      d.stateT += dt; landed = 1; flap = 0; d.bank *= 0.9; d.pitch *= 0.9;
      d.pos.copy(d.peak);
      d.heading += Math.sin(t * 0.3) * dt * 0.1;
      if (d.stateT > 20) { d.state = 'takeoff'; d.stateT = 0; d.resume = d.flyTime + 9; }
    } else if (d.state === 'takeoff') {
      d.stateT += dt; const k = Math.min(1, d.stateT / 9), e = ease(k);
      pathPoint(d, d.resume, Q);
      P.lerpVectors(d.peak, Q, e); P.y += Math.sin(k * Math.PI) * 20;
      faceTowards(d, d.pos, P.clone().add(P.clone().sub(d.pos)), dt, 0.5);
      d.pos.copy(P); flap = 1.3; landed = Math.max(0, 1 - k * 4);
      if (k >= 1) { d.state = 'fly'; d.flyTime = d.resume; d.nextLand = d.flyTime + 60 + Math.random() * 30; }
    }
    d.root.position.copy(d.pos);
    d.root.rotation.set(0, 0, 0); d.root.rotation.order = 'YXZ';
    d.root.rotation.y = d.heading; d.root.rotation.x = d.pitch || 0; d.root.rotation.z = d.bank;
    // wings: flap in the air, fold when landed
    const ph = t * 3.2 + d.phase;
    const glide = d.state === 'fly' ? Math.max(0, Math.sin(d.flyTime * 0.25 + d.phase)) : 0; // glide spells
    const amp = flap * (1 - glide * 0.85);
    const f = Math.sin(ph) * 0.75 * amp;
    for (const w of d.wings) {
      const fold = landed;
      w.shoulder.rotation.z = w.s * (f * (1 - fold) + fold * 1.1);
      w.shoulder.rotation.y = -w.s * fold * 0.9;
      w.elbow.rotation.z = (Math.sin(ph - 0.6) * 0.45 * amp) * (1 - fold) + fold * -2.4;
    }
    d.body.position.y = -Math.sin(ph) * 0.35 * amp;
    for (let i = 0; i < d.tail.length; i++) d.tail[i].rotation.y = Math.sin(t * 1.6 - i * 0.6 + d.phase) * 0.12;
    for (let i = 0; i < d.neck.length; i++) d.neck[i].rotation.x = landed ? -0.15 : 0.08;
    d.head.rotation.x = landed ? 0.35 : -0.25;
    d.jaw.rotation.x = landed ? Math.max(0, Math.sin(t * 0.8)) * 0.3 : 0.05;
    for (const l of d.legs) l.rotation.x = landed ? 0 : 1.1;
  }
}
