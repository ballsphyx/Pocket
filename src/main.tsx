import { StrictMode } from "react";
import { createRoot } from "react-dom/client";
import { App } from "./App";
import "@fontsource-variable/geist";
import "./theme.css";

const root = document.getElementById("root");
if (!root) {
  throw new Error("index.html must contain an element with the id 'root'");
}

createRoot(root).render(
  <StrictMode>
    <App />
  </StrictMode>,
);
