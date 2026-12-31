// Keyboard, Pointer-Lock + mouse-drag look, wheel zoom, and touch (left joystick + right drag-to-look).
export function createInput(canvas) {
  const keys = {};
  const inp = {
    keys, look: { dx: 0, dy: 0 }, zoom: 0, joy: { x: 0, y: 0, active: false },
    jump: false, run: false, enabled: true, pointerLocked: false,
    onInteract: null, onKey: null,
  };
  const typing = (e) => [e.target, typeof document !== 'undefined' ? document.activeElement : null].some((t) => t && (t.tagName === 'INPUT' || t.tagName === 'SELECT' || t.tagName === 'TEXTAREA' || t.isContentEditable));

  addEventListener('keydown', (e) => {
    if (e.code === 'Escape') { // Escape always reaches the game, even while the chat box has focus
      if (typing(e)) e.target.blur();
      if (!e.repeat && inp.onKey) inp.onKey('Escape');
      return;
    }
    if (typing(e)) { for (const k in keys) keys[k] = false; return; }
    keys[e.code] = true;
    if (e.code === 'Space') { e.preventDefault(); if (!e.repeat) inp.jump = true; }
    if (!e.repeat && e.code === 'KeyE' && inp.onInteract) inp.onInteract();
    if (!e.repeat && inp.onKey) inp.onKey(e.code);
  });
  addEventListener('keyup', (e) => { keys[e.code] = false; });
  addEventListener('blur', () => { for (const k in keys) keys[k] = false; });

  // Pointer lock (desktop POV) + drag fallback
  let dragging = false, lx = 0, ly = 0;
  document.addEventListener('pointerlockchange', () => {
    inp.pointerLocked = document.pointerLockElement === canvas;
    document.body.classList.toggle('plock', inp.pointerLocked);
  });

  canvas.addEventListener('mousedown', (e) => {
    if (!inp.enabled) return;
    if (e.button === 0 && !inp.pointerLocked && canvas.requestPointerLock && !document.body.classList.contains('touch')) {
      try { canvas.requestPointerLock(); } catch {}
    }
    dragging = true; lx = e.clientX; ly = e.clientY;
  });
  addEventListener('mouseup', () => { dragging = false; });
  addEventListener('mousemove', (e) => {
    if (!inp.enabled) return;
    if (inp.pointerLocked) {
      inp.look.dx += e.movementX || 0;
      inp.look.dy += e.movementY || 0;
    } else if (dragging) {
      inp.look.dx += e.clientX - lx;
      inp.look.dy += e.clientY - ly;
      lx = e.clientX; ly = e.clientY;
    }
  });
  canvas.addEventListener('wheel', (e) => { inp.zoom += Math.sign(e.deltaY); }, { passive: true });

  // Touch: virtual joystick on left, drag-to-look on right
  const joyEl = document.getElementById('joy'), knobEl = document.getElementById('joyKnob');
  let joyId = null, lookId = null, jx = 0, jy = 0, tLx = 0, tLy = 0;
  const maxR = 44;
  if (joyEl) {
    joyEl.addEventListener('touchstart', (e) => {
      const t = e.changedTouches[0]; joyId = t.identifier;
      const r = joyEl.getBoundingClientRect(); jx = r.left + r.width / 2; jy = r.top + r.height / 2;
      inp.joy.active = true; e.preventDefault();
    }, { passive: false });
  }
  addEventListener('touchstart', (e) => {
    if (!inp.enabled) return;
    for (const t of e.changedTouches) {
      if (t.identifier === joyId) continue;
      if (e.target && e.target.closest && e.target.closest('#ui, #loginOverlay, #modalOverlay, button, input, select')) continue;
      if (lookId === null) { lookId = t.identifier; tLx = t.clientX; tLy = t.clientY; }
    }
  }, { passive: true });
  addEventListener('touchmove', (e) => {
    for (const t of e.changedTouches) {
      if (t.identifier === joyId && knobEl) {
        let dx = t.clientX - jx, dy = t.clientY - jy;
        const d = Math.hypot(dx, dy);
        if (d > maxR) { dx *= maxR / d; dy *= maxR / d; }
        knobEl.style.transform = `translate(${dx}px,${dy}px)`;
        inp.joy.x = dx / maxR; inp.joy.y = dy / maxR;
        e.preventDefault();
      } else if (t.identifier === lookId && inp.enabled) {
        inp.look.dx += (t.clientX - tLx) * 1.45;
        inp.look.dy += (t.clientY - tLy) * 1.45;
        tLx = t.clientX; tLy = t.clientY;
      }
    }
  }, { passive: false });
  const endTouch = (e) => {
    for (const t of e.changedTouches) {
      if (t.identifier === joyId) {
        joyId = null; inp.joy.x = inp.joy.y = 0; inp.joy.active = false;
        if (knobEl) knobEl.style.transform = 'translate(0,0)';
      } else if (t.identifier === lookId) { lookId = null; }
    }
  };
  addEventListener('touchend', endTouch);
  addEventListener('touchcancel', endTouch);

  const jumpBtn = document.getElementById('jumpBtn');
  if (jumpBtn) jumpBtn.addEventListener('touchstart', (e) => { e.preventDefault(); inp.jump = true; }, { passive: false });
  const actBtn = document.getElementById('actBtn');
  if (actBtn) actBtn.addEventListener('touchstart', (e) => { e.preventDefault(); if (inp.onInteract) inp.onInteract(); }, { passive: false });

  return inp;
}
