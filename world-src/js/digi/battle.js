// Real-time battle: Attack / Guard / Special (data move) / Dodge, with HP bars,
// the Vaccine-Virus-Data triangle, and an optional Auto mode.
// Damage numbers are game-balance values, not official stats.

export function createBattleUI({ $, SFX, onFinish }) {
  let B = null;
  let raf = 0, last = 0;

  function ensureControls() {
    if ($('bActions')) return;
    const wrap = document.createElement('div');
    wrap.id = 'bActions';
    wrap.innerHTML = `
      <div class="hp-row"><span id="bMyName"></span><div class="hp"><div id="bMyHp" class="hp-fill me"></div></div><span id="bMyHpTxt"></span></div>
      <div class="hp-row"><span id="bFoeName"></span><div class="hp"><div id="bFoeHp" class="hp-fill foe"></div></div><span id="bFoeHpTxt"></span></div>
      <div class="sp-row">Data charge <div class="hp"><div id="bCharge" class="hp-fill charge"></div></div></div>
      <div id="bLog" class="battle-log"></div>
      <div class="battle-actions">
        <button data-b="attack">Attack <small>(1)</small></button>
        <button data-b="guard">Guard <small>(2)</small></button>
        <button data-b="special">Special <small>(3)</small></button>
        <button data-b="dodge">Dodge <small>(4)</small></button>
        <button data-b="auto" id="bAuto">Auto: OFF</button>
      </div>
      <div class="battle-actions"><button data-b="flee">Flee</button></div>`;
    $('bResult').before(wrap);
    wrap.querySelectorAll('[data-b]').forEach((b) => { b.onclick = () => act(b.dataset.b); });
  }

  addEventListener('keydown', (e) => {
    if (!B || B.over) return;
    const t = e.target || document.activeElement;
    if (t && (t.tagName === 'INPUT' || t.tagName === 'TEXTAREA' || t.tagName === 'SELECT' || t.isContentEditable)) return;
    const map = { Digit1: 'attack', Digit2: 'guard', Digit3: 'special', Digit4: 'dodge' };
    if (map[e.code]) { e.preventDefault(); act(map[e.code]); }
  });

  function logLine(t) {
    B.log.unshift(t);
    B.log = B.log.slice(0, 4);
    $('bLog').innerHTML = B.log.map((l) => '<div>' + l + '</div>').join('');
  }

  function render() {
    $('bMyHp').style.width = Math.max(0, (B.myHp / B.myMax) * 100) + '%';
    $('bFoeHp').style.width = Math.max(0, (B.foeHp / B.foeMax) * 100) + '%';
    $('bMyHpTxt').textContent = Math.ceil(Math.max(0, B.myHp)) + '/' + B.myMax;
    $('bFoeHpTxt').textContent = Math.ceil(Math.max(0, B.foeHp)) + '/' + B.foeMax;
    $('bCharge').style.width = B.charge + '%';
  }

  function foeHit(mult, label) {
    let dmg = B.foeAtk * mult * (0.85 + Math.random() * 0.3);
    if (B.dodgeT > 0) { logLine(B.myName + ' dodged the attack!'); B.dodgeT = 0; return; }
    if (B.guard) { dmg *= 0.35; B.guard = false; logLine(B.myName + ' guarded!'); }
    B.myHp -= dmg;
    SFX.hit();
    logLine(B.foeName + ' hits for ' + Math.round(dmg) + '.');
  }

  function act(kind) {
    if (!B || B.over) return;
    if (kind === 'auto') { B.auto = !B.auto; $('bAuto').textContent = 'Auto: ' + (B.auto ? 'ON' : 'OFF'); return; }
    if (kind === 'flee') { end('flee'); return; }
    if (B.myCd > 0 && kind !== 'guard') return;
    if (kind === 'attack') {
      const dmg = B.myAtk * (0.85 + Math.random() * 0.3);
      B.foeHp -= dmg; B.charge = Math.min(100, B.charge + 22); B.myCd = 0.55;
      SFX.hit(); logLine(B.myName + ' attacks for ' + Math.round(dmg) + '.');
    } else if (kind === 'guard') {
      B.guard = true; B.charge = Math.min(100, B.charge + 8); logLine(B.myName + ' takes a guard stance.');
    } else if (kind === 'special') {
      if (B.charge < 100) { logLine('Data charge not full yet (' + Math.round(B.charge) + '%).'); return; }
      const dmg = B.myAtk * 2.4 * B.tri;
      B.foeHp -= dmg; B.charge = 0; B.myCd = 0.8;
      SFX.evolve(); logLine(B.myName + ' releases a ' + B.myAttr + ' data move for ' + Math.round(dmg) + '!');
    } else if (kind === 'dodge') {
      B.dodgeT = 0.6; B.myCd = 0.7; logLine(B.myName + ' readies a dodge.');
    }
    render();
    checkEnd();
  }

  function autoPick() {
    if (B.charge >= 100) return 'special';
    if (B.foeWindup > 0 && B.foeWindup < 0.45 && Math.random() < 0.6) return Math.random() < 0.5 ? 'guard' : 'dodge';
    return 'attack';
  }

  function checkEnd() {
    if (B.foeHp <= 0) end('win');
    else if (B.myHp <= 0) end('lose');
  }

  function end(result) {
    if (B.over) return;
    B.over = true;
    cancelAnimationFrame(raf);
    $('bActions').style.display = 'none';
    onFinish(result, B);
  }

  function loop(ts) {
    if (!B || B.over) return;
    const dt = Math.min(0.05, (ts - last) / 1000 || 0.016);
    last = ts;
    B.myCd = Math.max(0, B.myCd - dt);
    B.dodgeT = Math.max(0, B.dodgeT - dt);
    B.foeTimer -= dt;
    B.foeWindup = B.foeTimer;
    if (B.foeTimer <= 0) {
      B.foeTimer = B.foeInterval * (0.8 + Math.random() * 0.4);
      foeHit(1);
    }
    if (B.auto && B.myCd <= 0) act(autoPick());
    B.time += dt;
    if (B.time > 75) end(B.myHp / B.myMax >= B.foeHp / B.foeMax ? 'win' : 'lose');
    render();
    checkEnd();
    if (B && !B.over) raf = requestAnimationFrame(loop);
  }

  function start(cfg) {
    ensureControls();
    B = {
      ...cfg,
      myMax: cfg.myMax, foeMax: cfg.foeMax, myHp: cfg.myMax, foeHp: cfg.foeMax,
      charge: 30, guard: false, dodgeT: 0, myCd: 0,
      foeTimer: cfg.foeInterval, foeWindup: cfg.foeInterval,
      auto: !!cfg.auto, log: [], over: false, time: 0,
    };
    $('bActions').style.display = 'block';
    $('bAuto').textContent = 'Auto: ' + (B.auto ? 'ON' : 'OFF');
    $('bMyName').textContent = B.myName + ' [' + B.myAttr + ']';
    $('bFoeName').textContent = B.foeName + ' [' + B.foeAttr + ']';
    $('bResult').innerHTML = '';
    $('bClose').style.display = 'none';
    logLine('Fight! ' + B.triLabel + '. Keys 1-4 or tap the buttons.');
    render();
    last = performance.now();
    raf = requestAnimationFrame(loop);
  }

  return { start, isActive: () => !!B && !B.over, act };
}
