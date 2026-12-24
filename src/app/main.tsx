import "./styles/tokens.css";
import "./styles/base.css";
import "./styles/controls.css";
import "./styles/board.css";
import "./styles/screens.css";
import { StrictMode } from "react";
import { createRoot } from "react-dom/client";
import { App, applyTheme } from "./app.tsx";
import { keepOffline } from "./platform/offline.ts";
import { readTheme } from "./state/preferences.ts";
import { deviceStore } from "./state/storage.ts";

applyTheme(readTheme(deviceStore()));

const root = document.getElementById("root");
if (!root) throw new Error("index.html has no #root");
createRoot(root).render(
  <StrictMode>
    <App keepOffline={keepOffline} />
  </StrictMode>,
);
