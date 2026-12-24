// emailReport.js — turn a page's structured report into an HTML email.
//
// A preview page describes its report as plain data ({ title, preheader,
// blocks }), and this file owns every byte of markup. The page never sends
// HTML, so an invited account cannot put a link, image or script of its own
// in mail that goes out from the operator's address. All text is escaped and
// colors are picked by name (TONES), never passed through.
//
// Email clients strip SVG, flex/grid and scripts, so charts are tables with
// background colors. Gmail hides everything past ~102 KB of HTML: keep the
// per-row markup small and put the summary blocks first.

const INK = '#fbeef0';
const SOFT = '#d3b0b8';
const PAGE = '#13080d';
const CARD = '#241019';
const LINE = '#55303b';
const TRACK = '#43222e';
const GOLD = '#ecc58c';
const SCRIPT = "'Snell Roundhand','Apple Chancery','Segoe Script','Dancing Script',cursive";
const SERIF = "Georgia,'Times New Roman',serif";

// 0-4: a cold-to-hot scale with a gray middle. a/b: a two-series pair.
const TONES = {
  0: '#5c8ff2',
  1: '#9dbdf0',
  2: '#a99eaa',
  3: '#f2ab78',
  4: '#f26a3c',
  a: '#a87fe0',
  b: '#00a596'
};
// The same scale, dark enough to sit behind light text.
const TINTS = ['#1f2c50', '#2a3650', '#383040', '#4a3227', '#56261a'];
// The hero's far corner: a cold result looks cold.
const GLOWS = ['#1f3f86', '#3d5f96', '#6a5a70', '#9a5a2c', '#b5442a'];

const str = (v, max = 4000) => (v == null ? '' : String(v).slice(0, max));
const esc = (v, max) =>
  str(v, max)
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/\n/g, '<br>');
const list = (v, max = 400) =>
  (Array.isArray(v) ? v : []).filter((x) => x && typeof x === 'object').slice(0, max);
const strings = (v, max = 60) => (Array.isArray(v) ? v : []).slice(0, max).map((x) => str(x, 400));
const pct = (v) => Math.round(Math.min(1, Math.max(0, Number(v) || 0)) * 100);
const toneKey = (t) => (Object.prototype.hasOwnProperty.call(TONES, String(t)) ? String(t) : '2');
const tone = (t) => TONES[toneKey(t)];
const level = (t) => (Number.isInteger(t) && t >= 0 && t <= 4 ? t : null);
const tint = (t) => TINTS[level(t) === null ? 2 : t];

// A client that flips colors for its own dark mode leaves background images
// alone, so solid backgrounds are painted twice.
const paint = (c) => `background-color:${c};background-image:linear-gradient(${c},${c})`;
// Bars warm up along their length, from the cold end to the value's own color.
const warm = (t) =>
  `linear-gradient(90deg,${Object.values(TONES).slice(0, Math.max(2, (level(t) || 0) + 1)).join(',')})`;

const table = (inner, style = '') =>
  `<table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0"${style ? ` style="${style}"` : ''}>${inner}</table>`;

const EMPTY = 'font-size:0;line-height:0';

// A bar of `value` percent on a faint track.
const bar = (value, color, height, image) =>
  table(
    `<tr><td bgcolor="${TRACK}" style="${EMPTY};border-radius:9px">${
      value > 0
        ? `<table role="presentation" width="${value}%" cellpadding="0" cellspacing="0" border="0"><tr><td height="${height}" bgcolor="${color}" style="${EMPTY};border-radius:9px${image ? `;background-image:${image}` : ''}">&nbsp;</td></tr></table>`
        : `<div style="height:${height}px">&nbsp;</div>`
    }</td></tr>`
  );

const swatch = (color) =>
  `<span style="display:inline-block;width:10px;height:10px;border-radius:5px;background:${color}"></span>`;

