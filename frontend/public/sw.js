// Keep the offline page self-contained. The worker never stores pages or API responses.
const offlinePage = `<!doctype html>
<html lang="en">
<head>
  <meta charset="utf-8">
  <meta name="viewport" content="width=device-width, initial-scale=1">
  <meta name="color-scheme" content="light dark">
  <meta name="theme-color" content="#0d1421" media="(prefers-color-scheme: dark)">
  <meta name="theme-color" content="#0f172a">
  <title>You're offline | Bunkus</title>
  <style>
    :root {
      --paper: #f2f5fb;
      --ink: #192545;
      --button: #151515;
      --label: #fff;
      color: var(--ink);
      background: var(--paper);
      font: 100%/1.5 system-ui, sans-serif;
    }
    body { margin: 0; }
    main { max-width: 30rem; margin: 0 auto; padding: clamp(2rem, 12vh, 7rem) 1.5rem 2rem; }
    h1 { font-size: 2rem; line-height: 1.15; overflow-wrap: break-word; }
    a {
      display: inline-flex;
      align-items: center;
      min-height: 2.75rem;
      padding: 0 1rem;
      border-radius: 0.375rem;
      color: var(--label);
      background: var(--button);
      text-decoration: none;
      font-weight: 600;
    }
    a:focus-visible { outline: 2px solid var(--ink); outline-offset: 3px; }
    @media (prefers-color-scheme: dark) {
      :root {
        color-scheme: dark;
        --paper: #0d1421;
        --ink: #eef3fb;
        --button: #344a6c;
      }
    }
  </style>
</head>
<body>
  <main>
    <p><strong>Bunkus</strong></p>
    <h1>You're offline</h1>
    <p>Reconnect to the internet to access your hostel portal.</p>
    <a href="">Try again</a>
  </main>
</body>
</html>`;

self.addEventListener('install', event => {
  event.waitUntil(self.skipWaiting());
});

self.addEventListener('activate', event => {
  event.waitUntil(self.clients.claim());
});

self.addEventListener('fetch', event => {
  const { request } = event;
  const url = new URL(request.url);
  if (request.method !== 'GET' || request.mode !== 'navigate' || url.origin !== self.location.origin ||
      /^\/(api|uploads)(\/|$)/i.test(url.pathname)) return;

  event.respondWith(fetch(request, { cache: 'no-store' }).catch(() =>
    new Response(offlinePage, {
      headers: { 'Content-Type': 'text/html; charset=utf-8', 'Cache-Control': 'no-store' },
    }),
  ));
});
