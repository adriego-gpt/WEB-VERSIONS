let leaving = false;

/**
 * Close a window that added browser history entries by stepping back over them.
 * Browsers apply the step a moment later, so a second click on "close" would
 * step back again and leave the store. Ignore it until the first one lands.
 */
export function leaveHistoryEntries(count = 1) {
  if (leaving || typeof window === "undefined") return false;
  leaving = true;
  const release = () => {
    leaving = false;
    window.clearTimeout(timer);
    window.removeEventListener("popstate", release);
  };
  const timer = window.setTimeout(release, 700);
  window.addEventListener("popstate", release);
  window.history.go(-Math.max(1, Math.floor(Number(count)) || 1));
  return true;
}
