// previews.js — private/unlisted preview pages.
//
// The super_admin uploads a self-contained .html file OR a .zip static-site
// bundle through the Admin Portal "Private pages" console. Each becomes a
// page served at /preview/<slug>/. Pages are UNLISTED: never linked, never
// in the sitemap, and served with `X-Robots-Tag: noindex` so a URL can be
// handed to a client without exposing it site-wide. A page can be LOCKED,
// which gates it behind an account: a super_admin, or anyone invited by email
// (see previewAccess.js). Everyone else gets a 404, so a locked URL does not
// even reveal that something lives there.
//
// WHY THE BACKEND SERVES /preview (not nginx static)
// --------------------------------------------------
// Locked pages need a per-request auth decision (does this session belong to
// the super_admin?), which static nginx can't make. So nginx proxies
// /preview/ here, the same way it proxies /blog. Files live under
// PREVIEW_ROOT, OUTSIDE the frontend dist, so a deploy that replaces
// /var/www never deletes an uploaded preview.
//
// SECURITY MODEL
//   * Upload/list/lock/delete are super_admin only (requireSuperAdmin).
//   * Served pages run on the app origin, so an uploaded page's JavaScript
//     shares the origin with /api. That is acceptable ONLY because the sole
//     uploader is the trusted operator publishing their own or their
//     client's own content — there is no untrusted-author path. The session
//     cookie is httpOnly, so page JS cannot read it.
//   * Zip extraction is guarded against zip-slip: every entry must resolve
//     INSIDE the page directory (safeJoin) or it is dropped.
//   * The public serve path only ever reads files via safeJoin under the
//     page's own directory, so `/preview/x/../../etc/passwd`-style requests
//     cannot escape.

const express = require('express');
const fsp = require('fs/promises');
const path = require('path');
const multer = require('multer');
const AdmZip = require('adm-zip');

const pool = require('./db');
const { requireSuperAdmin } = require('./auth');
const {
  currentUser,
  canOpen,
  addInvite,
  inviteToItem,
  emailInvite,
  openInvite
} = require('./previewAccess');

const adminRouter = express.Router();
// strict routing so `/preview/x` and `/preview/x/` are distinct routes and
// the trailing-slash redirect below can't loop.
const htmlRouter = express.Router({ strict: true });

const SITE_ORIGIN = process.env.SITE_ORIGIN || 'https://penumbra-tech.com';

// Persistent store, deliberately OUTSIDE the deploy-replaced web root. On the
// EC2 box the backend runs as `ubuntu`, so this resolves to
// /home/ubuntu/previews and survives every redeploy.
const PREVIEW_ROOT =
  process.env.PREVIEW_ROOT || path.join(process.env.HOME || '/tmp', 'previews');

// Upload / extraction ceilings.
const MAX_UPLOAD = 80 * 1024 * 1024; // 80 MB compressed
const MAX_TOTAL = 120 * 1024 * 1024; // 120 MB extracted
const MAX_FILES = 4000;

const SLUG_RE = /^[a-z0-9]+(?:-[a-z0-9]+)*$/;

const upload = multer({
  storage: multer.memoryStorage(),
  limits: { fileSize: MAX_UPLOAD, files: 1 }
});

// ---------------------------------------------------------------------------
// Helpers
// ---------------------------------------------------------------------------

