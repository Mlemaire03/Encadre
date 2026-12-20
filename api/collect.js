/* Réception des créations envoyées depuis le site (Vercel + Vercel Blob).
   Variables d'environnement à définir sur Vercel :
   - BLOB_READ_WRITE_TOKEN : ajoutée automatiquement quand le stockage « Blob » est relié au projet
   - ADMIN_PASSWORD : mot de passe de la page admin.html
   Les fichiers sont stockés en privé : seule la page admin.html (avec le mot de passe) peut les lire. */
const { Readable } = require('node:stream');

const MAX_BYTES = 4.2 * 1024 * 1024;         // 4,2 Mo par fichier (Vercel refuse de toute façon au-delà de 4,5 Mo)
const MAX_FILES = 25;                        // fichiers par création
const TYPES = { jpg: 'image/jpeg', jpeg: 'image/jpeg', png: 'image/png', html: 'text/html; charset=utf-8', json: 'application/json' };
const ID_RE = /^[A-Z0-9]{4}-[A-Z0-9]{4}$/;
const NAME_RE = /^[A-Za-z0-9][A-Za-z0-9._-]{0,79}$/;

function send(res, code, obj) {
  res.statusCode = code;
  res.setHeader('Content-Type', 'application/json; charset=utf-8');
  res.setHeader('Cache-Control', 'no-store');
  res.end(JSON.stringify(obj));
}
function isAdmin(req) {
  const pw = process.env.ADMIN_PASSWORD;
  return !!pw && req.headers['x-admin-password'] === pw;
}
async function readBody(req, max) {
  const chunks = []; let size = 0;
  for await (const c of req) {
    size += c.length;
    if (size > max) { const e = new Error('too large'); e.code = 413; throw e; }
    chunks.push(c);
  }
  return Buffer.concat(chunks);
}
async function readText(pathname) {
  const { get } = require('@vercel/blob');
  const r = await get(pathname, { access: 'private', useCache: false });
  if (!r || !r.stream) return null;
  return new Response(r.stream).text();
}

module.exports = async function handler(req, res) {
  try {
    const { put, list, get } = require('@vercel/blob');
    const q = new URL(req.url, 'http://x').searchParams;
    const action = q.get('action');

    // --- dépôt d'un fichier (public, mais limité : taille, type, nombre) ---
    if (req.method === 'POST' && action === 'file') {
      const id = q.get('id') || '', name = q.get('name') || '';
      const ext = (name.split('.').pop() || '').toLowerCase();
      if (!ID_RE.test(id) || !NAME_RE.test(name) || !TYPES[ext]) return send(res, 400, { error: 'invalid' });
      const existing = await list({ prefix: 'submissions/' + id + '/', limit: MAX_FILES + 1 });
      if (existing.blobs.length >= MAX_FILES && !existing.blobs.some(b => b.pathname === 'submissions/' + id + '/' + name)) return send(res, 429, { error: 'too many files' });
      const body = await readBody(req, MAX_BYTES);
      if (!body.length) return send(res, 400, { error: 'empty' });
      await put('submissions/' + id + '/' + name, body, { access: 'private', contentType: TYPES[ext], allowOverwrite: true, addRandomSuffix: false });
      return send(res, 200, { ok: true });
    }

    // --- tout le reste : réservé à l'admin ---
    if (!isAdmin(req)) return send(res, 401, { error: 'unauthorized' });

    // liste des créations
    if (req.method === 'GET' && action === 'list') {
      let cursor, all = [];
      for (let page = 0; page < 10; page++) {
        const r = await list({ prefix: 'submissions/', limit: 1000, cursor });
        all = all.concat(r.blobs);
        if (!r.hasMore) break;
        cursor = r.cursor;
      }
      const byId = {};
      all.forEach(b => {
        const m = /^submissions\/([^/]+)\/(.+)$/.exec(b.pathname); if (!m) return;
        (byId[m[1]] = byId[m[1]] || { id: m[1], files: [], date: b.uploadedAt }).files.push({ name: m[2], size: b.size });
        if (new Date(b.uploadedAt) > new Date(byId[m[1]].date)) byId[m[1]].date = b.uploadedAt;
      });
      const items = Object.values(byId).sort((a, b) => new Date(b.date) - new Date(a.date)).slice(0, 200);
      await Promise.all(items.map(async it => {
        if (!it.files.some(f => f.name === 'creation.json')) return;
        try { const j = JSON.parse(await readText('submissions/' + it.id + '/creation.json')); it.prenom = j.prenom; it.email = j.email; it.commentaire = j.commentaire; it.resume = { cadre: j.cadre, ouvertures: j.ouvertures, tissu: j.tissu }; } catch (e) { /* fiche illisible : on garde la ligne */ }
      }));
      return send(res, 200, { items });
    }

    // lecture d'un fichier
    if (req.method === 'GET' && action === 'file') {
      const id = q.get('id') || '', name = q.get('name') || '';
      const ext = (name.split('.').pop() || '').toLowerCase();
      if (!ID_RE.test(id) || !NAME_RE.test(name) || !TYPES[ext]) return send(res, 400, { error: 'invalid' });
      const r = await get('submissions/' + id + '/' + name, { access: 'private', useCache: false });
      if (!r || !r.stream) return send(res, 404, { error: 'not found' });
      res.statusCode = 200;
      res.setHeader('Content-Type', TYPES[ext]);
      res.setHeader('Cache-Control', 'no-store');
      Readable.fromWeb(r.stream).pipe(res);
      return;
    }

    return send(res, 404, { error: 'unknown action' });
  } catch (e) {
    if (e && e.code === 413) return send(res, 413, { error: 'too large' });
    console.error(e);
    return send(res, 500, { error: 'server', detail: String((e && e.message) || e).slice(0, 300) });
  }
};
