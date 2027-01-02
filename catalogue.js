/* Chargement du catalogue (tissus, cadres) : Google Sheets publié en CSV, puis dernier catalogue mémorisé, puis fichiers locaux. */
(function () {
  'use strict';
  var CACHE_KEY = 'encadre.catalogue.v3';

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
  /* Prix : « 45 », « 45,50 », « 45 € », « CHF 45.-» ; vide ou illisible = pas de prix (null). */
  function priceOf(v) {
    var t = String(v === undefined ? '' : v).replace(/[\s\u00a0]/g, '').replace(/[^0-9.,]/g, '');
    if (!t) return null;
    t = t.replace(',', '.').replace(/\.(?=.*\.)/g, '');
    var n = parseFloat(t);
    return isFinite(n) && n >= 0 ? n : null;
  }
  /* Dimension : « 21x30 », « 21 x 30 », « 21×30 cm », « 7,5 x 10 » -> { a: petit côté, b: grand côté, key: '21x30' }. */
  function dimOf(v) {
    var m = /(\d+(?:[.,]\d+)?)\s*[x×*]\s*(\d+(?:[.,]\d+)?)/i.exec(String(v || ''));
    if (!m) return null;
    var x = numFr(m[1], 0), y = numFr(m[2], 0);
    if (!(x > 0 && y > 0)) return null;
    var a = Math.min(x, y), b = Math.max(x, y);
    return { a: a, b: b, key: a + 'x' + b };
  }

  function cleanTissus(rows) {
    var seen = {}, out = [];
    rows.forEach(function (o, idx) {
      var nom = pick(o, ['nom', 'name', 'tissu']), img = pick(o, ['image', 'image_url', 'photo', 'url']);
      if (!nom || !img) return;
      var id = slug(pick(o, ['id', 'reference', 'ref'])) || slug(nom);
      if (seen[id]) return; seen[id] = 1;
      out.push({
        inStock: yes(pick(o, ['disponible', 'dispo', 'actif', 'en_stock']), true),
        id: id, name: nom, collection: pick(o, ['collection', 'famille', 'categorie']) || '',
        price: priceOf(pick(o, ['prix', 'price', 'tarif', 'supplement', 'supplement_prix'])) || 0,
        src: img, realW: numFr(pick(o, ['largeur_reelle_cm', 'largeur_reelle', 'largeur_cm', 'largeur']), 0),
        order: numFr(pick(o, ['ordre', 'order', 'position']), 1000 + idx), row: idx
      });
    });
    out.sort(function (a, b) { return a.order - b.order; });
    return out;
  }
  /* Cadres : une ligne par cadre + couleur + dimension (+ prix). Les lignes d'un même cadre et d'une même couleur
     sont regroupées en un seul choix de couleur, avec une variante (prix, disponibilité) par dimension.
     Ancien format (une ligne par finition, sans colonne dimension) : accepté, sans prix. */
  function cleanCadres(rows) {
    var groups = {}, out = [];
    rows.forEach(function (o, idx) {
      var model = pick(o, ['cadre', 'modele', 'nom_cadre']);
      var rawCol = pick(o, ['couleur', 'color', 'coloris']);
      var hex = pick(o, ['couleur_hex', 'hex', 'code_couleur']);
      if (!hex && /^#?[0-9a-f]{6}$/i.test(rawCol)) { hex = rawCol; rawCol = ''; }
      var colName = rawCol || pick(o, ['nom', 'name']);
      if (!model && !colName) return;
      var gk = slug(model + ' ' + colName), dim = dimOf(pick(o, ['dimension', 'dimensions', 'taille', 'format']));
      var g = groups[gk];
      if (!g) {
        var txt = key(model + ' ' + colName), fin = key(pick(o, ['finition', 'finish']));
        if (!fin || fin === 'autre') fin = /noyer|walnut/.test(txt) ? 'noyer' : /noir|black|ebene/.test(txt) ? 'noir' : /chene|oak|naturel/.test(txt) ? 'chene' : 'autre';
        g = groups[gk] = {
          id: slug(pick(o, ['id', 'reference', 'ref'])) || gk, model: model, colorName: colName,
          finish: fin, color: /^#?[0-9a-f]{6}$/i.test(hex) ? (hex[0] === '#' ? hex : '#' + hex) : '',
          profile: numFr(pick(o, ['profil_cm', 'profil', 'largeur_profil_cm']), 1.5),
          order: numFr(pick(o, ['ordre', 'order', 'position']), 1000 + idx), variants: {}
        };
        out.push(g);
      }
      var vk = dim ? dim.key : '*';
      if (!g.variants[vk]) g.variants[vk] = {
        price: priceOf(pick(o, ['prix', 'price', 'tarif'])),
        inStock: yes(pick(o, ['disponible', 'dispo', 'actif', 'en_stock']), true)
      };
    });
    var models = {};
    out.forEach(function (g) { if (g.model) models[g.model.toLowerCase()] = 1; });
    var severalModels = Object.keys(models).length > 1;
    out.forEach(function (g) {
      g.name = (g.model && g.colorName) ? g.model + ' – ' + g.colorName : (g.colorName || g.model);
      g.short = severalModels ? g.name : (g.colorName || g.model);
      g.inStock = Object.keys(g.variants).some(function (k) { return g.variants[k].inStock; });
    });
    out.sort(function (a, b) { return a.order - b.order; });
    return out;
  }
  /* Options (feuille « options ») : colonnes option, valeur, prix. Ex. « photos | 2 | 5 » = supplément de 5 € pour 2 photos.
     Résultat : { photos: { '1': 0, '2': 5, '4': 12 } }. Une ligne sans prix lisible est ignorée ; les autres colonnes (ex. commentaire) aussi. */
  function cleanOptions(rows) {
    var out = {};
    rows.forEach(function (o) {
      var opt = key(pick(o, ['option', 'nom', 'type'])), val = String(pick(o, ['valeur', 'value', 'nombre'])).trim().replace(/[^0-9a-z.,]+/gi, '').replace(',', '.');
      var p = priceOf(pick(o, ['prix', 'price', 'supplement', 'tarif']));
      if (!opt || !val || p === null) return;
      (out[opt] = out[opt] || {})[val] = p;
    });
    return out;
  }
  /* Lien de la feuille « options » : optionsCsv, ou à défaut optionsLocal. Sans lien ou injoignable : aucune option (pas de supplément). */
  function loadOptions(cfg) {
    var url = cfg.optionsCsv || cfg.optionsLocal;
    if (!url) return Promise.resolve({});
    return get(url).then(function (t) { return cleanOptions(parseCsv(t)); }, function () { return {}; });
  }

  /* Dimensions proposées = celles qui figurent dans la feuille, du plus petit au plus grand. */
  function sizesOf(cadres) {
    var seen = {}, list = [];
    (cadres || []).forEach(function (g) {
      Object.keys(g.variants || {}).forEach(function (k) {
        if (k === '*' || seen[k]) return; seen[k] = 1;
        var p = k.split('x'); list.push([Number(p[0]), Number(p[1])]);
      });
    });
    list.sort(function (x, y) { return (x[0] * x[1]) - (y[0] * y[1]) || x[0] - y[0]; });
    return list;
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
        get(cfg.cadresLocal).then(function (t) { return cleanCadres(parseCsv(t)); }, function () { return []; }),
        loadOptions(cfg)
      ]).then(function (r) { return { tissus: r[0], cadres: r[1], sizes: sizesOf(r[1]), options: r[2], source: 'local', at: Date.now() }; });
    }
    if (!remoteT) return local();
    return Promise.all([
      get(remoteT).then(function (t) { return cleanTissus(parseCsv(t)); }),
      remoteC ? get(remoteC).then(function (t) { return cleanCadres(parseCsv(t)); }, function () { return []; }) : Promise.resolve([]),
      loadOptions(cfg)
    ]).then(function (r) {
      if (!r[0].length) throw new Error('catalogue vide');
      var cat = { tissus: r[0], cadres: r[1], sizes: sizesOf(r[1]), options: r[2], source: 'sheet', at: Date.now() };
      cacheWrite(cat);
      return cat;
    }).catch(function () {
      var c = cacheRead();
      if (c && c.tissus && c.tissus.length) { c.source = 'cache'; return c; }
      return local();
    });
  }

  window.EncadreCatalogue = { load: load, parseCsv: parseCsv, cleanTissus: cleanTissus, cleanCadres: cleanCadres, cleanOptions: cleanOptions, sizesOf: sizesOf, priceOf: priceOf, dimOf: dimOf };
})();
