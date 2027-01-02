import { lazy, Suspense, type ReactNode } from "react";
import { CloudAlbum } from "./CloudAlbum";
import { GuestPhoto } from "./GuestPhoto";
import { Home } from "./Home";
import { LEGAL_READY } from "./lib/operator";
import { applyTheme, readTheme } from "./lib/theme";

// Guests download only the guest pages; the team tools load on their own routes.
const StudioPage = lazy(() => import("./studio/StudioPage").then((m) => ({ default: m.StudioPage })));
const JoinPage = lazy(() => import("./studio/JoinPage").then((m) => ({ default: m.JoinPage })));
const CrewPage = lazy(() => import("./studio/flow/CrewPage").then((m) => ({ default: m.CrewPage })));
const PhonePage = lazy(() => import("./studio/PhonePage").then((m) => ({ default: m.PhonePage })));
const StartPage = lazy(() => import("./StartPage").then((m) => ({ default: m.StartPage })));
const LegalPage = lazy(() => import("./LegalPage").then((m) => ({ default: m.LegalPage })));

const R2_PUBLIC_URL = (import.meta.env.VITE_R2_PUBLIC_URL || "").replace(/\/+$/, "");

const SAMPLE_LOOK = { title: "งานแต่ง มิ้นท์ & ต้น", dateText: "14 กุมภาพันธ์ 2027", studioCredit: "Mint Studio" };

// Team screens use the colours chosen on this device; guest pages follow the event's own colour.
if (/^\/(studio|admin|join|phone|manual|guide|start)(\/|$)/.test(window.location.pathname)) applyTheme(readTheme());
// Everything else has the Phodee look; a card or album adds the colour of its event (lib/guest.ts).
else document.documentElement.dataset.color = "phodee";

/** The two pages whose words are already in the file the server sends (vite.config.ts). They are fetched before
    drawing starts, so what the visitor is reading is never blanked. */
export async function publicPage(path: string): Promise<ReactNode> {
  if (path === "/" || path === "/index.html") {
    const { Landing } = await import("./Landing");
    return <Landing />;
  }
  if (/^\/(manual|guide)(\/|$)/.test(path)) {
    // The laptop's manual is about printing and work without internet.
    if (new URLSearchParams(window.location.search).has("laptop")) {
      const { ManualPage } = await import("./ManualPage");
      return <ManualPage laptop />;
    }
    const { Guide } = await import("./Guide");
    return <Guide />;
  }
  return null;
}

export default function App() {
  const path = window.location.pathname;
  if (/^\/(studio|admin)(\/|$)/.test(path)) return <Suspense fallback={null}><StudioPage /></Suspense>;
  const invite = path.match(/^\/join\/([^/]+)/)?.[1];
  if (invite) return <Suspense fallback={null}><JoinPage invite={invite} /></Suspense>;
  const crew = path.match(/^\/crew\/([a-f0-9]{24})/)?.[1];
  if (crew) return <Suspense fallback={null}><CrewPage code={crew} /></Suspense>;
  if (/^\/phone(\/|$)/.test(path)) return <Suspense fallback={null}><PhonePage /></Suspense>;
  if (/^\/start(\/|$)/.test(path)) return <Suspense fallback={null}><StartPage /></Suspense>;

  const legal = path.match(/^\/(privacy|terms)\/?$/)?.[1] as "privacy" | "terms" | undefined;
  if (LEGAL_READY && legal) return <Suspense fallback={null}><LegalPage page={legal} /></Suspense>;

  const albumId = path.match(/^\/album\/([^/]+)/)?.[1];
  if (albumId) return <CloudAlbum r2PublicUrl={R2_PUBLIC_URL} eventId={albumId} />;
  const photoId = path.match(/^\/p\/([^/]+)/)?.[1];
  // The card behind the QR on the home page. Its files are part of the site, so it never expires.
  if (photoId === "sample") return <GuestPhoto r2PublicUrl="/sample-card" uuid="sample" sample={SAMPLE_LOOK} />;
  if (photoId) return <GuestPhoto r2PublicUrl={R2_PUBLIC_URL} uuid={photoId} />;
  // The front door ("/") tells people about Phodee; guests arrive by their card's QR, or type its code at /get.
  return <Home fromAlbum={/^\/album\/?$/.test(path)} />;
}
