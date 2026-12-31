// app.js: the toolbox pages. Views are picked by the URL's hash:
//   #/                                     home, or the front page signed out
//   #/fill/<tool>/<form>                   answer a questionnaire
//   #/answers/<id>                         one of your submissions
//   #/compare/<link>/<tool>/<form>         both people's answers
'use strict';

const E = window.ToolboxEngine;
const TOOLS = window.TOOLS;
const app = document.getElementById('app');
const tabs = document.getElementById('tabs');
let state = null; // GET /state, or null when signed out
let invite = null; // { token, from, email } while an invitation is open

/* --------------------------------------------------------------------- api */

async function request(method, path, body) {
  const res = await fetch('/api' + path, {
    method, credentials: 'include', cache: 'no-store',
    headers: { 'Content-Type': 'application/json' },
    body: body && JSON.stringify(body)
  });
  const data = await res.json().catch(() => null);
  if (!res.ok) throw Object.assign(new Error((data && data.error) || 'Something went wrong (' + res.status + ')'), { status: res.status });
  return data;
}
const call = (method, path, body) => request(method, '/toolbox' + path, body);

async function refresh() {
  try {
    state = await call('GET', '/state');
  } catch (e) {
    if (e.status !== 401) throw e;
    state = null;
  }
}

/* ------------------------------------------------------------------ pieces */

const go = (hash) => { if (location.hash === hash) render(); else location.hash = hash; };
const day = (d) => new Date(d).toLocaleDateString(undefined, { dateStyle: 'medium' });
const partners = () => state.links.filter((l) => !l.pending);
const button = (text, onclick, cls) => el('button', { type: 'button', text, onclick, class: cls });

// A button that runs something, shows a failure beside itself, and can't be
// pressed twice.
function action(text, run, cls) {
  const error = el('span', { class: 'err small', role: 'alert' });
  const b = button(text, async () => {
    b.disabled = true; error.textContent = '';
    try { await run(b); } catch (e) { error.textContent = e.message; }
    b.disabled = false;
  }, cls);
  return el('span', {}, b, ' ', error);
}

const field = (label, props) => {
  const input = el('input', { required: true, ...props });
  return { input, node: el('label', { class: 'field' }, el('span', { text: label }), input) };
};

function form(kids, label, submit) {
  const error = el('p', { class: 'err', role: 'alert' });
  const b = el('button', { type: 'submit', class: 'main', text: label });
  return el('form', { onsubmit: async (e) => {
    e.preventDefault();
    b.disabled = true; error.textContent = '';
    try { await submit(); } catch (x) { error.textContent = x.message; }
    b.disabled = false;
  } }, kids, error, b);
}

/* -------------------------------------------------------------- signed out */

function landing() {
  const email = field('Email', { type: 'email', autocomplete: 'email', value: invite ? invite.email : null, readonly: invite ? 'readonly' : null });
  const pass = field('Password, 8 characters or more', { type: 'password', autocomplete: 'new-password', minlength: '8' });
  let joining = true;
  const title = el('h2', { text: 'Make an account' });
  const holder = el('div');
  const other = button('', () => { joining = !joining; draw(); }, 'linkish');
  const draw = () => {
    title.textContent = joining ? 'Make an account' : 'Sign in';
    pass.input.setAttribute('autocomplete', joining ? 'new-password' : 'current-password');
    other.textContent = joining ? 'I already have an account' : 'I need an account';
    holder.replaceChildren(form([email.node, pass.node], joining ? 'Sign up' : 'Sign in', async () => {
      await request('POST', joining ? '/auth/register' : '/auth/login', { email: email.input.value, password: pass.input.value });
      await start();
    }));
  };
  draw();
  app.replaceChildren(el('div', { class: 'landing' },
    el('div', {},
      invite && el('p', { class: 'notice' }, el('strong', { text: invite.from }), ' invited you. Sign up with ' + invite.email + ' and you’ll be linked.'),
      el('h1', { text: 'Answer apart. Compare together.' }),
      el('p', { class: 'lede', text: 'Questionnaires for two people who’d rather know. You each answer on your own, then see where you line up, where you’re apart, and what to talk about first.' }),
      el('ol', { class: 'steps' },
        el('li', { text: 'Answer a questionnaire. Skip anything, and take as long as you like.' }),
        el('li', { text: 'Invite your partner by email, and they answer the same one.' }),
        el('li', { text: 'Once you’ve both shared, the comparison opens for both of you at the same moment.' }))),
    el('div', { class: 'panel' }, title, holder, el('p', { class: 'small' }, other), el('p', { class: 'small' }, el('a', { href: '/forgot-password', text: 'Forgot your password?' }))),
    el('div', {},
      Object.values(TOOLS).map((t) => el('div', { class: 'tool' }, el('h2', { text: t.icon + ' ' + t.name }), el('p', { text: t.blurb }))),
      el('h2', { text: 'What happens to your answers' }),
      privacy())));
}

