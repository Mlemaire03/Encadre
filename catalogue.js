/* Chargement du catalogue (tissus, cadres) : Google Sheets publié en CSV, puis dernier catalogue mémorisé, puis fichiers locaux. */
(function () {
  'use strict';
  var CACHE_KEY = 'encadre.catalogue.v1';

  function parseCsv(text) {
    var rows = [], row = [], cell = '', q = false, i, c;
    text = String(text).replace(/^\uFEFF/, '');
    var first = text.split(/\r?\n/)[0] || '';
    var sep = (first.split(';').length > first.split(',').length) ? ';' : ',';
    for (i = 0; i < text.length; i++) {
      c = text[i];
      if (q) {
        if (c === '"') { if (text[i + 1] === '"') { cell += '"'; i++; } else q = false; }
        else cell += c;
      } else if (c === '"') q = true;
      else if (c === sep) { row.push(cell); cell = ''; }
      else if (c === '\n' || c === '\r') {
        if (c === '\r' && text[i + 1] === '\n') i++;
        row.push(cell); cell = '';
        if (row.some(function (x) { return x.trim() !== ''; })) rows.push(row);
        row = [];
      } else cell += c;
    }
    row.push(cell);
    if (row.some(function (x) { return x.trim() !== ''; })) rows.push(row);
    if (!rows.length) return [];
    var heads = rows[0].map(key);
    return rows.slice(1).map(function (r) {
      var o = {};
      heads.forEach(function (h, k) { if (h) o[h] = (r[k] || '').trim(); });
      return o;
    });
  }
  function key(s) {
    return String(s).normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase().replace(/[^a-z0-9]+/g, '_').replace(/^_|_$/g, '');
  }
  function slug(s) { return key(s).replace(/_/g, '-'); }
  function pick(o, names) { for (var i = 0; i < names.length; i++) if (o[names[i]] !== undefined && o[names[i]] !== '') return o[names[i]]; return ''; }
  function yes(v, dflt) {
    if (v === undefined || v === '') return dflt;
    return /^(oui|o|yes|y|true|vrai|1|x|ok|dispo|disponible)$/i.test(String(v).trim());
  }
  function numFr(v, d) { var n = parseFloat(String(v).replace(',', '.')); return isFinite(n) ? n : d; }

  function cleanTissus(rows) {
    var seen = {}, out = [];
    rows.forEach(function (o, idx) {
      var nom = pick(o, ['nom', 'name', 'tissu']), img = pick(o, ['image', 'image_url', 'photo', 'url']);
      if (!nom || !img) return;
      var id = slug(pick(o, ['id', 'reference', 'ref'])) || slug(nom);
      if (seen[id]) return; seen[id] = 1;
      if (!yes(pick(o, ['disponible', 'dispo', 'actif', 'en_stock']), true)) return;
      out.push({
        id: id, name: nom, collection: pick(o, ['collection', 'famille', 'categorie']) || '',
        src: img, realW: numFr(pick(o, ['largeur_reelle_cm', 'largeur_reelle', 'largeur_cm', 'largeur']), 0),
        order: numFr(pick(o, ['ordre', 'order', 'position']), 1000 + idx)
      });
    });
    out.sort(function (a, b) { return a.order - b.order; });
    return out;
  }
  function cleanCadres(rows) {
    var seen = {}, out = [];
    rows.forEach(function (o, idx) {
      var nom = pick(o, ['nom', 'name']); if (!nom) return;
      var id = slug(pick(o, ['id', 'reference', 'ref'])) || slug(nom);
      if (seen[id]) return; seen[id] = 1;
      if (!yes(pick(o, ['disponible', 'dispo', 'actif', 'en_stock']), true)) return;
      var hex = pick(o, ['couleur', 'color']);
      out.push({
        id: id, name: nom, finish: key(pick(o, ['finition', 'finish'])) || 'noir',
        color: /^#?[0-9a-f]{6}$/i.test(hex) ? (hex[0] === '#' ? hex : '#' + hex) : '',
        profile: numFr(pick(o, ['profil_cm', 'profil', 'largeur_profil_cm']), 1.5),
        order: numFr(pick(o, ['ordre', 'order', 'position']), 1000 + idx)
      });
    });
    out.sort(function (a, b) { return a.order - b.order; });
    return out;
  }

  function get(url, ms) {
    var ctl = window.AbortController ? new AbortController() : null, t = ctl && setTimeout(function () { ctl.abort(); }, ms || 8000);
    return fetch(url, { cache: 'no-cache', signal: ctl ? ctl.signal : undefined }).then(function (r) {
      if (t) clearTimeout(t);
      if (!r.ok) throw new Error('HTTP ' + r.status);
      return r.text();
    }, function (e) { if (t) clearTimeout(t); throw e; });
  }
  function cacheRead() { try { return JSON.parse(localStorage.getItem(CACHE_KEY) || 'null'); } catch (e) { return null; } }
  function cacheWrite(v) { try { localStorage.setItem(CACHE_KEY, JSON.stringify(v)); } catch (e) { /* stockage indisponible */ } }

  /* Retourne { tissus, cadres, source: 'sheet' | 'cache' | 'local', at } */
  function load(cfg) {
    var remoteT = cfg.tissusCsv, remoteC = cfg.cadresCsv;
    function local() {
      return Promise.all([
        get(cfg.tissusLocal).then(function (t) { return cleanTissus(parseCsv(t)); }),
        get(cfg.cadresLocal).then(function (t) { return cleanCadres(parseCsv(t)); }, function () { return []; })
      ]).then(function (r) { return { tissus: r[0], cadres: r[1], source: 'local', at: Date.now() }; });
    }
    if (!remoteT) return local();
    return Promise.all([
      get(remoteT).then(function (t) { return cleanTissus(parseCsv(t)); }),
      remoteC ? get(remoteC).then(function (t) { return cleanCadres(parseCsv(t)); }, function () { return []; }) : Promise.resolve([])
    ]).then(function (r) {
      if (!r[0].length) throw new Error('catalogue vide');
      var cat = { tissus: r[0], cadres: r[1], source: 'sheet', at: Date.now() };
      cacheWrite(cat);
      return cat;
    }).catch(function () {
      var c = cacheRead();
      if (c && c.tissus && c.tissus.length) { c.source = 'cache'; return c; }
      return local();
    });
  }

  window.EncadreCatalogue = { load: load, parseCsv: parseCsv, cleanTissus: cleanTissus, cleanCadres: cleanCadres };
})();
