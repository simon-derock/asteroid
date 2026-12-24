import "./styles/tokens.css";
import "./styles/base.css";
import "./styles/controls.css";
import "./styles/board.css";
import "./styles/screens.css";
import { StrictMode } from "react";
import { createRoot } from "react-dom/client";
import { App, applyTheme, type KeepOffline } from "./app.tsx";
import { readTheme } from "./state/preferences.ts";
import { deviceStore } from "./state/storage.ts";

applyTheme(readTheme(deviceStore()));

// Read this way, the page also starts on a branch that does not have the offline part yet.
const [offline] = Object.values(
  import.meta.glob<{ keepOffline: KeepOffline }>("./platform/offline.ts", { eager: true }),
);

const root = document.getElementById("root");
if (!root) throw new Error("index.html has no #root");
createRoot(root).render(
  <StrictMode>
    <App {...(offline ? { keepOffline: offline.keepOffline } : {})} />
  </StrictMode>,
);