const privacy = () => el('div', {},
  el('p', { text: 'Your partner sees only what you choose to share, and only after sharing theirs too. You can unlink or delete at any time, and what you shared closes to them straight away. That can’t undo what they’ve already read, or an email that’s been sent.' }),
  el('p', { text: 'Answers are encrypted where they’re stored. We don’t read them, but whoever runs the server holds the key, so it isn’t the same as nobody being able to. This is an early prototype. Leave out anything you couldn’t bear to have leak.' }));

/* ------------------------------------------------------------------- setup */

function setup(problem) {
  if (!state.user.name) {
    const name = field('What should your partner see you called?', { type: 'text', maxlength: '40', autocomplete: 'given-name' });
    const adult = el('input', { type: 'checkbox', required: true });
    app.replaceChildren(el('div', { class: 'panel form' }, el('h1', { text: 'Before you start' }),
      form([name.node, el('label', { class: 'check' }, adult, el('span', { text: 'I’m 18 or older, and I’m fine with explicit questions about sex. One questionnaire also has an optional trauma history.' }))], 'Continue', async () => {
        await call('POST', '/profile', { name: name.input.value, adult: adult.checked });
        let problem = '';
        try { await call('POST', '/verify/send'); } catch (e) { problem = e.message; }
        await refresh(); setup(problem);
      })));
    return;
  }
  const code = field('Six-digit code', { type: 'text', inputmode: 'numeric', autocomplete: 'one-time-code', maxlength: '7' });
  const sent = el('span', { class: 'ok small', role: 'status' });
  app.replaceChildren(el('div', { class: 'panel form' }, el('h1', { text: 'Check your email' }),
    el('p', { class: 'err', role: 'alert', text: problem }),
    el('p', { text: 'Enter the code we email to ' + state.user.email + '. It proves the address is yours before anything private goes to it.' }),
    form([code.node], 'Confirm', async () => {
      await call('POST', '/verify', { code: code.input.value });
      await start();
    }),
    el('div', { class: 'row' }, action('Send another code', async () => { await call('POST', '/verify/send'); sent.textContent = 'Sent.'; }), sent)));
}

/* -------------------------------------------------------------------- home */

