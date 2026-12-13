// After a deploy, a tab opened earlier still runs the previous build. The deploy
// replaced the web root, so that build's page chunks are gone, and the next lazy
// page the tab opens fails with "Failed to fetch dynamically imported module".
// Reloading once fetches the new build, at the page the visitor was going to.
// A second failure within RELOAD_WINDOW_MS means the file is really missing:
// the error page shows it instead of the tab reloading in a loop.

const KEY = 'penumbra:stale-build-reload-at';
const RELOAD_WINDOW_MS = 30000;

// Chrome, Firefox and Safari word a failed dynamic import differently.
const STALE_BUILD_ERROR =
  /Failed to fetch dynamically imported module|error loading dynamically imported module|Importing a module script failed|Unable to preload CSS/i;

export function isStaleBuildError(error) {
  return STALE_BUILD_ERROR.test(String((error && error.message) || error || ''));
}

// Returns true when it started a reload.
export function reloadForNewBuild() {
  try {
    const last = Number(sessionStorage.getItem(KEY)) || 0;
    if (Date.now() - last < RELOAD_WINDOW_MS) return false;
    sessionStorage.setItem(KEY, String(Date.now()));
  } catch {
    // No sessionStorage means no loop guard: don't risk reloading forever.
    return false;
  }
  window.location.reload();
  return true;
}

// Vite fires this when a lazy page's chunk (or its CSS) fails to load.
export function installStaleBuildReload() {
  window.addEventListener('vite:preloadError', () => {
    reloadForNewBuild();
  });
}
