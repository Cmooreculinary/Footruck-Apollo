import React from "react";
import ReactDOM from "react-dom/client";
import { HelmetProvider } from "react-helmet-async";
import "@/fonts/fonts.css";
import "@/index.css";
import App from "@/App";
import { guardDoubleTaps } from "@/lib/doubleTap";

// index.html carries these only for link previews. Each page now sets its own.
document.querySelectorAll("meta[data-preview]").forEach((tag) => tag.remove());

guardDoubleTaps();

const root = ReactDOM.createRoot(document.getElementById("root"));
root.render(
  <React.StrictMode>
    <HelmetProvider>
      <App />
    </HelmetProvider>
  </React.StrictMode>,
);

