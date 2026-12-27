// StoryTimeConsole, the Admin Portal's story publisher (super_admin only; the
// parent gates rendering).
//
// Paste a story, tag it, press "Create page", copy the unlisted link. One more
// unlisted page lists every story, searchable by tag. The heading
// comes from the server (STORY_TIME_NAME) because this bundle is public.
// Deleting uses the ordinary preview-page endpoint. See backend/stories.js.

import { useEffect, useRef, useState } from 'react';
import '@fontsource/pacifico/400.css';
import { apiFetch } from '../../lib/api.js';
import { storyFromHtml } from '../../lib/storyPaste.js';
import './StoryTimeConsole.css';

function Bow({ className }) {
  return (
    <svg className={className} viewBox="0 0 120 88" aria-hidden="true">
      <g stroke="#c9437f" strokeWidth="2.5" strokeLinejoin="round">
        <path d="M54 44C46 56 38 66 26 76l13-1 6 9c8-12 14-24 17-36z" fill="#ff9ec7" />
        <path d="M66 44c8 12 16 22 28 32l-13-1-6 9c-8-12-14-24-17-36z" fill="#ff9ec7" />
        <path d="M56 38C42 14 18 4 9 12c-8 8-6 40 2 48 9 7 32-4 45-22z" fill="#ffb8d6" />
        <path d="M64 38c14-24 38-34 47-26 8 8 6 40-2 48-9 7-32-4-45-22z" fill="#ffb8d6" />
        <path
          d="M54 37C42 30 28 27 18 30M55 41c-10 1-22 6-30 12M66 37c12-7 26-10 36-7M65 41c10 1 22 6 30 12"
          fill="none"
          strokeWidth="2"
          strokeLinecap="round"
          opacity=".55"
        />
        <rect x="51" y="29" width="18" height="20" rx="8" fill="#ff86b8" />
      </g>
    </svg>
  );
}

function formatDate(d) {
  return new Date(d).toLocaleDateString('en-US', {
    year: 'numeric',
    month: 'short',
    day: 'numeric'
  });
}

const addTag = (list, tag) => {
  const have = list.split(',').map((t) => t.trim().toLowerCase()).filter(Boolean);
  return have.includes(tag) ? list : [...have, tag].join(', ');
};

// "today at 9:14 PM", "yesterday at …", otherwise the date and time.
function formatViewed(d) {
  const then = new Date(d);
  const time = then.toLocaleTimeString('en-US', { hour: 'numeric', minute: '2-digit' });
  const day = new Date();
  if (then.toDateString() === day.toDateString()) return `today at ${time}`;
  day.setDate(day.getDate() - 1);
  if (then.toDateString() === day.toDateString()) return `yesterday at ${time}`;
  return `${formatDate(d)} at ${time}`;
}