function home(message) {
  const linked = partners();
  const pending = state.links.filter((l) => l.pending);
  const body = el('section', {},
    message && el('p', { class: 'notice', role: 'status', text: message }),
    el('h1', { text: 'Hello, ' + state.user.name }),
    Object.values(TOOLS).map((tool) => el('div', { class: 'tool' },
      el('h2', { text: tool.icon + ' ' + tool.name }), el('p', { text: tool.blurb }),
      Object.entries(tool.FORMS).map(([formId, f]) => formRow(tool, formId, f, linked)))));

  const who = el('section', { class: 'panel' }, el('h2', { text: linked.length > 1 ? 'Your partners' : 'Your partner' }));
  linked.forEach((l) => who.append(el('div', { class: 'person' }, el('p', {}, el('strong', { text: l.name }), ' ', el('span', { class: 'soft', text: 'linked' })),
    action('Unlink', async () => {
      if (!confirm('Unlink from ' + l.name + '? Neither of you will be able to open the other’s answers or the comparison. Your own answers stay with you.')) return;
      await call('DELETE', '/links/' + l.id); await refresh(); home('You’re no longer linked with ' + l.name + '.');
    }))));
  pending.forEach((l) => who.append(el('div', { class: 'person' },
    el('p', {}, l.email, ' ', el('span', { class: 'soft', text: l.emailedAt ? 'invited ' + day(l.emailedAt) : 'not emailed yet' })),
    el('div', { class: 'row', style: 'margin:0' },
      action('Copy link', async (b) => { await navigator.clipboard.writeText(l.url); b.textContent = 'Copied'; }),
      action('Withdraw', async () => { await call('DELETE', '/links/' + l.id); await refresh(); home('Invitation withdrawn.'); })))));
  const email = field('Partner’s email', { type: 'email', autocomplete: 'off' });
  const invited = form([el('div', { class: 'inline' }, email.node)], 'Invite partner', async () => {
    await call('POST', '/invites', { email: email.input.value, send: true });
    const to = email.input.value; await refresh(); home('Invitation sent to ' + to + '.');
  });
  who.append(linked.length ? el('details', { style: 'padding:0;background:none' }, el('summary', { text: 'Invite someone else' }), invited)
    : el('div', {}, el('p', { class: 'soft', text: pending.length ? 'You’ll be linked as soon as they accept.' : 'They get an email with a private link that only works for their address.' }), invited));
  body.children[message ? 1 : 0].after(who);

  body.append(el('details', {}, el('summary', { text: 'Privacy and your data' }), privacy(),
    el('div', { class: 'row', style: 'margin:0 0 16px' }, action('Delete everything I’ve put here', async () => {
      if (!confirm('Delete your toolbox answers, links and profile for good? This can’t be undone.')) return;
      await call('DELETE', '/me'); clearDrafts(); clearPlaces(); await refresh(); go('#/');
    }, 'danger'))));
  app.replaceChildren(body);
}

function formRow(tool, formId, f, linked) {
  const key = tool.id + '/' + formId;
  const last = state.answers.find((a) => a.tool === tool.id && a.form === formId);
  const notes = [last ? 'You answered on ' + day(last.createdAt) + '.' : hasDraft(tool.id, formId) ? 'You’ve started this one.' : 'Not answered yet.'];
  const buttons = [];
  for (const l of linked) {
    const mine = l.mine.includes(key), theirs = l.theirs.includes(key);
    if (mine && theirs) buttons.push(button('Compare with ' + l.name, () => go('#/compare/' + l.id + '/' + key), 'main'));
    else if (mine) notes.push('Shared. Waiting for ' + l.name + '.');
    else if (theirs) notes.push(l.name + ' has shared theirs. It opens when you share yours.');
    if (!mine && last) buttons.push(action('Share with ' + l.name, async () => {
      if (!confirm('Share your answers from ' + day(last.createdAt) + ' with ' + l.name + '? They’ll be able to read all of them once theirs are shared too.')) return;
      await call('PUT', '/answers/' + last.id + '/shares/' + l.id); await refresh(); render();
    }));
  }
  if (last) buttons.push(button('Your answers', () => go('#/answers/' + last.id)));
  buttons.push(button(last ? 'Answer again' : hasDraft(tool.id, formId) ? 'Carry on' : 'Start', () => go('#/fill/' + key), last ? '' : 'main'));
  return el('div', { class: 'formrow' },
    el('div', {}, el('h3', { text: f.name }), el('div', { class: 'soft', text: notes.join(' ') })),
    el('div', { class: 'row' }, buttons));
}

/* ------------------------------------------------------------ questionnaire */

// Drafts live in this browser only. Nothing reaches the server until Save.
const draftKey = (tool, formId) => 'toolbox:' + state.user.id + ':' + tool + '/' + formId;
const readDraft = (tool, formId) => { try { return JSON.parse(localStorage.getItem(draftKey(tool, formId))) || {}; } catch { return {}; } };
const hasDraft = (tool, formId) => Object.values(readDraft(tool, formId)).some(E.answered);
function clearDrafts() {
  for (const t of Object.values(TOOLS)) for (const f of Object.keys(t.FORMS)) localStorage.removeItem(draftKey(t.id, f));
}

