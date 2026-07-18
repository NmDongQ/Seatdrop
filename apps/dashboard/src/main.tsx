import { StrictMode } from "react";
import { createRoot } from "react-dom/client";
import type { DashboardConfig } from "./api";
import Dashboard from "./dashboard";
import VenueShowcase from "./venue-showcase";
import "./index.css";

function firstNonEmpty(...values: Array<string | undefined>): string {
  return values.find((value) => value?.trim())?.trim() ?? "";
}

const coreUrl = firstNonEmpty(import.meta.env.VITE_CORE_URL);
const storeId = firstNonEmpty(import.meta.env.VITE_STORE_ID) || "vendor_a";
const mockSetting = firstNonEmpty(import.meta.env.VITE_USE_MOCKS);

const config: DashboardConfig = {
  coreUrl,
  storeId,
  mode: !coreUrl || mockSetting === "true" ? "mock" : "real",
};

const showcase = new URLSearchParams(window.location.search).get("showcase") === "1";

createRoot(document.getElementById("root")!).render(
  <StrictMode>
    {showcase ? <VenueShowcase /> : <Dashboard config={config} />}
  </StrictMode>,
);
