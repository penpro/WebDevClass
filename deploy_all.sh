#!/usr/bin/env bash
set -euo pipefail

# One-shot deploy: pull latest code, apply any new DB migrations, install
# + restart the backend, rebuild + redeploy the frontend. Run this on the
# EC2 server after pushing changes from your local machine.
#
# Usage:
#   ./deploy_all.sh
#   ./deploy_all.sh /home/ubuntu/WebDevClass
#
# Individual steps live in:
#   hello-world/db/migrate.sh
#   deploy_backend.sh
#   deploy_frontend.sh
# Run any of them on their own if you only need one piece.

REPO_ROOT="${1:-$HOME/WebDevClass}"

if [ ! -d "$REPO_ROOT/.git" ]; then
  echo "Repo root does not look like a git checkout: $REPO_ROOT" >&2
  exit 1
fi

cd "$REPO_ROOT"

# One deploy at a time. Two overlapping runs rebuild the same dist/ and
# empty the same web root: in Dec 2026 two sessions deployed at once and
# the site went out without its prerendered pages. A second run exits
# here instead of waiting. deploy_frontend.sh honours the same lock.
exec 9>/tmp/penumbra-deploy.lock
if ! flock -n 9; then
  echo "Another deploy is running (lock /tmp/penumbra-deploy.lock). Wait for it to finish." >&2
  exit 1
fi
export PENUMBRA_DEPLOY_LOCKED=1

# deploy_frontend.sh rsyncs the upstream ToC repo over public/toc/, which
# leaves this checkout dirty whenever upstream is ahead of the copy in
# git. Put that folder back to the committed state first so the pull
# can never trip on it; the rsync in deploy_frontend.sh re-applies upstream.
echo "==> Resetting the rsynced /toc/ copy"
git checkout -- hello-world/frontend/public/toc
git clean -fdq -- hello-world/frontend/public/toc

echo ""
echo "==> git pull"
git pull --ff-only

echo ""
echo "==> Applying database migrations"
"$REPO_ROOT/hello-world/db/migrate.sh"

echo ""
echo "==> Deploying backend"
# 9>&-: if pm2 has to start its daemon, the daemon must not inherit the
# deploy lock (it would hold it forever). This script still holds it.
"$REPO_ROOT/deploy_backend.sh" "$REPO_ROOT" 9>&-

echo ""
echo "==> Deploying frontend"
"$REPO_ROOT/deploy_frontend.sh" "$REPO_ROOT"

# Two failures a 200 status cannot show: a Launch link whose page loads but
# whose scripts 404 (blank app), and a page that scrolls sideways on a
# phone. Both checks run even if the first fails.
checks_failed=0

echo ""
echo "==> Checking every Launch link loads its files"
bash "$REPO_ROOT/hello-world/ops/check-launch-links.sh" "$REPO_ROOT" || checks_failed=1

echo ""
echo "==> Checking no page scrolls sideways on a phone"
(cd "$REPO_ROOT/hello-world/frontend" && node check-mobile-layout.mjs) || checks_failed=1

if [ "$checks_failed" -ne 0 ]; then
  echo "" >&2
  echo "Deploy finished, but a post-deploy check failed (see FAIL lines above)." >&2
  exit 1
fi

echo ""
echo "==> All done."