function fill(tool, formId) {
  const draft = readDraft(tool.id, formId);
  const { sections, name } = tool.FORMS[formId];
  const all = E.questionsOf(tool.FORMS, formId);
  let step = 0;
  const save = () => { try { localStorage.setItem(draftKey(tool.id, formId), JSON.stringify(draft)); } catch { /* storage blocked: answers last until the tab closes */ } };
  const entry = (q) => draft[q.id] || (draft[q.id] = {});
  const kept = (q) => (draft[q.id] && 'keep' in draft[q.id] ? draft[q.id].keep : q.apart ? draft.history !== 'all' : q.keepDefault);
  // The trauma history asks once whether to share it, as a default for every
  // answer in it. Closing the question without choosing shares nothing.
  const sharing = () => (draft.history === 'all'
    ? 'You’re sharing this history, except answers marked “Keep this one to myself.”'
    : 'You’re keeping this history to yourself, except answers where you untick “Keep this one to myself.”');
  function askSharing(again) {
    if (draft.history && !again) return;
    const choose = (choice) => {
      draft.history = choice;
      // Never undo a choice to hide. Choosing none also hides what was shown.
      if (choice === 'none') all.forEach((q) => { if (q.apart && draft[q.id]) delete draft[q.id].keep; });
      save(); box.close(); draw();
    };
    const box = el('dialog', { tabindex: '-1', 'aria-labelledby': 'share-title', onclose: () => box.remove() },
      el('h2', { id: 'share-title', text: 'Share your trauma history?' }),
      el('p', { text: 'This covers all four history sections. If you share it, your partner can read it once you’ve both shared this questionnaire. If you don’t, it never leaves this browser.' }),
      el('p', { text: 'Either way, you can hide or show any single answer with “Keep this one to myself” underneath it.' }),
      el('div', { class: 'row' }, el('button', { type: 'button', text: 'Share all', onclick: () => choose('all') }), el('button', { type: 'button', text: 'Share none', onclick: () => choose('none') })));
    document.body.append(box);
    box.showModal();
    box.focus(); // neither button: a stray Enter mustn't choose
  }
  const outgoing = () => E.clean(tool, formId, Object.fromEntries(all.filter((q) => !kept(q)).map((q) => [q.id, draft[q.id]])));

  function scaleRow(q, f, label) {
    const a = entry(q), key = 'first-' + f;
    const first = el('input', { class: 'first', type: 'text', maxlength: '300', placeholder: 'What has to come first?', 'aria-label': 'What has to come first?', oninput: (e) => { a[key] = e.target.value; save(); } });
    first.value = a[key] || '';
    first.hidden = a[f] !== 2;
    const opts = el('div', { class: 'opts', role: 'radiogroup', 'aria-label': q.q + (label ? ', ' + label : '') }, tool.SCALE.map(([text], i) => {
      const input = el('input', { type: 'radio', name: q.id + '-' + f, checked: a[f] === i });
      // Clicking the chosen answer again clears it.
      input.addEventListener('click', () => {
        if (a[f] === i) { input.checked = false; delete a[f]; } else a[f] = i;
        if (a[f] !== 2) { delete a[key]; first.value = ''; }
        first.hidden = a[f] !== 2;
        save();
      });
      return el('label', { style: color(i) }, input, el('span', { text }));
    }));
    return el('div', { class: label ? 'side' : '' }, label && el('span', { text: label }), opts, first);
  }

  function pickRow(q) {
    const a = entry(q), inputs = [];
    a.picks = (a.picks || []).filter((p) => q.opts.includes(p));
    return el('div', { class: 'opts', role: 'group', 'aria-label': q.q }, q.opts.map((text) => {
      const input = el('input', { type: 'checkbox', checked: a.picks.includes(text), onchange: () => {
        if (q.kind === 'one') inputs.forEach((x) => { if (x !== input) x.checked = false; });
        a.picks = q.opts.filter((o, i) => inputs[i].checked);
        save();
      } });
      inputs.push(input);
      return el('label', {}, input, el('span', { text }));
    }));
  }

  const area = (q, key, label) => {
    const node = el('textarea', { maxlength: '1500', 'aria-label': label, oninput: (e) => { entry(q)[key] = e.target.value; save(); } });
    node.value = (draft[q.id] && draft[q.id][key]) || '';
    return node;
  };

  function question(q) {
    const saved = draft[q.id] || {};
    const box = el('div', { class: 'q' + (kept(q) ? ' kept' : '') }, el('h3', { text: q.q }), q.hint && el('p', { class: 'hint', text: q.hint }));
    const [s1, s2] = q.sides || ['Done to me', 'Done by me'];
    if (q.kind === 's') box.append(scaleRow(q, 'v'));
    if (q.kind === 's2') box.append(scaleRow(q, 'a', s1), scaleRow(q, 'b', s2));
    if (q.opts) box.append(pickRow(q));
    if (q.kind === 't') box.append(area(q, 'text', q.q));
    const tick = (label, on, change) => el('label', { class: 'keep' }, el('input', { type: 'checkbox', checked: on, onchange: (e) => { change(e.target.checked); save(); } }), label);
    box.append(
      el('details', { open: !!saved.note }, el('summary', { text: 'Additional notes' }), area(q, 'note', 'Additional notes: ' + q.q)),
      el('div', { class: 'after' },
        tick('Flag to talk about', !!saved.flag, (on) => { entry(q).flag = on; }),
        tick('Keep this one to myself', !!kept(q), (on) => { entry(q).keep = on; box.classList.toggle('kept', on); })));
    return box;
  }

  function section(sec) {
    const byId = new Map(all.map((q) => [q.id, q]));
    return el('section', {}, el('h1', { text: sec.title }),
      sec.quote && el('blockquote', {}, '“' + sec.quote[0] + '”', el('cite', { text: sec.quote[1] })),
      (sec.intro || []).map((text) => el('p', { text })),
      sec.legend && el('ul', { class: 'legend' }, tool.SCALE.map(([n, d], i) => el('li', { style: color(i) }, el('b', { text: n + ': ' }), d))),
      sec.privacy && el('div', { class: 'notice' }, el('h3', { text: 'Who sees what' }),
        el('p', { text: 'Your answers stay in this browser until you save them on the last page. Then you choose who to share them with, if anyone.' }),
        el('p', { text: 'Tick “Keep this one to myself” and that answer, with its notes and flag, never leaves this browser. Your partner isn’t told you kept something back; it looks the same as a skipped question.' })),
      sec.note && el('details', {}, el('summary', { text: 'Where this comes from' }), sec.note.map((text) => el('p', { class: 'small', text }))),
      sec.apart && el('div', { class: 'notice' }, el('p', { style: 'margin:0', text: sharing() }), button('Change', () => askSharing(true), 'linkish')),
      sec.items.map((it) => (it.heading ? el('h2', { text: it.heading }) : question(byId.get(it.id)))),
      el('div', { class: 'row' }, step > 0 && button('Back', () => move(step - 1)), button('Next', () => move(step + 1), 'main')));
  }

  function review() {
    const out = outgoing();
    const any = Object.keys(out).length > 0;
    const picks = partners().map((l) => ({ l, input: el('input', { type: 'checkbox', onchange: label }) }));
    const save_ = action('Save', async () => {
      const shareWith = picks.filter((p) => p.input.checked).map((p) => p.l.id);
      await call('POST', '/answers', { tool: tool.id, form: formId, answers: out, shareWith });
      await refresh();
      const key = tool.id + '/' + formId;
      const ready = partners().find((l) => shareWith.includes(l.id) && l.theirs.includes(key));
      if (ready) go('#/compare/' + ready.id + '/' + key);
      else { flash = shareWith.length ? 'Saved and shared. The comparison opens when they’ve shared theirs.' : 'Saved. Nobody else can see it.'; go('#/'); }
    }, 'main');
    const b = save_.querySelector('button');
    b.disabled = !any;
    function label() {
      const names = picks.filter((p) => p.input.checked).map((p) => p.l.name);
      b.textContent = names.length ? 'Save and share with ' + names.join(' and ') : 'Save';
    }
    return el('section', {}, el('h1', { text: 'Look over and save' }),
      any ? [el('p', { text: 'This is everything that would be saved. Answers you kept to yourself aren’t in it.' }), reportNode(tool.buildReport(formId, out, null, new Date()))]
        : el('p', { text: 'Nothing to save yet. Anything you’ve answered is blank or kept to yourself.' }),
      el('div', { class: 'notice' }, el('h3', { text: 'Share' }),
        picks.length ? [picks.map((p) => el('div', {}, el('label', { class: 'keep' }, p.input, 'With ' + p.l.name))),
          el('p', { class: 'small', text: 'They’ll be able to read every answer above, once they’ve shared theirs. After that, either of you can email the comparison to both of you.' })]
          : el('p', { class: 'small', text: 'You’re not linked with anyone yet. Save now, and share from the home page once your partner has joined.' })),
      el('div', { class: 'row' }, button('Back', () => move(step - 1)), save_,
        button('Clear this browser', () => {
          if (!confirm('Erase your unsaved answers to this questionnaire from this browser, including the ones you kept to yourself? Anything you’ve saved isn’t affected.')) return;
          localStorage.removeItem(draftKey(tool.id, formId)); fill(tool, formId);
        })));
  }

  function move(n) { step = n; draw(); window.scrollTo(0, 0); }
  function draw() {
    const names = [...sections.map((x) => x.title), 'Look over and save'];
    app.replaceChildren(el('div', { class: 'grid' },
      el('nav', { 'aria-label': name },
        el('select', { 'aria-label': 'Section', onchange: (e) => move(Number(e.target.value)) }, names.map((text, i) => el('option', { value: String(i), text, selected: i === step }))),
        names.map((text, i) => el('button', { type: 'button', text, 'aria-current': i === step ? 'step' : null, onclick: () => move(i) }))),
      step < sections.length ? section(sections[step]) : review()));
    if (step < sections.length && sections[step].apart) askSharing();
  }
  draw();
}

