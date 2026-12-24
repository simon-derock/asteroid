// Keeps the whole app on the device, so that it works without a connection (PRIV-003).
//
// One release is one cache, filled completely or not at all, and checked against the hashes of
// the build. A new release waits until every open page of the old one is closed, or until the
// user accepts it. So a page never meets files of another release.

// The build replaces this line with the hash of every file.
const RELEASE = { version: "none", files: {} };

const HOME = self.registration.scope;
// Other sites can share this origin, so the cache name includes our own path.
const OURS = `asteroid ${HOME} `;
const CACHE = OURS + RELEASE.version;

self.addEventListener("install", (event) => event.waitUntil(keepRelease()));
self.addEventListener("activate", (event) => event.waitUntil(dropOldReleases()));
self.addEventListener("fetch", (event) => event.respondWith(answer(event.request)));
self.addEventListener("message", (event) => {
  if (event.data === "use this release") self.skipWaiting();
});

async function keepRelease() {
  const cache = await caches.open(CACHE);
  await Promise.all(
    Object.entries(RELEASE.files).map(async ([file, integrity]) => {
      const address = new URL(file, HOME).href;
      // The browser rejects a file whose content is not the one this release was built with.
      const response = await fetch(address, { integrity, cache: "no-cache" });
      if (!response.ok) throw new Error(`${response.status} for ${address}`);
      await cache.put(address, response);
    }),
  );
}

async function dropOldReleases() {
  for (const name of await caches.keys()) {
    if (name.startsWith(OURS) && name !== CACHE) await caches.delete(name);
  }
  await self.clients.claim();
}

async function answer(request) {
  const address = new URL(request.url);
  // The page's own policy does not reach its workers, so other hosts are refused here too.
  if (address.origin !== self.location.origin) return Response.error();
  address.search = "";
  if (address.href === `${HOME}index.html`) address.href = HOME;
  const cache = await caches.open(CACHE);
  // File names hold a hash of their content, so the network can fill a gap without mixing.
  return (await cache.match(address.href, { ignoreVary: true })) ?? fetch(request);
}
