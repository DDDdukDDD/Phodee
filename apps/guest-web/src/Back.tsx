/** Where the visitor came from, when it is a page worth going back to; the home page otherwise.
    Only a few pages count, so two pages that link to each other never send people in circles. */
function cameFrom(also?: string): { href: string; label: string } {
  try {
    // Written into the page file while building, where there is no browser: the catch below answers.
    const from = new URL(document.referrer);
    if (from.origin === window.location.origin && from.pathname !== window.location.pathname) {
      const href = from.pathname + from.search;
      if (/^\/studio\/?$/.test(from.pathname)) return { href, label: "กลับ Studio" };
      if (/^\/p\/[^/]+$/.test(from.pathname)) return { href, label: "กลับรูปของฉัน" };
      if (/^\/album\/[^/]+$/.test(from.pathname)) return { href, label: "กลับอัลบั้ม" };
      if (also && from.pathname === also) return { href, label: "ย้อนกลับ" };
    }
  } catch {}
  return { href: "/", label: "หน้าแรก" };
}

/** The way back, at the top of every page that is not reached by a guest's QR. `to` fixes the target. */
export function Back({ to, label, also, logo }: { to?: string; label?: string; also?: string; logo?: boolean }) {
  const target = to ? { href: to, label: label || "ย้อนกลับ" } : cameFrom(also);
  return (
    <div className="back-bar no-print">
      {logo && (
        <a className="brand-mark" href="/" aria-label="Phodee หน้าแรก">
          Phodee<i>.</i>
        </a>
      )}
      <a className="door-back" href={target.href}>
        ← {target.label}
      </a>
    </div>
  );
}
