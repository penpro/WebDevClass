// draw.js: DOM helper, and the page's version of each report block. The email
// version of the same blocks is in ../../emailReport.js.
'use strict';

// All user text goes in through textContent or .value, never innerHTML:
// the answers shown to one account were typed by another.
function el(tag, props, ...kids) {
  const node = document.createElement(tag);
  for (const [k, v] of Object.entries(props || {})) {
    if (v == null || v === false) continue;
    if (k.startsWith('on')) node.addEventListener(k.slice(2), v);
    else if (k === 'text') node.textContent = v;
    else if (k === 'style') node.style.cssText = v;
    else if (k in node && typeof v !== 'string') node[k] = v;
    else node.setAttribute(k, v);
  }
  node.append(...kids.flat(Infinity).filter((k) => k != null && k !== false));
  return node;
}
const color = (tone) => '--c: var(--s' + tone + ')';

const warmBar = (tone) => 'linear-gradient(90deg,' + [0, 1, 2, 3, 4].slice(0, Math.max(2, tone + 1)).map((i) => 'var(--s' + i + ')').join(',') + ')';
const dots = (tone) => el('span', { class: 'dots', 'aria-hidden': 'true', style: color(tone) }, el('b', { text: '●'.repeat(tone + 1) }), '●'.repeat(4 - tone));
const DRAW = {
  hero: (b) => el('div', { class: 'hero', style: '--glow: ' + ['#1f3f86', '#3d5f96', '#6a5a70', '#9a5a2c', '#b5442a'][b.level == null ? 2 : b.level] },
    b.line && el('div', { class: 'line' }, el('span', { text: b.icon }), b.line[0] + ' ', el('em', {}, el('b', { text: b.line[1] }), ' ' + b.line[2])),
    el('p', { text: b.kicker }),
    el('div', { class: 'heroline' }, el('div', {}, el('h2', { text: b.title }), el('p', { text: b.text })), b.big && el('span', { class: 'big', text: b.big })),
    b.level != null && el('div', { class: 'gauge' }, el('i'), el('div', {}, b.levels.map((l, i) => el('span', { class: i === b.level ? 'on' : '', text: l }))))),
  heading: (b) => el('div', {}, el('h2', { text: b.text }), b.sub && el('p', { class: 'soft small', text: b.sub })),
  podium: (b) => el('div', { class: 'podium' }, b.items.map((p) => el('div', { style: color(p.tone) + ';--t: var(--t' + p.tone + ')' }, el('span', { text: p.icon }), el('b', { text: p.big }), p.label))),
  alerts: (b) => el('div', {}, b.items.map((a) => el('div', { class: 'alert ' + a.level }, el('span', { text: a.level === 'high' ? '🚨' : '💬' }), el('div', {}, el('strong', { text: a.title }), el('p', { text: a.text }))))),
  meters: (b) => el('div', {}, b.items.map((m) => el('div', { class: 'meter' },
    el('span', { text: m.icon + '  ' + m.label }), el('span', { class: 'soft small' }, m.caption + '  ', el('b', { text: m.big })),
    el('div', { class: 'track' }, el('i', { style: 'width:' + m.value * 100 + '%;background:' + warmBar(m.tone) }))))),
  stack: (b) => el('div', {}, el('div', { class: 'stack' }, b.items.filter((p) => p.count).map((p) => el('i', { style: color(p.tone) + ';flex:' + p.count, title: p.label + ': ' + p.count }))),
    el('div', { class: 'key' }, b.items.filter((p) => p.count).map((p) => el('span', { style: color(p.tone) }, el('i'), p.label + ' ', el('b', { text: String(p.count) }))))),
  pairs: (b) => el('div', {}, el('div', { class: 'key' }, b.legend.map((l, i) => el('span', { style: '--c: var(--' + 'ab'[i] + ')' }, el('i'), l))),
    b.items.map((m) => el('div', { class: 'pair' }, el('span', { text: m.icon + '  ' + m.label }), el('div', {}, ['a', 'b'].map((f, i) =>
      el('div', { class: 'track', style: '--c: var(--' + f + ')', title: b.legend[i] + ': ' + Math.round(m[f] * 100) + '%' }, el('i', { style: 'width:' + m[f] * 100 + '%' }))))))),
  chips: (b) => el('div', { class: 'chips', style: color(b.tone) + ';--t: var(--t' + b.tone + ')' }, b.items.map((c) => el('span', { text: c }))),
  rows: (b) => el('div', {}, b.items.map((r) => el('div', { class: 'ans' },
    el('div', {}, el('p', { text: r.q }), r.tags.length > 0 && el('p', { class: 'was', text: r.tags.join(' · ') })),
    el('div', {}, r.lines.map((l) => el('p', {}, l.tone != null && dots(l.tone), l.text)),
      r.note && el('p', { class: 'said', text: r.note }), r.flag && el('p', {}, '📌 ', el('strong', { text: 'Talk about this one' })), r.was && el('p', { class: 'was', text: 'Last time: ' + r.was }))))),
  text: (b) => el('p', { class: 'soft small', text: b.text }),
  closing: (b) => el('p', { class: 'closing', text: b.text })
};
// The hero and closing line stand alone; each heading starts a card.
function reportNode(report) {
  const box = el('div', { class: 'report' });
  let card = null;
  for (const b of report.blocks) {
    const node = DRAW[b.type](b);
    if (b.type === 'hero' || b.type === 'closing') { box.append(node); card = null; continue; }
    if (!card || b.type === 'heading') { card = el('div', { class: 'card' }); box.append(card); }
    card.append(node);
  }
  return box;
}
