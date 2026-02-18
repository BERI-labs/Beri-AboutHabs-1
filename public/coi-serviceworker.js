/*! coi-service-worker v0.1.7 - Guido Zuidhof, licensed under MIT */
/*
 * This service worker intercepts all fetch requests and adds
 * Cross-Origin-Embedder-Policy: require-corp
 * Cross-Origin-Opener-Policy: same-origin
 * headers to enable SharedArrayBuffer and WebGPU in environments
 * (like GitHub Pages) that don't support custom HTTP headers.
 */
if (typeof window === "undefined") {
  self.addEventListener("install", () => self.skipWaiting());
  self.addEventListener("activate", (e) =>
    e.waitUntil(self.clients.claim())
  );
  self.addEventListener("fetch", (e) => {
    if (
      e.request.cache === "only-if-cached" &&
      e.request.mode !== "same-origin"
    ) {
      return;
    }
    e.respondWith(
      fetch(e.request).then((r) => {
        if (r.status === 0) return r;
        const headers = new Headers(r.headers);
        headers.set("Cross-Origin-Embedder-Policy", "require-corp");
        headers.set("Cross-Origin-Opener-Policy", "same-origin");
        return new Response(r.body, {
          status: r.status,
          statusText: r.statusText,
          headers,
        });
      })
    );
  });
} else {
  (async () => {
    if (window.crossOriginIsolated !== false) return;

    const registration = await navigator.serviceWorker.register(
      window.document.currentScript.src
    );

    if (registration.active && !navigator.serviceWorker.controller) {
      window.location.reload();
    }
  })();
}
