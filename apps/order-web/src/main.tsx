import { StrictMode } from "react";
import { createRoot } from "react-dom/client";
import App from "./app";
import QrPoster from "./qr-poster";
import "./styles.css";

const coreUrl = import.meta.env.VITE_CORE_URL?.trim() || "http://localhost:4000";
const query = new URLSearchParams(window.location.search);
const isPoster = query.get("poster") === "1";

if (import.meta.env.PROD && "serviceWorker" in navigator) {
  window.addEventListener("load", () => {
    void navigator.serviceWorker.register("/sw.js");
  });
}

createRoot(document.getElementById("root")!).render(
  <StrictMode>
    {isPoster ? <QrPoster /> : <App coreUrl={coreUrl} />}
  </StrictMode>,
);
