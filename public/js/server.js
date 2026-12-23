// Talks to the server. If there is no answer, it tries again every few seconds until there is one.
const Net = (() => {
  const sleepers = new Set(), wake = () => sleepers.forEach((f) => f());
  let fails = 0;
  const lost = () => fails > 1;                                    // one failure is normal when a phone wakes up
  const sleep = (ms) => new Promise((ok) => { const f = () => { clearTimeout(t); sleepers.delete(f); ok(); }, t = setTimeout(f, ms); sleepers.add(f); });

  // Gives { status, data, rtt }, or null if wanted() is not true any more.
  async function ask(method, path, body, wanted = () => true) {
    while (wanted()) {
      const t = performance.now(), stop = new AbortController(), timer = setTimeout(() => stop.abort(), path === 'me/update' || /start$/.test(path) ? 30000 : 8000);
      try {
        const r = await fetch(`/api/${path}`, { method, signal: stop.signal, cache: 'no-store', headers: { Accept: 'application/json', 'Content-Type': 'application/json' }, body: body && JSON.stringify(body) });
        if (r.status === 429 && path !== 'me/update') { await sleep(2500); continue; }   // too many requests from this Wi-Fi: wait
        if (![500, 503, 504].includes(r.status)) {
          const data = r.ok ? await r.json() : null;
          fails = 0; Net.changed(); return { status: r.status, data, rtt: performance.now() - t };
        }
      } catch { /* no connection */ } finally { clearTimeout(timer); }
      fails++; Net.changed();
      await sleep(fails < 2 ? 400 : 2500);
    }
    return null;
  }
  addEventListener('online', wake);
  document.addEventListener('visibilitychange', () => { if (!document.hidden) wake(); });
  return { ask, lost, sleep, again: wake, changed: () => {} };
})();
