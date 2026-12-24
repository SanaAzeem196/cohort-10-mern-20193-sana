import { StrictMode } from "react";
import { createRoot } from "react-dom/client";
import "@fontsource/inter/400.css";
import "@fontsource/inter/500.css";
import "@fontsource/inter/600.css";
import "@fontsource/inter/700.css";
import "@fontsource/playfair-display/600.css";
import "@fontsource/dancing-script/600.css";
import App, { createAppRouter } from "./App";
import "./style.css";

const root = document.getElementById("root");
if (!root) {
  throw new Error("Root element not found");
}

const router = createAppRouter();
createRoot(root).render(
  <StrictMode>
    <App router={router} />
  </StrictMode>
);
