// Minimal fake DOM for the Node smoke test.
const els = new Map();
function el(tag) {
  const e = {
    tagName: (tag || 'div').toUpperCase(), style: {}, dataset: {}, children: [], textContent: '', innerHTML: '', value: '', src: '', className: '', width: 300, height: 150,
    classList: { s: new Set(), add(c) { this.s.add(c); }, remove(c) { this.s.delete(c); }, toggle(c, f) { f = f === undefined ? !this.s.has(c) : f; f ? this.s.add(c) : this.s.delete(c); return f; }, contains(c) { return this.s.has(c); } },
    listeners: {}, addEventListener(t, f) { (this.listeners[t] = this.listeners[t] || []).push(f); }, removeEventListener() {},
    appendChild(c) { this.children.push(c); c.parentNode = this; return c; },
    querySelector() { return this.children[0] || null; }, querySelectorAll() { return []; },
    getBoundingClientRect() { return { left: 0, top: 0, width: 100, height: 100 }; },
    click() { (this.listeners.click || []).forEach((f) => f({ target: this })); if (this.onclick) this.onclick(); },
    get offsetWidth() { return 0; }, get selectedOptions() { return [{ textContent: 'x' }]; },
    toDataURL() { return 'data:image/png;base64,'; },
    getContext() { return new Proxy({ measureText: () => ({ width: 40 }), createImageData: (w, h) => ({ data: new Uint8ClampedArray(w * h * 4) }) }, { get: (t, k) => (k in t ? t[k] : () => ({ addColorStop() {} })), set: () => true }); },
  };
  Object.defineProperty(e, 'innerHTML', { get() { return this._h || ''; }, set(v) { this._h = String(v); if (v === '') this.children = []; } });
  return e;
}
// buttons with data-act / data-train from the real template
const fs = await import('node:fs');
const tpl = fs.readFileSync('/workspace/digimon-raiser/world-src/template.html', 'utf8');
const actButtons = [...tpl.matchAll(/data-act="(\w+)"/g)].map((m) => { const b = el('button'); b.dataset.act = m[1]; return b; });
const trainButtons = [...tpl.matchAll(/data-train="(\w+)"/g)].map((m) => { const b = el('button'); b.dataset.train = m[1]; return b; });
globalThis.document = {
  body: el('body'),
  getElementById(id) { if (!els.has(id)) els.set(id, el('div')); return els.get(id); },
  createElement: el,
  querySelectorAll(sel) { const a = sel.includes('data-act') ? actButtons : sel.includes('data-train') ? trainButtons : []; a.find = Array.prototype.find; return a; },
  addEventListener() {}, hidden: false,
};
globalThis.window = globalThis;
globalThis.addEventListener = () => {};
globalThis.matchMedia = () => ({ matches: true });
globalThis.Image = class { constructor() { this.width = 36; this.height = 36; } set src(v) { this._s = v; setTimeout(() => this.onload && this.onload(), 0); } get src() { return this._s; } };
const store = {};
globalThis.localStorage = { getItem: (k) => store[k] ?? null, setItem: (k, v) => { store[k] = String(v); } };
globalThis.confirm = () => true;
