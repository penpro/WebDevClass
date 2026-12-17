// FilesConsole, the Admin Portal's "Files" surface (super_admin only; the
// parent gates rendering).
//
// Upload any file and get a link, /files/<token>, to send to people. Anyone
// with the link can open it; nothing lists it. "Turn off" makes the link 404
// for everyone but you without deleting the file.
//
// The upload uses XMLHttpRequest because fetch cannot report upload
// progress, and a large file needs a progress readout.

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

function formatBytes(n) {
  const b = Number(n) || 0;
  if (b < 1024) return `${b} B`;
  if (b < 1024 ** 2) return `${(b / 1024).toFixed(0)} KB`;
  if (b < 1024 ** 3) return `${(b / 1024 ** 2).toFixed(1)} MB`;
  return `${(b / 1024 ** 3).toFixed(1)} GB`;
}

function formatDate(d) {
  return new Date(d).toLocaleDateString('en-US', {
    year: 'numeric',
    month: 'short',
    day: 'numeric'
  });
}

function uploadFile(file, onProgress) {
  return new Promise((resolve, reject) => {
    const xhr = new XMLHttpRequest();
    xhr.open('POST', '/api/admin/files');
    xhr.upload.onprogress = (e) => {
      if (e.lengthComputable) onProgress(Math.floor((e.loaded / e.total) * 100));
    };
    xhr.onload = () => {
      let data = null;
      try {
        data = JSON.parse(xhr.responseText);
      } catch {
        /* nginx error pages are HTML */
      }
      if (xhr.status >= 200 && xhr.status < 300 && data) resolve(data);
      else reject(new Error(data?.error || `Upload failed (${xhr.status})`));
    };
    xhr.onerror = () => reject(new Error('Upload failed, the connection dropped.'));
    const body = new FormData();
    body.append('file', file);
    xhr.send(body);
  });
}

