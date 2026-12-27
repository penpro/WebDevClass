// stories.js — the Admin Portal's "Story Time" console (super_admin only).
//
// Paste a story, get back an unlisted link. Each story is an ordinary preview
// page (see previews.js) with kind = 'story': this file only turns the pasted
// text into one self-contained HTML file. Serving, noindex and deleting are
// all the existing preview code.
//
// There is also one "library" page listing every story, searchable by title and
// tag. It is a preview_pages row with no file: it is built on each request.
//
// The link is the only protection on these pages, so the addresses are random
// and carry nothing from the title. A story page does not link to the library,
// so passing one story on does not hand over all of them.
//
// The name shown on the console and the pages comes from STORY_TIME_NAME in
// .env, because this repo is public and the name may be personal.

const crypto = require('crypto');
const fs = require('fs');
const path = require('path');
const express = require('express');

const pool = require('./db');
const { requireSuperAdmin } = require('./auth');
const { currentUser, isOwner } = require('./previewAccess');
const { writeSingleHtml, pageDir, loadPage, rowToItem, logAdminAction } = require('./previews');

const router = express.Router();
const htmlRouter = express.Router({ strict: true });

const storyTimeName = () => (process.env.STORY_TIME_NAME || '').trim() || 'Story Time';
const MAX_STORY = 1000000; // characters
const MAX_TITLE = 200;
const MAX_TAGS = 12;

const FONT = fs
  .readFileSync(require.resolve('@fontsource/pacifico/files/pacifico-latin-400-normal.woff2'))
  .toString('base64');

