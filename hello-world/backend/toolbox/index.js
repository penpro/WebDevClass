// toolbox/index.js: the relationship toolbox, a public prototype at /toolbox/.
//
// Two people each answer the same questionnaire, link up, and see how the
// answers compare. Everything it needs is in this folder, plus the tb_* tables
// (db/migrations/018), the site's accounts (auth.js), and the mail and
// encryption helpers it imports, so it can move to its own site.
//
// WHO CAN SEE WHAT
//   Your answers are yours until you share a submission with a linked partner.
//   A partner's answers open only when BOTH people have shared the same form
//   on that link, so nobody reads the other's first and adjusts their own.
//   Unlinking, or deleting answers, closes it again at once.
//   There is no operator view: a super_admin gets nothing extra here.
//
// EMAIL
//   This sends from the operator's own address on behalf of strangers. So the
//   server writes every message itself (pages send ids, never content), names
//   can't hold a link, each account has to prove its address first, and
//   sending is capped per account and overall.

const crypto = require('crypto');
const path = require('path');
const express = require('express');
const rateLimit = require('express-rate-limit');

const pool = require('../db');
const { requireAuth } = require('../auth');
const { sendMail } = require('../mailer');
const { renderReport, renderInvite } = require('../emailReport');
const { loadKey, encrypt, decrypt } = require('../previewAccess');
const rateLimiterState = require('../rateLimiterState');
const E = require('./public/engine');

const TOOLS = Object.fromEntries(
  [require('./public/tools/check-in'), require('./public/tools/repair')].map((tool) => [tool.id, tool])
);

const SITE_ORIGIN = process.env.SITE_ORIGIN || 'https://penumbra-tech.com';
const CODE_MINUTES = 30;
const CODE_TRIES = 5;
const MAX_PENDING = 10;
const MAX_ANSWERS = 200;

const normalizeEmail = (v) => String(v || '').trim().toLowerCase();
const fail = (status, message) => Object.assign(new Error(message), { status });

// Runs an async handler. Errors made with fail() reach the visitor; anything
// else is logged by message only, because a payload may be in scope.
const route = (handler) => async (req, res) => {
  try {
    const body = await handler(req, res);
    if (!res.headersSent) res.json(body === undefined ? { ok: true } : body);
  } catch (error) {
    if (error.status) return res.status(error.status).json({ error: error.message });
    console.error('[toolbox]', req.method, req.route && req.route.path, error.message);
    res.status(500).json({ error: 'Something went wrong. Try again.' });
  }
};

const limit = (windowMs, max, error, everyone) =>
  rateLimit({
    windowMs,
    max,
    standardHeaders: true,
    legacyHeaders: false,
    message: { error },
    keyGenerator: (req) => (everyone ? 'all' : 'user:' + req.session.userId),
    skip: () => rateLimiterState.isDisabled()
  });
const HOUR = 60 * 60 * 1000;
// Every message the toolbox sends counts toward one daily total, so abuse
// can't use up the operator's mail quota.
const dailyMail = limit(24 * HOUR, 200, 'The toolbox has sent all the email it can today. Try again tomorrow.', true);
const codeLimit = [limit(HOUR, 5, 'Too many codes. Try again in an hour.'), dailyMail];
const inviteLimit = limit(24 * HOUR, 10, 'That’s enough invitations for today. Try again tomorrow.');
const reportLimit = [limit(HOUR, 10, 'Too many emails. Try again in an hour.'), dailyMail];

// Without SMTP, sendMail prints the message to the server log. Codes, invite
// links and answers must never end up there.
async function mail(message) {
  if (!process.env.SMTP_HOST) throw fail(503, 'Email isn’t set up on the server');
  try {
    await sendMail(message);
  } catch (error) {
    console.error('[toolbox] email failed:', error.message);
    throw fail(502, 'The email couldn’t be sent');
  }
}

const router = express.Router();
router.use((req, res, next) => {
  res.set('Cache-Control', 'no-store');
  next();
});

/* ------------------------------------------------------------- invitations */

