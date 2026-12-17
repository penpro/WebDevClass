// files.js — shared files: upload one, send someone the link.
//
// The super_admin uploads any file through the Admin Portal "Files" console.
// Each gets an unguessable link, /files/<token>, that opens for anyone who
// has it. Links are never listed anywhere and are served noindex. A link can
// be turned off (`locked`), after which it 404s for everyone but the
// super_admin, exactly like a token that never existed.
//
// SECURITY MODEL
//   * Upload/list/lock/delete are super_admin only, and the role check runs
//     BEFORE multer, so nobody else can write a byte to disk.
//   * The token is 20 characters from a 32-letter alphabet (100 random
//     bits). The link is the only credential, so it has to be unguessable.
//   * Files are served from the app's own origin. Only types that cannot run
//     script (INLINE below) open in the browser; everything else, notably
//     .html and .svg, is forced to download.
//   * On disk a file is named by its token, never by its uploaded name, so
//     the uploaded name cannot influence a path.
//   * The box has under 1 GB of RAM and a small disk: uploads stream to disk
//     and are refused when they would eat into MIN_FREE.

const express = require('express');
const crypto = require('crypto');
const fs = require('fs');
const fsp = require('fs/promises');
const path = require('path');
const multer = require('multer');

const pool = require('./db');
const { requireSuperAdmin, SUPER_ADMIN_ROLES } = require('./auth');

const adminRouter = express.Router();
const publicRouter = express.Router();

const SITE_ORIGIN = process.env.SITE_ORIGIN || 'https://penumbra-tech.com';

// Outside the deploy-replaced web root; /home/ubuntu/files on the EC2 box.
const FILES_ROOT = path.resolve(
  process.env.FILES_ROOT || path.join(process.env.HOME || '/tmp', 'files')
);

const GB = 1024 * 1024 * 1024;
// Keep in step with client_max_body_size in nginx/security-headers.conf.
const MAX_BYTES = 1 * GB;
const MIN_FREE = 2 * GB;

const TOKEN_ALPHABET = 'abcdefghijkmnpqrstuvwxyz23456789'; // no l/o/0/1
const TOKEN_RE = /^[a-z2-9]{20}$/;

const INLINE = {
  '.pdf': 'application/pdf',
  '.png': 'image/png',
  '.jpg': 'image/jpeg',
  '.jpeg': 'image/jpeg',
  '.gif': 'image/gif',
  '.webp': 'image/webp',
  '.avif': 'image/avif',
  '.mp4': 'video/mp4',
  '.webm': 'video/webm',
  '.mp3': 'audio/mpeg',
  '.wav': 'audio/wav',
  '.m4a': 'audio/mp4',
  '.txt': 'text/plain; charset=utf-8'
};

// An upload in progress is <token>.part. Any found at startup belong to a
// process that died mid-upload.
fs.mkdirSync(FILES_ROOT, { recursive: true });
for (const name of fs.readdirSync(FILES_ROOT)) {
  if (name.endsWith('.part')) fs.rmSync(path.join(FILES_ROOT, name), { force: true });
}

function newToken() {
  let t = '';
  for (let i = 0; i < 20; i += 1) t += TOKEN_ALPHABET[crypto.randomInt(32)];
  return t;
}

function diskPath(token) {
  return path.join(FILES_ROOT, token);
}

// Display/download name: no path separators or control characters, at most
// 255 characters with the extension kept.
function cleanName(raw) {
  const name = String(raw || '')
    .replace(/[\u0000-\u001f\u007f\\/]/g, '_')
    .trim();
  if (!name) return 'file';
  if (name.length <= 255) return name;
  const ext = path.extname(name).slice(0, 20);
  return name.slice(0, 255 - ext.length) + ext;
}

