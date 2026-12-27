/** Keeps a copy of the site in the browser. See worker.js. */
if ('serviceWorker' in navigator) {
  if (import.meta.env.PROD) {
    // After loading, so that it never slows down the first view.
    addEventListener('load', () => { navigator.serviceWorker.register('/sw.js').catch(() => undefined); });
  } else {
    // A built copy that was looked at on the same address must not get in the way of the dev server.
    void navigator.serviceWorker.getRegistrations().then((all) => all.forEach((r) => void r.unregister()));
  }
}