async function findInvite(token) {
  const [rows] = await pool.query(
    `SELECT l.*, p.name FROM tb_links l JOIN tb_profiles p ON p.user_id = l.inviter_id
      WHERE l.token = ? AND l.partner_id IS NULL`,
    [String(token)]
  );
  if (!rows[0]) throw fail(404, 'This invitation has been used or withdrawn');
  return rows[0];
}

// Open to anyone holding the link, so the sign-up page can say who it's from.
router.get('/invites/:token', route(async (req) => {
  const invite = await findInvite(req.params.token);
  return { from: invite.name, email: invite.email };
}));

router.use(requireAuth);

async function loadMe(req) {
  const [rows] = await pool.query(
    `SELECT u.id, u.email, p.name, p.verified_at FROM users u
       LEFT JOIN tb_profiles p ON p.user_id = u.id WHERE u.id = ?`,
    [req.session.userId]
  );
  if (!rows[0]) throw fail(401, 'Sign in again');
  return rows[0];
}

/* ----------------------------------------------------------------- profile */

// Letters, marks, spaces, hyphens and apostrophes. No digits, dots or
// slashes: this goes out in email, where "win.example" would become a link.
const NAME_RE = /^[\p{L}\p{M}][\p{L}\p{M} '’-]{0,39}$/u;

router.post('/profile', route(async (req) => {
  const name = String((req.body && req.body.name) || '').trim().replace(/\s+/g, ' ');
  if (!NAME_RE.test(name)) throw fail(400, 'Use a name with letters only, up to 40');
  if (!req.body || req.body.adult !== true) throw fail(400, 'The toolbox is for adults only');
  await pool.query(
    'INSERT INTO tb_profiles (user_id, name, adult_at) VALUES (?, ?, NOW()) ON DUPLICATE KEY UPDATE name = VALUES(name)',
    [req.session.userId, name]
  );
}));

const hashCode = (userId, code) => crypto.createHash('sha256').update(`${userId}:${code}`).digest('hex');

router.post('/verify/send', codeLimit, route(async (req) => {
  const me = await loadMe(req);
  if (!me.name) throw fail(400, 'Add your name first');
  if (me.verified_at) return;
  const code = String(crypto.randomInt(0, 1000000)).padStart(6, '0');
  await pool.query(
    'UPDATE tb_profiles SET code_hash = ?, code_tries = 0, code_expires = DATE_ADD(NOW(), INTERVAL ? MINUTE) WHERE user_id = ?',
    [hashCode(me.id, code), CODE_MINUTES, me.id]
  );
  await mail({
    to: me.email,
    subject: 'Your code: ' + code,
    text: `Your code is ${code}. It works for ${CODE_MINUTES} minutes.\n\nIf you didn't ask for this, someone typed your address by mistake and you can ignore it.`
  });
}));

router.post('/verify', route(async (req) => {
  const id = req.session.userId;
  // Count the try before checking it, so parallel guesses can't beat the cap.
  const [tried] = await pool.query(
    `UPDATE tb_profiles SET code_tries = code_tries + 1
      WHERE user_id = ? AND code_hash IS NOT NULL AND code_expires > NOW() AND code_tries < ?`,
    [id, CODE_TRIES]
  );
  if (!tried.affectedRows) throw fail(400, 'That code has expired. Ask for a new one.');
  const code = String((req.body && req.body.code) || '').replace(/\s/g, '');
  const [done] = await pool.query(
    'UPDATE tb_profiles SET verified_at = NOW(), code_hash = NULL, code_expires = NULL WHERE user_id = ? AND code_hash = ?',
    [id, hashCode(id, code)]
  );
  if (!done.affectedRows) throw fail(400, 'That code isn’t right');
}));

/* ------------------------------------------------------------------- state */

const linksOf = async (userId) => {
  const [rows] = await pool.query(
    `SELECT l.*, a.name AS inviter_name, b.name AS partner_name
       FROM tb_links l
       JOIN tb_profiles a ON a.user_id = l.inviter_id
       LEFT JOIN tb_profiles b ON b.user_id = l.partner_id
      WHERE l.inviter_id = ? OR l.partner_id = ? ORDER BY l.id`,
    [userId, userId]
  );
  return rows;
};

router.get('/state', route(async (req) => {
  const me = await loadMe(req);
  const user = { id: me.id, email: me.email, name: me.name || null, ready: !!me.verified_at };
  if (!user.ready) return { user, links: [], answers: [] };

  const links = await linksOf(me.id);
  const [answers] = await pool.query(
    'SELECT id, tool, form, created_at FROM tb_answers WHERE user_id = ? ORDER BY id DESC',
    [me.id]
  );
  const [shares] = links.length
    ? await pool.query(
        `SELECT s.link_id, s.answer_id, a.user_id, a.tool, a.form
           FROM tb_shares s JOIN tb_answers a ON a.id = s.answer_id WHERE s.link_id IN (?)`,
        [links.map((l) => l.id)]
      )
    : [[]];
  return {
    user,
    links: links.map((l) => {
      const mine = l.inviter_id === me.id;
      if (!l.partner_id) {
        return { id: l.id, pending: true, email: l.email, emailedAt: l.emailed_at, url: `${SITE_ORIGIN}/toolbox/?invite=${l.token}` };
      }
      const sent = (self) => [...new Set(shares.filter((s) => s.link_id === l.id && (s.user_id === me.id) === self).map((s) => s.tool + '/' + s.form))];
      return { id: l.id, name: mine ? l.partner_name : l.inviter_name, mine: sent(true), theirs: sent(false) };
    }),
    answers: answers.map((a) => ({
      id: a.id, tool: a.tool, form: a.form, createdAt: a.created_at,
      sharedWith: shares.filter((s) => s.answer_id === a.id).map((s) => s.link_id)
    }))
  };
}));

// Everything below needs a finished profile and a proven address.
router.use(async (req, res, next) => {
  try {
    req.me = await loadMe(req);
    if (!req.me.verified_at && req.path !== '/me') throw fail(403, 'Finish setting up first');
    next();
  } catch (error) {
    res.status(error.status || 500).json({ error: error.status ? error.message : 'Something went wrong' });
  }
});

/* ------------------------------------------------------------------- links */

// Makes the invitation, or finds it again, and emails it when asked.
router.post('/invites', inviteLimit, dailyMail, route(async (req) => {
  const email = normalizeEmail(req.body && req.body.email);
  if (email.length > 255 || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) throw fail(400, 'That doesn’t look like an email address');
  if (email === normalizeEmail(req.me.email)) throw fail(400, 'That’s your own address');
  const links = await linksOf(req.me.id);
  if (links.filter((l) => !l.partner_id).length >= MAX_PENDING) throw fail(400, 'Withdraw an unanswered invitation first');

  await pool.query('INSERT IGNORE INTO tb_links (inviter_id, email, token) VALUES (?, ?, ?)', [
    req.me.id, email, crypto.randomBytes(24).toString('base64url')
  ]);
  const [[link]] = await pool.query('SELECT * FROM tb_links WHERE inviter_id = ? AND email = ?', [req.me.id, email]);
  if (link.partner_id) throw fail(400, 'You’re already linked');
  if (req.body.send !== true) return { id: link.id };
  if (link.emailed_at && Date.now() - new Date(link.emailed_at) < 24 * HOUR) throw fail(429, 'You emailed them in the last day. You can still copy the link.');
  const url = `${SITE_ORIGIN}/toolbox/?invite=${link.token}`;
  await mail({
    to: email,
    subject: `${req.me.name} invited you`,
    ...renderInvite({
      message: `${req.me.name} invited you\nto answer some questions about the two of you, each on your own, and then see how your answers compare. It’s for adults. If you don’t know ${req.me.name}, ignore this email.`,
      url, email, claimed: false
    })
  });
  await pool.query('UPDATE tb_links SET emailed_at = NOW() WHERE id = ?', [link.id]);
  return { id: link.id, emailed: true };
}));

router.post('/invites/:token/accept', route(async (req) => {
  const invite = await findInvite(req.params.token);
  if (invite.inviter_id === req.me.id) throw fail(400, 'That’s your own invitation. It’s for your partner to open.');
  if (invite.email !== normalizeEmail(req.me.email)) {
    throw fail(403, `This invitation is for ${invite.email}. Sign in with that address, or ask ${invite.name} to invite ${req.me.email}.`);
  }
  // They may have invited each other. One link is enough.
  const already = (await linksOf(req.me.id)).find((l) => l.partner_id && [l.inviter_id, l.partner_id].includes(invite.inviter_id));
  if (already) {
    await pool.query('DELETE FROM tb_links WHERE id = ?', [invite.id]);
    return { id: already.id };
  }
  const [done] = await pool.query(
    'UPDATE tb_links SET partner_id = ?, accepted_at = NOW() WHERE id = ? AND partner_id IS NULL',
    [req.me.id, invite.id]
  );
  if (!done.affectedRows) throw fail(404, 'This invitation has been used or withdrawn');
  await pool.query('DELETE FROM tb_links WHERE inviter_id = ? AND email = ? AND partner_id IS NULL', [
    req.me.id, await emailOf(invite.inviter_id)
  ]);
  return { id: invite.id };
}));

async function emailOf(userId) {
  const [[row]] = await pool.query('SELECT email FROM users WHERE id = ?', [userId]);
  return normalizeEmail(row.email);
}

// Unlink, or withdraw an invitation. Either person can, at any time.
router.delete('/links/:id', route(async (req) => {
  const [done] = await pool.query('DELETE FROM tb_links WHERE id = ? AND (inviter_id = ? OR partner_id = ?)', [
    req.params.id, req.me.id, req.me.id
  ]);
  if (!done.affectedRows) throw fail(404, 'Not found');
}));

// An accepted link this person is part of.
async function loadLink(id, me) {
  const link = (await linksOf(me.id)).find((l) => String(l.id) === String(id) && l.partner_id);
  if (!link) throw fail(404, 'Not found');
  const mine = link.inviter_id === me.id;
  return { id: link.id, otherId: mine ? link.partner_id : link.inviter_id, otherName: mine ? link.partner_name : link.inviter_name };
}

/* ----------------------------------------------------------------- answers */

function toolFor(tool, form) {
  const own = (o, k) => Object.prototype.hasOwnProperty.call(o, String(k));
  if (!own(TOOLS, tool) || !own(TOOLS[tool].FORMS, form)) throw fail(404, 'Not found');
  return TOOLS[tool];
}
const scope = (row) => 'toolbox:' + row.tool + ':' + row.form;
const open = (row) => {
  try {
    return JSON.parse(decrypt(loadKey(), row.payload, scope(row), row.user_id));
  } catch {
    throw fail(500, 'These answers can’t be read right now');
  }
};

async function share(answerId, linkId, me) {
  const link = await loadLink(linkId, me);
  await pool.query('INSERT IGNORE INTO tb_shares (link_id, answer_id) VALUES (?, ?)', [link.id, answerId]);
}

async function loadMine(id, me) {
  const [rows] = await pool.query('SELECT * FROM tb_answers WHERE id = ? AND user_id = ?', [id, me.id]);
  if (!rows[0]) throw fail(404, 'Not found');
  return rows[0];
}

router.post('/answers', route(async (req) => {
  const { tool: toolId, form, answers, shareWith } = req.body || {};
  const tool = toolFor(toolId, form);
  const kept = E.clean(tool, form, answers);
  if (!Object.keys(kept).length) throw fail(400, 'Nothing to save');
  const links = (Array.isArray(shareWith) ? shareWith : []).slice(0, 20);
  for (const id of links) await loadLink(id, req.me);
  const key = loadKey();
  if (!key) throw fail(503, 'Saving isn’t set up on the server');
  const [[{ n }]] = await pool.query('SELECT COUNT(*) AS n FROM tb_answers WHERE user_id = ?', [req.me.id]);
  if (n >= MAX_ANSWERS) throw fail(400, 'Delete some old answers first');
  const row = { tool: tool.id, form: String(form) };
  const [saved] = await pool.query('INSERT INTO tb_answers (user_id, tool, form, payload) VALUES (?, ?, ?, ?)', [
    req.me.id, row.tool, row.form, encrypt(key, JSON.stringify(kept), scope(row), req.me.id)
  ]);
  for (const id of links) await share(saved.insertId, id, req.me);
  return { id: saved.insertId };
}));

router.get('/answers/:id', route(async (req) => {
  const row = await loadMine(req.params.id, req.me);
  return { id: row.id, tool: row.tool, form: row.form, createdAt: row.created_at, answers: open(row) };
}));

router.delete('/answers/:id', route(async (req) => {
  await pool.query('DELETE FROM tb_answers WHERE id = ?', [(await loadMine(req.params.id, req.me)).id]);
}));

router.put('/answers/:id/shares/:link', route(async (req) => {
  await share((await loadMine(req.params.id, req.me)).id, req.params.link, req.me);
}));

router.delete('/answers/:id/shares/:link', route(async (req) => {
  await pool.query('DELETE FROM tb_shares WHERE answer_id = ? AND link_id = ?', [
    (await loadMine(req.params.id, req.me)).id, req.params.link
  ]);
}));

router.post('/answers/:id/email', reportLimit, route(async (req) => {
  const row = await loadMine(req.params.id, req.me);
  const tool = toolFor(row.tool, row.form);
  const message = renderReport(tool.buildReport(row.form, E.emailable(tool.FORMS, row.form, open(row)), null, row.created_at));
  await mail({ to: req.me.email, subject: tool.name, ...message });
}));

/* ----------------------------------------------------------------- compare */

// The latest submission each person shared on this link. The other person's
// is only read once both exist.
async function loadPair(req) {
  const { link: linkId, tool: toolId, form } = req.params;
  const tool = toolFor(toolId, form);
  const link = await loadLink(linkId, req.me);
  const latest = async (userId) => {
    const [rows] = await pool.query(
      `SELECT a.* FROM tb_answers a JOIN tb_shares s ON s.answer_id = a.id
        WHERE s.link_id = ? AND a.user_id = ? AND a.tool = ? AND a.form = ? ORDER BY a.id DESC LIMIT 1`,
      [link.id, userId, toolId, form]
    );
    return rows[0];
  };
  const [mine, theirs] = [await latest(req.me.id), await latest(link.otherId)];
  if (!mine) throw fail(409, `Share your answers with ${link.otherName} first`);
  if (!theirs) throw fail(409, `${link.otherName} hasn’t shared theirs yet`);
  return {
    tool, form, link,
    me: { name: req.me.name, at: mine.created_at, answers: open(mine) },
    them: { name: link.otherName, at: theirs.created_at, answers: open(theirs) }
  };
}

router.get('/compare/:link/:tool/:form', route(async (req) => {
  const { me, them } = await loadPair(req);
  return { me, them };
}));

// Email the comparison to both people. Both can already see it.
router.post('/compare/:link/:tool/:form/email', reportLimit, route(async (req) => {
  const { tool, form, link, me, them } = await loadPair(req);
  const message = renderReport(E.compare(tool, form, me, them, { brief: true }));
  for (const to of [req.me.email, await emailOf(link.otherId)]) {
    await mail({ to, subject: tool.name + ', side by side', ...message });
  }
}));

/* ------------------------------------------------------------------- leave */

// Removes everything the toolbox holds about this person. Their site account
// stays, since other parts of the site use it.
router.delete('/me', route(async (req) => {
  await pool.query('DELETE FROM tb_links WHERE inviter_id = ? OR partner_id = ?', [req.me.id, req.me.id]);
  await pool.query('DELETE FROM tb_answers WHERE user_id = ?', [req.me.id]);
  await pool.query('DELETE FROM tb_profiles WHERE user_id = ?', [req.me.id]);
}));

/* ------------------------------------------------------------------- pages */

const pages = express.Router();
pages.use('/toolbox', express.static(path.join(__dirname, 'public'), {
  setHeaders(res) {
    // A prototype with adult content: keep it out of search results.
    res.set('X-Robots-Tag', 'noindex, nofollow');
    res.set('Cache-Control', 'no-cache');
  }
}));

module.exports = { router, pages };
