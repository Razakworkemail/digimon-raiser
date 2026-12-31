import * as THREE from 'three';
import { glowMaterials, glowSprites } from './materials.js';
import { smoothstep } from './noise.js';
import { softDotTexture } from './terminals.js';

// time: 0 = midnight, 0.25 = sunrise, 0.5 = noon, 0.75 = sunset
export const sky = { time: 0.38, dayLength: 600, fast: false, night: 0 };

const C = (h) => new THREE.Color(h);
const ZEN_DAY = C(0x3a7bd5), HOR_DAY = C(0xc4def0), ZEN_SET = C(0x3b4a7a), HOR_SET = C(0xf09a5a), ZEN_NIGHT = C(0x040814), HOR_NIGHT = C(0x141c30);

export function buildSky(scene, renderer) {
  const skyGroup = new THREE.Group(); scene.add(skyGroup);
  const uniforms = { top: { value: new THREE.Color() }, horizon: { value: new THREE.Color() }, bottom: { value: new THREE.Color(0x2a3a2a) } };
  const domeMat = new THREE.ShaderMaterial({
    uniforms, side: THREE.BackSide, depthWrite: false, fog: false,
    vertexShader: 'varying vec3 vP; void main(){ vP = normalize(position); gl_Position = projectionMatrix * modelViewMatrix * vec4(position,1.0); }',
    fragmentShader: 'uniform vec3 top; uniform vec3 horizon; uniform vec3 bottom; varying vec3 vP; void main(){ float h = vP.y; vec3 c = h > 0.0 ? mix(horizon, top, pow(min(h*1.6,1.0), 0.7)) : mix(horizon, bottom, min(-h*4.0,1.0)); gl_FragColor = vec4(c,1.0); }',
  });
  const dome = new THREE.Mesh(new THREE.SphereGeometry(2600, 24, 12), domeMat);
  dome.renderOrder = -1; dome.frustumCulled = false; skyGroup.add(dome);

  const sunDisc = new THREE.Mesh(new THREE.SphereGeometry(60, 12, 8), new THREE.MeshBasicMaterial({ color: 0xfff2c0, fog: false }));
  const moonDisc = new THREE.Mesh(new THREE.SphereGeometry(40, 12, 8), new THREE.MeshBasicMaterial({ color: 0xdfe6ff, fog: false }));
  skyGroup.add(sunDisc, moonDisc);

  // stars
  const sp = [];
  for (let i = 0; i < 1500; i++) {
    const u = Math.random() * 2 * Math.PI, v = Math.random() * 0.9 + 0.05;
    const r = 2400; sp.push(Math.cos(u) * Math.sqrt(1 - v * v) * r, v * r, Math.sin(u) * Math.sqrt(1 - v * v) * r);
  }
  const sg = new THREE.BufferGeometry(); sg.setAttribute('position', new THREE.Float32BufferAttribute(sp, 3));
  const stars = new THREE.Points(sg, new THREE.PointsMaterial({ color: 0xffffff, size: 2.2, sizeAttenuation: false, map: softDotTexture(), blending: THREE.AdditiveBlending, transparent: true, opacity: 0, fog: false, depthWrite: false }));
  skyGroup.add(stars);

  // clouds: lumpy low-poly blobs drifting across the sky
  const cloudM = new THREE.MeshStandardMaterial({ color: 0xffffff, flatShading: true, roughness: 1, transparent: true, opacity: 0.92 });
  const clouds = [];
  for (let i = 0; i < 22; i++) {
    const g = new THREE.Group();
    const n = 4 + Math.floor(Math.random() * 4);
    for (let k = 0; k < n; k++) {
      const m = new THREE.Mesh(new THREE.IcosahedronGeometry(10 + Math.random() * 10, 0), cloudM);
      m.position.set(k * 14 - n * 7, Math.random() * 6, Math.random() * 14 - 7); m.scale.y = 0.6; g.add(m);
    }
    g.position.set(Math.random() * 1600 - 800, 230 + Math.random() * 80, Math.random() * 1600 - 800);
    skyGroup.add(g); clouds.push(g);
  }

  const hemi = new THREE.HemisphereLight(0xbfd8ff, 0x4a5a30, 0.8); scene.add(hemi);
  const sun = new THREE.DirectionalLight(0xffffff, 2.5);
  sun.castShadow = true;
  sun.shadow.mapSize.set(2048, 2048);
  const sc = sun.shadow.camera; sc.left = -150; sc.right = 150; sc.top = 150; sc.bottom = -150; sc.near = 10; sc.far = 1400;
  sun.shadow.bias = -0.0004; sun.shadow.normalBias = 0.4;
  scene.add(sun, sun.target);

  scene.fog = new THREE.Fog(0xc4def0, 180, 1350);
  const dir = new THREE.Vector3(), top = new THREE.Color(), hor = new THREE.Color(), tmp = new THREE.Color();

  function update(dt, camPos, lights) {
    sky.time = (sky.time + dt / sky.dayLength * (sky.fast ? 40 : 1)) % 1;
    const a = (sky.time - 0.25) * Math.PI * 2;
    dir.set(Math.cos(a), Math.sin(a) * 0.92, 0.38).normalize();
    const s = dir.y;
    const day = smoothstep(-0.12, 0.3, s);
    const sunset = 1 - Math.min(1, Math.abs(s) / 0.3);
    top.lerpColors(ZEN_NIGHT, ZEN_DAY, day).lerp(ZEN_SET, sunset * 0.5);
    hor.lerpColors(HOR_NIGHT, HOR_DAY, day).lerp(HOR_SET, sunset * 0.75);
    uniforms.top.value.copy(top); uniforms.horizon.value.copy(hor); uniforms.bottom.value.copy(hor).multiplyScalar(0.6);
    scene.fog.color.copy(hor);
    renderer.setClearColor(hor);
    sky.night = 1 - smoothstep(-0.18, 0.08, s);

    // the one shadow light is the sun by day and the moon by night
    const moon = s < -0.02;
    const L = moon ? dir.clone().negate() : dir;
    sun.position.copy(camPos).addScaledVector(L, 600);
    sun.target.position.copy(camPos);
    sun.intensity = moon ? 0.35 * smoothstep(0.0, 0.25, -s) : 2.8 * smoothstep(-0.02, 0.2, s);
    sun.color.copy(moon ? tmp.set(0x9fb4ff) : tmp.set(0xffffff).lerp(C(0xffa060), sunset * 0.8));
    hemi.intensity = 0.25 + 0.75 * day;
    hemi.color.copy(top).lerp(C(0xffffff), 0.4);
    hemi.groundColor.set(0x4a5a30).multiplyScalar(0.3 + 0.7 * day);

    dome.position.copy(camPos); stars.position.copy(camPos);
    sunDisc.position.copy(camPos).addScaledVector(dir, 2300); moonDisc.position.copy(camPos).addScaledVector(dir, -2300);
    sunDisc.visible = s > -0.1; moonDisc.visible = s < 0.1;
    stars.material.opacity = sky.night;
    cloudM.color.setScalar(0.25 + 0.75 * day).lerp(C(0xffb080), sunset * 0.4);
    for (const c of clouds) { c.position.x += dt * 4; if (c.position.x > 900) c.position.x = -900; }

    for (const m of glowMaterials) m.emissiveIntensity = 0.15 + sky.night * 2.6;
    for (const sp of glowSprites) sp.material.opacity = sky.night * 0.9;
    for (const l of lights) l.intensity = sky.night * 70;
  }
  return { group: skyGroup,  sun, update };
}