// RFC 6266: a plain-ASCII fallback plus the real name in UTF-8.
function disposition(type, name) {
  const ascii = name.replace(/[^\x20-\x7e]/g, '_').replace(/["\\%]/g, '_');
  const utf8 = encodeURIComponent(name.toWellFormed()).replace(
    /['()*]/g,
    (c) => `%${c.charCodeAt(0).toString(16).toUpperCase()}`
  );
  return `${type}; filename="${ascii}"; filename*=UTF-8''${utf8}`;
}

async function usableBytes() {
  const s = await fsp.statfs(FILES_ROOT);
  return Math.max(0, s.bavail * s.bsize - MIN_FREE);
}

function rowToItem(row) {
  return {
    id: row.id,
    name: row.name,
    bytes: Number(row.bytes),
    locked: !!row.locked,
    created_at: row.created_at,
    url: `${SITE_ORIGIN}/files/${row.token}`,
    path: `/files/${row.token}`
  };
}

async function logAdminAction(adminId, action, targetId, detail) {
  try {
    await pool.query(
      'INSERT INTO admin_actions (admin_id, action, target_id, detail) VALUES (?, ?, ?, ?)',
      [adminId, action, targetId || null, detail ? JSON.stringify(detail) : null]
    );
  } catch (error) {
    console.error('[files] audit log failed:', error);
  }
}

async function isSuperAdminReq(req) {
  if (!req.session || !req.session.userId) return false;
  const [rows] = await pool.query('SELECT role FROM users WHERE id = ?', [
    req.session.userId
  ]);
  return !!rows[0] && SUPER_ADMIN_ROLES.has(rows[0].role);
}

// ---------------------------------------------------------------------------
// Admin API — mounted at /api/admin/files, super_admin only
// ---------------------------------------------------------------------------

const upload = multer({
  storage: multer.diskStorage({
    destination: FILES_ROOT,
    filename: (req, file, cb) => {
      req.fileToken = newToken();
      cb(null, `${req.fileToken}.part`);
    }
  }),
  defParamCharset: 'utf8',
  limits: { fileSize: MAX_BYTES, files: 1 }
}).single('file');

// Refuse on the declared size, before any of it is written.
async function checkRoom(req, res, next) {
  try {
    const declared = Number(req.headers['content-length']) || 0;
    if (declared > (await usableBytes())) {
      req.resume(); // drain, so the browser gets this answer and not a reset
      return res
        .status(507)
        .json({ error: 'Not enough free disk space on the server for that file' });
    }
    next();
  } catch (err) {
    next(err);
  }
}

function receive(req, res, next) {
  upload(req, res, (err) => {
    if (!err) return next();
    if (err.code === 'LIMIT_FILE_SIZE') {
      return res.status(413).json({ error: 'Files can be up to 1 GB' });
    }
    console.error('[files] upload failed:', err);
    if (!res.headersSent) res.status(400).json({ error: 'Upload failed' });
  });
}

adminRouter.get('/', requireSuperAdmin, async (req, res) => {
  try {
    const [rows] = await pool.query(
      'SELECT * FROM shared_files ORDER BY created_at DESC, id DESC'
    );
    res.json({
      files: rows.map(rowToItem),
      max_bytes: Math.min(MAX_BYTES, await usableBytes())
    });
  } catch (err) {
    console.error('[files] list failed:', err);
    res.status(500).json({ error: 'Failed to load files' });
  }
});

adminRouter.post('/', requireSuperAdmin, checkRoom, receive, async (req, res) => {
  if (!req.file) return res.status(400).json({ error: 'No file uploaded' });
  const token = req.fileToken;
  try {
    const name = cleanName(req.file.originalname);
    await fsp.rename(req.file.path, diskPath(token));
    const [result] = await pool.query(
      'INSERT INTO shared_files (token, name, bytes) VALUES (?, ?, ?)',
      [token, name, req.file.size]
    );
    await logAdminAction(req.session.userId, 'file_upload', result.insertId, {
      name,
      bytes: req.file.size
    });
    res.status(201).json(
      rowToItem({
        id: result.insertId,
        token,
        name,
        bytes: req.file.size,
        locked: 0,
        created_at: new Date()
      })
    );
  } catch (err) {
    console.error('[files] save failed:', err);
    await fsp.rm(req.file.path, { force: true }).catch(() => {});
    await fsp.rm(diskPath(token), { force: true }).catch(() => {});
    res.status(500).json({ error: 'Failed to save the file' });
  }
});

// PATCH /api/admin/files/:id — turn the link off/on (body: { locked: bool }).
adminRouter.patch('/:id', requireSuperAdmin, async (req, res) => {
  try {
    const locked = req.body.locked ? 1 : 0;
    const [result] = await pool.query(
      'UPDATE shared_files SET locked = ? WHERE id = ?',
      [locked, req.params.id]
    );
    if (!result.affectedRows) return res.status(404).json({ error: 'File not found' });
    await logAdminAction(req.session.userId, 'file_lock', Number(req.params.id), {
      locked: !!locked
    });
    res.json({ ok: true, locked: !!locked });
  } catch (err) {
    console.error('[files] lock failed:', err);
    res.status(500).json({ error: 'Failed to update the link' });
  }
});

adminRouter.delete('/:id', requireSuperAdmin, async (req, res) => {
  try {
    const [rows] = await pool.query(
      'SELECT id, token, name FROM shared_files WHERE id = ?',
      [req.params.id]
    );
    if (!rows.length) return res.status(404).json({ error: 'File not found' });
    // Bytes first: if this fails the row stays, so it can be retried rather
    // than leaving a file on disk that nothing lists.
    await fsp.rm(diskPath(rows[0].token), { force: true });
    await pool.query('DELETE FROM shared_files WHERE id = ?', [rows[0].id]);
    await logAdminAction(req.session.userId, 'file_delete', rows[0].id, {
      name: rows[0].name
    });
    res.json({ ok: true });
  } catch (err) {
    console.error('[files] delete failed:', err);
    res.status(500).json({ error: 'Failed to delete the file' });
  }
});

// ---------------------------------------------------------------------------
// Public link — /files/:token (nginx proxies /files/ here)
// ---------------------------------------------------------------------------

function send404(res) {
  // sendFile may already have set headers describing the file.
  for (const h of ['Content-Disposition', 'ETag', 'Last-Modified', 'Accept-Ranges']) {
    res.removeHeader(h);
  }
  res
    .status(404)
    .set('X-Robots-Tag', 'noindex, nofollow')
    .set('Cache-Control', 'no-store')
    .type('html')
    .send(
      '<!doctype html><html lang="en"><meta charset="utf-8">' +
        '<meta name="viewport" content="width=device-width,initial-scale=1">' +
        '<title>File not available</title>' +
        '<body style="margin:0;height:100vh;display:grid;place-items:center;' +
        'font-family:system-ui,sans-serif;background:#07021a;color:#a4b0c4">' +
        '<p>This file isn\'t available. The link may have been turned off.</p></body></html>'
    );
}

publicRouter.get('/files/:token', async (req, res) => {
  try {
    const { token } = req.params;
    if (!TOKEN_RE.test(token)) return send404(res);
    const [rows] = await pool.query('SELECT * FROM shared_files WHERE token = ?', [
      token
    ]);
    const file = rows[0];
    if (!file) return send404(res);
    if (file.locked && !(await isSuperAdminReq(req))) return send404(res);

    const inlineType = INLINE[path.extname(file.name).toLowerCase()];
    res.set({
      'X-Robots-Tag': 'noindex, nofollow',
      // Revalidate every time, so turning a link off takes effect at once.
      'Cache-Control': 'private, no-cache',
      'Content-Type': inlineType || 'application/octet-stream',
      'Content-Disposition': disposition(inlineType ? 'inline' : 'attachment', file.name)
    });
    res.sendFile(token, { root: FILES_ROOT }, (err) => {
      if (!err || res.headersSent) return;
      if (err.status === 416) return res.status(416).end();
      console.error('[files] send failed:', err);
      send404(res);
    });
  } catch (err) {
    console.error('[files] serve failed:', err);
    if (!res.headersSent) res.status(500).type('text').send('File unavailable');
  }
});

publicRouter.get('/files', (req, res) => send404(res));

module.exports = { adminRouter, publicRouter };
