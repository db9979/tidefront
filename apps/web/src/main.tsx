import { StrictMode } from "react";
import { createRoot } from "react-dom/client";
import { QueryClientProvider } from "@tanstack/react-query";
import { queryClient } from "./lib/trpc.ts";
import { App } from "./App.tsx";
import "./fonts.ts";
import "./styles.css";
import { IconDefs } from "./icons.tsx";
import { installBugLog } from "./lib/bug-log.ts";
import { installTheme } from "./lib/theme.ts";

// Client-Log für „Fehler melden“ so früh wie möglich.
installBugLog();
// Hell/Dunkel: index.html hat den Modus schon gesetzt; hier Systemwechsel und neue Wahl nachziehen.
installTheme();

createRoot(document.getElementById("root")!).render(
  <StrictMode>
    <QueryClientProvider client={queryClient}>
      <IconDefs />
      <App />
    </QueryClientProvider>
  </StrictMode>,
);

if ("serviceWorker" in navigator && import.meta.env.PROD) {
  window.addEventListener("load", () => {
    void navigator.serviceWorker.register("/sw.js");
    // Nach dem Start (auch nach einem Update) alle Programmteile vorab ablegen lassen, damit die App offline vollständig
    // ist – mit etwas Abstand, damit der Start selbst nicht gebremst wird.
    void navigator.serviceWorker.ready.then((reg) => {
      setTimeout(() => reg.active?.postMessage({ type: "precache" }), 5000);
    });
  });
}
