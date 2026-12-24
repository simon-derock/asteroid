// The worker that runs the engine. The import order matters: other hosts are closed off first.
import "./own-origin-only.ts";
import { createEngine } from "../../engine/index.ts";
import type { Engine } from "../../present/contract.ts";
import { nextTurn, serveEngine } from "./bridge.ts";

const RULES = import.meta.glob("../../../rulebook/{yogas,opening}/*.json", {
  eager: true,
  import: "default",
});

async function start(): Promise<Engine> {
  // The build gives each of these files a name with a hash of its content.
  const [manifest, planets, zones] = await Promise.all([
    read(new URL("../../../data/ephemeris/manifest.json", import.meta.url)),
    read(new URL("../../../data/ephemeris/planets.bin", import.meta.url)),
    read(new URL("../../../data/zones/zones.json", import.meta.url)),
  ]);
  return createEngine({
    ephemeris: {
      manifest: await manifest.json(),
      bytes: new Uint8Array(await planets.arrayBuffer()),
    },
    sha256,
    zones: await zones.json(),
    rulebook: Object.values(RULES),
    places: () => readJson(new URL("../../../data/places/places.json", import.meta.url)),
    people: () => readJson(new URL("../../../data/people/people.json", import.meta.url)),
    now: Date.now,
    rest: nextTurn,
  });
}

async function read(address: URL): Promise<Response> {
  const response = await fetch(address);
  if (!response.ok) throw new Error(`${response.status} for ${address}`);
  return response;
}

async function readJson(address: URL): Promise<unknown> {
  return (await read(address)).json();
}

async function sha256(bytes: Uint8Array): Promise<string> {
  const hash = await crypto.subtle.digest("SHA-256", new Uint8Array(bytes));
  return Array.from(new Uint8Array(hash), (byte) => byte.toString(16).padStart(2, "0")).join("");
}

serveEngine(start(), self);
