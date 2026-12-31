# The relationship toolbox (`/toolbox/`)

A public prototype. Two people each answer the same questionnaire, link up,
and see how the answers compare. It isn't linked from the site's navigation
and asks search engines not to index it.

## Where things are

| Piece | Path |
|---|---|
| API and page serving | `backend/toolbox/index.js` |
| Questionnaires | `backend/toolbox/public/tools/*.js` |
| Compare engine (browser and server) | `backend/toolbox/public/engine.js` |
| Page | `backend/toolbox/public/{index.html,app.js,draw.js,app.css}` |
| Email markup | `backend/emailReport.js` |
| Tables | `tb_*`, `db/migrations/018_add_toolbox.sql` |
| nginx | `location /toolbox/` in `nginx/security-headers.conf` |

After deploying a change to the nginx file, run
`./hello-world/nginx/apply-security-headers.sh`.

## Rules to keep

- A partner's answers open only when both people have shared the same form on
  their link. Unlinking, unsharing or deleting closes them.
- There is no operator view, on purpose.
- The server writes every email. Pages send ids, never content.
- Sections marked `apart` (trauma history) are never compared or emailed.
  They only feed the trigger alerts on the page.
- A comparison opens on the raw answers, one question at a time (`reviewer` in
  `app.js`). An answer someone kept back must look the same there as a skipped
  one: "No answer", and nothing more.
- Without `SMTP_HOST`, nothing is sent and nobody can finish signing up. Without
  `PREVIEW_RESPONSES_KEY`, answers can't be saved.

## Adding a questionnaire

Copy a file in `tools/`, give it a new `id`, then add it to `TOOLS` in
`index.js` and to the script tags in `index.html`. Changing the wording of an
option drops that pick from new submissions of old drafts, and stops it
matching answers already saved.

## Moving it to its own site

Take `backend/toolbox/`, `emailReport.js`, `mailer.js`, `db.js`,
`rateLimiterState.js`, the `tb_*` tables, and the accounts in `users`. The
only other things it uses are `requireAuth` and the `/api/auth` routes, plus
`loadKey`/`encrypt`/`decrypt` from `previewAccess.js`. Bring
`PREVIEW_RESPONSES_KEY` along or saved answers can't be read.
