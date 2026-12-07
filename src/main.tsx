import { StrictMode } from "react";
import { createRoot } from "react-dom/client";
import App from "./App";
import { flushOfflineDatabase, initializeOfflineDatabase } from "./offlineDatabase";
import "./index.css";

const rootElement = document.getElementById("root");
if (!rootElement) throw new Error("Goodnotes root element was not found.");

const root = createRoot(rootElement);
rootElement.innerHTML = '<div class="app-startup-screen">Preparing your offline library…</div>';

void initializeOfflineDatabase().then(
  () => {
    window.goodnotes?.onPrepareClose?.(() => {
      void flushOfflineDatabase()
        .then(() => window.goodnotes?.confirmClose?.(true))
        .catch((error: unknown) => {
          console.error("Goodnotes could not flush pending local changes:", error);
          const allowClose = window.confirm(
            "Goodnotes could not confirm that every recent change was saved. Close anyway? Choose Cancel to keep the app open and try again.",
          );
          window.goodnotes?.confirmClose?.(allowClose);
        });
    });
    window.goodnotes?.reportReady?.();
    root.render(
      <StrictMode>
        <App />
      </StrictMode>,
    );
  },
  (error: unknown) => {
    console.error("Goodnotes offline database initialization failed:", error);
    rootElement.innerHTML = '<div class="app-startup-screen app-startup-error">Could not initialize the local database. Your existing data has not been deleted. Restart Goodnotes and check available disk space.</div>';
  },
);
