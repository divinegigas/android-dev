// A stand-in for Playwright's headless Chromium, for machines where no browser can be installed.
// It runs the real game (every script from index.html, in order) in a Node "vm" with a fake page:
// a canvas whose drawing calls do nothing, fake Web Audio, localStorage, and animation frames that only
// advance when the test waits. Everything the game DOES runs for real (rules, menus, layout maths, every
// draw function's code), so crashes and broken flows show up; only the pixels are missing, so
// screenshot() saves nothing.
//
// Use it in place of playwright: NODOM=1 node tools/test/tafl-smoke.js /tmp/shots
// (the smoke tests pick it up through tools/test/browser.js), or require it directly:
//   const { chromium } = require('./nodom');
'use strict';
const fs = require('fs');
const path = require('path');
const vm = require('vm');
const { OfflineCtx, liveContext } = require('./webaudio-lite');

/** An object that accepts any property, call or `new` and returns more of itself (Web Audio, gradients...). */
function anything(name = 'any') {
  const store = Object.create(null);
  const target = function () {};
  const p = new Proxy(target, {
    get(t, k) {
      if (k === Symbol.toPrimitive) return () => 0;
      if (k === 'then') return undefined; // not a promise
      if (k === 'toString') return () => '[' + name + ']';
      if (k in store) return store[k];
      if (k === 'currentTime') return 0;
      if (k === 'value' || k === 'length' || k === 'sampleRate') return k === 'sampleRate' ? 44100 : 0;
      return p;
    },
    set(t, k, v) { store[k] = v; return true; },
    apply() { return p; },
    construct() { return anything(name); },
  });
  return p;
}

/** A 2D context: every method is a no-op, but the ones whose answer the game uses answer sensibly. */
function context2d(canvas) {
  const st = { font: '10px sans-serif', fillStyle: '#000', strokeStyle: '#000', globalAlpha: 1, lineWidth: 1, textAlign: 'start', textBaseline: 'alphabetic', globalCompositeOperation: 'source-over' };
  const stack = [];
  let calls = 0;
  const grad = () => ({ addColorStop() {} });
  const methods = {
    measureText(s) {
      const m = /(\d+(?:\.\d+)?)px/.exec(st.font); const px = m ? +m[1] : 10;
      const w = String(s).length * px * 0.56;
      return { width: w, actualBoundingBoxAscent: px * 0.75, actualBoundingBoxDescent: px * 0.2, actualBoundingBoxLeft: 0, actualBoundingBoxRight: w, fontBoundingBoxAscent: px * 0.8, fontBoundingBoxDescent: px * 0.2 };
    },
    createLinearGradient: grad, createRadialGradient: grad, createConicGradient: grad,
    createPattern: () => ({ setTransform() {} }),
    getImageData: (x, y, w, h) => ({ width: w, height: h, data: new Uint8ClampedArray(Math.max(1, w * h * 4)) }),
    createImageData: (w, h) => (typeof w === 'object' ? { width: w.width, height: w.height, data: new Uint8ClampedArray(w.width * w.height * 4) } : { width: w, height: h, data: new Uint8ClampedArray(w * h * 4) }),
    putImageData() {},
    save() { stack.push(Object.assign({}, st)); },
    restore() { const s = stack.pop(); if (s) Object.assign(st, s); },
    getTransform: () => ({ a: 1, b: 0, c: 0, d: 1, e: 0, f: 0 }),
    isPointInPath: () => false, isPointInStroke: () => false,
    getLineDash: () => [],
    drawImage(img) {
      if (img === undefined || img === null) throw new TypeError("Failed to execute 'drawImage': image is " + img);
      if (img.width === 0 || img.height === 0) throw new DOMException("Failed to execute 'drawImage': the image has no size (0 x 0)", 'InvalidStateError');
    },
  };
  return new Proxy({}, {
    get(t, k) {
      if (k === 'canvas') return canvas;
      if (k === '__calls') return calls;
      if (k in methods) return (...a) => { calls++; return methods[k](...a); };
      if (k in st) return st[k];
      if (typeof k === 'string' && /^[a-z]/.test(k)) return () => { calls++; };
      return undefined;
    },
    set(t, k, v) {
      if (typeof v === 'number' && !Number.isFinite(v) && (k === 'lineWidth' || k === 'globalAlpha')) return true; // browsers ignore these
      st[k] = v; return true;
    },
  });
}