export default function FilesConsole() {
  const [files, setFiles] = useState(null);
  const [maxBytes, setMaxBytes] = useState(null);
  const [file, setFile] = useState(null);
  const [progress, setProgress] = useState(null); // 0-100 while uploading
  const [message, setMessage] = useState(null); // { tone, text }
  const [copied, setCopied] = useState(null); // id just copied
  const inputRef = useRef(null);

  async function refresh() {
    try {
      const data = await apiFetch('/admin/files');
      setFiles(data.files);
      setMaxBytes(data.max_bytes);
    } catch (err) {
      setMessage({ tone: 'err', text: `Couldn't load files: ${err.message}` });
    }
  }

  useEffect(() => {
    refresh();
  }, []);

  async function upload() {
    if (maxBytes !== null && file.size > maxBytes) {
      setMessage({
        tone: 'err',
        text: `That file is ${formatBytes(file.size)}. The most you can upload right now is ${formatBytes(maxBytes)}.`
      });
      return;
    }
    setMessage(null);
    setProgress(0);
    try {
      const saved = await uploadFile(file, setProgress);
      setMessage({ tone: 'ok', text: `Uploaded ${saved.name}. Copy its link below.` });
      setFile(null);
      inputRef.current.value = '';
      await refresh();
    } catch (err) {
      setMessage({ tone: 'err', text: err.message });
    } finally {
      setProgress(null);
    }
  }

  async function toggleLink(item) {
    try {
      await apiFetch(`/admin/files/${item.id}`, {
        method: 'PATCH',
        body: JSON.stringify({ locked: !item.locked })
      });
      refresh();
    } catch (err) {
      setMessage({ tone: 'err', text: err.message });
    }
  }

  async function remove(item) {
    if (
      !window.confirm(
        `Delete "${item.name}" permanently? Its link stops working. This cannot be undone.`
      )
    ) {
      return;
    }
    try {
      await apiFetch(`/admin/files/${item.id}`, { method: 'DELETE' });
      refresh();
    } catch (err) {
      setMessage({ tone: 'err', text: err.message });
    }
  }

  async function copyLink(item) {
    try {
      await navigator.clipboard.writeText(item.url);
      setCopied(item.id);
      setTimeout(() => setCopied((c) => (c === item.id ? null : c)), 1500);
    } catch {
      setMessage({
        tone: 'err',
        text: 'Clipboard blocked, select the link and copy it manually.'
      });
    }
  }

  const uploading = progress !== null;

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
        Files
      </div>
      <p
        style={{
          margin: `0 0 ${space.md}`,
          fontSize: fontSizes.sm,
          color: colors.textSecondary,
          lineHeight: 1.55,
          maxWidth: '64ch'
        }}
      >
        Upload a file and send someone its link. Anyone with the link can open
        it, no login needed. PDFs, images, video and audio open in the
        browser; everything else downloads. Turn a link off to stop sharing
        without deleting the file.
        {maxBytes !== null && ` Up to ${formatBytes(maxBytes)} per file.`}
      </p>

      <div
        style={{
          display: 'flex',
          gap: space.sm,
          alignItems: 'center',
          flexWrap: 'wrap'
        }}
      >
        <input
          ref={inputRef}
          type="file"
          aria-label="File to upload"
          disabled={uploading}
          onChange={(e) => {
            setFile(e.target.files[0] || null);
            setMessage(null);
          }}
          style={{
            maxWidth: '100%',
            color: colors.textSecondary,
            fontFamily: fonts.mono,
            fontSize: fontSizes.xs
          }}
        />
        <Button onClick={upload} disabled={uploading || !file}>
          {!uploading && 'Upload'}
          {uploading && (progress < 100 ? `Uploading ${progress}%` : 'Saving…')}
        </Button>
      </div>
      {message && (
        <p
          role="status"
          style={{
            margin: `${space.sm} 0 0`,
            fontSize: fontSizes.sm,
            overflowWrap: 'anywhere',
            color: message.tone === 'ok' ? colors.accent : colors.danger
          }}
        >
          {message.text}
        </p>
      )}

      <div
        style={{
          marginTop: space.lg,
          borderTop: `1px solid ${colors.borderSubtle}`,
          paddingTop: space.md
        }}
      >
        {files === null && !message && <span style={emptyStyle}>Loading files…</span>}
        {files?.length === 0 && (
          <span style={emptyStyle}>No files yet, upload one above.</span>
        )}
        {files?.map((item) => (
          <div
            key={item.id}
            style={{
              display: 'flex',
              alignItems: 'center',
              gap: space.md,
              flexWrap: 'wrap',
              padding: `${space.sm} 0`,
              borderBottom: `1px solid ${colors.borderSubtle}`
            }}
          >
            <div style={{ flex: '1 1 260px', minWidth: 0 }}>
              <div
                title={item.name}
                style={{
                  ...ellipsisStyle,
                  color: colors.text,
                  fontWeight: fontWeights.medium,
                  fontSize: fontSizes.sm
                }}
              >
                {item.name}
              </div>
              <div style={{ ...metaStyle, color: colors.textMuted }}>
                {formatBytes(item.bytes)} · {formatDate(item.created_at)}
                {item.locked && (
                  <span style={{ color: colors.danger }}> · Link off</span>
                )}
              </div>
              <div
                style={{
                  ...metaStyle,
                  ...ellipsisStyle,
                  color: colors.textSecondary,
                  textDecoration: item.locked ? 'line-through' : 'none'
                }}
              >
                {item.url}
              </div>
            </div>
            <div style={{ display: 'flex', gap: space.xs, flexWrap: 'wrap' }}>
              <button type="button" onClick={() => copyLink(item)} style={rowBtnStyle}>
                {copied === item.id ? 'Copied ✓' : 'Copy link'}
              </button>
              <a href={item.path} target="_blank" rel="noreferrer" style={rowBtnStyle}>
                Open ↗
              </a>
              <button type="button" onClick={() => toggleLink(item)} style={rowBtnStyle}>
                {item.locked ? 'Turn on' : 'Turn off'}
              </button>
              <button
                type="button"
                onClick={() => remove(item)}
                style={{
                  ...rowBtnStyle,
                  color: colors.danger,
                  borderColor: colors.dangerMuted
                }}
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

const emptyStyle = { color: colors.textMuted, fontSize: fontSizes.sm };

const ellipsisStyle = {
  overflow: 'hidden',
  textOverflow: 'ellipsis',
  whiteSpace: 'nowrap'
};

const metaStyle = {
  marginTop: '0.2rem',
  fontFamily: fonts.mono,
  fontSize: fontSizes.xs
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