// Five dots, filled up to the answer. The answer is always written beside them.
const dots = (t) =>
  level(t) === null
    ? ''
    : `<i class="d t${t}">${'●'.repeat(t + 1)}</i>${t < 4 ? `<i class="d">${'●'.repeat(4 - t)}</i>` : ''} `;

// Answer rows and chips repeat a hundred times, so their styling is a stylesheet
// rather than inline, to stay under Gmail's limit.
const ROW_CSS =
  `.q,.r{vertical-align:top;border-top:1px solid ${LINE};padding:12px 0}` +
  `.q{width:46%;padding-right:16px}.r small,.q small{color:${SOFT}}` +
  [0, 1, 2, 3, 4].map((i) => `.t${i}{color:${TONES[i]}!important}.c${i}{background:${TINTS[i]};border-color:${TONES[i]}!important}`).join('') +
  '.c{display:inline-block;line-height:1.35;padding:7px 14px;margin:0 4px 6px 0;border-radius:18px;font-size:15px;border:1px solid}' +
  `.d{letter-spacing:1px;font-size:13px;font-style:normal;color:#74505c}.n{color:${GOLD};font-family:${SERIF};font-style:italic}`;

// Each block type has an HTML and a plain-text form. Unknown types are skipped.
const BLOCKS = {
  hero: {
    html(b) {
      const at = level(b.level);
      const names = strings(b.levels, 5);
      const gauge =
        at === null
          ? ''
          : table(
              `<tr><td colspan="5" style="padding:0 4px">${table(`<tr><td height="14" bgcolor="${TONES[2]}" style="${EMPTY};border-radius:9px;background-image:linear-gradient(90deg,${[0, 1, 2, 3, 4].map((i) => TONES[i]).join(',')})">&nbsp;</td></tr>`)}</td></tr><tr>${names
                .map((l, i) => `<td width="20%" align="center" valign="top" style="padding-top:2px;font-size:12px;line-height:1.3;color:${i === at ? '#ffffff' : SOFT};font-weight:${i === at ? 700 : 400}"><span style="font-size:14px;color:${i === at ? '#ffffff' : '#1c0a12'}">&#9650;</span><br>${esc(l)}</td>`)
                .join('')}</tr>`,
              `margin-top:26px;${paint('#1c0a12')};border-radius:14px;padding:16px 8px 12px`
            );
      // An optional line in script across the top: [before, stressed, after].
      const line = strings(b.line, 3);
      const banner = line.length
        ? `<div style="text-align:center;padding:0 0 22px;margin:0 0 22px;border-bottom:1px solid ${GOLD}"><div style="font-size:40px;line-height:1.2">${esc(b.icon, 12)}</div><div style="margin-top:8px;font:400 30px/1.35 ${SCRIPT};color:#ffe9ec">${esc(line[0])} <span style="white-space:nowrap"><span style="font-size:42px;color:${GOLD}">${esc(line[1])}</span> ${esc(line[2])}</span></div></div>`
        : '';
      return `${banner}<p style="margin:0;font-size:14px;color:#ffdfe5">${esc(b.kicker)}</p>${table(
        `<tr><td valign="bottom" style="padding-top:22px"><h1 style="margin:0;font:400 40px/1.08 ${SERIF};color:#ffffff">${esc(b.title)}</h1><p style="margin:12px 0 0;font-size:16px;color:#ffeaee">${esc(b.text)}</p></td>${b.big ? `<td align="right" valign="bottom" style="padding-left:12px;font:400 76px/1 ${SERIF};color:#ffffff;white-space:nowrap">${esc(b.big, 8)}</td>` : ''}</tr>`
      )}${gauge}`;
    },
    text: (b) => [...(strings(b.line, 3).length ? [strings(b.line, 3).join(' '), ''] : []), [str(b.title), str(b.big)].filter(Boolean).join(', '), str(b.kicker), str(b.text)]
  },
  heading: {
    html: (b) =>
      `<h2 style="margin:0;font:400 27px/1.2 ${SERIF};color:${GOLD}">${esc(b.text)}</h2>${b.sub ? `<p style="margin:6px 0 0;font-size:14px;color:${SOFT}">${esc(b.sub)}</p>` : ''}`,
    text: (b) => ['', str(b.text).toUpperCase(), ...(b.sub ? [str(b.sub)] : [])]
  },
  podium: {
    html: (b) =>
      table(
        `<tr>${list(b.items, 3)
          .map((p) => `<td width="32%" align="center" valign="top" bgcolor="${tint(p.tone)}" style="${paint(tint(p.tone))};padding:18px 6px 16px;border-radius:18px;border:1px solid ${GOLD}"><div style="font-size:34px;line-height:1.2">${esc(p.icon, 12)}</div><div style="margin-top:6px;font:400 32px/1.1 ${SERIF};color:#ffffff">${esc(p.big, 8)}</div><div style="margin-top:6px;font-size:14px;line-height:1.3">${esc(p.label)}</div></td>`)
          .join(`<td width="2%" style="${EMPTY}">&nbsp;</td>`)}</tr>`,
        'margin-top:18px'
      ),
    text: (b) => list(b.items, 3).map((p, i) => `${i + 1}. ${str(p.label)}, ${str(p.big)}`)
  },
  alerts: {
    html: (b) =>
      list(b.items)
        .map((a) => {
          const high = a.level === 'high';
          const back = high ? '#65152e' : '#47331b';
          return table(
            `<tr><td valign="top" width="40" bgcolor="${back}" style="${paint(back)};padding:14px 0 14px 16px;border-radius:14px 0 0 14px;font-size:20px;line-height:1.2">${high ? '&#128680;' : '&#128172;'}</td><td bgcolor="${back}" style="${paint(back)};padding:14px 18px 14px 8px;border-radius:0 14px 14px 0;color:#f3dfe2"><b style="color:#ffffff">${esc(a.title)}</b><br>${esc(a.text)}</td></tr>`,
            'margin-top:10px'
          );
        })
        .join(''),
    text: (b) => list(b.items).flatMap((a) => [`${a.level === 'high' ? '!!' : '--'} ${str(a.title)}`, `   ${str(a.text)}`])
  },
  meters: {
    html: (b) =>
      list(b.items)
        .map((m) =>
          table(
            `<tr><td style="font-size:16px;padding-bottom:6px">${esc(m.icon, 12)}&nbsp; ${esc(m.label)}</td><td align="right" style="font-size:14px;padding-bottom:6px;color:${SOFT}">${esc(m.caption)} &nbsp;<b style="color:#ffffff;font-size:16px">${esc(m.big, 8)}</b></td></tr><tr><td colspan="2">${bar(pct(m.value), tone(m.tone), 14, warm(m.tone))}</td></tr>`,
            'margin-top:16px'
          )
        )
        .join(''),
    text: (b) => list(b.items).map((m) => `${str(m.label)}: ${[str(m.big), str(m.caption)].filter(Boolean).join(', ')}`)
  },
  stack: {
    html(b) {
      const parts = list(b.items).filter((p) => Number(p.count) > 0);
      const total = parts.reduce((n, p) => n + Number(p.count), 0) || 1;
      return (
        table(
          `<tr>${parts.map((p, i) => `<td width="${((Number(p.count) / total) * 100).toFixed(1)}%" height="44" bgcolor="${tone(p.tone)}" style="${EMPTY};border-right:${i < parts.length - 1 ? 3 : 0}px solid ${CARD};border-radius:${i ? 3 : 12}px ${i < parts.length - 1 ? 3 : 12}px ${i < parts.length - 1 ? 3 : 12}px ${i ? 3 : 12}px">&nbsp;</td>`).join('')}</tr>`,
          'margin-top:18px'
        ) +
        `<p style="margin:12px 0 0;font-size:14px;line-height:2;color:${SOFT}">${parts.map((p) => `<span style="white-space:nowrap">${swatch(tone(p.tone))} ${esc(p.label)} <b style="color:#ffffff">${Number(p.count)}</b></span>`).join(' &nbsp;&nbsp; ')}</p>`
      );
    },
    text: (b) => list(b.items).map((p) => `${str(p.label)}: ${Number(p.count) || 0}`)
  },
  pairs: {
    html: (b) =>
      `<p style="margin:14px 0 0;font-size:14px;color:${SOFT}">${swatch(TONES.a)} ${esc(strings(b.legend)[0])} &nbsp;&nbsp; ${swatch(TONES.b)} ${esc(strings(b.legend)[1])}</p>` +
      table(
        list(b.items)
          .map((m) => `<tr><td width="38%" style="padding:9px 14px 9px 0;font-size:15px">${esc(m.icon, 12)}&nbsp; ${esc(m.label)}</td><td style="padding:9px 0">${bar(pct(m.a), TONES.a, 9)}<div style="height:3px;${EMPTY}">&nbsp;</div>${bar(pct(m.b), TONES.b, 9)}</td></tr>`)
          .join(''),
        'margin-top:8px'
      ),
    text: (b) => list(b.items).map((m) => `${str(m.label)}: ${strings(b.legend)[0]} ${pct(m.a)}%, ${strings(b.legend)[1]} ${pct(m.b)}%`)
  },
  chips: {
    html: (b) =>
      `<p style="margin:14px 0 0;line-height:2.5">${strings(b.items).map((c) => `<span class="c c${level(b.tone) === null ? 2 : b.tone}">${esc(c)}</span>`).join(' ')}</p>`,
    text: (b) => strings(b.items).map((c) => `- ${c}`)
  },
  rows: {
    html: (b) =>
      table(
        list(b.items)
          .map((r) => `<tr><td class="q">${esc(r.q)}${strings(r.tags, 4).length ? `<br><small>${strings(r.tags, 4).map((x) => esc(x)).join(' &middot; ')}</small>` : ''}</td><td class="r">${list(r.lines, 6).map((l) => `${dots(l.tone)}${esc(l.text)}`).join('<br>')}${r.note ? `<div class="n">${esc(r.note)}</div>` : ''}${r.flag ? '<div>&#128204; <b>Talk about this one</b></div>' : ''}${r.was ? `<small>Last time: ${esc(r.was)}</small>` : ''}</td></tr>`)
          .join(''),
        'margin-top:16px;font-size:15px'
      ),
    text: (b) =>
      list(b.items).flatMap((r) => [
        '',
        str(r.q),
        ...list(r.lines, 6).map((l) => `  ${str(l.text)}`),
        ...(r.note ? [`  Note: ${str(r.note)}`] : []),
        ...(r.flag ? ['  * Flagged to talk about'] : []),
        ...(r.was ? [`  Last time: ${str(r.was)}`] : [])
      ])
  },
  text: {
    html: (b) => `<p style="margin:14px 0 0;color:${SOFT};font-size:14px">${esc(b.text)}</p>`,
    text: (b) => ['', str(b.text)]
  },
  closing: {
    html: (b) => `<p style="margin:0;text-align:center;font:italic 400 17px/1.5 ${SERIF};color:${SOFT}">${esc(b.text)}</p>`,
    text: (b) => ['', str(b.text)]
  }
};

const row = (style, inner, color) =>
  `<tr><td${color ? ` bgcolor="${color}"` : ''} style="${style}">${inner}</td></tr><tr><td height="14" style="${EMPTY}">&nbsp;</td></tr>`;

// The hero and the closing line stand alone; every heading starts a card that
// holds whatever follows it.
function layout(blocks) {
  let out = '';
  let card = '';
  const flush = () => {
    if (card) out += row(`${paint(CARD)};padding:26px 24px 28px;border-radius:22px;border:1px solid ${LINE}`, card, CARD);
    card = '';
  };
  for (const b of blocks) {
    const html = BLOCKS[b.type].html(b);
    if (b.type === 'hero') {
      flush();
      const glow = GLOWS[level(b.level) === null ? 2 : b.level];
      out += row(`background-color:#5c1937;background-image:linear-gradient(140deg,#3b0d22 0%,#7d2148 55%,${glow} 100%);padding:28px 26px 26px;border-radius:26px;border:1px solid ${GOLD}`, html, '#5c1937');
    } else if (b.type === 'closing') {
      flush();
      out += row('padding:14px 24px', html);
    } else {
      if (b.type === 'heading') flush();
      card += html;
    }
  }
  flush();
  return out;
}

