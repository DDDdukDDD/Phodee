import React from "react";
import ReactDOM from "react-dom/client";
import App, { publicPage } from "./App";
import "./fonts/fonts.css";
import "./styles.css";

if (window.location.hostname === "phodee.com") {
  // One address only: a sign-in, a chosen folder or a colour kept at one is not seen at the other.
  window.location.replace(`https://www.phodee.com${window.location.pathname}${window.location.search}${window.location.hash}`);
} else {
  void publicPage(window.location.pathname).then((page) =>
    ReactDOM.createRoot(document.getElementById("root")!).render(<React.StrictMode>{page || <App />}</React.StrictMode>)
  );
}
