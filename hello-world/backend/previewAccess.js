// previewAccess.js — who may open a locked preview page, and the answers
// invited accounts save from one.
//
// ACCESS
//   A locked page opens for a super_admin and for accounts holding a claimed
//   invite. Claiming needs BOTH the invite token (in the link the operator
//   sends) and a session whose account email is the invited one. Registration
//   does not verify email, so an email match alone must never be enough.
//   After the claim, access follows the account id, not the email.
//
// RESPONSES — /api/preview-responses/:slug
//   GET     the caller's own submissions; a super_admin gets everyone's.
//           Someone who has sent a form also gets the super_admin's answers
//           to that same form, once those are marked shared.
//   POST    save one submission: { payload: {...}, shared }
//   PUT     /:id/shared, a super_admin's own answers only: { shared }
//   DELETE  /:id, the author only
//   POST    /:id/email, the author only: { me, owner, with, report } emails the
//           page's report (see emailReport.js) to the author, the
//           super_admins, and/or the author of response `with`, when these
//           two people can already read each other's answers.
//           Addresses always come from the users table, never the request.
//   Everyone without access gets a 404, the same as a page that isn't there.
//   Payloads are AES-256-GCM encrypted with PREVIEW_RESPONSES_KEY. This keeps
//   answers out of database backups; it does not hide them from whoever runs
//   the server.

const crypto = require('crypto');
const express = require('express');
const rateLimit = require('express-rate-limit');

const pool = require('./db');
const { requireAuth, SUPER_ADMIN_ROLES } = require('./auth');
const { sendMail } = require('./mailer');
const { renderReport, renderInvite } = require('./emailReport');
const rateLimiterState = require('./rateLimiterState');

const SITE_ORIGIN = process.env.SITE_ORIGIN || 'https://penumbra-tech.com';
// server.js parses this router's bodies with a 512 KB limit.
const MAX_PAYLOAD = 400 * 1024;

function normalizeEmail(value) {
  return String(value || '').trim().toLowerCase();
}

async function currentUser(req) {
  if (!req.session || !req.session.userId) return null;
  const [rows] = await pool.query(
    'SELECT id, email, role FROM users WHERE id = ?',
    [req.session.userId]
  );
  return rows[0] || null;
}

function isOwner(user) {
  return !!user && SUPER_ADMIN_ROLES.has(user.role);
}

async function canOpen(page, user) {
  if (!user) return false;
  if (isOwner(user)) return true;
  const [rows] = await pool.query(
    'SELECT id FROM preview_invites WHERE page_id = ? AND user_id = ?',
    [page.id, user.id]
  );
  return rows.length > 0;
}

// --- invites --------------------------------------------------------------

function inviteToItem(row, slug) {
  return {
    id: row.id,
    email: row.email,
    claimed: !!row.user_id,
    emailedAt: row.emailed_at || null,
    url: `${SITE_ORIGIN}/preview/${slug}/?invite=${row.token}`
  };
}

async function addInvite(page, rawEmail) {
  const email = normalizeEmail(rawEmail);
  if (email.length > 255 || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) {
    const error = new Error('A valid email is required');
    error.status = 400;
    throw error;
  }
  await pool.query(
    'INSERT IGNORE INTO preview_invites (page_id, email, token) VALUES (?, ?, ?)',
    [page.id, email, crypto.randomBytes(24).toString('base64url')]
  );
  const [rows] = await pool.query(
    'SELECT * FROM preview_invites WHERE page_id = ? AND email = ?',
    [page.id, email]
  );
  return inviteToItem(rows[0], page.slug);
}

// Email an invite to the address it is for, or to `previewTo` as a look at it
// first. Returns the invite as the console shows it.
async function emailInvite(page, inviteId, message, previewTo) {
  const fail = (status, text) => Object.assign(new Error(text), { status });
  // Without SMTP, sendMail prints the message to the server log, and this one
  // holds the secret link.
  if (!process.env.SMTP_HOST) throw fail(503, 'Email is not set up on the server');
  if (String(message || '').length > 2000) throw fail(400, 'Keep the message under 2,000 characters');
  const [rows] = await pool.query(
    'SELECT * FROM preview_invites WHERE id = ? AND page_id = ?',
    [inviteId, page.id]
  );
  if (!rows[0]) throw fail(404, 'That invite is gone, refresh the page');
  const item = inviteToItem(rows[0], page.slug);
  try {
    await sendMail({
      to: previewTo || item.email,
      subject: 'You’re invited',
      ...renderInvite({ message, url: item.url, email: item.email, claimed: item.claimed })
    });
  } catch (error) {
    console.error('[previews] invite email failed:', error.message);
    throw fail(502, 'The email could not be sent');
  }
  if (!previewTo) {
    item.emailedAt = new Date();
    await pool.query('UPDATE preview_invites SET emailed_at = NOW() WHERE id = ?', [item.id]);
  }
  return item;
}

