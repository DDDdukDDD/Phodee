import { lazy, Suspense } from "react";
import { CloudAlbum } from "./CloudAlbum";
import { GuestPhoto } from "./GuestPhoto";
import { Home } from "./Home";
import { LEGAL_READY } from "./lib/operator";
import { applyTheme, readTheme } from "./lib/theme";

// Guests download only the guest pages; the team tools load on their own routes.
const StudioPage = lazy(() => import("./studio/StudioPage").then((m) => ({ default: m.StudioPage })));
const JoinPage = lazy(() => import("./studio/JoinPage").then((m) => ({ default: m.JoinPage })));
const PhonePage = lazy(() => import("./studio/PhonePage").then((m) => ({ default: m.PhonePage })));
const StartPage = lazy(() => import("./StartPage").then((m) => ({ default: m.StartPage })));
const Landing = lazy(() => import("./Landing").then((m) => ({ default: m.Landing })));
const LegalPage = lazy(() => import("./LegalPage").then((m) => ({ default: m.LegalPage })));
const ManualPage = lazy(() => import("./ManualPage").then((m) => ({ default: m.ManualPage })));

const R2_PUBLIC_URL = (import.meta.env.VITE_R2_PUBLIC_URL || "").replace(/\/+$/, "");

const SAMPLE_LOOK = { title: "งานแต่ง มิ้นท์ & ต้น", dateText: "14 กุมภาพันธ์ 2027", studioCredit: "Mint Studio" };

// Team screens use the colours chosen on this device; guest pages follow the event's own colour.
if (/^\/(studio|admin|join|phone|manual|guide|start)(\/|$)/.test(window.location.pathname)) applyTheme(readTheme());
// Phodee's own pages are always Phodee blue. A real card or album keeps the look its event was given.
else if (!/^\/(p|album)\/(?!sample$)[^/]+/.test(window.location.pathname)) document.documentElement.dataset.color = "phodee";

export default function App() {
  const path = window.location.pathname;
  if (/^\/(studio|admin)(\/|$)/.test(path)) return <Suspense fallback={null}><StudioPage /></Suspense>;
  const invite = path.match(/^\/join\/([^/]+)/)?.[1];
  if (invite) return <Suspense fallback={null}><JoinPage invite={invite} /></Suspense>;
  if (/^\/phone(\/|$)/.test(path)) return <Suspense fallback={null}><PhonePage /></Suspense>;
  if (/^\/start(\/|$)/.test(path)) return <Suspense fallback={null}><StartPage /></Suspense>;
  if (/^\/(manual|guide)(\/|$)/.test(path)) return <Suspense fallback={null}><ManualPage /></Suspense>;

  const legal = path.match(/^\/(privacy|terms)\/?$/)?.[1] as "privacy" | "terms" | undefined;
  if (LEGAL_READY && legal) return <Suspense fallback={null}><LegalPage page={legal} /></Suspense>;

  const albumId = path.match(/^\/album\/([^/]+)/)?.[1];
  if (albumId) return <CloudAlbum r2PublicUrl={R2_PUBLIC_URL} eventId={albumId} />;
  const photoId = path.match(/^\/p\/([^/]+)/)?.[1];
  // The card behind the QR on the home page. Its files are part of the site, so it never expires.
  if (photoId === "sample") return <GuestPhoto r2PublicUrl="/sample-card" uuid="sample" sample={SAMPLE_LOOK} />;
  if (photoId) return <GuestPhoto r2PublicUrl={R2_PUBLIC_URL} uuid={photoId} />;
  // The front door tells studios about Phodee; guests arrive by their card's QR, or type its code at /get.
  if (path === "/" || path === "/index.html") return <Suspense fallback={null}><Landing /></Suspense>;
  return <Home fromAlbum={/^\/album\/?$/.test(path)} />;
}
