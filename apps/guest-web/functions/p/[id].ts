import { guestTitle } from "../../src/lib/unnamed";

interface Env {
  DB?: any;
  R2_PUBLIC_URL?: string;
  VITE_R2_PUBLIC_URL?: string;
}

const esc = (s: string) => s.replace(/&/g, "&amp;").replace(/"/g, "&quot;").replace(/</g, "&lt;").replace(/>/g, "&gt;");

/** A card's link shows the card itself when pasted in LINE, Facebook and other chats. Making the preview is not counted as a guest opening it. */
export async function onRequest(context: { request: Request; env: Env; params: { id?: string | string[] }; next: () => Promise<Response> }): Promise<Response> {
  const { env, request } = context;
  const page = await context.next();
  const id = String(context.params.id || "");
  if (page.status !== 200 || !page.headers.get("content-type")?.includes("text/html") || !/^[\w-]{4,64}$/.test(id)) return page;
  let row: any = null;
  try {
    row = await env.DB?.prepare(
      `SELECT s.strip_r2_key AS k, e.name, e.title, e.show_custom_text, e.date_text FROM strips s JOIN events e ON e.id = s.event_id
       WHERE s.uuid = ? AND s.deleted_at IS NULL AND e.archived_at IS NULL AND (e.expires_at IS NULL OR e.expires_at = '' OR e.expires_at >= ?)`
    )
      .bind(id, new Date().toISOString())
      .first();
  } catch {
    // The page matters more than its preview.
  }
  const base = (env.R2_PUBLIC_URL || env.VITE_R2_PUBLIC_URL || "").replace(/\/+$/, "");
  if (!row?.k || !base || String(row.k).startsWith("static:")) return page;
  const title = esc(guestTitle(String(row.name || ""), row.show_custom_text ? String(row.title || "") : ""));
  const image = esc(new URL(`${base}/${row.k}`, request.url).href);
  const tags = `
    <meta property="og:type" content="website" />
    <meta property="og:title" content="${title}" />
    <meta property="og:description" content="${esc(String(row.date_text || "แตะเพื่อดูและบันทึกรูป"))}" />
    <meta property="og:image" content="${image}" />
    <meta name="twitter:card" content="summary_large_image" />
  `;
  // Written by a function, so a title with "$&" in it stays as typed.
  const html = (await page.text()).replace(/<title>.*?<\/title>/, () => `<title>${title}</title>`).replace("</head>", () => `${tags}</head>`);
  const headers = new Headers(page.headers);
  headers.delete("content-length");
  // The same page file gives every card the same mark, though each now has its own preview.
  headers.delete("etag");
  headers.set("X-Robots-Tag", "noindex");
  return new Response(html, { status: 200, headers });
}
