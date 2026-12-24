// Starts public/sw.js, which keeps the app on the device (PRIV-003).

export interface OfflineNews {
  /** Everything is stored: from now on the app works without a connection. */
  ready(): void;
  /** A newer release is stored and waiting. `use` switches to it and reloads the page. */
  newRelease(use: () => void): void;
}

/** Does nothing on the development server, where files change all the time. */
export async function keepOffline(news: OfflineNews): Promise<void> {
  if (!import.meta.env.PROD || !("serviceWorker" in navigator)) return;
  const workers = navigator.serviceWorker;

  // Without a controller this is the first visit, and the page already has the newest release.
  if (workers.controller) {
    workers.addEventListener("controllerchange", () => location.reload(), { once: true });
  }
  const registration = await workers.register(`${import.meta.env.BASE_URL}sw.js`);

  const offer = (): void => {
    const { waiting } = registration;
    if (waiting && workers.controller) {
      news.newRelease(() => waiting.postMessage("use this release"));
    }
  };
  offer();
  registration.addEventListener("updatefound", () => {
    registration.installing?.addEventListener("statechange", offer);
  });

  await workers.ready;
  news.ready();
}