export default function StoryTimeConsole() {
  const [name, setName] = useState('');
  const [stories, setStories] = useState(null);
  const [library, setLibrary] = useState(null);
  const [title, setTitle] = useState('');
  const [tags, setTags] = useState('');
  const [editing, setEditing] = useState(null); // { id, tags } being retagged
  const [text, setText] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const [made, setMade] = useState(null); // the story just created
  const [copied, setCopied] = useState(null);
  const madeRef = useRef(null);

  async function refresh() {
    try {
      const data = await apiFetch('/admin/stories');
      setName(data.name);
      setLibrary(data.library);
      setStories(data.stories);
    } catch (err) {
      setError(`Couldn't load the stories: ${err.message}`);
    }
  }

  useEffect(() => {
    refresh();
    // Coming back to this tab shows any new views.
    window.addEventListener('focus', refresh);
    return () => window.removeEventListener('focus', refresh);
  }, []);

  useEffect(() => {
    if (made) madeRef.current?.focus();
  }, [made]);

  function onPaste(e) {
    const html = e.clipboardData.getData('text/html');
    const story = html && storyFromHtml(html);
    if (!story) return; // plain text: the browser's own paste is right
    e.preventDefault();
    // insertText keeps Ctrl+Z working; fall back if the browser refuses it.
    if (!document.execCommand('insertText', false, story)) {
      const { selectionStart: a, selectionEnd: b, value } = e.target;
      setText(value.slice(0, a) + story + value.slice(b));
    }
  }

  async function create(e) {
    e.preventDefault();
    setBusy(true);
    setError('');
    setMade(null);
    try {
      const story = await apiFetch('/admin/stories', {
        method: 'POST',
        body: JSON.stringify({ title, text, tags })
      });
      setTitle('');
      setText('');
      setTags('');
      setMade(story);
      refresh();
    } catch (err) {
      setError(err.message);
    } finally {
      setBusy(false);
    }
  }

  async function saveTags(e) {
    e.preventDefault();
    try {
      await apiFetch(`/admin/stories/${editing.id}`, {
        method: 'PATCH',
        body: JSON.stringify({ tags: editing.tags })
      });
      setEditing(null);
      refresh();
    } catch (err) {
      setError(err.message);
    }
  }

  async function copy(story) {
    try {
      await navigator.clipboard.writeText(story.url);
      setCopied(story.id);
      setTimeout(() => setCopied((c) => (c === story.id ? null : c)), 1800);
    } catch {
      setError('Copying was blocked. Select the link and copy it by hand.');
    }
  }

  async function remove(story) {
    if (!window.confirm(`Delete "${story.title}"? Its link stops working. This cannot be undone.`)) {
      return;
    }
    try {
      await apiFetch(`/admin/previews/${story.id}`, { method: 'DELETE' });
      if (made?.id === story.id) setMade(null);
      refresh();
    } catch (err) {
      setError(err.message);
    }
  }

  const usedTags = [...new Set((stories || []).flatMap((s) => s.tags))].sort();

  return (
    <section className="story-time" aria-label={name || 'Story Time'}>
      <Bow className="story-time__bow" />
      <h2>{name || '\u00a0'}</h2>
      <p className="story-time__sub">
        <span aria-hidden="true">♥</span> a new story, tied up with a bow{' '}
        <span aria-hidden="true">♥</span>
      </p>

      <form onSubmit={create}>
        <label>
          Title <small>(optional, or it uses a short first line)</small>
          <input
            type="text"
            value={title}
            maxLength={200}
            onChange={(e) => setTitle(e.target.value)}
            autoComplete="off"
          />
        </label>
        <label>
          Story
          <textarea
            value={text}
            onChange={(e) => setText(e.target.value)}
            onPaste={onPaste}
            rows={12}
            placeholder="Paste the story here…"
          />
        </label>
        <p className="story-time__hint">
          Italics and bold come along when you paste. A line of *** becomes a bow.
        </p>
        <label>
          Tags <small>(separate them with commas)</small>
          <input
            type="text"
            value={tags}
            onChange={(e) => setTags(e.target.value)}
            autoComplete="off"
          />
        </label>
        {usedTags.length > 0 && (
          <div className="story-time__actions story-time__tags" aria-label="Tags used before">
            {usedTags.map((t) => (
              <button type="button" key={t} onClick={() => setTags((v) => addTag(v, t))}>
                {t}
              </button>
            ))}
          </div>
        )}
        <button type="submit" className="story-time__create" disabled={busy || !text.trim()}>
          {busy ? 'Tying the bow…' : 'Create page'}
        </button>
      </form>

      {error && (
        <p className="story-time__error" role="alert">
          {error}
        </p>
      )}

      {made && (
        <div className="story-time__made" ref={madeRef} tabIndex={-1}>
          <strong>“{made.title}” is ready to send</strong>
          <code>{made.url}</code>
          <div className="story-time__actions">
            <button type="button" className="story-time__create" onClick={() => copy(made)}>
              {copied === made.id ? 'Copied ♥' : 'Copy link'}
            </button>
            <a href={made.path} target="_blank" rel="noreferrer">
              Read it first
            </a>
          </div>
        </div>
      )}

      <h3>All the stories</h3>
      {library && (
        <div className="story-time__made story-time__library">
          <strong>Her page of every story, searchable by tag</strong>
          <code>{library.url}</code>
          <div className="story-time__actions">
            <button type="button" onClick={() => copy(library)}>
              {copied === library.id ? 'Copied ♥' : 'Copy link'}
            </button>
            <a href={library.path} target="_blank" rel="noreferrer">
              Open
            </a>
          </div>
        </div>
      )}
      {stories === null && !error && <p className="story-time__hint">Loading…</p>}
      {stories?.length === 0 && <p className="story-time__hint">No stories yet.</p>}
      {stories?.length > 0 && (
        <ul>
          {stories.map((story) => (
            <li key={story.id}>
              <Bow className="story-time__mini" />
              <div className="story-time__title">
                <span>{story.title}</span>
                <small>{[formatDate(story.created_at), ...story.tags].join(' ♥ ')}</small>
                <small className="story-time__viewed">
                  {story.viewed_at
                    ? `Last viewed ${formatViewed(story.viewed_at)}`
                    : 'Not viewed yet'}
                </small>
              </div>
              <div className="story-time__actions">
                <button type="button" onClick={() => copy(story)}>
                  {copied === story.id ? 'Copied ♥' : 'Copy link'}
                </button>
                <a href={story.path} target="_blank" rel="noreferrer">
                  Open
                </a>
                <button
                  type="button"
                  aria-expanded={editing?.id === story.id}
                  onClick={() =>
                    setEditing((v) =>
                      v?.id === story.id ? null : { id: story.id, tags: story.tags.join(', ') }
                    )
                  }
                >
                  Tags
                </button>
                <button
                  type="button"
                  onClick={() => remove(story)}
                  aria-label={`Delete ${story.title}`}
                >
                  Delete
                </button>
              </div>
              {editing?.id === story.id && (
                <form className="story-time__edit" onSubmit={saveTags}>
                  <input
                    type="text"
                    aria-label={`Tags for ${story.title}`}
                    value={editing.tags}
                    onChange={(e) => setEditing({ ...editing, tags: e.target.value })}
                    autoComplete="off"
                    autoFocus
                  />
                  <button type="submit">Save tags</button>
                </form>
              )}
            </li>
          ))}
        </ul>
      )}
    </section>
  );
}
