// PrivatePagesConsole, the Admin Portal's "Private pages" surface
// (super_admin only; the parent gates rendering).
//
// Upload a self-contained .html file or a .zip static-site bundle; each is
// published to an UNLISTED URL (/preview/<slug>/) you can hand to a client, 
// nothing links to it and it's flagged noindex, but anyone with the URL can
// open it. "Account locked" limits a page to you and the emails you invite (it
// 404s for everyone else); each invite can be emailed from here with a note, or
// its link copied and sent by hand. Every page's
// URL is listed here with a copy button so you never lose one. "Replace file"
// swaps the files and keeps everything else; Delete removes the page, its
// files, its invites and any answers saved from it.
//
// The upload is multipart/form-data, so it uses a raw fetch (apiFetch always
// sends application/json). List / lock / delete go through apiFetch.

import { useEffect, useRef, useState } from 'react';
import { apiFetch } from '../../lib/api.js';
import {
  colors,
  fonts,
  fontSizes,
  fontWeights,
  radii,
  space
} from '../../theme.js';
import Card from '../Card.jsx';
import Button from '../Button.jsx';
import InviteComposer from './InviteComposer.jsx';

function slugify(s) {
  return String(s)
    .toLowerCase()
    .replace(/['’]/g, '')
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '')
    .slice(0, 120);
}

function formatBytes(n) {
  const b = Number(n) || 0;
  if (b < 1024) return `${b} B`;
  if (b < 1024 * 1024) return `${(b / 1024).toFixed(0)} KB`;
  return `${(b / 1024 / 1024).toFixed(1)} MB`;
}

function formatDate(d) {
  if (!d) return '';
  return new Date(d).toLocaleDateString('en-US', {
    year: 'numeric',
    month: 'short',
    day: 'numeric'
  });
}

function inviteStatus(inv) {
  if (inv.claimed) return 'has access';
  return inv.emailedAt ? `invited ${formatDate(inv.emailedAt)}, not opened yet` : 'not invited yet';
}

export default function PrivatePagesConsole() {
  const [pages, setPages] = useState(null);
  const [title, setTitle] = useState('');
  const [slug, setSlug] = useState('');
  const [slugTouched, setSlugTouched] = useState(false);
  const [file, setFile] = useState(null);
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState(null); // {tone, text, url?}
  const [copied, setCopied] = useState(null); // URL just copied
  const [locked, setLocked] = useState(false);
  const [email, setEmail] = useState('');
  const [newInvite, setNewInvite] = useState({}); // page id -> email being typed
  const [composing, setComposing] = useState(null); // invite id being written
  const fileRef = useRef(null);

  async function refresh() {
    try {
      setPages(await apiFetch('/admin/previews'));
    } catch (err) {
      setMessage({ tone: 'err', text: `Couldn't load pages: ${err.message}` });
    }
  }

  useEffect(() => {
    refresh();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  function onFile(e) {
    const f = e.target.files && e.target.files[0];
    setFile(f || null);
    setMessage(null);
    if (f && !slugTouched) {
      const base = f.name.replace(/\.[^.]+$/, '');
      setSlug(slugify(base));
      if (!title) setTitle('');
    }
  }

  async function upload() {
    if (!file) return;
    setBusy(true);
    setMessage(null);
    try {
      const fd = new FormData();
      fd.append('file', file);
      if (title.trim()) fd.append('title', title.trim());
      if (slug.trim()) fd.append('slug', slug.trim());
      if (locked) {
        fd.append('locked', '1');
        if (email.trim()) fd.append('email', email.trim());
      }
      // Raw fetch: multipart needs the browser to set its own boundary, so
      // we can't route this through apiFetch (which forces JSON).
      const res = await fetch('/api/admin/previews', {
        method: 'POST',
        credentials: 'include',
        body: fd
      });
      const data = await res.json().catch(() => null);
      if (!res.ok) {
        throw new Error((data && data.error) || `Upload failed (${res.status})`);
      }
      setMessage(
        data.inviteError
          ? {
              tone: 'err',
              text: `Published "${data.title}" (locked), but the invite failed: ${data.inviteError}. Add it below.`
            }
          : {
              tone: 'ok',
              text: data.invites?.length
                ? `Published "${data.title}". Now send ${data.invites[0].email} the invitation below.`
                : `Published "${data.title}".`,
              url: data.path
            }
      );
      if (data.invites?.length) setComposing(data.invites[0].id);
      setLocked(false);
      setEmail('');
      setTitle('');
      setSlug('');
      setSlugTouched(false);
      setFile(null);
      if (fileRef.current) fileRef.current.value = '';
      refresh();
    } catch (err) {
      setMessage({ tone: 'err', text: err.message });
    } finally {
      setBusy(false);
    }
  }

  async function toggleLock(page) {
    if (
      page.locked &&
      !window.confirm(
        `Unlock "${page.title}"? Anyone with the URL will be able to open it.`
      )
    ) {
      return;
    }
    try {
      await apiFetch(`/admin/previews/${page.id}`, {
        method: 'PATCH',
        body: JSON.stringify({ locked: !page.locked })
      });
      refresh();
    } catch (err) {
      setMessage({ tone: 'err', text: err.message });
    }
  }

  async function remove(page) {
    if (
      !window.confirm(
        `Delete "${page.title}" (/preview/${page.slug}/) permanently? The files, invites and any answers saved from it are removed too. This cannot be undone.`
      )
    ) {
      return;
    }
    try {
      await apiFetch(`/admin/previews/${page.id}`, { method: 'DELETE' });
      refresh();
    } catch (err) {
      setMessage({ tone: 'err', text: err.message });
    }
  }

  async function replaceFile(page, input) {
    const next = input.files && input.files[0];
    if (!next) return;
    try {
      const fd = new FormData();
      fd.append('file', next);
      const res = await fetch(`/api/admin/previews/${page.id}/file`, {
        method: 'PUT',
        credentials: 'include',
        body: fd
      });
      const data = await res.json().catch(() => null);
      if (!res.ok) {
        throw new Error((data && data.error) || `Upload failed (${res.status})`);
      }
      setMessage({ tone: 'ok', text: `Replaced "${page.title}".`, url: page.path });
      refresh();
    } catch (err) {
      setMessage({ tone: 'err', text: err.message });
    } finally {
      input.value = '';
    }
  }

  async function invite(page) {
    try {
      const added = await apiFetch(`/admin/previews/${page.id}/invites`, {
        method: 'POST',
        body: JSON.stringify({ email: newInvite[page.id] || '' })
      });
      setNewInvite((prev) => ({ ...prev, [page.id]: '' }));
      setComposing(added.id);
      refresh();
    } catch (err) {
      setMessage({ tone: 'err', text: err.message });
    }
  }

  async function uninvite(page, inv) {
    if (!window.confirm(`Remove ${inv.email}'s access to "${page.title}"?`)) return;
    try {
      await apiFetch(`/admin/previews/${page.id}/invites/${inv.id}`, {
        method: 'DELETE'
      });
      refresh();
    } catch (err) {
      setMessage({ tone: 'err', text: err.message });
    }
  }

  async function copyUrl(url) {
    try {
      await navigator.clipboard.writeText(url);
      setCopied(url);
      setTimeout(() => setCopied((c) => (c === url ? null : c)), 1500);
    } catch {
      setMessage({ tone: 'err', text: 'Clipboard blocked, select the URL and copy manually.' });
    }
  }

  return (
    <Card variant="accent" style={{ marginBottom: space.xl }}>
      <div
        style={{
          fontFamily: fonts.heading,
          fontWeight: fontWeights.semibold,
          color: colors.text,
          fontSize: fontSizes.md,
          marginBottom: space.xs
        }}
      >
        Private pages
      </div>
      <div
        style={{
          fontSize: fontSizes.sm,
          color: colors.textSecondary,
          lineHeight: 1.55,
          marginBottom: space.md,
          maxWidth: '64ch'
        }}
      >
        Upload a self-contained <code>.html</code> file or a <code>.zip</code>{' '}
        of a static site (must contain an <code>index.html</code>). Each gets
        an unlisted URL at <code>/preview/&lt;slug&gt;/</code>, nothing links
        to it and it's marked noindex, so you can hand the link to a client.
        Every URL is listed below so you never lose one.{' '}
        <strong style={{ color: colors.text }}>Account locked</strong> limits a
        page to you and the emails you invite; it 404s for everyone else.
      </div>

      <div
        style={{
          display: 'flex',
          gap: space.sm,
          flexWrap: 'wrap',
          marginBottom: space.sm
        }}
      >
        <input
          ref={fileRef}
          type="file"
          accept=".html,.htm,.zip,text/html,application/zip"
          onChange={onFile}
          style={{
            color: colors.textSecondary,
            fontFamily: fonts.mono,
            fontSize: fontSizes.xs
          }}
        />
      </div>

      <div style={{ display: 'grid', gap: space.sm, marginBottom: space.md }}>
        <label style={fieldLabelStyle}>
          Title (optional, defaults to the page&apos;s &lt;title&gt; or filename)
          <input
            type="text"
            value={title}
            onChange={(e) => setTitle(e.target.value)}
            style={fieldInputStyle}
            placeholder="Luminous Vibrations, client preview"
          />
        </label>
        <label style={fieldLabelStyle}>
          Slug, /preview/{slug || '…'}/
          <input
            type="text"
            value={slug}
            onChange={(e) => {
              setSlugTouched(true);
              setSlug(slugify(e.target.value));
            }}
            style={fieldInputStyle}
            placeholder="luminous-vibrations"
          />
        </label>
        <label
          style={{
            display: 'flex',
            alignItems: 'center',
            gap: space.xs,
            minHeight: 44,
            color: colors.text,
            fontSize: fontSizes.sm,
            cursor: 'pointer'
          }}
        >
          <input
            type="checkbox"
            checked={locked}
            onChange={(e) => setLocked(e.target.checked)}
          />
          Account locked
        </label>
        {locked && (
          <label style={fieldLabelStyle}>
            Who can open it (they create an account with this email; leave blank
            for only you)
            <input
              type="email"
              value={email}
              onChange={(e) => setEmail(e.target.value)}
              style={fieldInputStyle}
              placeholder="name@example.com"
              autoComplete="off"
            />
          </label>
        )}
      </div>

      <div
        style={{
          display: 'flex',
          gap: space.sm,
          alignItems: 'center',
          flexWrap: 'wrap'
        }}
      >
        <Button onClick={upload} disabled={busy || !file}>
          {busy ? 'Uploading…' : 'Publish preview'}
        </Button>
        {message && (
          <span
            style={{
              fontSize: fontSizes.sm,
              color: message.tone === 'ok' ? colors.accent : colors.danger
            }}
          >
            {message.text}{' '}
            {message.url && (
              <a
                href={message.url}
                target="_blank"
                rel="noreferrer"
                style={{ color: colors.accent }}
              >
                View it →
              </a>
            )}
          </span>
        )}
      </div>

      {/* Existing pages */}
      <div
        style={{
          marginTop: space.lg,
          borderTop: `1px solid ${colors.borderSubtle}`,
          paddingTop: space.md
        }}
      >
        {pages === null && (
          <span style={{ color: colors.textMuted, fontSize: fontSizes.sm }}>
            Loading pages…
          </span>
        )}
        {pages && pages.length === 0 && (
          <span style={{ color: colors.textMuted, fontSize: fontSizes.sm }}>
            No private pages yet, upload one above.
          </span>
        )}
        {pages &&
          pages.map((page) => (
            <div
              key={page.id}
              style={{
                display: 'flex',
                alignItems: 'center',
                gap: space.md,
                flexWrap: 'wrap',
                padding: `${space.sm} 0`,
                borderBottom: `1px solid ${colors.borderSubtle}`
              }}
            >
              <div style={{ flex: '1 1 320px', minWidth: 0 }}>
                <div
                  style={{
                    color: colors.text,
                    fontWeight: fontWeights.medium,
                    fontSize: fontSizes.sm,
                    display: 'flex',
                    alignItems: 'center',
                    gap: space.xs,
                    overflow: 'hidden'
                  }}
                >
                  <span
                    style={{
                      overflow: 'hidden',
                      textOverflow: 'ellipsis',
                      whiteSpace: 'nowrap'
                    }}
                  >
                    {page.title}
                  </span>
                  {page.locked && (
                    <span
                      style={{
                        flex: 'none',
                        fontFamily: fonts.mono,
                        fontSize: '0.62rem',
                        letterSpacing: '0.06em',
                        textTransform: 'uppercase',
                        color: colors.honey || colors.accent,
                        border: `1px solid ${colors.border}`,
                        borderRadius: radii.full || radii.md,
                        padding: '0.05rem 0.4rem'
                      }}
                    >
                      🔒 Locked
                    </span>
                  )}
                </div>
                <div
                  style={{
                    color: colors.textMuted,
                    fontFamily: fonts.mono,
                    fontSize: fontSizes.xs,
                    marginTop: '0.15rem'
                  }}
                >
                  {page.kind} · {formatBytes(page.bytes)} · {page.files} file
                  {page.files === 1 ? '' : 's'} · {formatDate(page.created_at)}
                </div>
                <div
                  style={{
                    display: 'flex',
                    alignItems: 'center',
                    gap: space.xs,
                    marginTop: '0.3rem',
                    minWidth: 0
                  }}
                >
                  <code
                    style={{
                      color: colors.textSecondary,
                      fontFamily: fonts.mono,
                      fontSize: fontSizes.xs,
                      overflow: 'hidden',
                      textOverflow: 'ellipsis',
                      whiteSpace: 'nowrap'
                    }}
                  >
                    {page.url}
                  </code>
                  <button
                    type="button"
                    onClick={() => copyUrl(page.url)}
                    style={{ ...rowBtnStyle, flex: 'none' }}
                  >
                    {copied === page.url ? 'Copied ✓' : 'Copy'}
                  </button>
                </div>
                {page.locked && (
                  <div style={{ marginTop: space.sm }}>
                    {(page.invites || []).map((inv) => (
                      <div
                        key={inv.id}
                        style={{
                          display: 'flex',
                          alignItems: 'center',
                          gap: space.xs,
                          flexWrap: 'wrap',
                          marginBottom: '0.3rem',
                          color: colors.textSecondary,
                          fontSize: fontSizes.xs
                        }}
                      >
                        <span style={{ overflowWrap: 'anywhere' }}>
                          {inv.email} · {inviteStatus(inv)}
                        </span>
                        <button
                          type="button"
                          aria-expanded={composing === inv.id}
                          onClick={() => setComposing((c) => (c === inv.id ? null : inv.id))}
                          style={rowBtnStyle}
                        >
                          {inv.emailedAt ? 'Email again' : 'Email invitation'}
                        </button>
                        <button
                          type="button"
                          onClick={() => copyUrl(inv.url)}
                          style={rowBtnStyle}
                        >
                          {copied === inv.url ? 'Copied ✓' : 'Copy invite link'}
                        </button>
                        <button
                          type="button"
                          onClick={() => uninvite(page, inv)}
                          style={rowBtnStyle}
                        >
                          Remove
                        </button>
                        {composing === inv.id && (
                          <InviteComposer
                            page={page}
                            invite={inv}
                            onSent={refresh}
                            onClose={() => setComposing(null)}
                          />
                        )}
                      </div>
                    ))}
                    <div style={{ display: 'flex', gap: space.xs, alignItems: 'center' }}>
                      <input
                        type="email"
                        aria-label={`Invite an email to ${page.title}`}
                        value={newInvite[page.id] || ''}
                        onChange={(e) =>
                          setNewInvite((prev) => ({ ...prev, [page.id]: e.target.value }))
                        }
                        style={{ ...fieldInputStyle, marginTop: 0, maxWidth: 260 }}
                        placeholder="Invite an email"
                        autoComplete="off"
                      />
                      <button
                        type="button"
                        onClick={() => invite(page)}
                        disabled={!(newInvite[page.id] || '').trim()}
                        style={{ ...rowBtnStyle, flex: 'none' }}
                      >
                        Invite
                      </button>
                    </div>
                  </div>
                )}
              </div>
              <div style={{ display: 'flex', gap: space.xs, flexWrap: 'wrap' }}>
                <a
                  href={page.path}
                  target="_blank"
                  rel="noreferrer"
                  style={rowBtnStyle}
                >
                  View ↗
                </a>
                <button type="button" onClick={() => toggleLock(page)} style={rowBtnStyle}>
                  {page.locked ? 'Unlock' : 'Lock'}
                </button>
                <label style={rowBtnStyle}>
                  Replace file
                  <input
                    type="file"
                    accept=".html,.htm,.zip,text/html,application/zip"
                    onChange={(e) => replaceFile(page, e.target)}
                    style={{ display: 'none' }}
                  />
                </label>
                <button
                  type="button"
                  onClick={() => remove(page)}
                  style={{ ...rowBtnStyle, color: colors.danger, borderColor: colors.dangerMuted }}
                >
                  Delete
                </button>
              </div>
            </div>
          ))}
      </div>
    </Card>
  );
}

const fieldLabelStyle = {
  display: 'block',
  color: colors.textMuted,
  fontFamily: fonts.mono,
  fontSize: fontSizes.xs,
  letterSpacing: '0.04em'
};

const fieldInputStyle = {
  display: 'block',
  width: '100%',
  boxSizing: 'border-box',
  marginTop: '0.3rem',
  padding: '0.5rem 0.7rem',
  background: colors.bg,
  border: `1px solid ${colors.border}`,
  borderRadius: radii.md,
  color: colors.text,
  fontFamily: fonts.body,
  fontSize: fontSizes.sm,
  outline: 'none'
};

const rowBtnStyle = {
  display: 'inline-flex',
  alignItems: 'center',
  padding: '0.3rem 0.7rem',
  background: 'transparent',
  border: `1px solid ${colors.border}`,
  borderRadius: radii.md,
  color: colors.textSecondary,
  fontFamily: fonts.mono,
  fontSize: fontSizes.xs,
  textDecoration: 'none',
  cursor: 'pointer'
};