/* ----------------------------------------------------------------- reports */

const wide = (node) => { node.querySelectorAll('.report').forEach((r) => { r.style.maxWidth = '860px'; }); return node; };

async function answers(id) {
  const a = await call('GET', '/answers/' + encodeURIComponent(id));
  const tool = TOOLS[a.tool];
  const meta = state.answers.find((x) => String(x.id) === String(a.id)) || { sharedWith: [] };
  const status = el('span', { class: 'ok small', role: 'status' });
  const older = state.answers.filter((x) => x.tool === a.tool && x.form === a.form && x.id !== a.id);
  app.replaceChildren(wide(el('section', {}, el('h1', { text: tool.name + ', your answers' }),
    el('div', { class: 'row', style: 'margin-top:16px' },
      action('Email this to me', async () => { if (!confirm('Email these answers to ' + state.user.email + '? Email is less private than this page. Any trauma history is left out.')) return; await call('POST', '/answers/' + a.id + '/email'); status.textContent = 'Sent to ' + state.user.email + '.'; }),
      partners().filter((l) => meta.sharedWith.includes(l.id)).map((l) => action('Stop sharing with ' + l.name, async () => { await call('DELETE', '/answers/' + a.id + '/shares/' + l.id); await refresh(); render(); })),
      action('Delete', async () => {
        if (!confirm('Delete these answers? Anyone you shared them with loses them too.')) return;
        await call('DELETE', '/answers/' + a.id); await refresh(); flash = 'Deleted.'; go('#/');
      }, 'danger'), status),
    reportNode(tool.buildReport(a.form, a.answers, null, a.createdAt)),
    older.length > 0 && el('p', { class: 'small' }, 'Also from: ', older.map((x) => [el('a', { href: '#/answers/' + x.id, text: day(x.createdAt) }), ' '])))));
}