// Handle /preview/<slug>/?invite=<token>. Returns where to send the visitor:
//   { redirect } | { wrongAccount: true } | null (token is not valid here)
async function openInvite(page, token, user) {
  const [rows] = await pool.query(
    'SELECT * FROM preview_invites WHERE page_id = ? AND token = ?',
    [page.id, String(token)]
  );
  const invite = rows[0];
  if (!invite) return null;

  const clean = `/preview/${page.slug}/`;
  if (!user) {
    const next = encodeURIComponent(`${clean}?invite=${invite.token}`);
    return { redirect: `/${invite.user_id ? 'login' : 'register'}?next=${next}` };
  }
  if (isOwner(user) || invite.user_id === user.id) return { redirect: clean };
  if (invite.user_id || normalizeEmail(user.email) !== invite.email) {
    return { wrongAccount: true };
  }
  await pool.query(
    'UPDATE preview_invites SET user_id = ?, claimed_at = NOW() WHERE id = ? AND user_id IS NULL',
    [user.id, invite.id]
  );
  return { redirect: clean };
}

// --- encryption -----------------------------------------------------------

function loadKey() {
  const hex = process.env.PREVIEW_RESPONSES_KEY || '';
  return /^[0-9a-f]{64}$/i.test(hex) ? Buffer.from(hex, 'hex') : null;
}

// The page and author are authenticated with the ciphertext, so a row copied
// onto another account or page fails to decrypt.
function aad(pageId, userId) {
  return Buffer.from(`${pageId}:${userId}`);
}

function encrypt(key, text, pageId, userId) {
  const iv = crypto.randomBytes(12);
  const cipher = crypto.createCipheriv('aes-256-gcm', key, iv);
  cipher.setAAD(aad(pageId, userId));
  const body = Buffer.concat([cipher.update(text, 'utf8'), cipher.final()]);
  return Buffer.concat([iv, cipher.getAuthTag(), body]).toString('base64');
}

function decrypt(key, stored, pageId, userId) {
  const raw = Buffer.from(stored, 'base64');
  const decipher = crypto.createDecipheriv('aes-256-gcm', key, raw.subarray(0, 12));
  decipher.setAAD(aad(pageId, userId));
  decipher.setAuthTag(raw.subarray(12, 28));
  return Buffer.concat([
    decipher.update(raw.subarray(28)),
    decipher.final()
  ]).toString('utf8');
}

// --- responses API --------------------------------------------------------

const responsesRouter = express.Router();
responsesRouter.use(requireAuth);
responsesRouter.use((req, res, next) => {
  res.set('Cache-Control', 'no-store');
  next();
});

responsesRouter.param('slug', async (req, res, next, slug) => {
  try {
    const [rows] = await pool.query(
      'SELECT id, slug FROM preview_pages WHERE slug = ?',
      [slug]
    );
    const user = await currentUser(req);
    if (!rows[0] || !(await canOpen(rows[0], user))) {
      return res.status(404).json({ error: 'Not found' });
    }
    req.page = rows[0];
    req.viewer = user;
    next();
  } catch (error) {
    console.error('[preview-responses] access check failed:', error);
    res.status(500).json({ error: 'Access check failed' });
  }
});

responsesRouter.get('/:slug', async (req, res) => {
  try {
    const owner = isOwner(req.viewer);
    const key = loadKey();
    const [rows] = await pool.query(
      `SELECT r.id, r.user_id, r.payload, r.shared, r.created_at, u.email
         FROM preview_responses r JOIN users u ON u.id = r.user_id
        WHERE r.page_id = ? ${owner ? '' : 'AND (r.user_id = ? OR (r.shared = 1 AND u.role IN (?)))'}
        ORDER BY r.id DESC`,
      owner ? [req.page.id] : [req.page.id, req.viewer.id, [...SUPER_ADMIN_ROLES]]
    );
    const all = rows.map((row) => {
      const item = {
        id: row.id,
        mine: row.user_id === req.viewer.id,
        email: owner || row.user_id === req.viewer.id ? row.email : null,
        createdAt: row.created_at,
        shared: !!row.shared,
        payload: null
      };
      try {
        item.payload = JSON.parse(
          decrypt(key, row.payload, req.page.id, row.user_id)
        );
      } catch {
        // Wrong or missing key. Report the row as unreadable, never as empty.
        item.unreadable = true;
      }
      return item;
    });
    // Theirs open only against a form you've sent yourself.
    const sent = new Set(all.filter((r) => r.mine && r.payload).map((r) => r.payload.form));
    const responses = owner
      ? all
      : all.filter((r) => r.mine || (r.payload && sent.has(r.payload.form)));
    res.json({ viewer: { id: req.viewer.id, owner }, responses });
  } catch (error) {
    console.error('[preview-responses] list failed:', error);
    res.status(500).json({ error: 'Failed to load answers' });
  }
});

