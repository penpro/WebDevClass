// engine.js: what every questionnaire shares, in the browser and in Node.
//
// A tool is plain data plus two functions (see tools/*.js):
//   { id, name, SCALE, FORMS, TAGS, LINE, ICON, guesses, attention(form, A),
//     buildReport(form, A, previous, date), crossAlerts(A, B, nameA, nameB)? }
// A section marked `apart` (trauma history) is never compared or emailed.
// Reports are lists of plain-data blocks. app.js draws them on the page and
// ../../emailReport.js draws the same blocks as an email.
//
// Answers, by question kind:
//   s     { v: 0-4 }                one   { picks: [option] }
//   s2    { a: 0-4, b: 0-4 }        many  { picks: [option, ...] }
//   t     { text }                  any   { note, flag, first-v/a/b }
// The two sides of an s2 question are complementary: one person's side a
// (receiving) answers to the other person's side b (giving).

(function (root, make) {
  if (typeof module === 'object' && module.exports) module.exports = make();
  else root.ToolboxEngine = make();
})(typeof self !== 'undefined' ? self : this, function () {
  'use strict';

  const MAX_TEXT = 1500;
  const MAX_FIRST = 300;

  const mean = (list) => list.reduce((x, y) => x + y, 0) / list.length;
  const clip = (text) => (text && text.length > 300 ? text.slice(0, 300) + '… (the rest is with the answer)' : text);
  const scales = (a) => ['v', 'a', 'b'].map((f) => a && a[f]).filter(Number.isInteger);
  const when = (d) => new Date(d).toLocaleDateString('en-US', { dateStyle: 'long' });

  function questionsOf(FORMS, form) {
    return FORMS[form].sections.flatMap((sec) => {
      let sides = null;
      return sec.items.flatMap((it) => {
        if (it.heading) { sides = it.sides; return []; }
        return [{ ...it, sides, section: sec.title, keepDefault: !!sec.keep, apart: !!sec.apart }];
      });
    });
  }

  function answered(a) {
    if (!a) return false;
    return scales(a).length > 0 || (Array.isArray(a.picks) && a.picks.length > 0) ||
      !!(a.text && a.text.trim()) || !!(a.note && a.note.trim()) || !!a.flag;
  }

  function describe(SCALE, q, a) {
    const lines = [];
    const scale = (field, label) => {
      if (!SCALE[a[field]]) return;
      lines.push({ tone: a[field], text: (label ? label + ': ' : '') + SCALE[a[field]][0] + (a['first-' + field] ? '. First: ' + a['first-' + field] : '') });
    };
    if (q.kind === 's') scale('v');
    if (q.kind === 's2') { const x = q.sides || ['Done to me', 'Done by me']; scale('a', x[0]); scale('b', x[1]); }
    if (Array.isArray(a.picks) && a.picks.length) lines.push({ text: a.picks.join(', ') });
    if (a.text) lines.push({ text: a.text });
    return lines;
  }

  // Rebuild submitted answers from the tool's own questions. Anything the tool
  // doesn't ask for is dropped, so stored answers always have a known shape.
  function clean(tool, form, raw) {
    const out = {};
    const text = (v, max) => (typeof v === 'string' ? v.slice(0, max) : '');
    for (const q of questionsOf(tool.FORMS, form)) {
      const a = raw && Object.prototype.hasOwnProperty.call(raw, q.id) ? raw[q.id] : null;
      if (!a || typeof a !== 'object') continue;
      const kept = {};
      for (const f of q.kind === 's' ? ['v'] : q.kind === 's2' ? ['a', 'b'] : []) {
        if (!Number.isInteger(a[f]) || !tool.SCALE[a[f]]) continue;
        kept[f] = a[f];
        const first = text(a['first-' + f], MAX_FIRST).trim();
        if (a[f] === 2 && first) kept['first-' + f] = first;
      }
      if (q.opts && Array.isArray(a.picks)) {
        const picks = q.opts.filter((o) => a.picks.includes(o));
        if (picks.length) kept.picks = q.kind === 'one' ? picks.slice(0, 1) : picks;
      }
      if (q.kind === 't' && text(a.text, MAX_TEXT).trim()) kept.text = text(a.text, MAX_TEXT);
      if (text(a.note, MAX_TEXT).trim()) kept.note = text(a.note, MAX_TEXT);
      if (a.flag === true) kept.flag = true;
      if (answered(kept)) out[q.id] = kept;
    }
    return out;
  }

  // Answers as they may go in an email: without the sections marked `apart`.
  function emailable(FORMS, form, A) {
    const apart = new Set(questionsOf(FORMS, form).filter((q) => q.apart).map((q) => q.id));
    return Object.fromEntries(Object.entries(A).filter(([id]) => !apart.has(id)));
  }

  /* ---------------------------------------------------------------- compare */

  // How a side reads after a person's name: "Sam giving, Alex receiving".
  const SIDE = {
    'Done to me': 'receiving', 'Done by me': 'giving', 'From you': 'receiving', 'From me': 'giving',
    'Said to me': 'hearing it', 'Said by me': 'saying it',
    'Me leading': 'leading', 'Me yielding': 'yielding', 'Me resisting': 'resisting', 'Me overpowering': 'overpowering',
    'Me holding it': 'holding it', 'Me under it': 'under it', 'Doing the caring': 'caring'
  };
  const side = (q, i) => { const x = (q.sides || ['Done to me', 'Done by me'])[i]; return SIDE[x] || x.toLowerCase(); };

  // Where two answers on the five-point scale stand to each other.
  //   yes      both willing or keen        no     both a no: that's agreement too
  //   reach    nobody said no, but someone needs something first
  //   apart    one yes, one no             loose  one "not yet", one no
  function standing(x, y) {
    const lo = Math.min(x, y), hi = Math.max(x, y);
    if (lo >= 3) return 'yes';
    if (hi <= 1) return 'no';
    if (lo === 2) return 'reach';
    return hi >= 3 ? 'apart' : 'loose';
  }

  // How well two answers match: 1 for the same answer, a quarter less for each
  // step apart, 0 for opposite ends. A shared no matches like a shared yes.
  const match = (x, y) => 1 - Math.abs(x - y) / 4;
  // Never rounds a near miss up to 100%, or a trace of a match down to 0%.
  const percent = (m) => (m === 0 || m === 1 ? m * 100 : Math.min(99, Math.max(1, Math.round(m * 100)))) + '%';

  // Every point where both people answered the same thing.
  function pairsOf(tool, form, A, B) {
    const pairs = [];
    const add = (q, x, y, fx, fy, sx, sy) => {
      if (!Number.isInteger(x[fx]) || !Number.isInteger(y[fy])) return;
      pairs.push({ q, x: x[fx], y: y[fy], xFirst: x['first-' + fx], yFirst: y['first-' + fy], xSide: sx, ySide: sy, is: standing(x[fx], y[fy]) });
    };
    for (const q of questionsOf(tool.FORMS, form)) {
      const a = A[q.id], b = B[q.id];
      if (!a || !b) continue;
      if (q.kind === 's') add(q, a, b, 'v', 'v');
      if (q.kind === 's2') {
        add(q, a, b, 'a', 'b', side(q, 0), side(q, 1));
        add(q, a, b, 'b', 'a', side(q, 1), side(q, 0));
      }
    }
    return pairs;
  }

  // The same points, one entry per question, worst match first. A question asked
  // both ways round scores the average of the two.
  const WORST = ['apart', 'loose', 'reach', 'yes', 'no'];
  function byQuestion(pairs) {
    const map = new Map();
    for (const p of pairs) map.set(p.q.id, [...(map.get(p.q.id) || []), p]);
    return [...map.values()].map((ps) => ({
      q: ps[0].q, ps, is: WORST.find((is) => ps.some((p) => p.is === is)), match: mean(ps.map((p) => match(p.x, p.y)))
    })).sort((p, q) => p.match - q.match || WORST.indexOf(p.is) - WORST.indexOf(q.is));
  }
  const TIERS = [
    { name: 'Opposite ends', from: 0, tone: 'a' }, { name: 'Far apart', from: 0.25, tone: 1 },
    { name: 'Halfway', from: 0.5, tone: 2 }, { name: 'Close', from: 0.75, tone: 3 }, { name: 'Same answer', from: 1, tone: 4 }
  ];
  const tierOf = (m) => TIERS.filter((t) => m >= t.from).pop();

  // Two people's answers to one form, as a report. Each question appears once.
  // `brief` leaves out written answers, for email.
  function compare(tool, form, one, two, opts) {
    const { date = new Date(), brief = false } = opts || {};
    const [A, B] = [one, two].map((p) => (brief ? emailable(tool.FORMS, form, p.answers) : p.answers));
    const n1 = one.name, n2 = two.name === one.name ? two.name + ' (2)' : two.name;
    const every = questionsOf(tool.FORMS, form);
    const qs = every.filter((q) => !q.apart);
    const pairs = pairsOf(tool, form, A, B);
    const points = byQuestion(pairs);
    const total = points.length ? mean(points.map((p) => p.match)) : null;
    const exact = points.filter((p) => p.match === 1);
    const blocks = [];
    const heading = (text, sub) => blocks.push({ type: 'heading', text, sub });
    const rows = (title, sub, items) => { if (items.length) { heading(title, sub); blocks.push({ type: 'rows', items }); } };
    const both = (q) => A[q.id] && B[q.id];
    const guessed = new Set((tool.guesses || []).flat());

    const past = [[n1, one], [n2, two]].filter(([, p]) => every.some((q) => q.apart && answered(p.answers[q.id]))).map(([n]) => n);
    blocks.push({
      type: 'hero', icon: tool.ICON, line: past.length ? null : tool.LINE, level: null,
      kicker: tool.FORMS[form].name + ', ' + n1 + ' and ' + n2 + ', ' + when(date),
      title: points.length ? percent(total) + ' match' : 'Side by side',
      text: points.length ? 'Averaged over ' + points.length + ' question' + (points.length > 1 ? 's' : '') + '. The same answer is 100%, each step apart takes off 25%, and a shared no counts as much as a shared yes. Two people answering at random would average about 60%.' : 'No five-point questions were answered by both of you.'
    });

    const alerts = [];
    const people = [[n1, A], [n2, B]];
    for (const q of every) {
      const flagged = people.filter(([, X]) => X[q.id] && X[q.id].flag);
      if (!flagged.length) continue;
      const notes = flagged.filter(([, X]) => X[q.id].note).map(([who, X]) => (flagged.length > 1 ? who + ': ' : '') + clip(X[q.id].note));
      alerts.push({ level: 'high', title: (flagged.length > 1 ? 'You both want' : flagged[0][0] + ' wants') + ' to talk about: ' + q.q, text: notes.join(' ') || 'Flagged by hand.' });
    }
    const raised = people.map(([who, X]) => [who, tool.attention(form, X).filter((a) => a.level === 'high' && !a.flag)]);
    const same_ = (a) => (b) => a.title === b.title && a.text === b.text;
    raised.forEach(([who, list], i) => list.forEach((a) => {
      const shared = raised[1 - i][1].some(same_(a));
      if (!shared || i === 0) alerts.push({ level: 'high', title: (shared ? 'Both of you' : who) + ': ' + a.title, text: a.text });
    }));
    if (tool.crossAlerts) alerts.push(...tool.crossAlerts(A, B, n1, n2), ...tool.crossAlerts(B, A, n2, n1));
    if (alerts.length) {
      heading('Start here', 'Flags from either of you, and answers that need a conversation before anything else.');
      blocks.push({ type: 'alerts', items: alerts });
    }

    if (pairs.length) {
      heading('The overall picture', 'Only what you both answered counts. The lists below rank every question by mismatch, widest first. Where one of you said no, the no is the answer: this isn’t a list to work through.');
      blocks.push({ type: 'stack', items: TIERS.slice().reverse().map((t) => ({ label: t.name, tone: t.tone, count: points.filter((p) => tierOf(p.match) === t).length })) });
    }

    const themes = Object.entries(tool.TAGS).map(([, tag]) => {
      const ids = new Set(tag.ids.split(' '));
      const mine = points.filter((p) => ids.has(p.q.id));
      const each = mine.flatMap((p) => p.ps);
      if (mine.length < 3) return null;
      const apart = mine.filter((p) => p.is === 'apart').length;
      const value = mean(mine.map((p) => p.match));
      return { icon: tag.icon || '•', label: tag.name, value, big: percent(value), tone: Math.min(4, Math.floor(value * 5)), caption: apart ? apart + ' yes against no' : '', a: mean(each.map((p) => p.x)) / 4, b: mean(each.map((p) => p.y)) / 4 };
    }).filter(Boolean).sort((x, y) => y.value - x.value);
    if (themes.length > 1) {
      heading('Match by theme', 'Scored the same way as the total. The strongest themes come first.');
      blocks.push({ type: 'meters', items: themes.map(({ icon, label, value, big, tone, caption }) => ({ icon, label, value, big, tone, caption })) });
      heading('How keen each of you is', 'Average answer by theme. Two long bars is shared appetite, and two short ones is shared distance.');
      blocks.push({ type: 'pairs', legend: [n1, n2], items: themes.map(({ icon, label, a, b }) => ({ icon, label, a, b })) });
    }

    // One chip per question, saying which way round when it matters.
    const ways = (p) => n1 + ' ' + p.xSide + ', ' + n2 + ' ' + p.ySide;
    const chips = (title, sub, is, tone) => {
      const items = exact.filter((p) => p.is === is).map(({ q, ps }) => {
        if (!ps[0].xSide) return q.q;
        const hit = ps.filter((p) => p.is === is);
        return q.q + (hit.length === 2 ? ' (both ways)' : ' (' + (ps.length === 2 ? 'only ' : '') + ways(hit[0]) + ')');
      });
      if (!items.length) return;
      heading(title, sub);
      for (let i = 0; i < items.length; i += 60) blocks.push({ type: 'chips', tone, items: items.slice(i, i + 60) });
    };
    // One row per question: a line each, or a line for each way round when the
    // two ways got different answers.
    const answer = (v, first) => tool.SCALE[v][0] + (first ? ' (first: ' + first + ')' : '');
    const MARK = { yes: '✓', no: '✓', apart: '✕', reach: '…', loose: '…' };
    const versus = (list) => list.map(({ q, ps, is, match: m }) => {
      const [p, back] = ps;
      const tags = [percent(m) + ' match', is === 'apart' && 'one yes, one no'].filter(Boolean);
      if (back && (p.x !== back.x || p.y !== back.y || p.xFirst !== back.xFirst || p.yFirst !== back.yFirst)) {
        return { q: q.q, tags, lines: ps.map((w) => ({ text: MARK[w.is] + ' ' + n1 + ' ' + w.xSide + ': ' + answer(w.x, w.xFirst) + '; ' + n2 + ' ' + w.ySide + ': ' + answer(w.y, w.yFirst) })) };
      }
      return { q: q.q, tags, lines: [[n1, p.x, p.xSide, p.xFirst], [n2, p.y, p.ySide, p.yFirst]].map(([who, v, s, first]) => ({ tone: v, text: who + (back ? ', both ways' : s ? ', ' + s : '') + ': ' + answer(v, first) })) };
    });
    // Every five-point question once, ranked from the widest mismatch down.
    const SUBS = {
      'Opposite ends': 'About four steps apart, a hard no against a yes, please.',
      'Far apart': 'About three steps apart.', Halfway: 'About two steps apart.', Close: 'About one step apart.'
    };
    TIERS.slice(0, 4).forEach((t) => rows(t.name, SUBS[t.name], versus(points.filter((p) => tierOf(p.match) === t))));
    chips('Same answer: yes', 'A full match, both willing or both keen.', 'yes', 4);
    rows('Same answer: not yet', 'A full match. Each of you needs something to happen first.', versus(exact.filter((p) => p.is === 'reach')));
    chips('Same answer: no', 'A full match too. Off the list, with nothing to negotiate.', 'no', 1);

    // What one says about themselves, against what the other guessed.
    const guesses = [];
    for (const [self, other] of tool.guesses || []) {
      const q = qs.find((x) => x.id === self);
      for (const [who, X, them, Y] of [[n1, A, n2, B], [n2, B, n1, A]]) {
        const said = q && X[self] && (X[self].picks || [])[0], guess = q && Y[other] && (Y[other].picks || [])[0];
        if (said && guess) guesses.push({ q: q.q + ' (' + who + ')', tags: [], lines: [{ text: who + ' says: ' + said }, { text: them + ' guessed: ' + guess + (said === guess ? ' ✓' : '') }] });
      }
    }
    rows('How well you read each other', null, guesses);

    const ones = qs.filter((q) => q.kind === 'one' && both(q) && !guessed.has(q.id) && (A[q.id].picks || [])[0] && (B[q.id].picks || [])[0]);
    const same = ones.filter((q) => A[q.id].picks[0] === B[q.id].picks[0]);
    rows('Picked the same', null, same.map((q) => ({ q: q.q, tags: [], lines: [{ text: A[q.id].picks[0] }] })));
    rows('Picked differently', 'Different isn’t wrong. These need a decision, or just to be known.', ones.filter((q) => !same.includes(q)).map((q) => ({
      q: q.q, tags: [], lines: [{ text: n1 + ': ' + A[q.id].picks[0] }, { text: n2 + ': ' + B[q.id].picks[0] }]
    })));
    rows('What each of you picked', null, qs.filter((q) => q.kind === 'many' && both(q) && (A[q.id].picks || []).length && (B[q.id].picks || []).length).map((q) => {
      const a = A[q.id].picks, b = B[q.id].picks;
      return { q: q.q, tags: [], lines: [['Both', a.filter((x) => b.includes(x))], ['Only ' + n1, a.filter((x) => !b.includes(x))], ['Only ' + n2, b.filter((x) => !a.includes(x))]].filter(([, l]) => l.length).map(([k, l]) => ({ text: k + ': ' + l.join(', ') })) };
    }));

    const words = qs.filter((q) => q.kind === 't' && both(q) && (A[q.id].text || '').trim() && (B[q.id].text || '').trim());
    if (words.length && brief) { heading('In your own words'); blocks.push({ type: 'text', text: 'You both wrote answers to ' + words.length + ' question' + (words.length > 1 ? 's' : '') + '. Those stay on the site.' }); }
    if (!brief) rows('In your own words', null, words.map((q) => ({ q: q.q, tags: [], lines: [{ text: n1 + ': ' + A[q.id].text }, { text: n2 + ': ' + B[q.id].text }] })));

    if (past.length) {
      heading('Not compared');
      blocks.push({ type: 'text', text: past.join(' and ') + ' shared something about the past. It isn’t matched or scored. ' + (brief ? 'It stays on the site, along with anything it raises.' : 'Read it on its own, in their answers.') });
    }
    blocks.push({ type: 'closing', text: 'A match is somewhere to start talking. It isn’t consent to a particular night, and either of you can change any answer.' });
    return { title: tool.name, preheader: 'Your answers, side by side.', blocks };
  }

  return { mean, clip, scales, when, questionsOf, answered, describe, clean, emailable, standing, match, pairsOf, compare };
});