// The raw answers, one question at a time: no scores, nothing cut short. Questions
// neither person answered are left out. One without an answer from one person says only
// that, because a kept-back answer must look the same as a skipped one.
const PLACE = 'toolbox:place:';
function clearPlaces() {
  try { Object.keys(sessionStorage).filter((k) => k.startsWith(PLACE)).forEach((k) => sessionStorage.removeItem(k)); } catch { /* storage blocked: nothing was kept */ }
}
function reviewer(tool, formId, me, them, key) {
  const theirs = them.name === me.name ? them.name + ' (2)' : them.name;
  const people = [[me.name, me.answers, theirs], [theirs, them.answers, me.name]];
  const headings = {};
  tool.FORMS[formId].sections.forEach((sec) => { let h = ''; sec.items.forEach((it) => { if (it.heading) h = it.heading; else headings[it.id] = h; }); });
  // Trauma history is never put side by side. The line about it is always there, so it
  // gives nothing away about whether anyone answered or shared any.
  const every = E.questionsOf(tool.FORMS, formId);
  const all = every.filter((q) => !q.apart);
  const qs = all.filter((q) => people.some(([, A]) => E.answered(A[q.id])));
  const apart = every.length > all.length && el('p', { class: 'soft small', text: 'Trauma history is never put side by side. Anything ' + them.name + ' shared is under “All of ' + them.name + '’s answers” below.' });
  if (!qs.length) return el('div', { class: 'card' }, el('p', { text: 'No answers to go through yet.' }), apart);
  let saved = null;
  try { saved = sessionStorage.getItem(PLACE + key); } catch { /* storage blocked: start at the top */ }
  let at = Math.max(0, qs.findIndex((q) => q.id === saved));

  const answer = (q, [who, A, partner]) => {
    const a = E.answered(A[q.id]) ? A[q.id] : null;
    // "From you" means the partner, which is unclear once both answers share a page.
    const named = { ...q, sides: q.sides && q.sides.map((x) => (x === 'From you' ? 'From ' + partner : x === 'From me' ? 'From ' + who : x)) };
    return el('div', {}, el('h3', { text: who }), a
      ? [E.describe(tool.SCALE, named, a).map((l) => el('p', {}, l.tone != null && dots(l.tone), l.text)),
        a.note && el('p', { class: 'said', text: a.note }),
        a.flag && el('p', {}, '📌 ', el('strong', { text: 'Talk about this one' }))]
      : el('p', { class: 'soft', text: 'No answer' }));
  };

  const sections = [...new Set(qs.map((q) => q.section))];
  const pick = el('select', { 'aria-label': 'Go to a question', onchange: (e) => show(Number(e.target.value)) },
    sections.map((name) => el('optgroup', { label: name }, qs.map((q, i) => q.section === name && el('option', { value: String(i), text: (i + 1) + '. ' + q.q })))));
  const back = button('Back', () => show(at - 1));
  const next = button('Next', () => show(at + 1), 'main');
  const card = el('div', { class: 'review', 'aria-live': 'polite' });
  const skipped = all.length - qs.length;
  const box = el('div', { class: 'card' }, el('div', { class: 'review-nav' }, back, pick, next), card,
    skipped > 0 && el('p', { class: 'soft small', text: skipped + (skipped > 1 ? ' questions' : ' question') + ' neither of you answered ' + (skipped > 1 ? 'are' : 'is') + ' left out.' }), apart);

  function show(n, first) {
    at = n;
    const q = qs[at];
    try { sessionStorage.setItem(PLACE + key, q.id); } catch { /* the place lasts until the page closes */ }
    pick.value = String(at);
    back.disabled = at === 0;
    next.disabled = at === qs.length - 1;
    card.replaceChildren(
      el('p', { class: 'soft small', text: [(at + 1) + ' of ' + qs.length, q.section, headings[q.id]].filter(Boolean).join(' · ') }),
      el('h2', { text: q.q }), ...(q.hint ? [el('p', { class: 'hint', text: q.hint })] : []),
      el('div', { class: 'two' }, people.map((p) => answer(q, p))));
    // A long answer can leave the next question's top above the screen.
    if (!first && box.getBoundingClientRect().top < 0) box.scrollIntoView();
  }
  show(at, true);
  return box;
}