const escapeHtml = (s) =>
  String(s).replace(
    /[&<>"']/g,
    (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]
  );

const randomSlug = (prefix) => `${prefix}-${crypto.randomBytes(8).toString('hex')}`;
const splitTags = (stored) => (stored ? stored.split(',') : []);
const storyToItem = (row) => ({
  ...rowToItem(row),
  tags: splitTags(row.tags),
  viewed_at: row.viewed_at
});

// "#Bedtime,  Soft , bedtime" -> ['bedtime', 'soft']
function cleanTags(input) {
  const tags = String(input || '')
    .split(/[,\n]/)
    .map((t) => t.replace(/^[\s#]+/, '').replace(/\s+/g, ' ').trim().toLowerCase().slice(0, 30).trim())
    .filter(Boolean);
  return [...new Set(tags)].slice(0, MAX_TAGS);
}

// ---------------------------------------------------------------------------
// Pasted text -> title + blocks
// ---------------------------------------------------------------------------

const DIVIDER = /^(?:[*\-_~#•=]\s*){3,}$/;
const HEADING = /^#{1,6}\s+(.+?)\s*#*$/;
const CHAPTER = /^(?:chapter|part)\s+(?:\d+|[ivxlc]+|one|two|three|four|five|six|seven|eight|nine|ten|eleven|twelve)\b(?:\s*[:.\-–—].{0,80})?$/i;

const plain = (s) => s.replace(/^#{1,6}\s+/, '').replace(/[*_]{1,3}/g, '').trim();
const sameText = (a, b) => plain(a).toLowerCase() === plain(b).toLowerCase();

function looksLikeTitle(line) {
  if (DIVIDER.test(line) || CHAPTER.test(plain(line))) return false;
  if (HEADING.test(line)) return true;
  const text = plain(line);
  return text.length <= 80 && !/[.,;:…"”'’]$/.test(text);
}

// Returns { title, blocks: [{ type: 'p' | 'h' | 'divider', text }] }.
function parseStory(raw, givenTitle) {
  let lines = String(raw)
    .replace(/\r\n?/g, '\n')
    .replace(/[\u200b\ufeff]/g, '')
    .replace(/\u00a0/g, ' ')
    .split('\n')
    .map((l) => l.trim());
  while (lines.length && !lines[0]) lines.shift();
  while (lines.length && !lines[lines.length - 1]) lines.pop();

  let title = String(givenTitle || '').trim();
  if (title) {
    // Don't print the title twice when it was pasted with the story.
    if (lines.length > 1 && sameText(lines[0], title)) lines = lines.slice(1);
  } else if (lines.length > 1 && looksLikeTitle(lines[0])) {
    title = plain(lines[0]).replace(/^title:\s*/i, '');
    lines = lines.slice(1);
  }
  while (lines.length && !lines[0]) lines.shift();
  title = title.slice(0, MAX_TITLE) || 'A Little Story';

  // Without blank lines between paragraphs, every line is a paragraph.
  const everyLine = !lines.includes('');
  const blocks = [];
  let open = null;
  for (const line of lines) {
    const heading = HEADING.exec(line);
    if (!line) open = null;
    else if (DIVIDER.test(line)) {
      open = null;
      blocks.push({ type: 'divider' });
    } else if (heading || CHAPTER.test(plain(line))) {
      open = null;
      blocks.push({ type: 'h', text: plain(heading ? heading[1] : line) });
    } else if (open && !everyLine) open.text += `\n${line}`;
    else {
      open = { type: 'p', text: line };
      blocks.push(open);
    }
  }
  return { title, blocks };
}

// Escapes first, so the only markup that can come out is <strong>/<em>/<br>.
function inline(text) {
  return escapeHtml(text)
    .replace(/\*\*\*(?=\S)([^*]*[^*\s])\*\*\*/g, '<strong><em>$1</em></strong>')
    .replace(/\*\*(?=\S)((?:[^*]|\*(?!\*))*?\S)\*\*/g, '<strong>$1</strong>')
    .replace(/\*(?=\S)([^*]*[^*\s])\*/g, '<em>$1</em>')
    .replace(/(^|[^\w])_(?=\S)([^_]*[^_\s])_(?!\w)/g, '$1<em>$2</em>')
    .replace(/\n/g, '<br>');
}

// ---------------------------------------------------------------------------
// The page
// ---------------------------------------------------------------------------

const BOW =
  '<g stroke="#c9437f" stroke-width="2.5" stroke-linejoin="round">' +
  '<path d="M54 44C46 56 38 66 26 76l13-1 6 9c8-12 14-24 17-36z" fill="#ff9ec7"/>' +
  '<path d="M66 44c8 12 16 22 28 32l-13-1-6 9c-8-12-14-24-17-36z" fill="#ff9ec7"/>' +
  '<path d="M56 38C42 14 18 4 9 12c-8 8-6 40 2 48 9 7 32-4 45-22z" fill="#ffb8d6"/>' +
  '<path d="M64 38c14-24 38-34 47-26 8 8 6 40-2 48-9 7-32-4-45-22z" fill="#ffb8d6"/>' +
  '<path d="M54 37C42 30 28 27 18 30M55 41c-10 1-22 6-30 12M66 37c12-7 26-10 36-7M65 41c10 1 22 6 30 12" fill="none" stroke-width="2" stroke-linecap="round" opacity=".55"/>' +
  '<rect x="51" y="29" width="18" height="20" rx="8" fill="#ff86b8"/></g>';
const bow = (cls) => `<svg class="${cls}" viewBox="0 0 120 88" aria-hidden="true">${BOW}</svg>`;
const svgUri = (svg) => `data:image/svg+xml,${encodeURIComponent(svg)}`;

const BASE_CSS = `
@font-face{font-family:Pacifico;src:url(data:font/woff2;base64,${FONT}) format("woff2");font-display:block}
*{box-sizing:border-box}
html{-webkit-text-size-adjust:100%;scroll-behavior:smooth}
body{margin:0;color:#5b2440;font:1.19rem/1.8 Georgia,"Iowan Old Style","Times New Roman",serif;
 background-color:#ffdcea;
 background-image:linear-gradient(90deg,rgba(255,160,200,.32) 50%,transparent 50%),linear-gradient(rgba(255,160,200,.32) 50%,transparent 50%);
 background-size:44px 44px}
main{position:relative;width:min(700px,calc(100% - 28px));margin:84px auto 56px;padding:78px clamp(22px,7vw,68px) 48px;
 background:#fffafc;border:3px solid #ffb1d1;border-radius:34px;box-shadow:0 0 0 9px #fff,0 0 0 12px #ffc6dd,0 22px 50px rgba(190,60,120,.25)}
main:before{content:"";position:absolute;inset:9px;border:2px dashed #ffcfe2;border-radius:25px;pointer-events:none}
.top{position:absolute;top:-58px;left:50%;width:152px;margin-left:-76px;filter:drop-shadow(0 5px 5px rgba(190,60,120,.25))}
header{text-align:center;margin-bottom:34px}
.name{margin:0;color:#b8326f;font:1.12rem/1.5 Pacifico,cursive}
h1{margin:8px 0 12px;color:#cf3479;font:clamp(2rem,8vw,3.1rem)/1.35 Pacifico,cursive;overflow-wrap:break-word;text-wrap:balance}
.time{margin:0;color:#a5476f;font-size:.95rem;font-style:italic}
h2{margin:2em 0 .7em;text-align:center;color:#cf3479;font:1.55rem/1.45 Pacifico,cursive;text-wrap:balance}
p{margin:0 0 1.15em;overflow-wrap:break-word}
em{color:#a32863}
.divider svg{width:46px}
`;

const STORY_CSS = `
.first:first-letter{float:left;margin:.1em .2em 0 0;color:#e0508f;font:3.3em/1 Pacifico,cursive}
.divider{display:flex;align-items:center;justify-content:center;gap:14px;margin:2.1em 0;color:#ff8fbd;font-size:1.05rem}
.end{margin-top:44px;text-align:center;color:#cf3479;font:2rem/1.4 Pacifico,cursive}
.end svg{display:block;width:74px;margin:0 auto 6px}
.hearts{margin-top:6px;color:#ff8fbd;font-size:1.05rem;letter-spacing:.5em;text-indent:.5em}
@media print{body{background:#fff}main{box-shadow:none;margin-top:70px}}
`;

function renderStory({ title, blocks }) {
  const words = blocks.reduce((n, b) => n + (b.text ? b.text.split(/\s+/).length : 0), 0);
  const minutes = Math.max(1, Math.round(words / 220));
  const divider = `<div class="divider" role="separator"><span>♥</span>${bow('')}<span>♥</span></div>`;
  const firstP = blocks.findIndex((b) => b.type === 'p');
  const body = blocks
    .map((b, i) => {
      if (b.type === 'divider') return divider;
      if (b.type === 'h') return `<h2>${escapeHtml(b.text)}</h2>`;
      // The big first letter needs a letter to start on and lines to sit beside.
      const big = i === firstP && b.text.length > 160 && /^[\p{L}*_]/u.test(b.text);
      return `<p${big ? ' class="first"' : ''}>${inline(b.text)}</p>`;
    })
    .join('\n');
  return renderPage({
    title,
    css: STORY_CSS,
    sub: `a ${minutes} minute story`,
    body: `<article>
${body}
</article>
<div class="end">${bow('')}The End<div class="hearts" aria-hidden="true">♥♥♥</div></div>`
  });
}

// `css`, `sub` and `body` are finished HTML; `title` is plain text.
function renderPage({ title, css, sub, body }) {
  const t = escapeHtml(title);
  const name = escapeHtml(storyTimeName());
  const icon = svgUri(`<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 -16 120 120">${BOW}</svg>`);
  return `<!doctype html>
<html lang="en">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width,initial-scale=1">
<meta name="robots" content="noindex,nofollow">
<meta name="referrer" content="no-referrer">
<meta name="theme-color" content="#ffdcea">
<meta property="og:title" content="${t}">
<meta property="og:site_name" content="${name}">
<title>${t}</title>
<link rel="icon" href="${icon}">
<style>${BASE_CSS}${css}</style>
</head>
<body>
<main>
${bow('top')}
<header>${t === name ? '' : `<p class="name">${name}</p>`}<h1>${t}</h1><p class="time">${sub}</p></header>
${body}
</main>
</body>
</html>
`;
}

// ---------------------------------------------------------------------------
// The library: every story, with search
// ---------------------------------------------------------------------------

const LIBRARY_CSS = `
[hidden]{display:none!important}
.find label{display:block;margin-bottom:6px;color:#8d3d64;font-size:1rem}
.find input{display:block;width:100%;padding:12px 20px;color:#5b2440;background:#fff;border:2px solid #ffb1d1;border-radius:999px;font:1.05rem/1.5 Georgia,serif}
.tags{display:flex;flex-wrap:wrap;gap:8px;margin:16px 0 0}
.tags button{min-height:44px;padding:0 17px;color:#a3245f;background:#fff0f6;border:2px solid #ffb1d1;border-radius:999px;font:1rem/1 Georgia,serif;cursor:pointer}
.tags button[aria-pressed=true]{color:#fff;background:#cf3479;border-color:#cf3479}
.find input:focus,.tags button:focus-visible,.list a:focus-visible{outline:3px solid #d63f82;outline-offset:2px}
.count{margin:20px 0 12px;color:#a5476f;font-size:.95rem;font-style:italic;text-align:center}
.list{margin:0;padding:0;list-style:none}
.list a{display:flex;align-items:center;gap:16px;margin-bottom:12px;padding:14px 18px;color:inherit;background:#fff0f6;border:2px solid #ffc6dd;border-radius:22px;text-decoration:none}
.list a:hover{background:#ffe2ee;border-color:#ff9ec7}
.list svg{flex:none;width:46px}
.list b{display:block;color:#cf3479;font:1.3rem/1.4 Pacifico,cursive;overflow-wrap:anywhere}
.list small{display:block;color:#8d3d64;font-size:.92rem;line-height:1.5}
`;

// Every picked tag must match; the words may match the title or a tag.
const LIBRARY_JS = `
const q=document.getElementById('q'),items=[...document.querySelectorAll('.list li')],
 chips=[...document.querySelectorAll('.tags button')],count=document.getElementById('count'),clear=document.getElementById('clear');
function show(){
 const words=q.value.toLowerCase().replace(/#/g,'').split(/[\\s,]+/).filter(Boolean);
 const picked=chips.filter(c=>c.getAttribute('aria-pressed')==='true').map(c=>c.dataset.tag);
 let n=0;
 for(const li of items){
  const tags=li.dataset.tags.split(','),text=li.dataset.find;
  const hit=picked.every(t=>tags.includes(t))&&words.every(w=>text.includes(w));
  li.hidden=!hit;n+=hit;
 }
 count.textContent=n?n+(n===1?' story':' stories'):'No stories match. Try fewer tags.';
 clear.hidden=!(words.length||picked.length);
}
q.addEventListener('input',show);
for(const c of chips)c.addEventListener('click',()=>{c.setAttribute('aria-pressed',c.getAttribute('aria-pressed')!=='true');show()});
clear.addEventListener('click',()=>{q.value='';chips.forEach(c=>c.setAttribute('aria-pressed','false'));show();q.focus()});
show();
`;

function renderLibrary(stories) {
  const uses = new Map();
  for (const s of stories) for (const t of s.tags) uses.set(t, (uses.get(t) || 0) + 1);
  const tags = [...uses].sort((a, b) => b[1] - a[1] || a[0].localeCompare(b[0]));
  const chips = tags
    .map(([t]) => `<button type="button" aria-pressed="false" data-tag="${escapeHtml(t)}">${escapeHtml(t)}</button>`)
    .join('');
  const items = stories
    .map((s) => {
      const find = escapeHtml(`${s.title} ${s.tags.join(' ')}`.toLowerCase());
      const date = new Date(s.created_at).toLocaleDateString('en-US', {
        year: 'numeric',
        month: 'long',
        day: 'numeric'
      });
      const small = [date, ...s.tags].map(escapeHtml).join(' ♥ ');
      return `<li data-tags="${escapeHtml(s.tags.join(','))}" data-find="${find}"><a href="${s.path}">${bow('')}<span><b>${escapeHtml(s.title)}</b><small>${small}</small></span></a></li>`;
    })
    .join('\n');
  const body = stories.length
    ? `<div class="find" role="search"><label for="q">Find a story</label><input id="q" type="search" placeholder="a title or a tag" autocomplete="off">
<div class="tags">${chips}</div></div>
<p class="count"><span id="count" role="status"></span></p>
<div class="tags" style="justify-content:center;margin:0 0 14px"><button type="button" id="clear" hidden>Show them all</button></div>
<ul class="list">
${items}
</ul>
<script>${LIBRARY_JS}</script>`
    : '<p class="count">No stories yet. Come back soon.</p>';
  return renderPage({
    title: storyTimeName(),
    css: LIBRARY_CSS,
    sub: 'all your stories, whenever you want them',
    body
  });
}

async function loadStories() {
  const [rows] = await pool.query(
    "SELECT * FROM preview_pages WHERE kind = 'story' ORDER BY id DESC"
  );
  return rows.map(storyToItem);
}

// The library's row, made the first time it is needed. The address then stays.
async function libraryPage() {
  const find = "SELECT * FROM preview_pages WHERE kind = 'library' ORDER BY id LIMIT 1";
  let [rows] = await pool.query(find);
  if (!rows.length) {
    await pool.query(
      "INSERT INTO preview_pages (slug, title, kind, files) VALUES (?, 'All stories', 'library', 0)",
      [randomSlug('stories')]
    );
    [rows] = await pool.query(find);
  }
  return rowToItem(rows[0]);
}

// A view is reported by the page itself once it has been on screen for a few
// seconds. Counting requests would count the link preview a messaging app
// fetches as the link is sent, and would miss a page opened from cache. The
// script is added when serving, so it covers stories made before it existed.
const VIEW_JS = `<script>
(()=>{let t;const go=()=>{clearTimeout(t);if(document.visibilityState==='visible')t=setTimeout(()=>navigator.sendBeacon('viewed'),3000)};
addEventListener('visibilitychange',go);addEventListener('pageshow',go)})();
</script>`;
const PREVIEW_BOT = /bot|crawl|spider|facebookexternalhit|whatsapp|preview|headless/i;

async function sendStory(page, res) {
  const html = await fs.promises.readFile(path.join(pageDir(page.slug), 'index.html'), 'utf8');
  res
    .set('X-Robots-Tag', 'noindex, nofollow')
    .set('Cache-Control', 'private, max-age=60')
    .type('html')
    .send(html.replace(/<\/body>\s*<\/html>\s*$/, () => `${VIEW_JS}\n</body>\n</html>\n`));
}

// Always 204, so it says nothing about whether the address exists.
htmlRouter.post('/preview/:slug/viewed', async (req, res) => {
  res.status(204).end();
  try {
    if (PREVIEW_BOT.test(req.get('user-agent') || '')) return;
    if (isOwner(await currentUser(req))) return; // checking it first isn't a reading
    await pool.query(
      `UPDATE preview_pages SET viewed_at = CURRENT_TIMESTAMP, updated_at = updated_at
        WHERE slug = ? AND kind = 'story'`,
      [req.params.slug]
    );
  } catch (err) {
    console.error('[stories] view not recorded:', err);
  }
});

htmlRouter.get('/preview/:slug/', async (req, res, next) => {
  try {
    const page = await loadPage(req.params.slug);
    if (page && page.kind === 'story') return await sendStory(page, res);
    if (!page || page.kind !== 'library') return next();
    res
      .set('X-Robots-Tag', 'noindex, nofollow')
      .set('Cache-Control', 'private, no-cache')
      .type('html')
      .send(renderLibrary(await loadStories()));
  } catch (err) {
    console.error('[stories] serve failed:', err);
    res.status(500).type('text').send('stories unavailable');
  }
});

// ---------------------------------------------------------------------------
// Admin API — mounted at /api/admin/stories. Deleting a story is the ordinary
// DELETE /api/admin/previews/:id.
// ---------------------------------------------------------------------------

router.get('/', requireSuperAdmin, async (req, res) => {
  try {
    res.json({
      name: storyTimeName(),
      library: await libraryPage(),
      stories: await loadStories()
    });
  } catch (err) {
    console.error('[stories] list failed:', err);
    res.status(500).json({ error: 'Failed to load the stories' });
  }
});

// POST /api/admin/stories — body: { text, title?, tags? } (tags: 'a, b')
router.post('/', requireSuperAdmin, async (req, res) => {
  try {
    const { text, title, tags } = req.body || {};
    if (typeof text !== 'string' || !text.trim()) {
      return res.status(400).json({ error: 'Paste a story first' });
    }
    if (text.length > MAX_STORY) {
      return res.status(413).json({ error: 'That story is too long for one page' });
    }
    const story = parseStory(text, typeof title === 'string' ? title : '');
    const slug = randomSlug('story');
    const meta = await writeSingleHtml(pageDir(slug), Buffer.from(renderStory(story)));
    const [result] = await pool.query(
      `INSERT INTO preview_pages (slug, title, entry, kind, tags, bytes, files, locked)
       VALUES (?, ?, ?, 'story', ?, ?, ?, 0)`,
      [slug, story.title, meta.entry, cleanTags(tags).join(','), meta.bytes, meta.files]
    );
    await logAdminAction(req.session.userId, 'story_create', result.insertId, { slug });
    const [rows] = await pool.query('SELECT * FROM preview_pages WHERE id = ?', [
      result.insertId
    ]);
    res.status(201).json(storyToItem(rows[0]));
  } catch (err) {
    console.error('[stories] create failed:', err);
    res.status(500).json({ error: 'Failed to create the story page' });
  }
});

// PATCH /api/admin/stories/:id — body: { tags: 'a, b' }
router.patch('/:id', requireSuperAdmin, async (req, res) => {
  try {
    const tags = cleanTags(req.body && req.body.tags);
    const [result] = await pool.query(
      "UPDATE preview_pages SET tags = ? WHERE id = ? AND kind = 'story'",
      [tags.join(','), Number(req.params.id) || 0]
    );
    if (!result.affectedRows) return res.status(404).json({ error: 'Story not found' });
    res.json({ tags });
  } catch (err) {
    console.error('[stories] tags failed:', err);
    res.status(500).json({ error: 'Failed to save the tags' });
  }
});

module.exports = { router, htmlRouter, _test: { parseStory, inline, renderStory } };