responsesRouter.post('/:slug', async (req, res) => {
  try {
    const { payload, shared } = req.body || {};
    if (!payload || typeof payload !== 'object' || Array.isArray(payload)) {
      return res.status(400).json({ error: 'Nothing to save' });
    }
    const text = JSON.stringify(payload);
    if (Buffer.byteLength(text) > MAX_PAYLOAD) {
      return res.status(413).json({ error: 'That is too long to save' });
    }
    const key = loadKey();
    if (!key) {
      console.error('[preview-responses] PREVIEW_RESPONSES_KEY is not set');
      return res.status(503).json({ error: 'Saving is not set up on the server yet' });
    }
    const [result] = await pool.query(
      'INSERT INTO preview_responses (page_id, user_id, payload, shared) VALUES (?, ?, ?, ?)',
      [
        req.page.id,
        req.viewer.id,
        encrypt(key, text, req.page.id, req.viewer.id),
        isOwner(req.viewer) && shared === true ? 1 : 0
      ]
    );
    res.status(201).json({ id: result.insertId });
  } catch (error) {
    console.error('[preview-responses] save failed:', error);
    res.status(500).json({ error: 'Failed to save' });
  }
});

responsesRouter.put('/:slug/:id/shared', async (req, res) => {
  try {
    if (!isOwner(req.viewer)) return res.status(404).json({ error: 'Not found' });
    const [result] = await pool.query(
      'UPDATE preview_responses SET shared = ? WHERE id = ? AND page_id = ? AND user_id = ?',
      [req.body && req.body.shared === true ? 1 : 0, req.params.id, req.page.id, req.viewer.id]
    );
    if (!result.affectedRows) return res.status(404).json({ error: 'Not found' });
    res.json({ ok: true });
  } catch (error) {
    console.error('[preview-responses] share failed:', error.message);
    res.status(500).json({ error: 'Failed to change sharing' });
  }
});

// The address of whoever wrote response `otherId`, if they and `saved`'s
// author are the super_admin and an invited person who can read each other's
// answers. Otherwise null.
async function counterpartEmail(page, saved, viewer, otherId) {
  const [rows] = await pool.query(
    `SELECT r.shared, u.id, u.email, u.role FROM preview_responses r JOIN users u ON u.id = r.user_id
      WHERE r.id = ? AND r.page_id = ?`,
    [otherId, page.id]
  );
  const other = rows[0];
  if (!other || other.id === viewer.id || isOwner(other) === isOwner(viewer)) return null;
  const open = isOwner(viewer) ? saved.shared : other.shared;
  return open && (await canOpen(page, other)) ? normalizeEmail(other.email) : null;
}

const emailLimiter = rateLimit({
  windowMs: 60 * 60 * 1000,
  max: 10,
  standardHeaders: true,
  legacyHeaders: false,
  message: { error: 'Too many emails, try again in an hour' },
  skip: () => rateLimiterState.isDisabled()
});

responsesRouter.post('/:slug/:id/email', emailLimiter, async (req, res) => {
  try {
    const { me, owner } = req.body || {};
    const message = renderReport(req.body && req.body.report);
    if (!message) return res.status(400).json({ error: 'Nothing to email' });
    // Without SMTP, sendMail prints the whole message to the server log.
    // These answers must never end up there.
    if (!process.env.SMTP_HOST) {
      return res.status(503).json({ error: 'Email is not set up on the server' });
    }
    const [saved] = await pool.query(
      `SELECT p.title, r.shared FROM preview_responses r JOIN preview_pages p ON p.id = r.page_id
        WHERE r.id = ? AND r.page_id = ? AND r.user_id = ?`,
      [req.params.id, req.page.id, req.viewer.id]
    );
    if (!saved.length) return res.status(404).json({ error: 'Not found' });

    const to = new Set();
    if (me === true) to.add(normalizeEmail(req.viewer.email));
    if (owner === true) {
      const [owners] = await pool.query('SELECT email FROM users WHERE role IN (?)', [
        [...SUPER_ADMIN_ROLES]
      ]);
      owners.forEach((row) => to.add(normalizeEmail(row.email)));
    }
    if (req.body.with) {
      const other = await counterpartEmail(req.page, saved[0], req.viewer, req.body.with);
      if (!other) return res.status(403).json({ error: 'You can’t both see these answers yet' });
      to.add(other);
    }
    if (!to.size) return res.status(400).json({ error: 'Nobody to email' });

    // One message each, so no one sees who else got a copy.
    for (const address of to) {
      await sendMail({ to: address, subject: saved[0].title, ...message });
    }
    res.json({ sent: to.size });
  } catch (error) {
    console.error('[preview-responses] email failed:', error.message);
    res.status(502).json({ error: 'The email could not be sent' });
  }
});

responsesRouter.delete('/:slug/:id', async (req, res) => {
  try {
    const [result] = await pool.query(
      'DELETE FROM preview_responses WHERE id = ? AND page_id = ? AND user_id = ?',
      [req.params.id, req.page.id, req.viewer.id]
    );
    if (!result.affectedRows) return res.status(404).json({ error: 'Not found' });
    res.json({ ok: true });
  } catch (error) {
    console.error('[preview-responses] delete failed:', error);
    res.status(500).json({ error: 'Failed to delete' });
  }
});

module.exports = {
  loadKey,
  encrypt,
  decrypt,
  isOwner,
  responsesRouter,
  currentUser,
  canOpen,
  addInvite,
  inviteToItem,
  emailInvite,
  openInvite
};
