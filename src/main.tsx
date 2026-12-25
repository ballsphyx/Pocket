import { startApp } from "./start-app";
import "@fontsource-variable/geist";
import "./theme.css";

const root = document.getElementById("root");
if (!root) {
  throw new Error("index.html must contain an element with the id 'root'");
}

void startApp(root);
