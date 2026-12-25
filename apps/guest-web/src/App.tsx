import { lazy, Suspense } from "react";
import { CloudAlbum } from "./CloudAlbum";
import { GuestPhoto } from "./GuestPhoto";
import { Home } from "./Home";
import { applyTheme, readTheme } from "./lib/theme";

// Guests download only the guest pages; the team tools load on their own routes.
const StudioPage = lazy(() => import("./studio/StudioPage").then((m) => ({ default: m.StudioPage })));
const StartPage = lazy(() => import("./StartPage").then((m) => ({ default: m.StartPage })));
const Landing = lazy(() => import("./Landing").then((m) => ({ default: m.Landing })));
const ManualPage = lazy(() => import("./ManualPage").then((m) => ({ default: m.ManualPage })));

const R2_PUBLIC_URL = (import.meta.env.VITE_R2_PUBLIC_URL || "").replace(/\/+$/, "");

// Team screens use the colours chosen on this device; guest pages follow the event's own colour.
if (/^\/(studio|admin|manual|guide|start)(\/|$)/.test(window.location.pathname)) applyTheme(readTheme());

export default function App() {
  const path = window.location.pathname;
  if (/^\/(studio|admin)(\/|$)/.test(path)) return <Suspense fallback={null}><StudioPage /></Suspense>;
  if (/^\/start(\/|$)/.test(path)) return <Suspense fallback={null}><StartPage /></Suspense>;
  if (/^\/(manual|guide)(\/|$)/.test(path)) return <Suspense fallback={null}><ManualPage /></Suspense>;

  const albumId = path.match(/^\/album\/([^/]+)/)?.[1];
  if (albumId) return <CloudAlbum r2PublicUrl={R2_PUBLIC_URL} eventId={albumId} />;
  const photoId = path.match(/^\/p\/([^/]+)/)?.[1];
  if (photoId) return <GuestPhoto r2PublicUrl={R2_PUBLIC_URL} uuid={photoId} />;
  // The front door tells studios about Phodee; guests arrive by their card's QR, or type its code at /get.
  if (path === "/" || path === "/index.html") return <Suspense fallback={null}><Landing /></Suspense>;
  return <Home fromAlbum={/^\/album\/?$/.test(path)} />;
}
