/* Encadré. — configurateur d'encadrement.
   Aperçu dessiné sur un canvas, à l'échelle réelle (1 cm = S pixels).
   Les tissus et les cadres viennent du catalogue (js/catalogue.js). */
(function () {
  'use strict';

  var CFG = window.ENCADRE_CONFIG || {};
  var ADMIN = /[?&]admin\b/.test(location.search) || location.hash === '#admin';
  var $ = function (s) { return document.querySelector(s); };
  var stage = $('#stage'), cv = $('#cv'), ctx = cv.getContext('2d');

  var COUNTS = [1, 2, 4];   /* 4 photos maximum ; pas d'option à 3 photos */
  var ARR = { 1: [[1, 1]], 2: [[2, 1], [1, 2]], 3: [[3, 1], [1, 3]], 4: [[2, 2], [4, 1], [1, 4]], 6: [[3, 2], [2, 3], [6, 1], [1, 6]] };
  var MIN_MARGIN = 0.3;   /* marge minimale entre une ouverture et le bord visible du cadre (cm) */
  var FIT_MARGIN = 1;     /* marge laissée à l'ajustement automatique des ouvertures (cm) */
  var PHOTOS = [{ label: '10 × 15 cm', a: 10, b: 15 }, { label: '7,5 × 10 cm', a: 7.5, b: 10 }, { label: '5 × 3,7 cm', a: 3.7, b: 5 }];   /* dimensions photo proposées (cm, petit côté puis grand côté) */
  var DEFAULT_SIZES = [[21, 30], [26, 26]];   /* dimensions de repli, si la feuille « cadres » n'en indique pas */
  var SIZES = DEFAULT_SIZES;   /* dimensions extérieures proposées (cm) : celles de la feuille « cadres » */
  var DEFAULT_FRAMES = [
    { id: 'noir', name: 'Noir mat', finish: 'noir', color: '', profile: 1.5 },
    { id: 'chene', name: 'Chêne clair', finish: 'chene', color: '', profile: 2 }
  ];

  var state = {
    frames: DEFAULT_FRAMES, frameId: 'noir', finish: 'noir', fcolor: '',
    fw: 1.5, W: 26, H: 26, mw: 26, mh: 26,
    count: 1, ow: 10, oh: 7.5, gap: 2, autoOpen: false,
    mat: 'white', matChosen: false, ok: { frame: false, size: false, photo: false, count: false, orient: false }, coll: 'all', fabrics: [], source: '',
    selected: 0, slots: [], off: [], mode: 'window', showHandles: false, hover: false, measure: false, guides: null, dl: null
  };

  /* ---------- utilitaires ---------- */
  function rng(seed) { var s = seed >>> 0; return function () { s = (s * 1664525 + 1013904223) >>> 0; return s / 4294967296; }; }
  var nf = new Intl.NumberFormat('fr-FR', { maximumFractionDigits: 1 });
  function fmt(v) { v = Math.round(v * 10) / 10; return nf.format(v === 0 ? 0 : v); }
  function clamp(v, a, b) { return Math.max(a, Math.min(b, v)); }
  function num(v, def) { v = Number(v); return isFinite(v) ? v : def; }
  function r1(v) { return Math.round(v * 10) / 10; }
  function newCanvas(w, h) { var c = document.createElement('canvas'); c.width = Math.max(1, Math.round(w)); c.height = Math.max(1, Math.round(h)); return c; }
  function esc(s) { return String(s).replace(/[&<>"']/g, function (c) { return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]; }); }
  function cssVar(n, d) { return getComputedStyle(document.documentElement).getPropertyValue(n).trim() || d; }
  function defaultOpen(W, H, P) {
    var iw = W - 2 * P, ih = H - 2 * P;
    return { ow: Math.max(1, Math.round(iw * 0.7 * 2) / 2), oh: Math.max(1, Math.round(ih * 0.7 * 2) / 2) };
  }

  /* ---------- photos d'exemple ---------- */
  function grain(g, w, h, n, seed) {
    var r = rng(seed);
    for (var i = 0; i < n; i++) { g.fillStyle = r() < 0.5 ? 'rgba(0,0,0,0.07)' : 'rgba(255,255,255,0.07)'; g.fillRect(r() * w, r() * h, 1.4, 1.4); }
  }
  function lin(g, x0, y0, x1, y1, stops) {
    var gr = g.createLinearGradient(x0, y0, x1, y1);
    stops.forEach(function (s) { gr.addColorStop(s[0], s[1]); });
    return gr;
  }
  var SAMPLE = null;   /* photo d'exemple fournie (js/sample.js), chargée avant le démarrage */
  function loadSample(done) {
    if (!window.ENCADRE_SAMPLE) { done(); return; }
    var im = new Image();
    im.onload = function () { SAMPLE = im; done(); }; im.onerror = function () { done(); };
    im.src = window.ENCADRE_SAMPLE;
  }
  function makeSample(i) {
    if (SAMPLE) return SAMPLE;
    var v = i % 6, c, g, W, H, k, t;
    if (v === 0 || v === 2 || v === 4) { W = 600; H = 900; } else { W = 900; H = 600; }
    c = newCanvas(W, H); g = c.getContext('2d');
    if (v === 0) {
      g.fillStyle = lin(g, 0, 0, 0, H * 0.5, [[0, '#8e8e8e'], [1, '#d9d9d9']]); g.fillRect(0, 0, W, H);
      g.fillStyle = lin(g, 0, H * 0.42, 0, H * 0.72, [[0, '#4d4d4d'], [1, '#8a8a8a']]); g.fillRect(0, H * 0.42, W, H * 0.3);
      for (k = 0; k < 40; k++) { g.fillStyle = 'rgba(255,255,255,' + (0.05 + (k % 5) * 0.03) + ')'; g.fillRect((k * 97) % W, H * 0.44 + (k * 13) % (H * 0.26), 60 + (k * 31) % 120, 2); }
      g.fillStyle = lin(g, 0, H * 0.7, 0, H, [[0, '#b9b9b9'], [1, '#7c7c7c']]); g.fillRect(0, H * 0.7, W, H * 0.3);
      g.fillStyle = '#1b1b1b'; g.fillRect(W * 0.40, H * 0.58, 26, 96); g.fillRect(W * 0.52, H * 0.59, 28, 90);
      g.beginPath(); g.arc(W * 0.40 + 13, H * 0.565, 14, 0, 7); g.arc(W * 0.52 + 14, H * 0.575, 14, 0, 7); g.fill();
    } else if (v === 1) {
      g.fillStyle = lin(g, 0, 0, 0, H * 0.5, [[0, '#5f97cf'], [1, '#d3e3ee']]); g.fillRect(0, 0, W, H);
      g.fillStyle = '#8795a3'; g.fillRect(0, H * 0.42, W, H * 0.06);
      g.fillStyle = lin(g, 0, H * 0.46, 0, H * 0.7, [[0, '#2f78b8'], [1, '#1d5f9c']]); g.fillRect(0, H * 0.47, W, H * 0.25);
      g.fillStyle = lin(g, 0, H * 0.7, 0, H, [[0, '#b98e5f'], [1, '#9a6f45']]); g.fillRect(0, H * 0.7, W, H * 0.3);
      g.fillStyle = '#6f6a62'; g.fillRect(0, H * 0.66, W, H * 0.06);
      g.fillStyle = '#2d4a2e'; g.beginPath(); g.moveTo(W * 0.9, H * 0.7); g.lineTo(W * 0.96, H * 0.34); g.lineTo(W, H * 0.7); g.fill();
      g.fillStyle = '#8b5a3c'; g.fillRect(W * 0.27, H * 0.6, 10, 60); g.fillRect(W * 0.38, H * 0.6, 10, 60);
    } else if (v === 2) {
      g.fillStyle = lin(g, 0, 0, 0, H, [[0, '#f0eee6'], [1, '#dad7cb']]); g.fillRect(0, 0, W, H);
      g.fillStyle = 'rgba(0,0,0,0.12)'; g.beginPath(); g.ellipse(W / 2, H * 0.84, W * 0.3, 22, 0, 0, 7); g.fill();
      g.fillStyle = '#a69f8f';
      g.beginPath(); g.moveTo(W * 0.28, H * 0.22); g.lineTo(W * 0.72, H * 0.22); g.lineTo(W * 0.64, H * 0.44); g.lineTo(W * 0.36, H * 0.44); g.closePath(); g.fill();
      g.fillRect(W * 0.32, H * 0.4, W * 0.07, H * 0.44); g.fillRect(W * 0.61, H * 0.4, W * 0.07, H * 0.44); g.fillRect(W * 0.46, H * 0.42, W * 0.08, H * 0.4);
      g.fillStyle = 'rgba(255,255,255,0.16)'; g.fillRect(W * 0.3, H * 0.23, W * 0.4, 10);
    } else if (v === 3) {
      g.fillStyle = lin(g, 0, 0, 0, H, [[0, '#3d3a6b'], [0.5, '#c8697d'], [0.78, '#f0a45d'], [1, '#f6d189']]); g.fillRect(0, 0, W, H);
      g.fillStyle = '#fbe3a6'; g.beginPath(); g.arc(W * 0.62, H * 0.62, 56, 0, 7); g.fill();
      g.fillStyle = '#2b2740'; g.beginPath(); g.moveTo(0, H); g.lineTo(0, H * 0.78); g.quadraticCurveTo(W * 0.25, H * 0.62, W * 0.5, H * 0.8); g.quadraticCurveTo(W * 0.78, H * 0.66, W, H * 0.76); g.lineTo(W, H); g.fill();
    } else if (v === 4) {
      g.fillStyle = lin(g, 0, 0, 0, H, [[0, '#cfdac0'], [1, '#6f8a62']]); g.fillRect(0, 0, W, H);
      for (t = 0; t < 14; t++) { g.fillStyle = 'rgba(40,58,36,' + (0.25 + (t % 4) * 0.12) + ')'; g.fillRect((t * 53) % W, 0, 8 + (t % 3) * 6, H); }
      g.fillStyle = 'rgba(255,255,255,0.14)'; g.beginPath(); g.moveTo(W * 0.1, 0); g.lineTo(W * 0.3, 0); g.lineTo(W * 0.62, H); g.lineTo(W * 0.4, H); g.fill();
    } else {
      g.fillStyle = lin(g, 0, 0, 0, H, [[0, '#f2d7b4'], [1, '#e8b988']]); g.fillRect(0, 0, W, H);
      g.fillStyle = '#d29a68'; g.beginPath(); g.moveTo(0, H); g.lineTo(0, H * 0.6); g.quadraticCurveTo(W * 0.3, H * 0.4, W * 0.6, H * 0.62); g.quadraticCurveTo(W * 0.85, H * 0.74, W, H * 0.58); g.lineTo(W, H); g.fill();
      g.fillStyle = '#b57b4c'; g.beginPath(); g.moveTo(0, H); g.lineTo(0, H * 0.82); g.quadraticCurveTo(W * 0.4, H * 0.66, W * 0.75, H * 0.86); g.lineTo(W, H * 0.8); g.lineTo(W, H); g.fill();
    }
    grain(g, W, H, 5000, 40 + i);
    return c;
  }
  function slot(i) { if (!state.slots[i]) state.slots[i] = { img: makeSample(i), name: '', sample: true, ox: 0, oy: 0 }; return state.slots[i]; }
  function winOff(i) { if (!state.off[i]) state.off[i] = { x: 0, y: 0 }; return state.off[i]; }

  /* ---------- textures ---------- */
  function weave(g, w, h, seed, strength, short) {
    var r = rng(seed), n = Math.round(w * h / (short ? 140 : 80));
    for (var i = 0; i < n; i++) {
      var horiz = r() < 0.5, x = r() * w, y = r() * h, len = short ? 3 + r() * 10 : 6 + r() * 38;
      g.fillStyle = r() < 0.5 ? 'rgba(45,32,12,' + (0.03 + r() * strength) + ')' : 'rgba(255,255,255,' + (0.04 + r() * strength) + ')';
      if (horiz) g.fillRect(x, y, len, 1); else g.fillRect(x, y, 1, len);
    }
  }
  var woodCache = {};
  function isDark(hex) {
    var m = /^#?([0-9a-f]{2})([0-9a-f]{2})([0-9a-f]{2})$/i.exec(hex || '');
    if (!m) return false;
    return (0.299 * parseInt(m[1], 16) + 0.587 * parseInt(m[2], 16) + 0.114 * parseInt(m[3], 16)) < 90;
  }
  function frameDark() { return state.finish === 'noir' || state.finish === 'noyer' || (state.finish !== 'chene' && isDark(state.fcolor)); }
  function wood(finish, color) {
    var ck = finish + '|' + color;
    if (woodCache[ck]) return woodCache[ck];
    var c = newCanvas(1600, 200), g = c.getContext('2d'), r = rng(finish === 'chene' ? 7 : finish === 'noyer' ? 5 : 11), i, y, x, len;
    if (finish === 'chene') {
      g.fillStyle = '#d8b98a'; g.fillRect(0, 0, 1600, 200);
      for (i = 0; i < 14; i++) { g.fillStyle = 'rgba(' + (r() < 0.5 ? '150,105,55' : '246,222,178') + ',' + (0.06 + r() * 0.1) + ')'; g.fillRect(0, r() * 200, 1600, 10 + r() * 40); }
      for (i = 0; i < 440; i++) {
        y = r() * 200; x = r() * 1600; len = 120 + r() * 700;
        g.strokeStyle = 'rgba(120,80,40,' + (0.05 + r() * 0.16) + ')'; g.lineWidth = 0.5 + r() * 1.4;
        g.beginPath(); g.moveTo(x, y); g.bezierCurveTo(x + len * 0.3, y + (r() - 0.5) * 5, x + len * 0.7, y + (r() - 0.5) * 5, x + len, y + (r() - 0.5) * 3); g.stroke();
      }
    } else if (finish === 'noyer') {
      /* noyer : brun chaud, veinage sombre irrégulier, zones plus claires et plus foncées */
      g.fillStyle = '#764f31'; g.fillRect(0, 0, 1600, 200);
      for (i = 0; i < 26; i++) { g.fillStyle = 'rgba(' + (r() < 0.55 ? '58,34,18' : '160,112,70') + ',' + (0.12 + r() * 0.22) + ')'; g.fillRect(0, r() * 200, 1600, 10 + r() * 55); }
      for (i = 0; i < 560; i++) {
        y = r() * 200; x = r() * 1600; len = 70 + r() * 520;
        g.strokeStyle = 'rgba(' + (r() < 0.82 ? '34,19,9' : '176,130,88') + ',' + (0.07 + r() * 0.22) + ')'; g.lineWidth = 0.5 + r() * 1.7;
        g.beginPath(); g.moveTo(x, y); g.bezierCurveTo(x + len * 0.3, y + (r() - 0.5) * 14, x + len * 0.7, y + (r() - 0.5) * 14, x + len, y + (r() - 0.5) * 6); g.stroke();
      }
      for (i = 0; i < 320; i++) { y = r() * 200; x = r() * 1600; g.fillStyle = 'rgba(30,17,8,' + (0.10 + r() * 0.22) + ')'; g.fillRect(x, y, 6 + r() * 26, 0.8 + r() * 1.1); }
    } else if (finish === 'noir') {
      g.fillStyle = '#1d1c1b'; g.fillRect(0, 0, 1600, 200);
      for (i = 0; i < 260; i++) {
        y = r() * 200; x = r() * 1600; len = 100 + r() * 600;
        g.strokeStyle = 'rgba(255,255,255,' + (0.012 + r() * 0.025) + ')'; g.lineWidth = 0.6 + r();
        g.beginPath(); g.moveTo(x, y); g.lineTo(x + len, y + (r() - 0.5) * 2); g.stroke();
      }
    } else {
      g.fillStyle = color || '#8b7355'; g.fillRect(0, 0, 1600, 200);
      var dk = isDark(color);
      for (i = 0; i < 220; i++) {
        y = r() * 200; x = r() * 1600; len = 100 + r() * 600;
        g.strokeStyle = dk ? 'rgba(255,255,255,' + (0.02 + r() * 0.04) + ')' : 'rgba(60,40,20,' + (0.03 + r() * 0.07) + ')'; g.lineWidth = 0.6 + r();
        g.beginPath(); g.moveTo(x, y); g.lineTo(x + len, y + (r() - 0.5) * 2); g.stroke();
      }
    }
    woodCache[ck] = c;
    return c;
  }
  var paperCache = {};
  function paperPattern(g, color, u, ox, oy) {
    var tile = paperCache[color];
    if (!tile) {
      tile = paperCache[color] = newCanvas(192, 192);
      var tg = tile.getContext('2d'); tg.fillStyle = color; tg.fillRect(0, 0, 192, 192); weave(tg, 192, 192, 9, 0.035, true);
    }
    var pat = g.createPattern(tile, 'repeat'), k = Math.max(1, u * 0.7);
    if (pat && pat.setTransform) { try { pat.setTransform(new DOMMatrix([k, 0, 0, k, ox, oy])); } catch (e) { /* origine par défaut */ } }
    return pat || color;
  }

  /* ---------- tissus ---------- */
  function drawCover(g, img, x, y, w, h) {
    var iw = img.naturalWidth || img.width, ih = img.naturalHeight || img.height;
    var da = w / h, ia = iw / ih, sw = iw, sh = ih, sx = 0, sy = 0;
    if (ia > da) { sw = ih * da; sx = (iw - sw) / 2; } else { sh = iw / da; sy = (ih - sh) / 2; }
    g.drawImage(img, sx, sy, sw, sh, x, y, w, h);
  }
  /* À l'échelle réelle : realW = largeur en cm de la zone photographiée. Sans cette valeur, ou si l'image ne couvre pas la zone, l'image est étalée sur toute la zone. */
  function fabricCovers(f, wcm, hcm) {
    var iw = f.img.naturalWidth, ih = f.img.naturalHeight;
    return f.realW > 0 && wcm <= f.realW + 1e-6 && hcm <= f.realW * ih / iw + 1e-6;
  }
  function drawFabric(g, f, x, y, w, h, wcm, hcm) {
    if (fabricCovers(f, wcm, hcm)) {
      var iw = f.img.naturalWidth, ih = f.img.naturalHeight, k = iw / f.realW, sw = wcm * k, sh = hcm * k;
      g.drawImage(f.img, (iw - sw) / 2, (ih - sh) / 2, sw, sh, x, y, w, h);
    } else drawCover(g, f.img, x, y, w, h);
  }
  function fabricById(id) { for (var i = 0; i < state.fabrics.length; i++) if (state.fabrics[i].id === id) return state.fabrics[i]; return null; }
  function ensureFabric(f) {
    if (f.status === 'ready') return Promise.resolve(f);
    if (f.promise) return f.promise;
    f.status = 'loading';
    f.promise = new Promise(function (res, rej) {
      var im = new Image();
      im.crossOrigin = 'anonymous';
      im.onload = function () { f.img = im; f.status = 'ready'; res(f); };
      im.onerror = function () { f.status = 'failed'; f.promise = null; rej(new Error('image')); };
      im.src = f.src;
    });
    return f.promise;
  }
  function matSpec() {
    var f = fabricById(state.mat);
    if (f) return f.status === 'ready' ? { fab: f, core: '#f1eee5' } : { color: '#e7e1d5', core: '#f1eee5' };
    return { color: '#f4f1ea', core: '#f7f5ee' };
  }
  function matLabel() {
    var f = fabricById(state.mat);
    return f ? f.name + (f.collection ? ' (' + f.collection + ')' : '') : 'Passe-partout sans tissu';
  }
  function frameName() {
    for (var i = 0; i < state.frames.length; i++) if (state.frames[i].id === state.frameId) return state.frames[i].name;
    return 'Cadre';
  }

  /* ---------- prix ---------- */
  /* Prix d'une création = prix du cadre (couleur + dimension, feuille « cadres ») + supplément du nombre de photos (feuille « options »)
     + supplément du tissu (feuille « tissus »). Sans aucun prix dans la feuille « cadres », rien n'est affiché. */
  function photoSup(n) { var o = state.options && state.options.photos; return (o && typeof o[String(n)] === 'number') ? o[String(n)] : 0; }
  function photoSupMin() { return Math.min.apply(null, COUNTS.map(photoSup)); }
  function money(n) {
    var r = Math.round(n * 100) / 100, t = (Math.abs(r - Math.round(r)) < 0.001 ? String(Math.round(r)) : r.toFixed(2)).replace('.', ',');
    return t + '\u00a0' + (CFG.devise || '€');
  }
  function hasPrice(v) { return v && v.price !== null && v.price !== undefined; }
  function curFrame() { for (var i = 0; i < state.frames.length; i++) if (state.frames[i].id === state.frameId) return state.frames[i]; return null; }
  function frameChosen() { return state.ok.frame || state.frames.length < 2; }
  /* Variante (prix, stock) d'un cadre pour une dimension « 21x30 » ; sans tableau de variantes (ancien format), tout est permis. */
  function variantOf(fr, key) {
    if (!fr) return null;
    if (!fr.variants) return { price: null, inStock: fr.inStock !== false };
    return fr.variants[key] || fr.variants['*'] || null;
  }
  function variantOk(fr, key) { var v = variantOf(fr, key); return !!v && v.inStock !== false; }
  function anyFrameOk(key) { return state.frames.some(function (f) { return f.inStock !== false && variantOk(f, key); }); }
  /* Prix d'une dimension : pour le cadre choisi, sinon le plus bas des cadres en stock (from = « dès »). */
  function sizePrice(key) {
    var list = frameChosen() ? [curFrame()] : state.frames.filter(function (f) { return f.inStock !== false; }), ps = [];
    list.forEach(function (f) { var v = variantOf(f, key); if (v && v.inStock !== false && hasPrice(v)) ps.push(v.price); });
    if (!ps.length) return null;
    var lo = Math.min.apply(null, ps), hi = Math.max.apply(null, ps);
    return { p: lo, from: hi - lo > 0.001 };
  }
  function allKeys() { return SIZES.map(function (d) { return d[0] + 'x' + d[1]; }); }
  function minPriceAll() {
    var m = null;
    state.frames.forEach(function (f) { if (f.inStock === false) return; allKeys().concat(['*']).forEach(function (k) { var v = f.variants && f.variants[k]; if (v && v.inStock !== false && hasPrice(v) && (m === null || v.price < m)) m = v.price; }); });
    return m;
  }
  /* { exact, frame, photos, fabric, total } : exact = cadre, dimension, nombre de photos et tissu choisis ; sinon « à partir de » le plus bas prix possible. */
  function totals() {
    if (!state.priced) return null;
    var f = fabricById(state.mat), sup = (state.matChosen && f && f.price > 0) ? f.price : 0, ph = state.ok.count ? photoSup(state.count) : photoSupMin(), v;
    if (frameChosen() && state.ok.size) {
      v = variantOf(curFrame(), sizeKey());
      if (!hasPrice(v)) return null;
      return { exact: !!(state.ok.count && state.matChosen), frame: v.price, photos: ph, fabric: sup, total: v.price + ph + sup };
    }
    var keys = state.ok.size ? [sizeKey()] : allKeys().concat(['*']), frs = frameChosen() ? [curFrame()] : state.frames.filter(function (x) { return x.inStock !== false; }), m = null;
    frs.forEach(function (fr) { keys.forEach(function (k) { v = fr && fr.variants && fr.variants[k]; if (v && v.inStock !== false && hasPrice(v) && (m === null || v.price < m)) m = v.price; }); });
    return m === null ? null : { exact: false, total: m + ph + sup };
  }
  function syncPrice() {
    var t = totals(), txt = t ? (t.exact ? '' : 'dès ') + money(t.total) : '';
    /* Le prix est dans le bouton « Suivant » et dans le résumé ; plus de pastille de prix sur l'aperçu (tous écrans). */
    document.querySelectorAll('.wiz-next .nx-p').forEach(function (e) { if (e.textContent !== txt) e.textContent = txt; e.hidden = !txt; });
    var old = $('#pricePill'); if (old) old.remove();   /* retire l'ancienne pastille si elle est encore dans la page */
  }
  /* Si la dimension actuelle n'existe pas (ou plus en stock) pour la couleur de cadre choisie, on passe à la première qui existe. */
  function ensureSize() {
    var fr = curFrame(), k = sizeKey();
    if (allKeys().indexOf(k) >= 0 && (!fr || variantOk(fr, k))) return false;
    var cand = SIZES.filter(function (d) { return !fr || variantOk(fr, d[0] + 'x' + d[1]); });
    var alt = cand.filter(function (d) { return fitsSize(state.count, d); })[0] || cand[0];
    if (!alt) return false;
    var sd = sizeDims(alt), old = fmt(num(state.W, 21)) + ' × ' + fmt(num(state.H, 30)) + ' cm';
    state.W = sd[0]; state.H = sd[1]; state.mw = sd[0]; state.mh = sd[1]; state.off = [];
    state.slots.forEach(function (sl) { if (sl) { sl.ox = 0; sl.oy = 0; } });
    if (state.ok.size) state.adjMsg = 'La dimension ' + old + ' n’est pas proposée pour ce cadre : elle passe à ' + fmt(sd[0]) + ' × ' + fmt(sd[1]) + ' cm.';
    return true;
  }

  /* ---------- mise en page en cm ---------- */
  /* Les coordonnées des ouvertures sont en cm depuis le coin haut-gauche du passe-partout (sa taille extérieure). */
  function computeLayout() {
    var fwid = clamp(num(state.fw, 1.5), 0.3, 10);
    var FW = clamp(num(state.W, 21), 2 * fwid + 3, 200);
    var FH = clamp(num(state.H, 30), 2 * fwid + 3, 200);
    var iw = FW - 2 * fwid, ih = FH - 2 * fwid;
    var MW = clamp(num(state.mw, FW), 3, 200), MH = clamp(num(state.mh, FH), 3, 200);
    var rw = clamp(num(state.ow, 12), 1, 190), rh = clamp(num(state.oh, 18), 1, 190);
    var gap = clamp(num(state.gap, 2), 0, 50);
    var insX = Math.max(0, (MW - iw) / 2), insY = Math.max(0, (MH - ih) / 2);
    var edgeX = insX + MIN_MARGIN, edgeY = insY + MIN_MARGIN;
    var availW = Math.max(1, MW - 2 * (insX + FIT_MARGIN)), availH = Math.max(1, MH - 2 * (insY + FIT_MARGIN));
    var best = null;
    ARR[state.count].forEach(function (a) {
      var c = a[0], r = a[1];
      var kx = (availW - (c - 1) * gap) / (c * rw), ky = (availH - (r - 1) * gap) / (r * rh);
      var cand = { c: c, r: r, k: Math.min(1, kx, ky), ar: Math.abs(Math.log((c * rw) / (r * rh)) - Math.log(availW / availH)) };
      if (!best) { best = cand; return; }
      var cf = cand.k >= 0.999, bf = best.k >= 0.999;
      if (cf && !bf) best = cand;
      else if (cf === bf) { if (cf ? cand.ar < best.ar : cand.k > best.k) best = cand; }
    });
    var k = Math.max(best.k, 0.05), uw = rw * k, uh = rh * k;
    var bw = best.c * uw + (best.c - 1) * gap, bh = best.r * uh + (best.r - 1) * gap;
    var x0 = (MW - bw) / 2, y0 = (MH - bh) / 2, open = [], i, col, row;
    for (i = 0; i < state.count; i++) {
      col = i % best.c; row = Math.floor(i / best.c);
      var bx = x0 + col * (uw + gap), by = y0 + row * (uh + gap);
      var rx0 = edgeX - bx, rx1 = (MW - edgeX - uw) - bx, ry0 = edgeY - by, ry1 = (MH - edgeY - uh) - by;
      if (rx0 > rx1) { rx0 = 0; rx1 = 0; }
      if (ry0 > ry1) { ry0 = 0; ry1 = 0; }
      var of = winOff(i);
      open.push({ x: bx + clamp(of.x, rx0, rx1), y: by + clamp(of.y, ry0, ry1), w: uw, h: uh, rx0: rx0, rx1: rx1, ry0: ry0, ry1: ry1, bx: bx, by: by, col: col, row: row });
    }
    return { fw: FW, fh: FH, fwid: fwid, iw: iw, ih: ih, mw: MW, mh: MH, open: open, k: k, rw: rw, rh: rh, gap: gap, cols: best.c, rows: best.r, edgeX: edgeX, edgeY: edgeY };
  }
  /* La photo couvre toute l'ouverture ; le décalage (ox, oy) règle le cadrage. */
  function photoRect(i, op) {
    var s = slot(i), im = s.img, k = Math.max(op.w / im.width, op.h / im.height), pw = im.width * k, ph = im.height * k;
    var mx = (pw - op.w) / 2, my = (ph - op.h) / 2, ox = clamp(s.ox, -mx, mx), oy = clamp(s.oy, -my, my);
    return { x: op.x + (op.w - pw) / 2 + ox, y: op.y + (op.h - ph) / 2 + oy, w: pw, h: ph, mx: mx, my: my };
  }
  function cropRect(s, pw, ph) {
    var im = s.img, da = pw / ph, ia = im.width / im.height, sw = im.width, sh = im.height;
    if (ia > da) sw = im.height * da; else sh = im.width / da;
    return { sx: (im.width - sw) / 2, sy: (im.height - sh) / 2, sw: sw, sh: sh };
  }

  /* ---------- dessin de la scène (aperçu et export) ---------- */
  var hits = [], handles = [], raf = 0, selGeo = null;
  /* Zoom de l'aperçu (plein écran seulement) : k = grossissement, px / py = décalage en pixels du canvas. */
  var view = { k: 1, px: 0, py: 0 }, ZMAX = 5, cueDone = false, hasMoved = false;   /* hasMoved : dès le premier déplacement, l'icône de placement disparaît (elle cacherait la photo) */
  function wizCue() { return typeof wiz !== 'undefined' && wiz.on && !fsOn && !cueDone && !!wiz.steps[wiz.i] && wiz.steps[wiz.i].classList.contains('place'); }
  function baseScale(W0, H0, dpr, L) { return Math.max(1, Math.min((W0 - 116 * dpr) / L.fw, (H0 - 108 * dpr) / L.fh)); }
  function clampView(W0, H0, S0, L, dpr) {
    view.k = Math.max(1, Math.min(ZMAX, view.k));
    if (view.k <= 1.0001) { view.k = 1; view.px = 0; view.py = 0; return; }
    var mx = Math.max(0, (L.fw * S0 * view.k - W0) / 2 + 70 * dpr), my = Math.max(0, (L.fh * S0 * view.k - H0) / 2 + 70 * dpr);
    view.px = Math.max(-mx, Math.min(mx, view.px)); view.py = Math.max(-my, Math.min(my, view.py));
  }
  function requestRender() { if (!raf) raf = requestAnimationFrame(render); }
  function polyFill(g, pts) { g.beginPath(); g.moveTo(pts[0][0], pts[0][1]); for (var i = 1; i < pts.length; i++) g.lineTo(pts[i][0], pts[i][1]); g.closePath(); }
  function rectPath(x, y, w, h) { var p = new Path2D(); p.rect(x, y, w, h); return p; }
  function innerShadow(g, hole, b, o) {
    var p = new Path2D(); p.rect(b.x - 300, b.y - 300, b.w + 600, b.h + 600); p.addPath(hole);
    g.save(); g.shadowColor = o.color; g.shadowBlur = o.blur; g.shadowOffsetX = o.dx; g.shadowOffsetY = o.dy;
    g.fillStyle = '#000'; g.fill(p, 'evenodd'); g.restore();
  }

  function drawScene(g, W0, H0, S, u, o) {
    var L = computeLayout(), w = L.fw, h = L.fh, dark = frameDark();
    var FWp = w * S, FHp = h * S, fx = (W0 - FWp) / 2 + (o.panX || 0), fy = (H0 - FHp) / 2 + (o.panY || 0), fwp = L.fwid * S;
    g.setTransform(1, 0, 0, 1, 0, 0);
    g.imageSmoothingEnabled = true; g.imageSmoothingQuality = 'high';

    /* mur */
    g.fillStyle = o.wall; g.fillRect(0, 0, W0, H0);
    var wg = g.createRadialGradient(W0 * 0.25, 0, 0, W0 * 0.25, 0, Math.max(W0, H0));
    wg.addColorStop(0, 'rgba(255,255,255,0.20)'); wg.addColorStop(1, 'rgba(60,40,20,0.05)');
    g.fillStyle = wg; g.fillRect(0, 0, W0, H0);

    /* ombre portée */
    g.save(); g.shadowColor = 'rgba(60,40,20,0.30)'; g.shadowBlur = 26 * u; g.shadowOffsetY = 12 * u; g.shadowOffsetX = 3 * u;
    g.fillStyle = '#000'; g.fillRect(fx, fy, FWp, FHp); g.restore();

    /* cadre */
    var tex = wood(state.finish, state.fcolor);
    var sides = [
      { pts: [[fx, fy], [fx + FWp, fy], [fx + FWp - fwp, fy + fwp], [fx + fwp, fy + fwp]], horiz: true, x: fx, y: fy, len: FWp, shade: 'rgba(255,255,255,' + (dark ? 0.07 : 0.10) + ')', grad: [0, fy, 0, fy + fwp] },
      { pts: [[fx, fy + FHp], [fx + FWp, fy + FHp], [fx + FWp - fwp, fy + FHp - fwp], [fx + fwp, fy + FHp - fwp]], horiz: true, x: fx, y: fy + FHp - fwp, len: FWp, shade: 'rgba(0,0,0,0.13)', grad: [0, fy + FHp, 0, fy + FHp - fwp] },
      { pts: [[fx, fy], [fx + fwp, fy + fwp], [fx + fwp, fy + FHp - fwp], [fx, fy + FHp]], horiz: false, x: fx, y: fy + FHp, len: FHp, shade: 'rgba(255,255,255,0.03)', grad: [fx, 0, fx + fwp, 0] },
      { pts: [[fx + FWp, fy], [fx + FWp - fwp, fy + fwp], [fx + FWp - fwp, fy + FHp - fwp], [fx + FWp, fy + FHp]], horiz: false, x: fx + FWp - fwp, y: fy + FHp, len: FHp, shade: 'rgba(0,0,0,0.10)', grad: [fx + FWp, 0, fx + FWp - fwp, 0] }
    ];
    sides.forEach(function (s) {
      g.save(); polyFill(g, s.pts); g.clip();
      if (s.horiz) g.drawImage(tex, s.x, s.y, s.len, fwp);
      else { g.translate(s.x, s.y); g.rotate(-Math.PI / 2); g.drawImage(tex, 0, 0, s.len, fwp); g.setTransform(1, 0, 0, 1, 0, 0); }
      /* profil plat : pas de dégradé ni de biseau, une teinte uniforme sur toute la largeur */
      g.restore();
    });
    g.strokeStyle = 'rgba(0,0,0,0.10)'; g.lineWidth = Math.max(1, u * 0.7);
    g.beginPath(); g.moveTo(fx, fy); g.lineTo(fx + fwp, fy + fwp); g.moveTo(fx + FWp, fy); g.lineTo(fx + FWp - fwp, fy + fwp);
    g.moveTo(fx, fy + FHp); g.lineTo(fx + fwp, fy + FHp - fwp); g.moveTo(fx + FWp, fy + FHp); g.lineTo(fx + FWp - fwp, fy + FHp - fwp); g.stroke();

    /* signature « Atelier Encadré. » en bas à droite du profil du bas (même écriture que le logo) */
    if (fwp > 7 * u) {
      var fs = Math.min(0.62 * S, fwp * 0.44);
      g.save();
      g.font = '400 ' + fs + 'px "Courier Prime", "Courier New", Courier, monospace';
      g.textAlign = 'right'; g.textBaseline = 'middle';
      g.fillStyle = dark ? 'rgba(214,208,198,0.88)' : 'rgba(46,28,14,0.74)';
      g.fillText('Atelier Encadré.', fx + FWp - fwp - 1.0 * S, fy + FHp - fwp / 2 + fs * 0.04);
      g.restore();
    }

    /* passe-partout */
    var ix = fx + fwp, iy = fy + fwp, iwp = FWp - 2 * fwp, ihp = FHp - 2 * fwp;
    var mw = L.mw * S, mh = L.mh * S, mx = ix + (iwp - mw) / 2, my = iy + (ihp - mh) / 2;
    var ms = matSpec();
    g.save(); g.beginPath(); g.rect(ix, iy, iwp, ihp); g.clip();
    g.fillStyle = '#b9b5ac'; g.fillRect(ix, iy, iwp, ihp);
    if (ms.fab) drawFabric(g, ms.fab, mx, my, mw, mh, L.mw, L.mh);
    else { g.fillStyle = paperPattern(g, ms.color, u, mx, my); g.fillRect(mx, my, mw, mh); }
    /* retrait de 0,5 cm entre le bord du cadre et le passe-partout : ombre portée du cadre (lumière en haut à gauche) */
    var depth = 0.5 * S, hole = rectPath(ix, iy, iwp, ihp), hb = { x: ix, y: iy, w: iwp, h: ihp };
    innerShadow(g, hole, hb, { color: 'rgba(0,0,0,0.55)', blur: depth * 1.6, dx: depth * 0.6, dy: depth * 1.0 });
    innerShadow(g, hole, hb, { color: 'rgba(0,0,0,0.38)', blur: depth * 0.3, dx: depth * 0.15, dy: depth * 0.25 });

    /* ouvertures */
    if (o.ui) { hits = []; handles = []; }
    selGeo = null;
    var showH = false /* dimension photo fixe : pas de poignées de redimensionnement */, bev = Math.max(0.25 * S, 2.4 * u);
    L.open.forEach(function (op, i) {
      var x = mx + op.x * S, y = my + op.y * S, ow = op.w * S, oh = op.h * S;
      var inner = rectPath(x, y, ow, oh), outer = rectPath(x - bev, y - bev, ow + 2 * bev, oh + 2 * bev);
      var ring = new Path2D(); ring.addPath(outer); ring.addPath(inner);
      g.save(); g.clip(ring, 'evenodd');
      g.fillStyle = ms.core; g.fillRect(x - bev, y - bev, ow + 2 * bev, oh + 2 * bev);
      var bg = g.createLinearGradient(x - bev, y - bev, x + ow + bev, y + oh + bev);
      bg.addColorStop(0, 'rgba(255,255,255,0.45)'); bg.addColorStop(1, 'rgba(0,0,0,0.18)');
      g.fillStyle = bg; g.fillRect(x - bev, y - bev, ow + 2 * bev, oh + 2 * bev);
      g.restore();

      var pr = photoRect(i, op), im = slot(i).img;
      var px = mx + pr.x * S, py = my + pr.y * S, pw = pr.w * S, ph = pr.h * S;
      g.save(); g.clip(inner);
      g.fillStyle = '#f7f5ef'; g.fillRect(x - 2, y - 2, ow + 4, oh + 4);
      g.save();
      g.shadowColor = 'rgba(0,0,0,0.30)'; g.shadowBlur = Math.max(2 * u, 0.16 * S); g.shadowOffsetX = Math.max(0.6 * u, 0.04 * S); g.shadowOffsetY = Math.max(1.2 * u, 0.08 * S);
      var cr = cropRect(slot(i), pr.w, pr.h);
      g.drawImage(im, cr.sx, cr.sy, cr.sw, cr.sh, px, py, pw, ph);
      g.restore();
      innerShadow(g, inner, { x: x, y: y, w: ow, h: oh }, { color: 'rgba(0,0,0,0.5)', blur: Math.max(4 * u, 0.4 * S), dx: Math.max(1.5 * u, 0.12 * S), dy: Math.max(2 * u, 0.2 * S) });
      g.restore();

      if (o.ui) {
        if (i === state.selected) selGeo = { x: x, y: y, w: ow, h: oh, op: op };
        if (o.cue) {
          g.save(); g.setLineDash([6 * u, 4 * u]); g.lineWidth = 1.8 * u; g.strokeStyle = o.accent;
          g.strokeRect(x - bev - 3 * u, y - bev - 3 * u, ow + 2 * bev + 6 * u, oh + 2 * bev + 6 * u); g.setLineDash([]);
          g.restore();
        }
        if (o.moveIcon && !drag) {
          var mcx = x + ow / 2, mcy = y + oh / 2, mr = Math.max(9 * u, Math.min(17 * u, ow / 2.6, oh / 2.6)), ma = mr * 0.64, mh = mr * 0.26;
          g.save(); g.fillStyle = 'rgba(255,255,255,0.94)'; g.strokeStyle = o.accent; g.beginPath(); g.arc(mcx, mcy, mr, 0, 6.2832); g.fill(); g.lineWidth = 1.6 * u; g.stroke();
          g.beginPath();
          [[1, 0], [-1, 0], [0, 1], [0, -1]].forEach(function (d) {
            var ex = mcx + d[0] * ma, ey = mcy + d[1] * ma;
            g.moveTo(mcx, mcy); g.lineTo(ex, ey);
            g.moveTo(ex, ey); g.lineTo(ex - d[0] * mh + d[1] * mh, ey - d[1] * mh + d[0] * mh);
            g.moveTo(ex, ey); g.lineTo(ex - d[0] * mh - d[1] * mh, ey - d[1] * mh - d[0] * mh);
          });
          g.lineWidth = 1.8 * u; g.lineCap = 'round'; g.stroke(); g.restore();
        }
        hits.push({ path: inner, S: S, mx: pr.mx, my: pr.my, rx0: op.rx0, rx1: op.rx1, ry0: op.ry0, ry1: op.ry1 });
        if (i === state.selected && showH) {
          var hs = 5 * u, xs = [x, x + ow / 2, x + ow], ys = [y, y + oh / 2, y + oh], ids = [['nw', 'n', 'ne'], ['w', null, 'e'], ['sw', 's', 'se']];
          handles = [];
          g.save(); g.fillStyle = '#fff'; g.strokeStyle = o.accent; g.lineWidth = 1.6 * u;
          ids.forEach(function (row, r) { row.forEach(function (id, c) {
            if (!id) return;
            handles.push({ id: id, x: xs[c], y: ys[r], i: i });
            g.beginPath(); g.rect(xs[c] - hs, ys[r] - hs, 2 * hs, 2 * hs); g.fill(); g.stroke();
          }); });
          if (state.hover) {
            var lab = fmt(op.w) + ' × ' + fmt(op.h) + ' cm';
            g.font = '400 ' + (12 * u) + 'px "Manrope", system-ui, sans-serif'; g.textAlign = 'center'; g.textBaseline = 'middle';
            var tw = g.measureText(lab).width + 14 * u, ly2 = y + oh / 2;
            g.fillStyle = o.accent; g.beginPath(); g.rect(x + ow / 2 - tw / 2, ly2 - 9 * u, tw, 18 * u); g.fill();
            g.fillStyle = '#fff'; g.fillText(lab, x + ow / 2, ly2 + 0.5 * u);
          }
          g.restore();
        }
        if (showH && state.hover && i === state.selected) {
          g.save(); g.strokeStyle = o.accent; g.lineWidth = 2 * u; g.setLineDash([6 * u, 5 * u]);
          g.stroke(rectPath(x - bev - 6 * u, y - bev - 6 * u, ow + 2 * bev + 12 * u, oh + 2 * bev + 12 * u));
          g.restore();
        }
      }
    });

    /* vitre */
    var gl = g.createLinearGradient(ix, iy, ix + iwp * 0.9, iy + ihp * 0.9);
    gl.addColorStop(0, 'rgba(255,255,255,0.13)'); gl.addColorStop(0.32, 'rgba(255,255,255,0.03)'); gl.addColorStop(0.5, 'rgba(255,255,255,0)'); gl.addColorStop(0.78, 'rgba(255,255,255,0.05)'); gl.addColorStop(1, 'rgba(255,255,255,0)');
    g.fillStyle = gl; g.fillRect(ix, iy, iwp, ihp);
    g.restore();

    /* marges de l'ouverture jusqu'au bord du passe-partout, pendant le déplacement */
    if (o.ui && state.measure && selGeo) {
      var sg = selGeo, scx = sg.x + sg.w / 2, scy = sg.y + sg.h / 2, tk2 = 5 * u;
      var segs = [
        { x1: mx, y1: scy, x2: sg.x, y2: scy, v: sg.op.x, hz: true },
        { x1: sg.x + sg.w, y1: scy, x2: mx + mw, y2: scy, v: L.mw - sg.op.x - sg.op.w, hz: true },
        { x1: scx, y1: my, x2: scx, y2: sg.y, v: sg.op.y, hz: false },
        { x1: scx, y1: sg.y + sg.h, x2: scx, y2: my + mh, v: L.mh - sg.op.y - sg.op.h, hz: false }
      ];
      g.save(); g.lineCap = 'butt'; g.font = '400 ' + (12 * u) + 'px "Manrope", system-ui, sans-serif'; g.textAlign = 'center'; g.textBaseline = 'middle';
      segs.forEach(function (sgm) {
        var path = new Path2D();
        path.moveTo(sgm.x1, sgm.y1); path.lineTo(sgm.x2, sgm.y2);
        if (sgm.hz) { path.moveTo(sgm.x1, sgm.y1 - tk2); path.lineTo(sgm.x1, sgm.y1 + tk2); path.moveTo(sgm.x2, sgm.y2 - tk2); path.lineTo(sgm.x2, sgm.y2 + tk2); }
        else { path.moveTo(sgm.x1 - tk2, sgm.y1); path.lineTo(sgm.x1 + tk2, sgm.y1); path.moveTo(sgm.x2 - tk2, sgm.y2); path.lineTo(sgm.x2 + tk2, sgm.y2); }
        g.strokeStyle = 'rgba(255,255,255,0.85)'; g.lineWidth = 3.4 * u; g.stroke(path);
        g.strokeStyle = o.accent; g.lineWidth = 1.5 * u; g.stroke(path);
        var lab = fmt(Math.max(0, sgm.v)) + ' cm', tw2 = g.measureText(lab).width + 12 * u, mxp = (sgm.x1 + sgm.x2) / 2, myp = (sgm.y1 + sgm.y2) / 2;
        g.fillStyle = o.accent; g.beginPath(); g.rect(mxp - tw2 / 2, myp - 8.5 * u, tw2, 17 * u); g.fill();
        g.fillStyle = '#fff'; g.fillText(lab, mxp, myp + 0.5 * u);
      });
      g.restore();
    }

    /* guides d'alignement pendant le déplacement d'une ouverture */
    if (o.ui && state.guides) {
      g.save(); g.setLineDash([6 * u, 4 * u]); g.lineWidth = 1.6 * u; g.strokeStyle = o.accent;
      state.guides.forEach(function (gd) {
        g.beginPath();
        if (gd.axis === 'x') { g.moveTo(mx + gd.v * S, iy); g.lineTo(mx + gd.v * S, iy + ihp); }
        else { g.moveTo(ix, my + gd.v * S); g.lineTo(ix + iwp, my + gd.v * S); }
        g.stroke();
      });
      g.restore();
    }

    /* cotes du cadre */
    if (o.cotes) {
      var fs2 = 12 * u;
      g.save(); g.strokeStyle = o.ink; g.fillStyle = o.ink; g.lineWidth = Math.max(1, u); g.font = '400 ' + fs2 + 'px "Manrope", system-ui, sans-serif'; g.textAlign = 'center';
      var ly = fy + FHp + 18 * u, tk = 4 * u;
      g.beginPath(); g.moveTo(fx, ly); g.lineTo(fx + FWp, ly); g.moveTo(fx, ly - tk); g.lineTo(fx, ly + tk); g.moveTo(fx + FWp, ly - tk); g.lineTo(fx + FWp, ly + tk); g.stroke();
      g.textBaseline = 'top'; g.fillText(fmt(w) + ' cm', fx + FWp / 2, ly + 6 * u);
      var lx = fx - 18 * u;
      g.beginPath(); g.moveTo(lx, fy); g.lineTo(lx, fy + FHp); g.moveTo(lx - tk, fy); g.lineTo(lx + tk, fy); g.moveTo(lx - tk, fy + FHp); g.lineTo(lx + tk, fy + FHp); g.stroke();
      g.translate(lx - 6 * u, fy + FHp / 2); g.rotate(-Math.PI / 2); g.textBaseline = 'bottom'; g.fillText(fmt(h) + ' cm', 0, 0);
      g.restore();
    }
    return L;
  }

  function render() {
    raf = 0;
    var dpr = Math.min(window.devicePixelRatio || 1, 2);
    var cssW = stage.clientWidth, cssH = stage.clientHeight;
    if (!cssW || !cssH) return;
    var W0 = Math.round(cssW * dpr), H0 = Math.round(cssH * dpr);
    if (cv.width !== W0 || cv.height !== H0) { cv.width = W0; cv.height = H0; }
    var L = computeLayout();
    var capH = fsOn ? 0 : Math.round(30 * dpr);  /* place réservée à la légende sous l'aperçu */
    var S0 = baseScale(W0, H0 - capH, dpr, L);
    if (!fsOn) { view.k = 1; view.px = 0; view.py = 0; }
    clampView(W0, H0, S0, L, dpr);
    stage.classList.toggle('is-zoomed', fsOn && view.k > 1.001);
    drawScene(ctx, W0, H0, S0 * view.k, dpr, { wall: cssVar('--stage', '#ebe4d9'), ink: cssVar('--stage-ink', '#6f665c'), accent: cssVar('--accent', '#a9502f'), ui: true, cotes: true, panX: view.px, panY: view.py - capH / 2, cue: wizCue(), moveIcon: fsOn && !hasMoved });
    var pcue = $('#placeCue'); if (pcue) { pcue.hidden = fsOn; pcue.classList.toggle('is-emph', wizCue()); }
    updateRecap(L);
  }

  /* ---------- export et téléchargement ---------- */
  function toBlob(canvas, type, q) {
    return new Promise(function (res, rej) { canvas.toBlob(function (b) { if (b) res(b); else rej(new Error('blob')); }, type || 'image/png', q); });
  }
  function setStatus(t) { $('#dlStatus').textContent = t || ''; }
  function slug(n) { return fmt(n).replace(',', '.'); }
  function baseName() { var L = computeLayout(); return 'encadre-' + slug(L.fw) + 'x' + slug(L.fh) + 'cm'; }
  function renderCanvas(maxPx, cotes) {
    var L = computeLayout(), maxDim = Math.max(L.fw, L.fh);
    var S = maxPx / maxDim, u = S / 11;
    var pad = Math.round(0.1 * maxPx + (cotes ? 48 * u : 0));
    var c = newCanvas(L.fw * S + 2 * pad, L.fh * S + 2 * pad);
    drawScene(c.getContext('2d'), c.width, c.height, S, u, { wall: cssVar('--stage', '#ebe4d9'), ink: cssVar('--stage-ink', '#6f665c'), accent: cssVar('--accent', '#a9502f'), ui: false, cotes: cotes });
    return c;
  }
  /* Dans un artefact Claude, le téléchargement passe par la capacité « downloads » ; sur un site ordinaire, par un lien de téléchargement. */
  function saveFile(filename, blob) {
    if (state.dl) return state.dl.save({ filename: filename, data: blob });
    if (window.claude) return Promise.reject({ code: 'unavailable' });
    return new Promise(function (res) {
      var url = URL.createObjectURL(blob), a = document.createElement('a');
      a.href = url; a.download = filename; document.body.appendChild(a); a.click();
      setTimeout(function () { URL.revokeObjectURL(url); a.remove(); res({ status: 'saved' }); }, 400);
    });
  }
  function dlFailed(err) {
    var code = err && err.code;
    if (code === 'declined') setStatus('Téléchargement annulé.');
    else if (code === 'unavailable') setStatus('Le téléchargement n’est pas disponible dans cette vue.');
    else setStatus('Le téléchargement n’a pas abouti. Une capture d’écran de l’aperçu reste possible.');
  }
  function exportPng() {
    setStatus('Création de l’image…');
    var b = $('#exportBtn'); b.disabled = true;
    toBlob(renderCanvas(2400, false), 'image/png')
      .then(function (blob) { return saveFile(baseName() + '-apercu.png', blob); })
      .then(function () { setStatus('Aperçu enregistré.'); }, dlFailed)
      .then(function () { b.disabled = false; });
  }

  /* ---------- fiche de production ---------- */
  function ficheHtml() {
    var L = computeLayout(), f = fabricById(state.mat), now = new Date();
    var date = now.toLocaleDateString('fr-FR', { day: 'numeric', month: 'long', year: 'numeric' });
    var img = renderCanvas(1100, true).toDataURL('image/jpeg', 0.9);
    function row(a, b) { return '<tr><th>' + esc(a) + '</th><td>' + b + '</td></tr>'; }
    var cadre = row('Finition', esc(frameName())) + row('Dimensions extérieures', esc(fmt(L.fw) + ' × ' + fmt(L.fh) + ' cm')) +
      row('Largeur du profil', esc(fmt(L.fwid) + ' cm')) + row('Zone visible', esc(fmt(L.iw) + ' × ' + fmt(L.ih) + ' cm'));
    var mat = row('Dimensions', esc(fmt(L.mw) + ' × ' + fmt(L.mh) + ' cm')) +
      (f ? row('Tissu', esc(f.name)) + (f.collection ? row('Collection', esc(f.collection)) : '') + row('Référence', esc(f.id)) +
        row('Largeur réelle de la photo du tissu', f.realW > 0 ? esc(fmt(f.realW) + ' cm') : 'non renseignée (motif étalé)') : row('Matière', 'Passe-partout sans tissu'));
    var o0 = L.open[0];
    var open = row('Nombre', esc(String(L.open.length))) + row('Taille de chaque ouverture', esc(fmt(o0.w) + ' × ' + fmt(o0.h) + ' cm')) +
      (L.open.length > 1 ? row('Écart prévu entre les ouvertures', esc(fmt(L.gap) + ' cm')) : '');
    var pos = L.open.map(function (op, i) {
      var left, top;
      if (op.col === 0) left = esc(fmt(op.x) + ' cm du bord gauche'); else { var p = L.open[i - 1]; left = 'écart de ' + esc(fmt(op.x - (p.x + p.w)) + ' cm') + ' avec l’ouverture ' + i; }
      if (op.row === 0) top = esc(fmt(op.y) + ' cm du bord haut'); else { var q = L.open[i - L.cols]; top = 'écart de ' + esc(fmt(op.y - (q.y + q.h)) + ' cm') + ' avec l’ouverture ' + (i - L.cols + 1); }
      var s = slot(i);
      return '<tr><th>Ouverture ' + (i + 1) + '</th><td>' + left + '<br>' + top + '<br><span style="color:#6f665c">Photo : ' + esc(s.sample ? 'exemple (à fournir)' : s.name) + '</span></td></tr>';
    }).join('');
    var T = totals(), prix = (T && T.exact) ? row('Prix du cadre', esc(money(T.frame))) + (T.photos > 0 ? row('Supplément photos (' + state.count + ')', esc('+ ' + money(T.photos))) : '') + (T.fabric > 0 ? row('Supplément tissu', esc('+ ' + money(T.fabric))) : '') + row('Total', '<strong>' + esc(money(T.total)) + '</strong>') : '';
    var last = L.open[L.open.length - 1];
    var ctrl = row('Contrôle (dernière ouverture)', esc('marge droite ' + fmt(L.mw - last.x - last.w) + ' cm, marge basse ' + fmt(L.mh - last.y - last.h) + ' cm'));
    return '<article class="fiche"><div class="f-head"><h2 id="ficheTitle">Fiche de production</h2><span class="f-date">Atelier Encadré. · ' + esc(date) + '</span></div>' +
      '<div class="f-grid"><div><img src="' + img + '" alt="Aperçu de l’encadrement"></div><div style="display:grid;gap:18px">' +
      '<div class="f-sec"><h3>Cadre</h3><table>' + cadre + '</table></div>' +
      '<div class="f-sec"><h3>Passe-partout</h3><table>' + mat + '</table></div>' +
      '<div class="f-sec"><h3>Ouvertures</h3><table>' + open + '</table></div>' +
      (prix ? '<div class="f-sec"><h3>Prix</h3><table>' + prix + '</table></div>' : '') + '</div></div>' +
      '<div class="f-sec"><h3>Position des ouvertures, mesurée depuis le bord extérieur du passe-partout</h3><table>' + pos + ctrl + '</table></div></article>';
  }
  function ficheDocument(inner) {
    var css = 'body{margin:24px;font:13px/1.55 "Courier Prime","Courier New",Courier,monospace;color:#1e1e1e;background:#fff}.fiche{max-width:860px;margin:0 auto;display:grid;gap:22px}' +
      '.f-head{display:flex;justify-content:space-between;align-items:baseline;border-bottom:1px solid #1e1e1e;padding-bottom:12px}h2{font:400 22px "Courier Prime","Courier New",monospace;margin:0}.f-date{color:#6f665c}' +
      '.f-grid{display:grid;grid-template-columns:1fr 1fr;gap:26px;align-items:start}img{width:100%;height:auto;border:1px solid #ddd5c9}' +
      'h3{font:700 11px "Courier Prime","Courier New",monospace;letter-spacing:.08em;text-transform:uppercase;color:#a9502f;margin:0 0 10px}table{width:100%;border-collapse:collapse}' +
      'th,td{text-align:left;padding:6px 0;border-bottom:1px solid #ddd5c9;vertical-align:top}th{color:#6f665c;font-weight:400;padding-right:14px;width:42%}';
    return '<!DOCTYPE html><html lang="fr"><head><meta charset="utf-8"><title>Fiche de production — Atelier Encadré.</title><link rel="stylesheet" href="https://fonts.googleapis.com/css2?family=Courier+Prime:wght@400;700&display=swap"><style>' + css + '</style></head><body>' + inner + '</body></html>';
  }
  var ficheCache = '';
  function openFiche() {
    ficheCache = ficheHtml();
    $('#fiche').innerHTML = ficheCache;
    var d = $('#ficheDlg');
    try { d.showModal(); } catch (e) { d.setAttribute('open', ''); }
  }
  $('#ficheBtn').addEventListener('click', openFiche);
  if (CFG.ficheVisible) $('#ficheBtn').hidden = false; /* la fiche de production est réservée à Atelier Encadré. : elle est envoyée avec chaque création */
  $('#ficheClose').addEventListener('click', function () { var d = $('#ficheDlg'); if (d.close) d.close(); else d.removeAttribute('open'); });
  $('#ficheDl').addEventListener('click', function () {
    var blob = new Blob([ficheDocument(ficheCache)], { type: 'text/html' });
    saveFile('fiche-production-' + baseName() + '.html', blob).then(function () { setStatus('Fiche enregistrée.'); }, dlFailed);
  });
  $('#fichePrint').addEventListener('click', function () { try { window.print(); } catch (e) { setStatus('L’impression n’est pas disponible dans cette vue : télécharger la fiche.'); } });

  /* ---------- envoi de la création (version test) ----------
     Actif seulement si config.js contient collecte: true. Les fichiers partent un par un vers api/collect (Vercel). */
  var COLLECT = CFG.collecte ? (CFG.collectUrl || 'api/collect') : '';
  function newRef() {
    var chars = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789', out = '', a = new Uint8Array(8), i;
    (window.crypto || window.msCrypto).getRandomValues(a);
    for (i = 0; i < 8; i++) out += chars.charAt(a[i] % chars.length) + (i === 3 ? '-' : '');
    return out;
  }
  function sendBlob(ref, name, blob) {
    return fetch(COLLECT + '?action=file&id=' + encodeURIComponent(ref) + '&name=' + encodeURIComponent(name), { method: 'POST', headers: { 'Content-Type': blob.type || 'application/octet-stream' }, body: blob })
      .then(function (r) { if (r.ok) return; return r.text().then(function (t) { throw new Error('HTTP ' + r.status + ' ' + String(t).replace(/\s+/g, ' ').slice(0, 220)); }); });
  }
  /* Vercel refuse les envois de plus de 4,5 Mo : on réduit chaque fichier sous cette limite avant de l'envoyer. */
  var SEND_MAX = 3.8 * 1024 * 1024;
  function scaledCopy(src, f) {
    var w = Math.max(1, Math.round((src.width || src.naturalWidth) * f)), h = Math.max(1, Math.round((src.height || src.naturalHeight) * f));
    var c = newCanvas(w, h); c.getContext('2d').drawImage(src, 0, 0, w, h); return c;
  }
  function fitJpeg(src) {
    var steps = [[1, 0.9], [1, 0.82], [1, 0.74], [0.75, 0.82], [0.55, 0.82], [0.4, 0.8], [0.28, 0.75]], i = 0;
    function next() {
      var st = steps[i++], c = st[0] === 1 ? src : scaledCopy(src, st[0]);
      return toBlob(c, 'image/jpeg', st[1]).then(function (b) { return (b.size <= SEND_MAX || i >= steps.length) ? b : next(); });
    }
    return next();
  }
  function fitPng() {
    var sizes = [1800, 1400, 1000, 700], i = 0;
    function next() {
      return toBlob(renderCanvas(sizes[i++], true), 'image/png').then(function (b) { return (b.size <= SEND_MAX || i >= sizes.length) ? b : next(); });
    }
    return next();
  }
  function importedPhotos() {
    var out = [], k;
    for (k = 0; k < state.count; k++) if (state.slots[k] && !state.slots[k].sample) out.push(k);
    return out;
  }
  /* ---------- qualité des photos ---------- */
  var MIN_DPI = 200;   /* en dessous, l'impression risque d'être floue */
  function qualityMessage(L) {
    var low = importedPhotos().filter(function (k) {
      var sl = state.slots[k], op = L.open[k];
      if (!op || !sl.pw || !sl.ph) return false;
      /* la photo couvre tout l'emplacement : le côté le moins défini fixe la résolution */
      return Math.min(sl.pw / (op.w / 2.54), sl.ph / (op.h / 2.54)) < MIN_DPI * 0.98;
    }).map(function (k) { return k + 1; });
    if (!low.length) return '';
    var qui = low.length > 1 ? 'les photos ' + low.slice(0, -1).join(', ') + ' et ' + low[low.length - 1] : 'la photo ' + low[0];
    return 'Qualité un peu faible pour ' + qui + ' : risque de flou à l’impression. Si possible, utiliser la photo d’origine ou un format plus petit. L’envoi reste possible.';
  }
  function showQuality(sel, text) { var e = $(sel); e.hidden = !text; if (e.textContent !== text) e.textContent = text; }
  function creationJson(info) {
    var L = computeLayout(), f = (state.fabrics || []).filter(function (x) { return x.id === state.mat; })[0], T = totals();
    return {
      reference: info.ref, date: new Date().toISOString(), prenom: info.prenom, email: info.email, commentaire: info.message,
      cadre: { finition: state.frameId, nom: frameName(), largeur_cm: L.fw, hauteur_cm: L.fh, profil_cm: L.fwid },
      ouvertures: { nombre: state.count, largeur_cm: num(state.ow, 10), hauteur_cm: num(state.oh, 15) },
      tissu: f ? { id: f.id, nom: f.name } : { id: state.mat, nom: state.mat === 'white' ? 'Sans tissu' : state.mat },
      prix: (T && T.exact) ? { cadre: T.frame, supplement_photos: T.photos, supplement_tissu: T.fabric, total: T.total, devise: CFG.devise || '€' } : undefined,
      photos: info.photos, appareil: (navigator.userAgent || '').slice(0, 160)
    };
  }
  function sendStatus(t, bad) { var e = $('#sendStatus'); e.textContent = t || ''; e.className = 'status' + (bad ? ' bad' : ''); }
  function openSend() {
    if (allMissing().length) return;
    var n = importedPhotos().length;
    $('#sendSummary').textContent = 'Contenu de l’envoi : ' + (n ? n + ' photo' + (n > 1 ? 's importées' : ' importée') : 'aucune photo importée (photo d’exemple non envoyée)') + ', aperçu, récapitulatif et réglages.';
    showQuality('#sendQual', qualityMessage(computeLayout()));
    sendStatus('');
    $('#sendForm').hidden = false; $('#sendDone').hidden = true; $('#sendGo').disabled = false;
    var d = $('#sendDlg');
    try { d.showModal(); } catch (e) { d.setAttribute('open', ''); }
  }
  function closeSend() { var d = $('#sendDlg'); if (d.close) d.close(); else d.removeAttribute('open'); }
  function doSend(e) {
    e.preventDefault();
    if (allMissing().length) { sendStatus('Des informations manquent : la création ne peut pas encore être envoyée.', true); return; }
    var prenom = $('#sendName').value.trim(), email = $('#sendMail').value.trim(), message = $('#sendMsg').value.trim();
    if (!prenom) { sendStatus('Le prénom est à renseigner.', true); $('#sendName').focus(); return; }
    if (email && !/^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(email)) { sendStatus('L’adresse e-mail ne semble pas valide.', true); $('#sendMail').focus(); return; }
    if (!$('#sendOk').checked) { sendStatus('Le consentement est nécessaire pour envoyer la création.', true); return; }
    var ref = newRef(), idx = importedPhotos(), jobs = [], photos = [], go = $('#sendGo');
    go.disabled = true; sendStatus('Préparation des fichiers…');
    idx.forEach(function (k) {
      var sl = state.slots[k], name = 'photo-' + (k + 1) + '.jpg';
      photos.push({ fichier: name, ouverture: k + 1, nom_origine: sl.name || '', decalage_x: sl.ox || 0, decalage_y: sl.oy || 0 });
      jobs.push(function () { return fitJpeg(sl.img).then(function (b) { return [name, b]; }); });
    });
    jobs.push(function () { return fitPng().then(function (b) { return ['apercu.png', b]; }); });
    jobs.push(function () { return Promise.resolve(['fiche-production.html', new Blob([ficheDocument(ficheHtml())], { type: 'text/html' })]); });
    jobs.push(function () { return Promise.resolve(['creation.json', new Blob([JSON.stringify(creationJson({ ref: ref, prenom: prenom, email: email, message: message, photos: photos }), null, 2)], { type: 'application/json' })]); });
    var i = 0;
    function next() {
      if (i >= jobs.length) return Promise.resolve();
      var n = ++i;
      return jobs[n - 1]().then(function (pair) {
        sendStatus('Envoi ' + n + ' sur ' + jobs.length + '…');
        return sendBlob(ref, pair[0], pair[1]);
      }).then(next);
    }
    next().then(function () {
      $('#sendRef').textContent = ref; $('#sendForm').hidden = true; $('#sendDone').hidden = false;
    }, function (err) {
      go.disabled = false; sendStatus('L’envoi n’a pas abouti' + (err && err.message ? ' (' + err.message + ')' : '') + '. Il suffit de réessayer ; si cela se répète, merci de prévenir Atelier Encadré.', true);
    });
  }
  if (COLLECT) {
    $('#sendBtn').hidden = false;
    $('#sendBtn').addEventListener('click', openSend);
    $('#sendForm').addEventListener('submit', doSend);
    $('#sendCancel').addEventListener('click', closeSend);
    $('#sendClose').addEventListener('click', closeSend);
  } else {
    $('#exportBtn').classList.add('primary'); /* sans envoi, le téléchargement reste le bouton principal */
  }

  /* ---------- récapitulatif ---------- */
  function updateRecap(L) {
    var dl = $('#recap'), rows = [], nImp = 0, k;
    for (k = 0; k < state.count; k++) if (state.slots[k] && !state.slots[k].sample) nImp++;
    rows.push(['Photos', nImp + ' importée' + (nImp > 1 ? 's' : '') + ' sur ' + state.count]);
    rows.push(['Format', fmt(L.open[0].w) + ' × ' + fmt(L.open[0].h) + ' cm' + (state.count > 1 ? ' chacune' : '')]);
    rows.push(['Passe-partout', matLabel()]);
    rows.push(['Cadre', frameName() + ', ' + fmt(L.fw) + ' × ' + fmt(L.fh) + ' cm, bord ' + fmt(L.fwid) + ' cm']);
    var T = totals();
    if (T && T.exact) {
      rows.push(['Prix du cadre', money(T.frame)]);
      if (T.photos > 0) rows.push(['Supplément photos (' + state.count + ')', '+ ' + money(T.photos)]);
      if (T.fabric > 0) rows.push(['Supplément tissu', '+ ' + money(T.fabric)]);
      rows.push(['Total', money(T.total), 'tot']);
    }
    dl.textContent = '';
    rows.forEach(function (r) {
      var dt = document.createElement('dt'), dd = document.createElement('dd');
      if (r[2]) { dt.className = r[2]; dd.className = r[2]; }
      dt.textContent = r[0]; dd.textContent = r[1]; dl.appendChild(dt); dl.appendChild(dd);
    });
  }

  /* ---------- interface ---------- */
  function pressed(container, attr, value) {
    container.querySelectorAll('[' + attr + ']').forEach(function (b) { b.setAttribute('aria-pressed', String(b.getAttribute(attr) === String(value))); });
  }
  function mkChip(label, attr, val, dot) {
    var b = document.createElement('button'); b.type = 'button'; b.className = 'chip'; b.setAttribute(attr, val); b.setAttribute('aria-pressed', 'false');
    if (dot) { var d = document.createElement('span'); d.className = 'dot'; d.style.background = dot; b.appendChild(d); }
    b.appendChild(document.createTextNode(label));
    return b;
  }
  function mkSwatch(f, inSection) {
    var b = document.createElement('button'); b.type = 'button'; b.className = 'swt'; b.setAttribute('data-mat', f.id); b.setAttribute('aria-pressed', 'false');
    var out = f.inStock === false;
    if (out) { b.classList.add('is-out'); b.disabled = true; b.setAttribute('aria-label', f.name + ' : hors stock'); }
    var im = document.createElement('span'); im.className = 'img';
    if (out) { var bd = document.createElement('span'); bd.className = 'stock'; bd.textContent = 'Hors stock'; im.appendChild(bd); }
    if (f.src) im.style.backgroundImage = 'url("' + String(f.src).replace(/"/g, '%22') + '")'; else im.style.backgroundColor = '#f4f1ea';
    var t = document.createElement('span'); t.className = 't';
    var n = document.createElement('span'); n.className = 'n'; n.textContent = f.name;
    var c = document.createElement('span'); c.className = 'c'; c.textContent = f.collection || '';
    t.appendChild(n); if (f.collection && !inSection) t.appendChild(c);
    if (state.priced && f.price > 0) { var pp = document.createElement('span'); pp.className = 'p'; pp.textContent = '+ ' + money(f.price); t.appendChild(pp); }
    b.appendChild(im); b.appendChild(t); return b;
  }
  function frameDot(fr) { return fr.finish === 'noir' ? '#1d1c1b' : fr.finish === 'noyer' ? '#764f31' : fr.finish === 'chene' ? '#d8b98a' : (fr.color || '#8b7355'); }
  function buildFrames() {
    var box = $('#frames'); box.textContent = '';
    state.frames.forEach(function (fr) {
      var c = mkChip(fr.short || fr.name, 'data-frame', fr.id, frameDot(fr));
      if (fr.inStock === false) {
        c.classList.add('is-out'); c.disabled = true; c.setAttribute('aria-label', fr.name + ' : hors stock');
        var t = document.createElement('span'); t.className = 'tag-out'; t.textContent = 'Hors stock'; c.appendChild(t);
      }
      box.appendChild(c);
    });
    $('#frameField').hidden = state.frames.length < 2;
  }
  function buildFabrics() {
    var box = $('#swatches'), groups = [], byName = {};
    box.textContent = '';
    /* Collections : une section par valeur de la colonne « collection », dans l'ordre d'apparition dans la feuille ;
       l'« ordre » de chaque tissu ne classe qu'à l'intérieur de sa collection. Sans collection : en dernier. */
    state.fabrics.forEach(function (f, i) {
      var k = f.collection || '', r = (typeof f.row === 'number') ? f.row : i;
      if (!byName[k]) { byName[k] = { name: k, items: [], first: r }; groups.push(byName[k]); }
      if (r < byName[k].first) byName[k].first = r;
      byName[k].items.push(f);
    });
    groups.sort(function (x, y) { return (x.name ? 0 : 1) - (y.name ? 0 : 1) || x.first - y.first; });
    var titled = groups.length > 1;
    if (!groups.length) groups.push({ name: '', items: [] });
    groups.forEach(function (g, gi) {
      var sec = document.createElement('div'); sec.className = 'fab-group';
      var grid = document.createElement('div'); grid.className = 'swatches';
      if (titled) {
        var h = document.createElement('h3'); h.className = 'fab-title'; h.id = 'fabT' + gi; h.textContent = g.name || 'Autres tissus';
        sec.appendChild(h); grid.setAttribute('role', 'group'); grid.setAttribute('aria-labelledby', h.id);
      }
      g.items.forEach(function (f) { grid.appendChild(mkSwatch(f, titled)); });
      /* « Sans tissu » : toujours en dernier, sous la dernière collection (à part, séparé par un trait) */
      if (gi === groups.length - 1) {
        var none = mkSwatch({ id: 'white', name: 'Sans tissu', collection: 'Passe-partout brut', src: '' });
        if (titled) {
          sec.appendChild(grid); box.appendChild(sec);
          var sec2 = document.createElement('div'); sec2.className = 'fab-group fab-none';
          var g2 = document.createElement('div'); g2.className = 'swatches'; g2.appendChild(none); sec2.appendChild(g2); box.appendChild(sec2);
          return;
        }
        grid.appendChild(none);
      }
      sec.appendChild(grid); box.appendChild(sec);
    });
    $('#collField').hidden = true;
  }
  function buildSizes() {
    var box = $('#sizes'); box.textContent = '';
    SIZES.forEach(function (d) {
      var b = mkChip('', 'data-size', d[0] + 'x' + d[1]);
      var l = document.createElement('span'); l.className = 'sz'; l.textContent = fmt(d[0]) + ' × ' + fmt(d[1]) + ' cm';
      var pr = document.createElement('span'); pr.className = 'pr'; pr.hidden = true;
      b.appendChild(l); b.appendChild(pr); box.appendChild(b);
    });
  }
  function buildSlotTabs() {
    var box = $('#slotTabs'); box.textContent = '';
    for (var i = 0; i < state.count; i++) box.appendChild(mkChip('Photo ' + (i + 1), 'data-slot', i));
    $('#slotField').hidden = state.count < 2;
  }
  function setField(sel, v) {
    var el = $(sel);
    if (document.activeElement !== el) el.value = (v === null || v === undefined || !isFinite(v)) ? '' : String(Math.round(v * 100) / 100);
  }
  function syncUI() {
    var L = computeLayout();
    gateSync();
    pressed($('#frames'), 'data-frame', state.ok.frame ? state.frameId : null);
    pressed($('#counts'), 'data-count', state.ok.count ? state.count : null);
    pressed($('#swatches'), 'data-mat', state.matChosen ? state.mat : null);
    pressed($('#slotTabs'), 'data-slot', state.selected);
    pressed($('#sizes'), 'data-size', state.ok.size ? sizeKey() : null);
    $('#swapFrame').hidden = Math.abs(num(state.W, 21) - num(state.H, 30)) < 0.01;
    $('#profNote').textContent = 'Bord du cadre = ' + fmt(num(state.fw, 1.5)) + ' cm';
    pressed($('#photoSizes'), 'data-photo', state.ok.photo ? photoKey() : null);
    pressed($('#orient'), 'data-orient', state.ok.orient ? (num(state.ow, 10) > num(state.oh, 15) ? 'h' : 'v') : null);
    $('#counts').querySelectorAll('button').forEach(function (b) {
      var n = Number(b.getAttribute('data-count')); b.disabled = !state.ok.photo || (n !== state.count && !fitsNow(n));
      var pr = b.querySelector('.pr'), sp = photoSup(n), txt = (state.priced && sp > 0) ? '+ ' + money(sp) : '';
      if (pr) { if (pr.textContent !== txt) pr.textContent = txt; pr.hidden = !txt; }
    });
    var fitOff = false, frSel = frameChosen() ? curFrame() : null;
    $('#sizes').querySelectorAll('button').forEach(function (b) {
      var k = b.getAttribute('data-size'), p = k.split('x'), fit = fitsSize(state.count, [Number(p[0]), Number(p[1])]);
      var v = frSel ? variantOf(frSel, k) : null, avail = frSel ? variantOk(frSel, k) : anyFrameOk(k), sp = (state.priced && avail) ? sizePrice(k) : null;
      var absent = !!frSel && !v;   /* pas de ligne dans la feuille pour ce cadre et cette dimension : on ne la propose pas */
      b.hidden = absent;
      if (!fit && !absent) fitOff = true;
      b.disabled = !fit || !avail; b.classList.toggle('is-out', !avail);
      var pr = b.querySelector('.pr'), txt = !avail ? (v ? 'Hors stock' : 'Indisponible') : (sp ? (sp.from ? 'dès ' : '') + money(sp.p) : '');
      if (pr) { if (pr.textContent !== txt) pr.textContent = txt; pr.hidden = !txt; pr.classList.toggle('tag-out', !avail); }
    });
    syncPrice();
    var sn = $('#sizeNote'), anyOff = fitOff;
    sn.hidden = !anyOff; sn.textContent = anyOff ? 'Certaines dimensions ne sont pas proposées : les photos choisies (' + state.count + ' photo' + (state.count > 1 ? 's' : '') + ', ' + fmt(num(state.ow, 10)) + ' × ' + fmt(num(state.oh, 15)) + ' cm) n’y tiennent pas. Le nombre ou le format se modifie à l’étape Photos.' : '';

    $('#placeMulti').hidden = state.count < 2;
    var cNote = $('#countNote'), cOff = !!$('#counts').querySelector('button:disabled');
    cNote.hidden = !cOff;
    var biggerOk = state.ok.size && [2, 4].some(function (n) { return n !== state.count && !countFits(n) && fitsAnySize(n); });
    cNote.textContent = !state.ok.photo ? 'Choisir d’abord le format de la photo.' : 'Choisir un format plus petit' + (biggerOk ? ' ou une autre dimension de cadre (étape Cadre)' : '') + ' pour ajouter ' + (fitsNow(2) ? 'davantage de' : 'plusieurs') + ' photos.';

    var msgs = [];
    if (L.k < 0.999) msgs.push('Les photos sont trop grandes pour le passe-partout : elles sont réduites à ' + fmt(L.open[0].w) + ' × ' + fmt(L.open[0].h) + ' cm. Réduire le nombre de photos permet de garder le format choisi.');
    var hx0 = (L.mw - L.iw) / 2, hy0 = (L.mh - L.ih) / 2;
    var hid = L.open.some(function (op) { return op.x < hx0 - 0.01 || op.y < hy0 - 0.01 || op.x + op.w > L.mw - hx0 + 0.01 || op.y + op.h > L.mh - hy0 + 0.01; });
    if (hid) msgs.push('Une photo passe en partie sous le cadre : la zone visible mesure ' + fmt(L.iw) + ' × ' + fmt(L.ih) + ' cm.');
    if (state.adjMsg) msgs.unshift(state.adjMsg);
    var note = $('#fitNote'); note.hidden = msgs.length === 0; note.textContent = msgs.join(' ');
    showQuality('#qualNote', qualityMessage(L));

    var s = slot(state.selected);
    $('#slotName').textContent = s.sample ? 'Photo ' + (state.selected + 1) + ' : photo d’exemple' : 'Photo ' + (state.selected + 1) + ' : ' + s.name;
    $('#photoBtn').textContent = s.sample ? 'Importer une photo' : 'Remplacer la photo';
  }
  function sizeKey() { var a = num(state.W, 21), b = num(state.H, 30); return Math.min(a, b) + 'x' + Math.max(a, b); }
  function photoKey() { var a = num(state.ow, 10), b = num(state.oh, 15), lo = Math.min(a, b), hi = Math.max(a, b), k = '';
    PHOTOS.forEach(function (p) { if (Math.abs(p.a - lo) < 0.01 && Math.abs(p.b - hi) < 0.01) k = p.a + 'x' + p.b; });
    return k; }
  /* Facteur de réduction (1 = tient sans réduction) pour n ouvertures de rw × rh dans le cadre actuel */
  /* Profil retenu pour les calculs : tant que la finition n'est pas choisie, on prend le plus large (estimation prudente). */
  function fwEff() {
    if (state.ok.frame || state.frames.length < 2) return num(state.fw, 1.5);
    var m = 0; state.frames.forEach(function (f) { if (f.inStock !== false) m = Math.max(m, num(f.profile, 1.5)); });
    return m || num(state.fw, 1.5);
  }
  function fitK(n, rw, rh, Wo, Ho) {
    var fwid = clamp(fwEff(), 0.3, 10), own = Wo !== undefined;
    var FW = clamp(num(own ? Wo : state.W, 21), 2 * fwid + 3, 200), FH = clamp(num(own ? Ho : state.H, 30), 2 * fwid + 3, 200);
    var iw = FW - 2 * fwid, ih = FH - 2 * fwid, MW = clamp(num(own ? FW : state.mw, FW), 3, 200), MH = clamp(num(own ? FH : state.mh, FH), 3, 200);
    var gap = clamp(num(state.gap, 2), 0, 50), insX = Math.max(0, (MW - iw) / 2), insY = Math.max(0, (MH - ih) / 2);
    var availW = Math.max(1, MW - 2 * (insX + FIT_MARGIN)), availH = Math.max(1, MH - 2 * (insY + FIT_MARGIN)), best = 0;
    ARR[n].forEach(function (a) { var c = a[0], r = a[1]; best = Math.max(best, Math.min(1, (availW - (c - 1) * gap) / (c * rw), (availH - (r - 1) * gap) / (r * rh))); });
    return best;
  }
  function countFits(n) { return fitK(n, num(state.ow, 10), num(state.oh, 15)) >= 0.999; }
  /* Taille proposée d (petit côté, grand côté), dans le même sens que le cadre actuel. */
  function sizeDims(d) { return (state.W > state.H && d[0] !== d[1]) ? [d[1], d[0]] : [d[0], d[1]]; }
  function fitsSize(n, d) { var s = sizeDims(d); return fitK(n, num(state.ow, 10), num(state.oh, 15), s[0], s[1]) >= 0.999; }
  /* Dimensions réellement proposées : celles de la feuille « cadres » pour le cadre choisi (sinon pour l'un des cadres en stock). */
  function sizesAvail() { var fr = frameChosen() ? curFrame() : null; return SIZES.filter(function (d) { var k = d[0] + 'x' + d[1]; return fr ? variantOk(fr, k) : anyFrameOk(k); }); }
  function fitsAnySize(n) { return sizesAvail().some(function (d) { return fitsSize(n, d); }); }
  /* Le cadre se choisit en premier : une fois sa dimension choisie, seul ce qui y tient est proposé ; avant, tout ce qui tient dans l'un des cadres. */
  function fitsNow(n) { return state.ok.size ? countFits(n) : fitsAnySize(n); }
  function syncFrame() {
    if (state.ok.size || countFits(state.count)) return;
    var SA = sizesAvail();
    for (var i = 0; i < SA.length; i++) if (fitsSize(state.count, SA[i])) { var s = sizeDims(SA[i]); state.W = s[0]; state.H = s[1]; state.mw = state.W; state.mh = state.H; state.off = []; return; }
  }
  /* Si le nombre de photos ne tient plus avec la dimension choisie, on retient le plus grand nombre qui tient. */
  function fixCount() {
    var n = state.count;
    while (n > 1 && !fitsNow(n)) n = COUNTS[COUNTS.indexOf(n) - 1];
    if (n !== state.count) { state.adjMsg = 'Le nombre de photos a été ramené à ' + n + ' pour tenir dans le cadre.'; state.count = n; state.selected = Math.min(state.selected, n - 1); state.off = []; buildSlotTabs(); }
  }
  function update() { syncFrame(); syncUI(); requestRender(); welcomeDraw(); }

  /* ---------- catalogue ---------- */
  function setCatalogue(cat) {
    state.source = cat.source;
    state.fabrics = (cat.tissus || []).map(function (t) { t.status = 'idle'; return t; });
    state.frames = (cat.cadres && cat.cadres.length) ? cat.cadres : DEFAULT_FRAMES;
    SIZES = (cat.sizes && cat.sizes.length) ? cat.sizes : DEFAULT_SIZES;
    state.options = cat.options || {};
    state.priced = state.frames.some(function (f) { return f.variants && Object.keys(f.variants).some(function (k) { return hasPrice(f.variants[k]); }); });
    var fr = null; state.frames.forEach(function (x) { if (x.id === state.frameId && x.inStock !== false) fr = x; });
    if (!fr) { fr = state.frames.filter(function (x) { return x.inStock !== false; })[0] || state.frames[0]; state.frameId = fr.id; state.fw = fr.profile; if (state.autoOpen) { var d0 = defaultOpen(state.W, state.H, state.fw); state.ow = d0.ow; state.oh = d0.oh; } }
    state.finish = fr.finish; state.fcolor = fr.color;
    buildSizes();
    if (ensureSize()) { if (state.autoOpen) { var d1 = defaultOpen(state.W, state.H, state.fw); state.ow = d1.ow; state.oh = d1.oh; } fixCount(); }
    var wp = $('#wPrice'), mp = state.priced ? minPriceAll() : null;
    if (wp && mp !== null) wp.textContent = money(mp + photoSupMin());
    var stocked = state.fabrics.filter(function (x) { return x.inStock !== false; });
    if (state.mat !== 'white' && (!fabricById(state.mat) || fabricById(state.mat).inStock === false)) state.mat = 'white';
    if (state.mat === 'white' && !state.matChosen && stocked.length) {
      var dflt = fabricById('rayures-grises');
      state.mat = ((dflt && dflt.inStock !== false) ? dflt : stocked[0]).id;
    }
    buildFrames(); buildFabrics();
    var cur = fabricById(state.mat);
    if (cur) ensureFabric(cur).then(update, function () { state.mat = 'white'; update(); });
    var st = $('#catStatus');
    if (ADMIN) {
      st.hidden = false;
      var label = { sheet: 'Catalogue synchronisé depuis la feuille Google', cache: 'Feuille injoignable : dernier catalogue mémorisé sur cet appareil', local: 'Catalogue des fichiers du site (aucune feuille branchée ou feuille injoignable)' }[cat.source] || 'Catalogue indisponible';
      st.textContent = label + ' · ' + state.fabrics.length + ' tissu' + (state.fabrics.length > 1 ? 's' : '') + ' · ' + state.frames.length + ' cadre' + (state.frames.length > 1 ? 's' : '');
    }
    update();
  }
  function chooseFabric(id) {
    var pick0 = fabricById(id); if (pick0 && pick0.inStock === false) return;
    state.mat = id; state.matChosen = true; update();
    var f = fabricById(id), hint = $('#fabHint');
    hint.textContent = '';
    if (!f) return;
    if (f.status !== 'ready') hint.textContent = 'Chargement du tissu…';
    ensureFabric(f).then(function () { if (state.mat === id) hint.textContent = ''; update(); }, function () {
      hint.textContent = 'Ce tissu n’a pas pu être chargé. Un autre tissu peut être choisi.';
      if (state.mat === id) { state.mat = 'white'; update(); }
    });
  }

  /* ---------- import de photo ---------- */
  function loadImage(file, maxSide, cb) {
    if (!file || !/^image\//.test(file.type)) return;
    var url = URL.createObjectURL(file), im = new Image();
    im.onload = function () {
      var k = Math.min(1, maxSide / Math.max(im.naturalWidth, im.naturalHeight));
      var c = newCanvas(im.naturalWidth * k, im.naturalHeight * k);
      c.getContext('2d').drawImage(im, 0, 0, c.width, c.height);
      URL.revokeObjectURL(url); cb(c, im.naturalWidth, im.naturalHeight);
    };
    im.onerror = function () { URL.revokeObjectURL(url); setStatus('Cette image n’a pas pu être lue. Une photo JPEG ou PNG convient.'); };
    im.src = url;
  }
  function setPhoto(i, file) {
    loadImage(file, 2400, function (c, pw, ph) { state.slots[i] = { img: c, name: file.name, pw: pw, ph: ph, sample: false, ox: 0, oy: 0 }; update(); });
  }

  /* ---------- événements ---------- */
  function onClick(sel, fn) { $(sel).addEventListener('click', function (e) { var b = e.target.closest('button'); if (b && this.contains(b)) fn(b); }); }
  function openDefaults() {
    if (!state.autoOpen) return;
    var d = defaultOpen(state.W, state.H, state.fw); state.ow = d.ow; state.oh = d.oh;
    var L = computeLayout();
    if (L.k < 0.999) { state.ow = Math.max(1, Math.floor(L.open[0].w * 10) / 10); state.oh = Math.max(1, Math.floor(L.open[0].h * 10) / 10); }
  }
  function frameChanged() { state.mw = state.W; state.mh = state.H; state.off = []; fixCount(); update(); }

  onClick('#frames', function (b) {
    var id = b.getAttribute('data-frame'); state.ok.frame = true;
    if (state.frames.some(function (fr) { return fr.id === id && fr.inStock === false; })) return;
    state.frames.forEach(function (fr) { if (fr.id === id) { state.frameId = id; state.finish = fr.finish; state.fcolor = fr.color; state.fw = fr.profile; } });
    var moved = ensureSize();
    openDefaults();
    if (moved) frameChanged(); else update();
  });
  onClick('#counts', function (b) { state.ok.count = true; state.adjMsg = ''; state.count = Number(b.getAttribute('data-count')); state.selected = Math.min(state.selected, state.count - 1); state.off = []; buildSlotTabs(); update(); });
  onClick('#slotTabs', function (b) { state.selected = Number(b.getAttribute('data-slot')); update(); });
  onClick('#swatches', function (b) { chooseFabric(b.getAttribute('data-mat')); });

  function bindNum(id, key, lo, hi, after) {
    var el = $(id);
    el.addEventListener('input', function () { var v = parseFloat(this.value); if (isFinite(v) && v >= lo) { state[key] = Math.min(v, hi); after(); } });
    el.addEventListener('change', function () { state[key] = clamp(num(parseFloat(this.value), state[key]), lo, hi); this.value = String(state[key]); after(); });
  }
  onClick('#sizes', function (b) {
    var p = b.getAttribute('data-size').split('x'), w = Number(p[0]), h = Number(p[1]);
    state.ok.size = true;
    if (sizeKey() === w + 'x' + h) { update(); return; }
    var landscape = state.W > state.H;
    if (landscape && w !== h) { var t = w; w = h; h = t; }
    state.W = w; state.H = h;
    state.slots.forEach(function (sl) { if (sl) { sl.ox = 0; sl.oy = 0; } });
    frameChanged();
  });
  onClick('#photoSizes', function (b) {
    var p = b.getAttribute('data-photo').split('x'), lo = Number(p[0]), hi = Number(p[1]);
    state.ok.photo = true; state.adjMsg = '';
    if (photoKey() === lo + 'x' + hi) { update(); return; }
    var landscape = num(state.ow, 10) > num(state.oh, 15);
    state.ow = landscape ? hi : lo; state.oh = landscape ? lo : hi;
    state.autoOpen = false; state.off = [];
    fixCount(); update();
  });

  $('#swapFrame').addEventListener('click', function () {
    var t = state.W; state.W = state.H; state.H = t;
    state.mw = state.W; state.mh = state.H;
    t = state.ow; state.ow = state.oh; state.oh = t;
    state.off = state.off.map(function (o) { return o ? { x: o.y, y: o.x } : o; });
    state.slots.forEach(function (sl) { if (sl) { sl.ox = 0; sl.oy = 0; } });
    fixCount(); update();
  });
  onClick('#orient', function (b) {
    var wantH = b.getAttribute('data-orient') === 'h', a = num(state.ow, 10), c = num(state.oh, 15), lo = Math.min(a, c), hi = Math.max(a, c);
    state.ok.orient = true;
    if ((a > c) === wantH) { update(); return; }
    state.ow = wantH ? hi : lo; state.oh = wantH ? lo : hi;
    state.autoOpen = false; state.off = [];
    state.slots.forEach(function (sl) { if (sl) { sl.ox = 0; sl.oy = 0; } });
    fixCount(); update();
  });
  /* pastilles « i » : au clic (mobile) ou au survol (souris) */
  function infoSet(b, on) { var t = $('#' + b.getAttribute('aria-controls')); if (t) t.hidden = !on; b.setAttribute('aria-expanded', on ? 'true' : 'false'); }
  var canHover = !!(window.matchMedia && window.matchMedia('(hover: hover)').matches);
  Array.prototype.forEach.call(document.querySelectorAll('.info'), function (b) {
    b.addEventListener('click', function () { var pin = b.getAttribute('data-pin') !== '1'; b.setAttribute('data-pin', pin ? '1' : '0'); infoSet(b, pin); });
    if (canHover) {
      b.addEventListener('mouseenter', function () { infoSet(b, true); });
      b.addEventListener('mouseleave', function () { infoSet(b, b.getAttribute('data-pin') === '1'); });
    }
  });
  $('#photoBtn').addEventListener('click', function () { $('#photoFile').click(); });
  $('#photoFile').addEventListener('change', function () { if (this.files[0]) setPhoto(state.selected, this.files[0]); this.value = ''; });
  $('#exportBtn').addEventListener('click', exportPng);

  /* Aimantage : une ouverture déplacée se cale sur l'alignement des autres (bords, centres), sur l'écart réglé entre ouvertures et sur le centre du passe-partout. */
  function snapOpening(L, i, rx, ry, T) {
    var me = L.open[i], gap = L.gap, guides = [];
    function best(raw, size, axis) {
      var cands = [], bestC = null;
      L.open.forEach(function (o, j) {
        if (j === i) return;
        var a = axis === 'x' ? o.x : o.y, l = axis === 'x' ? o.w : o.h;
        cands.push({ p: a, line: 0 }, { p: a + l - size, line: size }, { p: a + l / 2 - size / 2, line: size / 2 });
        cands.push({ p: a + l + gap, line: 0 }, { p: a - gap - size, line: size });
      });
      var mat = axis === 'x' ? L.mw : L.mh;
      cands.push({ p: (mat - size) / 2, line: size / 2 });
      cands.forEach(function (c) { var d = Math.abs(c.p - raw); if (d <= T && (!bestC || d < bestC.d)) bestC = { p: c.p, line: c.line, d: d }; });
      if (bestC) guides.push({ axis: axis, v: bestC.p + bestC.line });
      return bestC ? bestC.p : raw;
    }
    var nx = best(rx, me.w, 'x'), ny = best(ry, me.h, 'y');
    return { x: nx, y: ny, guides: guides.length ? guides : null };
  }

  /* interaction sur le canvas */
  var drag = null;
  /* ---------- zoom dans le plein écran : molette, pincement à deux doigts, double toucher, clavier ---------- */
  var ptrs = {}, pinch = null, tween = 0, tapFs = null, lastTap = null;
  function countPtrs() { return Object.keys(ptrs).length; }
  function zoomAt(px, py, f) {
    var k0 = view.k, k1 = clamp(k0 * f, 1, ZMAX); if (k1 === k0) return;
    var r = k1 / k0, cx = cv.width / 2, cy = cv.height / 2;
    view.px = (px - cx) - ((px - cx) - view.px) * r; view.py = (py - cy) - ((py - cy) - view.py) * r; view.k = k1;
    requestRender();
  }
  function stopTween() { if (tween) { cancelAnimationFrame(tween); tween = 0; } }
  function animateView(k1, px, py) {
    stopTween();
    var k0 = view.k, p0x = view.px, p0y = view.py, cx = cv.width / 2, cy = cv.height / 2, r = k1 / k0, t0 = performance.now();
    var tx = k1 === 1 ? 0 : (px - cx) - ((px - cx) - p0x) * r, ty = k1 === 1 ? 0 : (py - cy) - ((py - cy) - p0y) * r;
    var dur = (window.matchMedia && window.matchMedia('(prefers-reduced-motion: reduce)').matches) ? 0 : 180;
    function step(now) {
      var t = dur ? Math.min(1, (now - t0) / dur) : 1, e = 1 - Math.pow(1 - t, 3);
      view.k = k0 + (k1 - k0) * e; view.px = p0x + (tx - p0x) * e; view.py = p0y + (ty - p0y) * e;
      requestRender(); tween = t < 1 ? requestAnimationFrame(step) : 0;
    }
    tween = requestAnimationFrame(step);
  }
  function twoPts() {
    var ids = Object.keys(ptrs), a = ptrs[ids[0]], b = ptrs[ids[1]];
    return { mx: (a.x + b.x) / 2, my: (a.y + b.y) / 2, d: Math.max(1, Math.hypot(a.x - b.x, a.y - b.y)) };
  }
  function startPinch() {
    if (drag) { drag = null; state.measure = false; state.guides = null; cv.classList.remove('is-grabbing'); requestRender(); }
    stopTween(); tapFs = null; lastTap = null; pinch = twoPts();
  }
  function movePinch() {
    var n = twoPts();
    zoomAt(pinch.mx, pinch.my, n.d / pinch.d);
    view.px += n.mx - pinch.mx; view.py += n.my - pinch.my;
    pinch = n; requestRender();
  }
  function ptrUp(e) { delete ptrs[e.pointerId]; if (pinch && countPtrs() < 2) pinch = null; }
  cv.addEventListener('wheel', function (e) {
    if (!fsOn) return;
    e.preventDefault();
    var p = pt(e), dy = e.deltaY * (e.deltaMode === 1 ? 16 : e.deltaMode === 2 ? 400 : 1);
    stopTween(); zoomAt(p.x, p.y, Math.exp(-dy * (e.ctrlKey ? 0.012 : 0.002)));
  }, { passive: false });
  function pt(e) { var r = cv.getBoundingClientRect(), k = cv.width / r.width; return { x: (e.clientX - r.left) * k, y: (e.clientY - r.top) * k }; }
  function hitTest(p) { for (var i = hits.length - 1; i >= 0; i--) { if (ctx.isPointInPath(hits[i].path, p.x, p.y)) return i; } return -1; }
  var CUR = { nw: 'nwse-resize', se: 'nwse-resize', ne: 'nesw-resize', sw: 'nesw-resize', n: 'ns-resize', s: 'ns-resize', e: 'ew-resize', w: 'ew-resize' };
  function handleAt(p) {
    var r = 14 * (cv.width / Math.max(1, cv.getBoundingClientRect().width));
    for (var k = 0; k < handles.length; k++) { if (Math.abs(p.x - handles[k].x) <= r && Math.abs(p.y - handles[k].y) <= r) return handles[k]; }
    return null;
  }
  cv.addEventListener('pointerdown', function (e) {
    var p = pt(e), hd = handleAt(p), i;
    if (fsOn) { ptrs[e.pointerId] = p; if (pinch) return; if (countPtrs() >= 2) { startPinch(); return; } }
    if (hd) {
      var L0 = computeLayout(), o0 = L0.open[hd.i];
      drag = { resize: hd.id, i: hd.i, sx: p.x, sy: p.y, S: hits[hd.i].S, r0: { x: o0.x, y: o0.y, w: o0.w, h: o0.h }, mw: L0.mw, mh: L0.mh, ex: L0.edgeX, ey: L0.edgeY };
      state.hover = true; state.measure = true; state.autoOpen = false;
      try { cv.setPointerCapture(e.pointerId); } catch (err) { /* facultatif */ }
      update(); return;
    }
    i = hitTest(p);
    if (i < 0) {
      if (state.showHandles) { state.showHandles = false; requestRender(); }
      if (fsOn && view.k > 1.001) { drag = { pan: true, x: p.x, y: p.y }; try { cv.setPointerCapture(e.pointerId); } catch (err) { /* facultatif */ } cv.classList.add('is-grabbing'); }
      return;
    }
    cueDone = true;
    if (state.mode === 'window') state.showHandles = true;
    state.selected = i; state.hover = true; state.measure = state.mode === 'window';
    var Ld = computeLayout(); drag = { i: i, x: p.x, y: p.y, rx: Ld.open[i].x, ry: Ld.open[i].y };
    try { cv.setPointerCapture(e.pointerId); } catch (err) { /* facultatif */ }
    cv.classList.add('is-grabbing'); update();
  });
  cv.addEventListener('pointermove', function (e) {
    var p = pt(e);
    if (fsOn && ptrs[e.pointerId]) { ptrs[e.pointerId] = p; if (pinch) { movePinch(); return; } }
    if (drag && drag.pan) { view.px += p.x - drag.x; view.py += p.y - drag.y; drag.x = p.x; drag.y = p.y; requestRender(); return; }
    if (drag && drag.resize) {
      var d = drag, id = d.resize, dxc = (p.x - d.sx) / d.S, dyc = (p.y - d.sy) / d.S, r0 = d.r0;
      var nx = r0.x, ny = r0.y, nw = r0.w, nh = r0.h;
      if (id.indexOf('e') >= 0) nw = clamp(r0.w + dxc, 1, d.mw - d.ex - r0.x);
      if (id.indexOf('w') >= 0) nw = clamp(r0.w - dxc, 1, r0.x + r0.w - d.ex);
      if (id.indexOf('s') >= 0) nh = clamp(r0.h + dyc, 1, d.mh - d.ey - r0.y);
      if (id.indexOf('n') >= 0) nh = clamp(r0.h - dyc, 1, r0.y + r0.h - d.ey);
      nw = r1(nw); nh = r1(nh);
      if (id.indexOf('w') >= 0) nx = r0.x + r0.w - nw;
      if (id.indexOf('n') >= 0) ny = r0.y + r0.h - nh;
      if (id === 'n' || id === 's') nw = r0.w;
      if (id === 'e' || id === 'w') nh = r0.h;
      state.ow = nw; state.oh = nh;
      var L1 = computeLayout(), o1 = L1.open[d.i], of1 = winOff(d.i);
      of1.x = nx - o1.bx; of1.y = ny - o1.by;
      syncUI(); requestRender(); return;
    }
    if (drag) {
      var h = hits[drag.i];
      if (h) {
        var dx = (p.x - drag.x) / h.S, dy = (p.y - drag.y) / h.S;
        if (!hasMoved && (Math.abs(p.x - drag.x) + Math.abs(p.y - drag.y)) > 2) hasMoved = true;
        if (state.mode === 'photo') {
          var s = slot(drag.i);
          s.ox = clamp(clamp(s.ox, -h.mx, h.mx) + dx, -h.mx, h.mx);
          s.oy = clamp(clamp(s.oy, -h.my, h.my) + dy, -h.my, h.my);
        } else {
          var of = winOff(drag.i), L = computeLayout(), op = L.open[drag.i];
          drag.rx = clamp(drag.rx + dx, op.bx + h.rx0, op.bx + h.rx1);
          drag.ry = clamp(drag.ry + dy, op.by + h.ry0, op.by + h.ry1);
          var sn = snapOpening(L, drag.i, drag.rx, drag.ry, Math.max(0.25, 9 / h.S));
          state.guides = sn.guides;
          of.x = clamp(sn.x - op.bx, h.rx0, h.rx1);
          of.y = clamp(sn.y - op.by, h.ry0, h.ry1);
        }
      }
      drag.x = p.x; drag.y = p.y; requestRender(); return;
    }
    var hv = handleAt(p);
    cv.style.cursor = hv ? CUR[hv.id] : '';
    var over = !hv && hitTest(p) >= 0;
    cv.classList.toggle('can-grab', over && state.mode === 'photo');
    cv.classList.toggle('can-move', over && state.mode === 'window');
  });
  function endDrag() { if (drag) { drag = null; state.measure = false; state.guides = null; cv.classList.remove('is-grabbing'); syncUI(); requestRender(); } }
  cv.addEventListener('pointerup', endDrag);
  cv.addEventListener('pointercancel', endDrag);
  cv.addEventListener('pointerup', ptrUp);
  cv.addEventListener('pointercancel', ptrUp);
  cv.addEventListener('pointerdown', function (e) { tapFs = (fsOn && countPtrs() === 1) ? { x: e.clientX, y: e.clientY, t: Date.now(), id: e.pointerId } : null; });
  cv.addEventListener('pointerup', function (e) {
    var d = tapFs; tapFs = null;
    if (!fsOn || !d || d.id !== e.pointerId || pinch) return;
    if (Math.abs(e.clientX - d.x) > 8 || Math.abs(e.clientY - d.y) > 8 || Date.now() - d.t > 400) { lastTap = null; return; }
    var now = Date.now(), p = pt(e);
    if (lastTap && now - lastTap.t < 350 && Math.hypot(e.clientX - lastTap.x, e.clientY - lastTap.y) < 30) { lastTap = null; animateView(view.k > 1.05 ? 1 : 2.5, p.x, p.y); }
    else lastTap = { x: e.clientX, y: e.clientY, t: now };
  });
  ['gesturestart', 'gesturechange', 'gestureend'].forEach(function (n) { stage.addEventListener(n, function (e) { if (fsOn) e.preventDefault(); }); });  /* Safari : pas de zoom de page, le zoom se fait dans l'aperçu */
  cv.addEventListener('pointerenter', function () { state.hover = true; requestRender(); });
  cv.addEventListener('pointerleave', function () { state.hover = false; endDrag(); requestRender(); });

  /* ---------- aperçu en plein écran (mobile) ----------
     L'aperçu lui-même passe en plein écran : on peut y déplacer les ouvertures, la position est conservée à la fermeture. */
  var fsOn = false, fsPrev = null, fsBtn = null, fsHint = null;
  function fsKey(e) {
    if (e.key === 'Escape') { closeFs(); return; }
    var cx = cv.width / 2, cy = cv.height / 2, st = 40 * (cv.width / Math.max(1, stage.clientWidth));
    if (e.key === '+' || e.key === '=') { stopTween(); zoomAt(cx, cy, 1.3); e.preventDefault(); }
    else if (e.key === '-' || e.key === '_') { stopTween(); zoomAt(cx, cy, 1 / 1.3); e.preventDefault(); }
    else if (e.key === '0') { animateView(1, cx, cy); e.preventDefault(); }
    else if (view.k > 1 && /^Arrow/.test(e.key)) {
      view.px += e.key === 'ArrowLeft' ? st : e.key === 'ArrowRight' ? -st : 0; view.py += e.key === 'ArrowUp' ? st : e.key === 'ArrowDown' ? -st : 0;
      requestRender(); e.preventDefault();
    }
  }
  function resetView() { stopTween(); ptrs = {}; pinch = null; tapFs = null; lastTap = null; view.k = 1; view.px = 0; view.py = 0; }
  function closeFs() {
    if (!fsOn) return;
    fsOn = false; endDrag(); resetView();
    stage.classList.remove('is-fs'); document.body.classList.remove('fs-lock');
    if (fsBtn) { fsBtn.remove(); fsBtn = null; }
    if (fsHint) { fsHint.remove(); fsHint = null; }
    document.removeEventListener('keydown', fsKey);
    state.hover = false; requestRender();
    if (fsPrev && fsPrev.focus) { try { fsPrev.focus(); } catch (e) { /* facultatif */ } }
  }
  function openFs() {
    if (fsOn) return;
    fsOn = true; fsPrev = document.activeElement; resetView();
    stage.classList.add('is-fs'); document.body.classList.add('fs-lock');
    fsBtn = document.createElement('button'); fsBtn.type = 'button'; fsBtn.className = 'fs-close'; fsBtn.textContent = 'Fermer ✕'; fsBtn.setAttribute('aria-label', 'Fermer le plein écran');
    fsBtn.addEventListener('click', closeFs);
    stage.appendChild(fsBtn);
    document.addEventListener('keydown', fsKey);
    fsBtn.focus(); requestRender();
  }
  var tapDown = null;
  function isNarrow() { return window.matchMedia && window.matchMedia('(max-width: 899px)').matches; }
  cv.addEventListener('pointerdown', function (e) { tapDown = fsOn ? null : { x: e.clientX, y: e.clientY, t: Date.now(), id: e.pointerId }; });
  cv.addEventListener('pointerup', function (e) {
    var d = tapDown; tapDown = null;
    if (!d || fsOn || d.id !== e.pointerId || !(isNarrow() || (window.matchMedia && window.matchMedia('(pointer: coarse)').matches))) return;
    if (Math.abs(e.clientX - d.x) < 8 && Math.abs(e.clientY - d.y) < 8 && Date.now() - d.t < 450) openFs();
  });
  cv.addEventListener('pointercancel', function () { tapDown = null; });
  $('#fsOpen').addEventListener('click', openFs);

  stage.addEventListener('dragover', function (e) { e.preventDefault(); });
  stage.addEventListener('drop', function (e) {
    e.preventDefault();
    var f = e.dataTransfer && e.dataTransfer.files && e.dataTransfer.files[0];
    if (!f) return;
    var i = hitTest(pt(e)); if (i < 0) i = state.selected;
    state.selected = i; setPhoto(i, f);
  });

  if (window.ResizeObserver) new ResizeObserver(requestRender).observe(stage); else window.addEventListener('resize', requestRender);
  if (document.fonts && document.fonts.load) {
    Promise.all([document.fonts.load('400 16px "Courier Prime"', 'Atelier Encadré.'), document.fonts.load('500 16px "Manrope"', 'Encadré.'), document.fonts.load('400 12px "Manrope"', 'cm')]).then(requestRender, function () {});
  }

  /* ---------- téléchargement dans un artefact Claude ---------- */
  var c0 = window.claude;
  if (c0 && typeof c0.use === 'function') {
    c0.use('downloads').then(function (d) { state.dl = d || null; if (!state.dl) setStatus('Le téléchargement n’est pas disponible dans cette vue.'); }, function () { state.dl = null; });
  }

  /* ---------- parcours par étape (téléphone) ----------
     En dessous de 900 px de large : l'aperçu reste en haut, une seule étape est affichée dessous, avec Précédent / Suivant.
     Ce sont les mêmes sections que sur ordinateur ; seules des classes changent, rien n'est dupliqué. */
  var WIZ_LABELS = ['Cadre', 'Photos', 'Tissu', 'Résumé'];
  var WIZ_ICONS = ['cadre', 'photos', 'tissu', 'resume'];
  var wiz = { on: false, i: 0, steps: [], tabs: [] };
  /* indicateur « suite » : visible tant qu'il reste du contenu à faire défiler dans l'étape */
  /* L'indicateur « Voir la suite » est remplacé par la barre de défilement toujours visible (CSS). */
  function moreSync() { }
  /* Informations manquantes, par étape : la navigation est libre, seul l'envoi exige que tout soit renseigné. */
  function stepMissing(k) {
    var m = [];
    if (k === 1) {
      if (!state.ok.photo) m.push('choisir le format de la photo');
      if (!state.ok.count) m.push('choisir le nombre de photos');
      if (!ADMIN) {  /* en mode ?admin, l'import n'est pas exigé (tests) */
        var done = 0, n;
        for (n = 0; n < state.count; n++) if (state.slots[n] && !state.slots[n].sample) done++;
        if (done < state.count) m.push(state.count === 1 ? 'importer la photo' : 'importer toutes les photos (' + done + ' sur ' + state.count + ')');
      }
      if (!state.ok.orient) m.push('choisir l’orientation de la photo');
    }
    if (k === 2) { if (!state.matChosen) m.push('choisir un tissu (ou « Sans tissu »)'); }
    if (k === 0) { if (state.frames.length > 1 && !state.ok.frame) m.push('choisir la finition du cadre'); if (!state.ok.size) m.push('choisir la dimension du cadre'); }
    return m;
  }
  function allMissing() {
    var out = [];
    [0, 1, 2].forEach(function (k) { stepMissing(k).forEach(function (t) { out.push({ k: k, t: t }); }); });
    return out;
  }
  function gateSync() {
    var box = $('#missing'); if (!box) return;
    var miss = allMissing(), sb = $('#sendBtn');
    box.textContent = '';
    if (miss.length) {
      var p = document.createElement('p'); p.className = 'missing-title'; p.textContent = 'Informations manquantes pour envoyer la création :'; box.appendChild(p);
      var ul = document.createElement('ul');
      miss.forEach(function (it) {
        var li = document.createElement('li'), b = document.createElement('button');
        b.type = 'button'; b.className = 'link'; b.textContent = WIZ_LABELS[it.k] + ' : ' + it.t;
        b.addEventListener('click', function () { wizShow(it.k, true); });
        li.appendChild(b); ul.appendChild(li);
      });
      box.appendChild(ul);
    }
    box.hidden = miss.length === 0;
    if (sb) { sb.disabled = miss.length > 0; if (miss.length) sb.setAttribute('aria-describedby', 'missing'); else sb.removeAttribute('aria-describedby'); }
    if (wiz.tabs) wiz.tabs.forEach(function (t, k) { if (k < 3) t.classList.toggle('is-todo', stepMissing(k).length > 0); });
  }
  function wizShow(i, byUser) {
    var last = wiz.steps.length - 1;
    wiz.i = Math.max(0, Math.min(last, i));
    wiz.steps.forEach(function (s, k) { s.classList.toggle('is-current', k === wiz.i); });
    wiz.tabs.forEach(function (b, k) {
      if (k === wiz.i) b.setAttribute('aria-current', 'step'); else b.removeAttribute('aria-current');
      b.classList.toggle('is-done', k < wiz.i);
    });
    var panel = $('#controls'); panel.scrollTop = 0;
    moreSync(); requestRender();
    if (byUser) { var h2 = wiz.steps[wiz.i].querySelector('h2'); if (h2) { h2.setAttribute('tabindex', '-1'); try { h2.focus({ preventScroll: true }); } catch (e) { /* facultatif */ } } }
  }
  function wizSync() {
    var on = true;  /* le parcours par étape s'applique à toutes les largeurs */
    if (on === wiz.on) return;
    wiz.on = on;
    document.body.classList.toggle('is-wizard', on);
    $('#wizNav').hidden = !on;
    if (on) wizShow(wiz.i, false);
    moreSync(); requestRender();
  }
  /* ---------- page d'introduction : affichée à l'arrivée, le configurateur s'ouvre sur #creer ---------- */
  /* Visuel de la page d'introduction : même rendu que le configurateur (réglages en cours), sans cotes. */
  function welcomeDraw() {
    var cv = document.getElementById('wCanvas');
    if (!cv || !document.body.classList.contains('is-welcome')) return;
    try {
      var src = renderCanvas(1000, false);
      cv.width = src.width; cv.height = src.height;
      cv.getContext('2d').drawImage(src, 0, 0);
      cv.style.aspectRatio = src.width + ' / ' + src.height;
      var px = cv.getContext('2d').getImageData(3, Math.round(cv.height / 2), 1, 1).data;
      cv.parentNode.style.background = 'rgb(' + px[0] + ',' + px[1] + ',' + px[2] + ')';
    } catch (e) { /* le visuel est facultatif */ }
  }
  function welcomeSet(on) {
    document.body.classList.toggle('is-welcome', on);
    $('#welcome').hidden = !on;
    if (on) { window.scrollTo(0, 0); welcomeDraw(); } else { $('#controls').scrollTop = 0; requestRender(); moreSync(); }
  }
  function goHome() {
    try { history.pushState(null, '', location.pathname + location.search); } catch (err) { /* facultatif */ }
    welcomeSet(true);
  }
  /* Carrousel d'ambiances (page d'introduction) : balayage tactile, puces, clic pour passer à la suivante */
  function carouselInit() {
    var car = document.getElementById('wCar'), track = document.getElementById('wTrack');
    if (!car || !track) return;
    var dots = Array.prototype.slice.call(car.querySelectorAll('.w-dot')), n = dots.length, raf = 0;
    var reduced = window.matchMedia && window.matchMedia('(prefers-reduced-motion: reduce)').matches;
    function cur() { return Math.max(0, Math.min(n - 1, Math.round(track.scrollLeft / Math.max(1, track.clientWidth)))); }
    function sync() {
      var i = cur();
      dots.forEach(function (d, k) { d.classList.toggle('is-on', k === i); if (k === i) d.setAttribute('aria-current', 'true'); else d.removeAttribute('aria-current'); });
    }
    function go(k) { k = (k + n) % n; track.scrollTo({ left: k * track.clientWidth, behavior: reduced ? 'auto' : 'smooth' }); }
    track.addEventListener('scroll', function () { if (raf) return; raf = requestAnimationFrame(function () { raf = 0; sync(); }); }, { passive: true });
    dots.forEach(function (d, k) { d.addEventListener('click', function () { go(k); }); });
    Array.prototype.forEach.call(track.querySelectorAll('img'), function (im) { im.addEventListener('click', function () { go(cur() + 1); }); });
    track.addEventListener('keydown', function (e) {
      if (e.key === 'ArrowRight') { e.preventDefault(); go(cur() + 1); } else if (e.key === 'ArrowLeft') { e.preventDefault(); go(cur() - 1); }
    });
    window.addEventListener('resize', function () { track.scrollLeft = cur() * track.clientWidth; sync(); });
    sync();
  }
  function welcomeInit() {
    carouselInit();
    var inApp = function () { return location.hash === '#creer'; };
    $('#startBtn').addEventListener('click', function () { try { history.pushState(null, '', '#creer'); } catch (e) { /* facultatif */ } welcomeSet(false); });
    var brand = document.querySelector('.brand');
    if (brand) brand.addEventListener('click', function (e) { e.preventDefault(); goHome(); });
    var hb = $('#homeBtn'); if (hb) hb.addEventListener('click', goHome);
    window.addEventListener('popstate', function () { welcomeSet(!inApp()); });
    window.addEventListener('hashchange', function () { welcomeSet(!inApp()); });
    welcomeSet(!inApp());
  }
  function wizInit() {
    wiz.steps = Array.prototype.slice.call(document.querySelectorAll('#controls > .step'));
    var nav = $('#wizNav');
    wiz.steps.forEach(function (s, k) {
      var b = document.createElement('button'); b.type = 'button'; b.className = 'wiz-step'; b.innerHTML = '<svg class="ico" aria-hidden="true" focusable="false"><use href="#i-' + (WIZ_ICONS[k] || 'cadre') + '"/></svg><span>' + (WIZ_LABELS[k] || String(k + 1)) + '</span>';
      b.setAttribute('aria-label', 'Étape ' + (k + 1) + ' sur ' + wiz.steps.length + ' : ' + (WIZ_LABELS[k] || ''));
      b.addEventListener('click', function () { wizShow(k, true); });
      nav.appendChild(b); wiz.tabs.push(b);
      var last = wiz.steps.length - 1, act = document.createElement('div');
      act.className = 'wiz-actions' + (k === last ? ' one' : '');
      if (k === 0) {
        var hm = document.createElement('button'); hm.type = 'button'; hm.className = 'btn ghost wiz-prev wiz-home';
        hm.textContent = '← Accueil'; hm.addEventListener('click', goHome); act.appendChild(hm);
      } else {
        var pv = document.createElement('button'); pv.type = 'button'; pv.className = 'btn ghost wiz-prev';
        pv.textContent = '← Précédent'; pv.addEventListener('click', function () { wizShow(k - 1, true); }); act.appendChild(pv);
      }
      if (k < last) {
        var nx = document.createElement('button'); nx.type = 'button'; nx.className = 'btn primary wiz-next';
        var nl = document.createElement('span'), np = document.createElement('span'), na = document.createElement('span');
        nl.textContent = 'Suivant'; np.className = 'nx-p'; np.hidden = true; na.setAttribute('aria-hidden', 'true'); na.textContent = ' →';
        nx.appendChild(nl); nx.appendChild(np); nx.appendChild(na);
        nx.addEventListener('click', function () { wizShow(k + 1, true); }); act.appendChild(nx);
      }
      s.appendChild(act);
    });
    gateSync(); syncPrice();
    var ctl = $('#controls');
    ctl.addEventListener('scroll', moreSync, { passive: true });
    if (window.ResizeObserver) { var ro = new ResizeObserver(moreSync); ro.observe(ctl); wiz.steps.forEach(function (s) { ro.observe(s); }); }
    $('#placeFs').addEventListener('click', openFs);
    var pcard = $('#placeCard');
    if (pcard) { pcard.addEventListener('click', openFs); pcard.addEventListener('keydown', function (e) { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); openFs(); } }); }
    var mq = window.matchMedia && window.matchMedia('(max-width: 899px)');
    if (mq) { if (mq.addEventListener) mq.addEventListener('change', wizSync); else if (mq.addListener) mq.addListener(wizSync); }
    window.addEventListener('resize', function () { wizSync(); moreSync(); });
    wizSync();
  }

  /* ---------- démarrage ---------- */
  function snapshot() {
    return { W: state.W, H: state.H, fw: state.fw, count: state.count, ow: state.ow, oh: state.oh, gap: state.gap, autoOpen: state.autoOpen, mat: state.mat, matChosen: state.matChosen, frameId: state.frameId, ok: state.ok };
  }
  function start(saved) {
    if (saved && saved.W) {
      ['W', 'H', 'fw', 'count', 'ow', 'oh', 'gap', 'autoOpen', 'mat', 'matChosen', 'frameId'].forEach(function (k) { if (saved[k] !== undefined) state[k] = saved[k]; });
      state.ok = saved.ok ? { frame: !!saved.ok.frame, size: !!saved.ok.size, photo: !!saved.ok.photo, count: !!saved.ok.count, orient: saved.ok.orient !== false && (saved.ok.orient || saved.ok.photo !== undefined) } : { frame: true, size: true, photo: true, count: true, orient: true };
      if (!SIZES.some(function (d) { var a = Math.min(state.W, state.H), b = Math.max(state.W, state.H); return d[0] === a && d[1] === b; })) { state.W = 26; state.H = 26; }
      state.mw = state.W; state.mh = state.H; state.autoOpen = false;
      if (!photoKey()) { state.ow = 10; state.oh = 7.5; }
      if (COUNTS.indexOf(state.count) < 0) state.count = 1;
      fixCount();
    }
    COUNTS.forEach(function (n) {
      var b = mkChip(String(n), 'data-count', n), pr = document.createElement('span'); pr.className = 'pr'; pr.hidden = true; b.appendChild(pr); $('#counts').appendChild(b);
    });
    PHOTOS.forEach(function (p) { $('#photoSizes').appendChild(mkChip(p.label, 'data-photo', p.a + 'x' + p.b)); });
    [['v', 'Verticale'], ['h', 'Horizontale']].forEach(function (o) { $('#orient').appendChild(mkChip(o[1], 'data-orient', o[0])); });
    buildSizes(); buildFrames(); buildSlotTabs(); update(); wizInit(); welcomeInit();
    if (window.claude && window.claude.hot && window.claude.hot.snapshot) window.claude.hot.snapshot(snapshot);
    window.EncadreCatalogue.load(CFG).then(setCatalogue, function () { setCatalogue({ tissus: [], cadres: [], source: 'none' }); });
  }
  var hot = window.claude && window.claude.hot;
  function go(saved) { loadSample(function () { start(saved); }); }
  if (hot && hot.ready) hot.ready(go); else go((hot && hot.data) || {});
})();