let compareMode = 'review';
async function compare(link, tool, formId) {
  const pair = await call('GET', '/compare/' + [link, tool.id, formId].map(encodeURIComponent).join('/'));
  const status = el('span', { class: 'ok small', role: 'status' });
  const modes = [['review', 'Question by question'], ['summary', 'Scored summary']].map(([id, label]) => [id, button(label, () => { compareMode = id; draw(); }, 'mode')]);
  const body = el('div');
  const summary = () => [el('div', { class: 'row', style: 'margin-top:16px' }, action('Email this to both of us', async () => {
      if (!confirm('Email the comparison to you and ' + pair.them.name + '? Email is less private than this page and can’t be taken back. Written answers and anything about the past are left out.')) return;
      await call('POST', '/compare/' + [link, tool.id, formId].map(encodeURIComponent).join('/') + '/email');
      status.textContent = 'Sent to both of you.';
    }), status), reportNode(E.compare(tool, formId, pair.me, pair.them))];
  function draw() {
    modes.forEach(([id, b]) => b.setAttribute('aria-pressed', String(compareMode === id)));
    body.replaceChildren(...(compareMode === 'review' ? [reviewer(tool, formId, pair.me, pair.them, [state.user.id, link, tool.id, formId].join('/'))] : summary()));
    wide(body);
  }
  draw();
  app.replaceChildren(wide(el('section', {}, el('h1', { text: tool.name + ', side by side' }),
    el('div', { class: 'row', style: 'margin:16px 0' }, modes.map(([, b]) => b)), body,
    el('details', { style: 'max-width:none' }, el('summary', { text: 'All of ' + pair.them.name + '’s answers' }), reportNode(tool.buildReport(formId, pair.them.answers, null, pair.them.at))))));
}

