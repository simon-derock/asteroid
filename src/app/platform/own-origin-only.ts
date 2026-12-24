// The page's content security policy does not reach a worker unless the host sends headers, and
// free static hosting does not. So the worker gives up other hosts itself (PRIV-001).
// Import this file first.

const plainFetch = globalThis.fetch;

globalThis.fetch = async (input, init) => {
  const address = new URL(input instanceof Request ? input.url : input, location.href);
  if (address.origin !== location.origin) throw new TypeError(`not our own origin: ${address}`);
  return plainFetch(input, init);
};

for (const name of [
  "XMLHttpRequest",
  "WebSocket",
  "WebSocketStream",
  "WebTransport",
  "EventSource",
]) {
  Reflect.deleteProperty(globalThis, name);
}