// The shared page around a message. `inner` is table rows, already escaped.
// The preheader is what an inbox shows beside the subject; without one it
// would show the first lines of the message.
function shell(title, preheader, inner) {
  const hidden = esc(preheader, 200) + '&#847;&zwnj;&nbsp;'.repeat(60);
  return (
    `<!doctype html><html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width"><meta name="color-scheme" content="dark"><meta name="supported-color-schemes" content="dark"><title>${esc(title, 200)}</title><style>:root{color-scheme:dark}${ROW_CSS}</style></head>` +
    `<body bgcolor="${PAGE}" style="margin:0;${paint(PAGE)}"><div style="display:none;max-height:0;overflow:hidden">${hidden}</div>` +
    `${table(`<tr><td align="center" bgcolor="${PAGE}" style="${paint(PAGE)};padding:18px 10px"><table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0" align="center" style="max-width:640px;text-align:left;font:16px/1.5 'Segoe UI',Helvetica,Arial,sans-serif;color:${INK}">${inner}</table></td></tr>`)}</body></html>`
  );
}

// An invitation to a locked page. The first line of the operator's message is
// set large in script, the rest below it. This is the only message with a
// link; reports can't have one, because invited accounts write those.
function renderInvite({ message, url, email, claimed }) {
  const [first, ...rest] = (str(message, 2000).trim() || 'You’re invited').split('\n');
  const body = rest.join('\n').trim();
  const how = claimed
    ? `Sign in with ${email} and it opens.`
    : `You’ll make an account with this address, ${email}, and then it opens. The invitation only works for you, so please don’t forward it.`;
  const inner =
    row(
      `background-color:#5c1937;background-image:linear-gradient(140deg,#3b0d22 0%,#7d2148 60%,#8f3a4a 100%);padding:44px 28px 46px;border-radius:26px;border:1px solid ${GOLD};text-align:center`,
      `<div style="font:400 38px/1.3 ${SCRIPT};color:#ffe9ec">${esc(first)}</div>` +
        `<div style="width:90px;height:1px;margin:22px auto;background:${GOLD};${EMPTY}">&nbsp;</div>` +
        (body ? `<p style="margin:0 0 30px;font:400 19px/1.6 ${SERIF};color:#ffeaee">${esc(body)}</p>` : '') +
        `<a href="${esc(url)}" style="display:inline-block;padding:15px 34px;border-radius:30px;background:${GOLD};color:#2a0f18;font-size:17px;font-weight:700;text-decoration:none">Open your invitation</a>`,
      '#5c1937'
    ) +
    row(
      'padding:6px 24px',
      `<p style="margin:0;text-align:center;font-size:14px;color:${SOFT}">${esc(how)} Keep this email: the same button is your way back in.</p>`
    );
  return {
    html: shell('You’re invited', 'Something private, just for you.', inner),
    text: [first, ...(body ? ['', body] : []), '', 'Open your invitation:', url, '', `${how} Keep this email: the same link is your way back in.`].join('\n')
  };
}

// Returns { html, text }, or null when there is nothing to show.
function renderReport(report) {
  const blocks = list(report && report.blocks, 80).filter((b) =>
    Object.prototype.hasOwnProperty.call(BLOCKS, String(b.type))
  );
  if (!blocks.length) return null;
  const html = shell(report.title, report.preheader || 'Open to read.', layout(blocks));
  return { html, text: blocks.flatMap((b) => BLOCKS[b.type].text(b)).join('\n') };
}

module.exports = { renderReport, renderInvite };