/* ------------------------------------------------------------------- start */

let flash = null;

async function render() {
  tabs.replaceChildren(...(state ? [state.user.ready && button('Home', () => go('#/')), button('Sign out', async () => {
    await request('POST', '/auth/logout'); clearPlaces(); state = null; location.hash = '#/'; render();
  })].filter(Boolean) : []));
  window.scrollTo(0, 0);
  if (!state) return landing();
  if (!state.user.ready) return setup();
  const [view, a, b, c] = location.hash.replace(/^#\/?/, '').split('/').map(decodeURIComponent);
  const own = (o, k) => Object.prototype.hasOwnProperty.call(o, k);
  try {
    if (view === 'fill' && own(TOOLS, a) && own(TOOLS[a].FORMS, b)) return fill(TOOLS[a], b);
    if (view === 'answers') return await answers(a);
    if (view === 'compare' && own(TOOLS, b) && own(TOOLS[b].FORMS, c)) return await compare(a, TOOLS[b], c);
  } catch (e) {
    if (e.status === 401) { state = null; return landing(); }
    return home(e.message);
  }
  const message = flash; flash = null;
  home(message);
}

// Runs on load, and again after signing in or finishing setup.
async function start() {
  await refresh();
  if (invite && state && state.user.ready) {
    const { token, from } = invite;
    invite = null; sessionStorage.removeItem('toolbox:invite');
    try { await call('POST', '/invites/' + encodeURIComponent(token) + '/accept'); flash = 'You’re linked with ' + from + '.'; } catch (e) { flash = e.message; }
    await refresh();
  }
  await render();
}

window.addEventListener('hashchange', () => { refresh().then(render, fatal); });
const fatal = (e) => app.replaceChildren(el('p', { text: 'This didn’t load: ' + e.message }));

(async () => {
  // Take the token out of the address bar, but keep it through sign-up.
  const token = new URLSearchParams(location.search).get('invite') || sessionStorage.getItem('toolbox:invite');
  if (location.search) history.replaceState(null, '', location.pathname + location.hash);
  if (token) {
    try {
      invite = { token, ...(await call('GET', '/invites/' + encodeURIComponent(token))) };
      sessionStorage.setItem('toolbox:invite', token);
    } catch (e) { sessionStorage.removeItem('toolbox:invite'); flash = e.message; }
  }
  await start();
})().catch(fatal);
