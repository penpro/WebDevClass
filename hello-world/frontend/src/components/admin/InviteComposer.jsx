// Write and send the invitation email for one invite on a locked page.
// Opens under the invite's row in PrivatePagesConsole. "Send me a preview"
// mails the same thing to the signed-in operator and marks nothing as sent.

import { useState } from 'react';
import { apiFetch } from '../../lib/api.js';
import { colors, fonts, fontSizes, radii, space } from '../../theme.js';
import Button from '../Button.jsx';

export default function InviteComposer({ page, invite, onSent, onClose }) {
  const [message, setMessage] = useState('');
  const [busy, setBusy] = useState(false);
  const [status, setStatus] = useState(null); // {tone, text}

  async function send(preview) {
    setBusy(true);
    setStatus(null);
    try {
      await apiFetch(`/admin/previews/${page.id}/invites/${invite.id}/email`, {
        method: 'POST',
        body: JSON.stringify({ message, preview })
      });
      setStatus({
        tone: 'ok',
        text: preview ? 'Preview sent to you.' : `Invitation sent to ${invite.email}.`
      });
      if (!preview) onSent();
    } catch (err) {
      setStatus({ tone: 'err', text: err.message });
    } finally {
      setBusy(false);
    }
  }

  return (
    <div style={{ flex: '1 0 100%', margin: `${space.xs} 0 ${space.sm}` }}>
      <label style={{ display: 'block', color: colors.textSecondary, fontSize: fontSizes.xs }}>
        Your message. The first line is set large; the rest goes under it, with a
        button that opens the page.
        <textarea
          value={message}
          onChange={(e) => setMessage(e.target.value)}
          rows={5}
          maxLength={2000}
          placeholder={'You’re invited\nA few words from you…'}
          style={{
            display: 'block',
            width: '100%',
            boxSizing: 'border-box',
            marginTop: '0.3rem',
            padding: '0.6rem 0.7rem',
            background: colors.bg,
            border: `1px solid ${colors.border}`,
            borderRadius: radii.md,
            color: colors.text,
            fontFamily: fonts.body,
            fontSize: fontSizes.sm,
            lineHeight: 1.5,
            resize: 'vertical'
          }}
        />
      </label>
      <div
        style={{
          display: 'flex',
          flexWrap: 'wrap',
          alignItems: 'center',
          gap: space.sm,
          marginTop: space.sm
        }}
      >
        <Button onClick={() => send(false)} disabled={busy}>
          {busy ? 'Sending…' : `Send to ${invite.email}`}
        </Button>
        <Button variant="secondary" onClick={() => send(true)} disabled={busy}>
          Send me a preview
        </Button>
        <Button variant="secondary" onClick={onClose} disabled={busy}>
          Close
        </Button>
        {status && (
          <span
            role="status"
            style={{
              fontSize: fontSizes.sm,
              color: status.tone === 'ok' ? colors.accent : colors.danger
            }}
          >
            {status.text}
          </span>
        )}
      </div>
    </div>
  );
}
