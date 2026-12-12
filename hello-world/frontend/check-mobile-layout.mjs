// Post-deploy guard: no page on the live site may scroll sideways on a phone.
//
// Why: the Dec 2026 audit found /guide and /saas-rescue rendering 2734px
// wide on a 390px phone, /api-guide at 680px, and the quiz-app headers
// (/toc/, /cs330/, both GitHub Pages apps) pushing their nav off-screen.
// Desktop looked fine, so nothing caught it. The common cause was a flex
// item with auto margins sizing itself to its widest code block or table
// (see the comment in src/components/Container.jsx).
//
// What it checks: every route prerender.js renders, the blog and each post
// linked from it, the static apps (/toc/, /cs330/, /visualizer/), and every
// `launch:` URL in Projects.jsx, at 360px and 390px wide. A page fails when
// document.scrollWidth is wider than the viewport; the report names the
// outermost element that sticks out.
//
// Usage (from hello-world/frontend, after `npm install`):
//   node check-mobile-layout.mjs                       # https://penumbra-tech.com
//   node check-mobile-layout.mjs http://localhost:4173 # a local `vite preview`
// deploy_all.sh runs it after the launch-link check. Exit 1 = overflow found.

import puppeteer from 'puppeteer';
import { readFile } from 'node:fs/promises';

const SITE = (process.argv[2] || 'https://penumbra-tech.com').replace(/\/$/, '');
const WIDTHS = [360, 390];
const EXTRA = ['/blog', '/toc/', '/cs330/', '/visualizer/', '/login'];

const prerender = await readFile(new URL('./prerender.js', import.meta.url), 'utf8');
const routeBlock = prerender.match(/const ROUTES = \[([\s\S]*?)\];/);
if (!routeBlock) { console.error('Could not find ROUTES in prerender.js'); process.exit(1); }
const routes = [...routeBlock[1].matchAll(/'([^']+)'/g)].map((m) => m[1]);

const projects = await readFile(new URL('./src/pages/Projects.jsx', import.meta.url), 'utf8');
const launches = [...projects.matchAll(/launch:\s*'([^']+)'/g)].map((m) => m[1]);

const abs = (u) => (/^https?:\/\//.test(u) ? u : SITE + u);

const browser = await puppeteer.launch({
  headless: 'new',
  args: ['--no-sandbox', '--disable-setuid-sandbox']
});
const page = await browser.newPage();

// Blog posts are not in ROUTES; take them from the blog index.
let posts = [];
try {
  await page.setViewport({ width: 1280, height: 900 });
  await page.goto(abs('/blog'), { waitUntil: 'networkidle2', timeout: 30000 });
  posts = await page.$$eval('a[href^="/blog/"]', (as) => as.map((a) => a.getAttribute('href')));
} catch (e) {
  console.error('  could not list blog posts: ' + e.message);
}

const urls = [...new Set([...routes, ...EXTRA, ...posts, ...launches].map(abs))];
const failures = [];

for (const url of urls) {
  for (const width of WIDTHS) {
    try {
      await page.setViewport({ width, height: 800 });
      await page.goto(url, { waitUntil: 'networkidle2', timeout: 30000 });
      await new Promise((r) => setTimeout(r, 400));
      const r = await page.evaluate(() => {
        const vw = document.documentElement.clientWidth;
        const sw = document.documentElement.scrollWidth;
        if (sw <= vw + 1) return { vw, sw };
        const describe = (e) => {
          const cls = typeof e.className === 'string' && e.className.trim() ? '.' + e.className.trim().split(/\s+/)[0] : '';
          return e.tagName.toLowerCase() + (e.id ? '#' + e.id : '') + cls +
            ' (' + Math.round(e.getBoundingClientRect().right) + 'px) "' + (e.innerText || '').trim().slice(0, 40).replace(/\s+/g, ' ') + '"';
        };
        const roots = [...document.querySelectorAll('body *')].filter((e) => {
          const b = e.getBoundingClientRect();
          if (b.width === 0 || b.right <= vw + 1) return false;
          return e.parentElement.getBoundingClientRect().right <= vw + 1;
        });
        return { vw, sw, roots: roots.slice(0, 3).map(describe) };
      });
      if (r.roots) failures.push(`${url} @${width}px: page is ${r.sw}px wide; sticking out: ${r.roots.join(' | ')}`);
    } catch (e) {
      failures.push(`${url} @${width}px: ${e.message}`);
    }
  }
}

await browser.close();

console.log(`Checked ${urls.length} pages at ${WIDTHS.join(' and ')}px.`);
if (failures.length) {
  for (const f of failures) console.log('  FAIL: ' + f);
  console.error(`\nMobile layout check: ${failures.length} problem(s). These pages scroll sideways on a phone.`);
  process.exit(1);
}
console.log('Mobile layout check: no page scrolls sideways on a phone.');