function slugify(s) {
  return String(s)
    .toLowerCase()
    .replace(/['’]/g, '')
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '')
    .slice(0, 120);
}

function pageDir(slug) {
  return path.join(PREVIEW_ROOT, slug);
}

// Resolve `relPath` under `baseDir`, returning null if it would escape.
// This is the single chokepoint for both zip extraction and asset serving.
function safeJoin(baseDir, relPath) {
  const cleaned = String(relPath).replace(/\\/g, '/').replace(/^\/+/, '');
  const target = path.resolve(baseDir, cleaned);
  const rel = path.relative(baseDir, target);
  if (rel === '') return target; // the dir itself
  if (rel === '..' || rel.startsWith(`..${path.sep}`) || path.isAbsolute(rel)) {
    return null;
  }
  return target;
}

const MIME = {
  '.html': 'text/html; charset=utf-8',
  '.htm': 'text/html; charset=utf-8',
  '.css': 'text/css; charset=utf-8',
  '.js': 'text/javascript; charset=utf-8',
  '.mjs': 'text/javascript; charset=utf-8',
  '.json': 'application/json; charset=utf-8',
  '.map': 'application/json; charset=utf-8',
  '.txt': 'text/plain; charset=utf-8',
  '.xml': 'application/xml; charset=utf-8',
  '.svg': 'image/svg+xml',
  '.png': 'image/png',
  '.jpg': 'image/jpeg',
  '.jpeg': 'image/jpeg',
  '.gif': 'image/gif',
  '.webp': 'image/webp',
  '.avif': 'image/avif',
  '.ico': 'image/x-icon',
  '.bmp': 'image/bmp',
  '.woff': 'font/woff',
  '.woff2': 'font/woff2',
  '.ttf': 'font/ttf',
  '.otf': 'font/otf',
  '.eot': 'application/vnd.ms-fontobject',
  '.mp4': 'video/mp4',
  '.webm': 'video/webm',
  '.ogg': 'video/ogg',
  '.mp3': 'audio/mpeg',
  '.wav': 'audio/wav',
  '.m4a': 'audio/mp4',
  '.pdf': 'application/pdf'
};

function mimeFor(p) {
  return MIME[path.extname(p).toLowerCase()] || 'application/octet-stream';
}

function getHtmlTitle(str) {
  const m = /<title[^>]*>([\s\S]*?)<\/title>/i.exec(String(str));
  if (!m) return '';
  return m[1]
    .replace(/&amp;/g, '&')
    .replace(/&lt;/g, '<')
    .replace(/&gt;/g, '>')
    .replace(/&quot;/g, '"')
    .replace(/&#39;/g, "'")
    .replace(/\s+/g, ' ')
    .trim()
    .slice(0, 300);
}

function rowToItem(row) {
  return {
    id: row.id,
    slug: row.slug,
    title: row.title,
    kind: row.kind,
    bytes: Number(row.bytes),
    files: row.files,
    locked: !!row.locked,
    created_at: row.created_at,
    updated_at: row.updated_at,
    url: `${SITE_ORIGIN}/preview/${row.slug}/`,
    path: `/preview/${row.slug}/`
  };
}

// Audit-trail helper (same shape blog.js/admin.js use).
async function logAdminAction(adminId, action, targetId, detail) {
  try {
    await pool.query(
      'INSERT INTO admin_actions (admin_id, action, target_id, detail) VALUES (?, ?, ?, ?)',
      [adminId, action, targetId || null, detail ? JSON.stringify(detail) : null]
    );
  } catch (error) {
    console.error('[previews] audit log failed:', error);
  }
}

// Write a single self-contained HTML file as the page's index.html.
async function writeSingleHtml(dir, buffer) {
  await fsp.mkdir(dir, { recursive: true });
  await fsp.writeFile(path.join(dir, 'index.html'), buffer);
  return { entry: 'index.html', bytes: buffer.length, files: 1 };
}

// Extract a zip bundle into `dir`. Picks the shallowest index.html as the
// entry and strips its directory prefix, so it works whether the archive was
// made by zipping the folder (foo/index.html) or its contents (index.html).
// Every write goes through safeJoin, so a zip-slip entry is dropped.
async function extractZip(dir, buffer) {
  const zip = new AdmZip(buffer);
  const entries = zip.getEntries();

  const htmlEntries = entries
    .filter((e) => !e.isDirectory && /(^|\/)index\.html$/i.test(e.entryName))
    .sort((a, b) => a.entryName.split('/').length - b.entryName.split('/').length);
  if (!htmlEntries.length) {
    throw new Error('Zip must contain an index.html');
  }
  const entryName = htmlEntries[0].entryName;
  const prefix = entryName.slice(0, entryName.length - 'index.html'.length);

  await fsp.mkdir(dir, { recursive: true });
  let bytes = 0;
  let files = 0;
  for (const e of entries) {
    if (e.isDirectory) continue;
    const name = e.entryName;
    if (/(^|\/)(__MACOSX\/|\.DS_Store$|Thumbs\.db$)/i.test(name)) continue;
    if (prefix && !name.startsWith(prefix)) continue; // outside the chosen root
    const rel = prefix ? name.slice(prefix.length) : name;
    if (!rel) continue;
    const dest = safeJoin(dir, rel);
    if (!dest) {
      console.warn('[previews] dropped zip-slip entry:', name);
      continue;
    }
    const data = e.getData();
    bytes += data.length;
    files += 1;
    if (bytes > MAX_TOTAL) throw new Error('Bundle too large once extracted');
    if (files > MAX_FILES) throw new Error('Too many files in bundle');
    await fsp.mkdir(path.dirname(dest), { recursive: true });
    await fsp.writeFile(dest, data);
  }
  if (!files) throw new Error('Zip contained no usable files');
  return { entry: 'index.html', bytes, files };
}

// 'zip', 'html', or null when the upload is neither.
function uploadKind(file) {
  const ext = path.extname(file.originalname || '').toLowerCase();
  if (
    ext === '.zip' ||
    file.mimetype === 'application/zip' ||
    file.mimetype === 'application/x-zip-compressed'
  ) {
    return 'zip';
  }
  return ext === '.html' || ext === '.htm' ? 'html' : null;
}

// ---------------------------------------------------------------------------
// Admin API — mounted at /api/admin/previews, super_admin only
// ---------------------------------------------------------------------------

adminRouter.get('/', requireSuperAdmin, async (req, res) => {
  try {
    // Stories have their own console (stories.js).
    const [rows] = await pool.query(
      "SELECT * FROM preview_pages WHERE kind NOT IN ('story', 'library') ORDER BY created_at DESC"
    );
    const [invites] = await pool.query(
      'SELECT * FROM preview_invites ORDER BY id'
    );
    res.json(
      rows.map((row) => ({
        ...rowToItem(row),
        invites: invites
          .filter((i) => i.page_id === row.id)
          .map((i) => inviteToItem(i, row.slug))
      }))
    );
  } catch (err) {
    console.error('[previews] list failed:', err);
    res.status(500).json({ error: 'Failed to load preview pages' });
  }
});

// POST /api/admin/previews — multipart: file (.html or .zip) + title? + slug?
//   + locked? ('1') + email? (invite this address; only with locked)
// A page uploaded as locked is never public, not even briefly.
adminRouter.post('/', requireSuperAdmin, upload.single('file'), async (req, res) => {
  try {
    const file = req.file;
    if (!file) return res.status(400).json({ error: 'No file uploaded' });

    const kind = uploadKind(file);
    const isZip = kind === 'zip';
    const isHtml = kind === 'html';
    const locked = req.body.locked === '1' ? 1 : 0;
    const inviteEmail = String(req.body.email || '').trim();
    if (inviteEmail && !locked) {
      return res
        .status(400)
        .json({ error: 'Tick "Account locked" to invite an email' });
    }
    if (!kind) {
      return res
        .status(400)
        .json({ error: 'Upload a single .html file or a .zip bundle' });
    }

    // Title: explicit → parsed <title> → filename.
    const baseName = (file.originalname || 'preview').replace(/\.[^.]+$/, '');
    let title = String(req.body.title || '').trim();
    if (!title && isHtml) title = getHtmlTitle(file.buffer.toString('utf8'));
    if (!title) title = baseName;
    title = title.slice(0, 300) || 'Untitled preview';

    const slug = slugify(req.body.slug || baseName || title);
    if (!SLUG_RE.test(slug)) {
      return res.status(400).json({ error: 'Could not derive a valid slug — set one explicitly' });
    }

    const [dupe] = await pool.query('SELECT id FROM preview_pages WHERE slug = ?', [
      slug
    ]);
    if (dupe.length) {
      return res
        .status(409)
        .json({ error: `A preview with slug "${slug}" already exists` });
    }

    const dir = pageDir(slug);
    // Guard against a stray directory from a previously-failed upload.
    await fsp.rm(dir, { recursive: true, force: true });

    let meta;
    try {
      meta = isZip
        ? await extractZip(dir, file.buffer)
        : await writeSingleHtml(dir, file.buffer);
    } catch (e) {
      await fsp.rm(dir, { recursive: true, force: true }).catch(() => {});
      return res.status(400).json({ error: e.message || 'Could not unpack upload' });
    }

    // For a zip, prefer the entry page's <title> when none was given.
    if (!req.body.title && isZip) {
      try {
        const html = await fsp.readFile(path.join(dir, 'index.html'), 'utf8');
        const t = getHtmlTitle(html);
        if (t) title = t;
      } catch {
        /* keep filename title */
      }
    }

    const [result] = await pool.query(
      `INSERT INTO preview_pages (slug, title, entry, kind, bytes, files, locked)
       VALUES (?, ?, ?, ?, ?, ?, ?)`,
      [slug, title, meta.entry, kind, meta.bytes, meta.files, locked]
    );

    await logAdminAction(req.session.userId, 'preview_create', result.insertId, {
      slug,
      title,
      kind,
      files: meta.files,
      locked: !!locked
    });

    // The page is already published (and locked) here, so a bad email is
    // reported alongside it rather than failing the upload.
    let invites = [];
    let inviteError;
    if (inviteEmail) {
      try {
        invites = [await addInvite({ id: result.insertId, slug }, inviteEmail)];
      } catch (e) {
        if (!e.status) console.error('[previews] invite failed:', e);
        inviteError = e.status ? e.message : 'Could not create the invite';
      }
    }

    res.status(201).json({
      ...rowToItem({
        id: result.insertId,
        slug,
        title,
        entry: meta.entry,
        kind,
        bytes: meta.bytes,
        files: meta.files,
        locked,
        created_at: new Date(),
        updated_at: new Date()
      }),
      invites,
      inviteError
    });
  } catch (err) {
    console.error('[previews] create failed:', err);
    res.status(500).json({ error: 'Failed to publish preview page' });
  }
});

// PATCH /api/admin/previews/:id — toggle lock (body: { locked: bool }).
adminRouter.patch('/:id', requireSuperAdmin, async (req, res) => {
  try {
    const id = Number(req.params.id);
    if (!Number.isInteger(id) || id <= 0) {
      return res.status(400).json({ error: 'Invalid id' });
    }
    const [rows] = await pool.query('SELECT slug FROM preview_pages WHERE id = ?', [
      id
    ]);
    if (!rows.length) return res.status(404).json({ error: 'Preview not found' });

    const locked = req.body.locked ? 1 : 0;
    await pool.query('UPDATE preview_pages SET locked = ? WHERE id = ?', [locked, id]);
    await logAdminAction(req.session.userId, 'preview_lock', id, {
      slug: rows[0].slug,
      locked: !!locked
    });
    res.json({ ok: true, locked: !!locked });
  } catch (err) {
    console.error('[previews] lock failed:', err);
    res.status(500).json({ error: 'Failed to update lock' });
  }
});

// Load the :id page for the routes below, or answer 400/404 and return null.
async function pageById(req, res) {
  const id = Number(req.params.id);
  if (!Number.isInteger(id) || id <= 0) {
    res.status(400).json({ error: 'Invalid id' });
    return null;
  }
  const [rows] = await pool.query('SELECT * FROM preview_pages WHERE id = ?', [id]);
  if (!rows.length) {
    res.status(404).json({ error: 'Preview not found' });
    return null;
  }
  return rows[0];
}

// PUT /api/admin/previews/:id/file — swap the page's files. The URL, lock,
// invites and saved answers stay (deleting and re-uploading loses them).
adminRouter.put('/:id/file', requireSuperAdmin, upload.single('file'), async (req, res) => {
  try {
    const page = await pageById(req, res);
    if (!page) return;
    const kind = req.file ? uploadKind(req.file) : null;
    if (!kind) {
      return res
        .status(400)
        .json({ error: 'Upload a single .html file or a .zip bundle' });
    }
    // Unpack beside the live copy first, so a bad upload leaves the page up.
    // The dot keeps this directory unreachable: no valid slug contains one.
    const dir = pageDir(page.slug);
    const staged = `${dir}.new`;
    await fsp.rm(staged, { recursive: true, force: true });
    let meta;
    try {
      meta = kind === 'zip'
        ? await extractZip(staged, req.file.buffer)
        : await writeSingleHtml(staged, req.file.buffer);
    } catch (e) {
      await fsp.rm(staged, { recursive: true, force: true }).catch(() => {});
      return res.status(400).json({ error: e.message || 'Could not unpack upload' });
    }
    await fsp.rm(dir, { recursive: true, force: true });
    await fsp.rename(staged, dir);
    await pool.query(
      'UPDATE preview_pages SET entry = ?, kind = ?, bytes = ?, files = ? WHERE id = ?',
      [meta.entry, kind, meta.bytes, meta.files, page.id]
    );
    await logAdminAction(req.session.userId, 'preview_replace', page.id, {
      slug: page.slug,
      files: meta.files
    });
    res.json({ ok: true });
  } catch (err) {
    console.error('[previews] replace failed:', err);
    res.status(500).json({ error: 'Failed to replace the file' });
  }
});

// POST /api/admin/previews/:id/invites — body: { email }
adminRouter.post('/:id/invites', requireSuperAdmin, async (req, res) => {
  try {
    const page = await pageById(req, res);
    if (!page) return;
    res.status(201).json(await addInvite(page, req.body.email));
  } catch (err) {
    if (err.status) return res.status(err.status).json({ error: err.message });
    console.error('[previews] invite failed:', err);
    res.status(500).json({ error: 'Failed to add the invite' });
  }
});

// POST /api/admin/previews/:id/invites/:inviteId/email
//   body: { message?, preview? } — preview sends it to the operator instead.
adminRouter.post('/:id/invites/:inviteId/email', requireSuperAdmin, async (req, res) => {
  try {
    const page = await pageById(req, res);
    if (!page) return;
    const { message, preview } = req.body || {};
    const me = preview === true ? (await currentUser(req)).email : null;
    res.json(await emailInvite(page, req.params.inviteId, message, me));
  } catch (err) {
    if (err.status) return res.status(err.status).json({ error: err.message });
    console.error('[previews] invite email failed:', err);
    res.status(500).json({ error: 'Failed to email the invite' });
  }
});

// DELETE /api/admin/previews/:id/invites/:inviteId — access ends at once;
// answers already saved are kept.
adminRouter.delete('/:id/invites/:inviteId', requireSuperAdmin, async (req, res) => {
  try {
    const page = await pageById(req, res);
    if (!page) return;
    await pool.query('DELETE FROM preview_invites WHERE id = ? AND page_id = ?', [
      req.params.inviteId,
      page.id
    ]);
    res.json({ ok: true });
  } catch (err) {
    console.error('[previews] invite removal failed:', err);
    res.status(500).json({ error: 'Failed to remove the invite' });
  }
});

// DELETE /api/admin/previews/:id — remove the row and the files on disk.
adminRouter.delete('/:id', requireSuperAdmin, async (req, res) => {
  try {
    const id = Number(req.params.id);
    if (!Number.isInteger(id) || id <= 0) {
      return res.status(400).json({ error: 'Invalid id' });
    }
    const [rows] = await pool.query(
      'SELECT slug, title FROM preview_pages WHERE id = ?',
      [id]
    );
    if (!rows.length) return res.status(404).json({ error: 'Preview not found' });

    await pool.query('DELETE FROM preview_pages WHERE id = ?', [id]);
    // Only rm inside PREVIEW_ROOT; slug is validated on the way in, but
    // re-validate before an rm -rf just in case.
    if (SLUG_RE.test(rows[0].slug)) {
      await fsp.rm(pageDir(rows[0].slug), { recursive: true, force: true }).catch(
        () => {}
      );
    }
    await logAdminAction(req.session.userId, 'preview_delete', id, rows[0]);
    res.json({ ok: true });
  } catch (err) {
    console.error('[previews] delete failed:', err);
    res.status(500).json({ error: 'Failed to delete preview' });
  }
});

// ---------------------------------------------------------------------------
// Public serve — /preview/:slug/ and its assets (proxied here by nginx)
// ---------------------------------------------------------------------------

function send404(res) {
  sendNotice(res, 404, '404 — no preview here.');
}

// `message` is always one of this file's own strings, never user input.
function sendNotice(res, status, message) {
  res
    .status(status)
    .type('html')
    .set('X-Robots-Tag', 'noindex, nofollow')
    .send(
      '<!doctype html><meta charset="utf-8"><title>Private page</title>' +
        '<body style="margin:0;height:100vh;display:grid;place-items:center;' +
        'font-family:system-ui,sans-serif;background:#07021a;color:#a4b0c4">' +
        `<p>${message}</p></body>`
    );
}

async function loadPage(slug) {
  if (!SLUG_RE.test(slug)) return null;
  const [rows] = await pool.query('SELECT * FROM preview_pages WHERE slug = ?', [
    slug
  ]);
  return rows[0] || null;
}

// Bare slug (no trailing slash) → redirect so the page's relative asset URLs
// resolve against /preview/<slug>/ rather than /preview/.
htmlRouter.get('/preview/:slug', (req, res) => {
  res.redirect(308, `/preview/${encodeURIComponent(req.params.slug)}/`);
});

// The index (`/preview/<slug>/`) and every asset (`/preview/<slug>/rest`).
async function serve(req, res, next) {
  try {
    const { slug } = req.params;
    const rest = req.params[0] || ''; // '' for the index route
    const page = await loadPage(slug);
    if (!page) return send404(res);
    if (page.kind === 'library') return next(); // built per request in stories.js

    if (page.locked) {
      const user = await currentUser(req);
      if (rest === '' && req.query.invite) {
        const outcome = await openInvite(page, req.query.invite, user);
        res.set('Cache-Control', 'no-store');
        if (!outcome) return send404(res);
        if (outcome.redirect) return res.redirect(302, outcome.redirect);
        return sendNotice(
          res,
          403,
          'This invitation is for a different account. Log out, then open the link again.'
        );
      }
      // Hide existence entirely from everyone else.
      if (!(await canOpen(page, user))) return send404(res);
    }

    // Story pages get their view-tracking script added on the way out.
    if (page.kind === 'story' && rest === '') return next();

    const relative = rest === '' ? page.entry || 'index.html' : rest;
    const abs = safeJoin(pageDir(slug), relative);
    if (!abs) return send404(res);

    res.set('X-Robots-Tag', 'noindex, nofollow');
    // Private caching: never let a shared/CDN cache hold a locked page, and
    // keep browser caching short so re-uploads show up quickly.
    res.set('Cache-Control', 'private, max-age=60');
    res.type(mimeFor(abs));
    res.sendFile(abs, (err) => {
      if (err && !res.headersSent) send404(res);
    });
  } catch (err) {
    console.error('[previews] serve failed:', err);
    if (!res.headersSent) res.status(500).type('text').send('preview unavailable');
  }
}

htmlRouter.get('/preview/:slug/', serve);
htmlRouter.get('/preview/:slug/*', serve);

module.exports = {
  adminRouter,
  htmlRouter,
  PREVIEW_ROOT,
  // For stories.js, which publishes generated pages through this same store.
  loadPage,
  writeSingleHtml,
  pageDir,
  rowToItem,
  logAdminAction
};
// Exported for unit tests (pure helpers; no side effects on their own).
module.exports._test = { safeJoin, extractZip, slugify, getHtmlTitle, mimeFor };
