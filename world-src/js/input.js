// Keyboard, mouse-drag look, wheel zoom, and touch (virtual joystick + drag-to-look).
export function createInput(canvas) {
  const keys = {};
  const inp = {
    keys, look: { dx: 0, dy: 0 }, zoom: 0, joy: { x: 0, y: 0, active: false },
    jump: false, run: false, enabled: true, onInteract: null, onKey: null,
  };
  const typing = (e) => e.target && (e.target.tagName === 'INPUT' || e.target.tagName === 'SELECT' || e.target.tagName === 'TEXTAREA');
  addEventListener('keydown', (e) => {
    if (typing(e)) return;
    keys[e.code] = true;
    if (e.code === 'Space') { e.preventDefault(); if (!e.repeat) inp.jump = true; }
    if (!e.repeat && e.code === 'KeyE' && inp.onInteract) inp.onInteract();
    if (!e.repeat && inp.onKey) inp.onKey(e.code);
  });
  addEventListener('keyup', (e) => { keys[e.code] = false; });
  addEventListener('blur', () => { for (const k in keys) keys[k] = false; });

  // mouse drag to look
  let dragging = false, lx = 0, ly = 0;
  canvas.addEventListener('mousedown', (e) => { dragging = true; lx = e.clientX; ly = e.clientY; });
  addEventListener('mouseup', () => { dragging = false; });
  addEventListener('mousemove', (e) => {
    if (!dragging) return;
    inp.look.dx += e.clientX - lx; inp.look.dy += e.clientY - ly; lx = e.clientX; ly = e.clientY;
  });
  canvas.addEventListener('wheel', (e) => { inp.zoom += Math.sign(e.deltaY); e.preventDefault(); }, { passive: false });
  canvas.addEventListener('contextmenu', (e) => e.preventDefault());

  // touch: joystick element + drag anywhere else on the canvas to look
  const joyEl = document.getElementById('joy'), knob = document.getElementById('joyKnob');
  let joyId = null, jcx = 0, jcy = 0;
  const R = 46;
  if (joyEl) {
    joyEl.addEventListener('touchstart', (e) => {
      const t = e.changedTouches[0]; joyId = t.identifier;
      const r = joyEl.getBoundingClientRect(); jcx = r.left + r.width / 2; jcy = r.top + r.height / 2;
      moveJoy(t); e.preventDefault();
    }, { passive: false });
    joyEl.addEventListener('touchmove', (e) => {
      for (const t of e.changedTouches) if (t.identifier === joyId) moveJoy(t);
      e.preventDefault();
    }, { passive: false });
    const end = (e) => { for (const t of e.changedTouches) if (t.identifier === joyId) { joyId = null; inp.joy.x = inp.joy.y = 0; inp.joy.active = false; knob.style.transform = 'translate(-50%,-50%)'; } };
    joyEl.addEventListener('touchend', end); joyEl.addEventListener('touchcancel', end);
  }
  function moveJoy(t) {
    let dx = t.clientX - jcx, dy = t.clientY - jcy;
    const d = Math.hypot(dx, dy); if (d > R) { dx *= R / d; dy *= R / d; }
    inp.joy.x = dx / R; inp.joy.y = -dy / R; inp.joy.active = true;
    inp.run = d > R * 0.95;
    knob.style.transform = 'translate(calc(-50% + ' + dx + 'px), calc(-50% + ' + dy + 'px))';
  }
  const lookTouches = new Map();
  canvas.addEventListener('touchstart', (e) => {
    for (const t of e.changedTouches) lookTouches.set(t.identifier, { x: t.clientX, y: t.clientY });
    e.preventDefault();
  }, { passive: false });
  canvas.addEventListener('touchmove', (e) => {
    for (const t of e.changedTouches) {
      const p = lookTouches.get(t.identifier); if (!p) continue;
      inp.look.dx += (t.clientX - p.x) * 1.3; inp.look.dy += (t.clientY - p.y) * 1.3;
      p.x = t.clientX; p.y = t.clientY;
    }
    e.preventDefault();
  }, { passive: false });
  const tend = (e) => { for (const t of e.changedTouches) lookTouches.delete(t.identifier); };
  canvas.addEventListener('touchend', tend); canvas.addEventListener('touchcancel', tend);

  const bE = document.getElementById('btnE'), bJ = document.getElementById('btnJump');
  if (bE) bE.addEventListener('touchstart', (e) => { e.preventDefault(); inp.onInteract && inp.onInteract(); }, { passive: false });
  if (bE) bE.addEventListener('click', () => inp.onInteract && inp.onInteract());
  if (bJ) bJ.addEventListener('touchstart', (e) => { e.preventDefault(); inp.jump = true; }, { passive: false });

  // movement vector: x = right, y = forward (camera relative)
  inp.move = () => {
    if (!inp.enabled) return { x: 0, y: 0, run: false };
    let x = 0, y = 0;
    if (keys.KeyW || keys.ArrowUp) y += 1;
    if (keys.KeyS || keys.ArrowDown) y -= 1;
    if (keys.KeyD || keys.ArrowRight) x += 1;
    if (keys.KeyA || keys.ArrowLeft) x -= 1;
    let run = keys.ShiftLeft || keys.ShiftRight;
    if (inp.joy.active) { x = inp.joy.x; y = inp.joy.y; run = inp.run; }
    const l = Math.hypot(x, y); if (l > 1) { x /= l; y /= l; }
    return { x, y, run };
  };
  return inp;
}