class FakeCanvas {
  constructor(w = 300, h = 150) { this.width = w; this.height = h; this.style = {}; this._ctx = null; this.listeners = {}; }
  getContext(kind) { if (kind !== '2d') return null; return this._ctx || (this._ctx = context2d(this)); }
  addEventListener(k, f) { (this.listeners[k] = this.listeners[k] || []).push(f); }
  removeEventListener() {}
  getBoundingClientRect() { return { left: 0, top: 0, x: 0, y: 0, width: this.cssW || this.width, height: this.cssH || this.height, right: this.width, bottom: this.height }; }
  toDataURL() { return 'data:,'; }
  setPointerCapture() {} releasePointerCapture() {}
}

function makePage({ width, height, deviceScaleFactor }) {
  const errs = [], handlers = { pageerror: [], console: [] }, initScripts = [], exposed = [];
  const storage = new Map();
  // the page's clock runs at least as fast as real time, and every animation frame moves it on by >= 1/60 s,
  // so waiting 600 ms runs 36 frames of game time without really waiting (the computer still thinks in real time)
  let skew = 0, lastTs = 0;
  const clock = () => performance.now() + skew;
  let rafs = [], listeners = {}, docListeners = {}, gameCanvas = null, ctxObj = null;
  // page timers run on the page's clock: they fire as frames move time on (so a 600 ms timer fires after a
  // 600 ms wait, as it would in a browser)
  let timers = [], timerId = 0;
  const addTimer = (fn, ms, every, args) => { const id = ++timerId; timers.push({ id, at: clock() + Math.max(0, +ms || 0), fn, every: every ? Math.max(1, +ms || 0) : 0, args }); return id; };
  const dropTimer = id => { timers = timers.filter(t => t.id !== id); };
  const runTimers = () => {
    for (let guard = 0; guard < 1000; guard++) {
      const now = clock(), due = timers.filter(t => t.at <= now).sort((a, b) => a.at - b.at)[0];
      if (!due) return;
      if (due.every) due.at += due.every * Math.max(1, Math.ceil((now - due.at) / due.every)); else dropTimer(due.id);
      try { typeof due.fn === 'function' ? due.fn(...(due.args || [])) : null; } catch (e) { report(e); }
    }
  };
  const report = e => { const msg = e && e.message ? e.message : String(e); errs.push(msg); for (const f of handlers.pageerror) f({ message: msg, stack: e && e.stack }); };
  const localStorage = {
    getItem: k => (storage.has(k) ? storage.get(k) : null),
    setItem: (k, v) => storage.set(k, String(v)),
    removeItem: k => storage.delete(k),
    clear: () => storage.clear(),
    get length() { return storage.size; },
    key: i => [...storage.keys()][i] || null,
  };
  const session = new Map(), sessionStorage = { getItem: k => (session.has(k) ? session.get(k) : null), setItem: (k, v) => session.set(k, String(v)), removeItem: k => session.delete(k), clear: () => session.clear() };
  /** A brand new page (like loading the URL in a browser): fresh globals, same localStorage. */
  function fresh(hash) {
    rafs = []; listeners = {}; docListeners = {}; timers = [];
    // plain elements (an <input> for typing): enough to set a value, listen for keys and be removed
    const kids = [];
    const element = tag => {
      const el = { tagName: String(tag).toUpperCase(), style: {}, value: '', attrs: {}, on: {}, parentNode: null,
        appendChild(k) { k.parentNode = el; }, setAttribute(k, v) { el.attrs[k] = String(v); }, getAttribute: k => el.attrs[k],
        addEventListener(k, f) { (el.on[k] = el.on[k] || []).push(f); }, removeEventListener() {},
        dispatch(k, e) { (el.on[k] || []).forEach(f => f(Object.assign({ preventDefault() {} }, e))); },
        focus() { el.focused = true; }, blur() { el.focused = false; },
        remove() { const i = kids.indexOf(el); if (i >= 0) kids.splice(i, 1); el.parentNode = null; } };
      return el;
    };
    const body = { clientWidth: width, clientHeight: height, style: {}, appendChild(k) { if (!kids.includes(k)) kids.push(k); k.parentNode = body; } };
    gameCanvas = new FakeCanvas(width * deviceScaleFactor, height * deviceScaleFactor);
    gameCanvas.cssW = width; gameCanvas.cssH = height;
    const document = {
      hidden: false,
      body,
      documentElement: { style: {} },
      fonts: { ready: Promise.resolve(), load: () => Promise.resolve([]), check: () => true },
      createElement: k => (k === 'canvas' ? new FakeCanvas() : element(k)),
      getElementById: id => (id === 'game' ? gameCanvas : null),
      querySelector: q => kids.filter(k => k.tagName === String(q).toUpperCase()).pop() || null,
      addEventListener(k, f) { (docListeners[k] = docListeners[k] || []).push(f); },
      removeEventListener() {},
    };
    const location = { hash, href: 'file:///index.html' + hash };
    const win = {
      devicePixelRatio: deviceScaleFactor, innerWidth: width, innerHeight: height,
      addEventListener(k, f) { (listeners[k] = listeners[k] || []).push(f); },
      removeEventListener() {},
      dispatchEvent(e) { (listeners[e.type] || []).forEach(f => f(e)); return true; },
      AudioContext: function () { return liveContext(clock); },
      location,
    };
    const ctx = {
      console: { log: (...a) => console.log('[page]', ...a), warn: () => {}, info: () => {}, debug: () => {}, error: (...a) => { errs.push(a.join(' ')); for (const f of handlers.console) f({ type: () => 'error', text: () => a.join(' ') }); } },
      document, localStorage, sessionStorage, location, navigator: { vibrate: () => true, userAgent: 'nodom' },
      performance: { now: clock },
      requestAnimationFrame: f => { rafs.push(f); return rafs.length; },
      cancelAnimationFrame: () => {},
      setTimeout: (fn, ms, ...a) => addTimer(fn, ms, false, a), clearTimeout: dropTimer,
      setInterval: (fn, ms, ...a) => addTimer(fn, ms, true, a), clearInterval: dropTimer,
      getComputedStyle: () => ({ getPropertyValue: () => '0px' }),
      OfflineAudioContext: function (ch, len, rate) { return new OfflineCtx(ch, len, rate); },
      Path2D: function () { return { moveTo() {}, lineTo() {}, arc() {}, arcTo() {}, closePath() {}, rect() {}, bezierCurveTo() {}, quadraticCurveTo() {}, ellipse() {}, addPath() {}, roundRect() {} }; },
      Image: function () { return Object.assign(new FakeCanvas(0, 0), { complete: false }); },
      DOMException, Math, JSON, Date, Promise, Map, Set, WeakMap, Array, Object, String, Number, Boolean, Symbol, Error, TypeError, RangeError,
      Float32Array, Float64Array, Int32Array, Uint8Array, Uint8ClampedArray, Int8Array, Uint16Array, Int16Array, Uint32Array, BigInt, Proxy, Reflect, isNaN, isFinite, parseFloat, parseInt,
    };
    Object.assign(win, ctx);
    ctxObj = vm.createContext(ctx);
    ctx.window = new Proxy(win, { get: (t, k) => (k in t ? t[k] : ctxObj[k]), set: (t, k, v) => { t[k] = v; ctxObj[k] = v; return true; } });
    ctxObj.self = ctxObj.window; ctxObj.globalThis = ctxObj;
    for (const [k, v] of exposed) win[k] = ctxObj[k] = v;
  }
  const runFrames = n => {
    for (let i = 0; i < n; i++) {
      const want = lastTs + 1000 / 60;
      if (clock() < want) skew += want - clock();
      lastTs = clock();
      runTimers();
      const list = rafs.splice(0);
      for (const f of list) { try { f(lastTs); } catch (e) { report(e); } }
    }
  };
  const page = {
    on(k, f) { (handlers[k] = handlers[k] || []).push(f); },
    async addInitScript(fn) { initScripts.push(fn); },
    async goto(url) {
      const file = url.replace(/^file:\/\//, '').split('#')[0];
      fresh(url.includes('#') ? '#' + url.split('#')[1] : '');
      for (const fn of initScripts) { try { vm.runInContext(`(${fn.toString()})()`, ctxObj); } catch (e) { report(e); } }
      const dir = path.dirname(file), html = fs.readFileSync(file, 'utf8');
      for (const m of html.matchAll(/<script src="([^"]+)"><\/script>/g)) {
        const src = path.join(dir, m[1]);
        try { vm.runInContext(fs.readFileSync(src, 'utf8'), ctxObj, { filename: src }); } catch (e) { report(e); }
      }
      await Promise.resolve(); runFrames(2);
    },
    async reload() { throw new Error('nodom: reload is not supported; use goto'); },
    async evaluate(fn, arg) {
      let r;
      runFrames(1); // in a real browser the page keeps animating between the test's calls
      try {
        r = vm.runInContext(`(${fn.toString()})(${arg === undefined ? '' : JSON.stringify(arg)})`, ctxObj);
        if (r && typeof r.then === 'function') {
          // a promise that may wait on animation frames: keep frames coming until it settles
          let settled = false, val, err;
          r.then(v => { settled = true; val = v; }, e => { settled = true; err = e; });
          for (let i = 0; i < 60 * 600 && !settled; i++) { await new Promise(res => setImmediate(res)); if (!settled) runFrames(1); }
          if (!settled) throw new Error('nodom: evaluate() never settled');
          if (err) throw err;
          r = val;
        }
      } catch (e) { report(e); throw e; }
      return r === undefined ? undefined : JSON.parse(JSON.stringify(r));
    },
    async waitForFunction(fn, arg, opts = {}) {
      const until = clock() + (opts.timeout || 30000);
      for (;;) {
        const v = vm.runInContext(`(${fn.toString()})(${arg === undefined ? '' : JSON.stringify(arg)})`, ctxObj);
        if (v) return v;
        if (clock() > until) throw new Error('nodom: waitForFunction timed out');
        runFrames(1);
      }
    },
    async waitForTimeout(ms) { runFrames(Math.max(1, Math.round(ms / (1000 / 60)))); },
    async screenshot() { /* no pixels here */ },
    async close() {},
    keyboard: { async press(key) { for (const f of listeners.keydown || []) f({ key, preventDefault() {} }); } },
    _errors: errs,
    /** Puts a Node value on the page's window before its scripts run (e.g. a LAN transport). */
    _expose(name, value) { exposed.push([name, value]); },
    /** Lets Node's own events (sockets, timers) run while the page keeps animating. */
    async _idle(ms) { const end = Date.now() + ms; while (Date.now() < end) { await new Promise(r => setTimeout(r, 4)); runFrames(1); } },
  };
  return page;
}

const chromium = {
  async launch() {
    return {
      async newPage(opts = {}) { return makePage({ width: (opts.viewport || {}).width || 393, height: (opts.viewport || {}).height || 852, deviceScaleFactor: opts.deviceScaleFactor || 2 }); },
      async newContext(opts = {}) { const b = this; return { newPage: () => b.newPage(opts), close: async () => {} }; },
      async close() {},
    };
  },
};

module.exports = { chromium, anything, FakeCanvas };
