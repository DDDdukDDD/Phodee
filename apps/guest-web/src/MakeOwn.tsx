import { isBrand } from "./lib/guest";

/** Under every shared card and album. A free event invites whoever receives one to make their own; Signature only says
    what it was made with; on Brand there is nothing but the studio's own name. */
export const MakeOwn = ({ plan }: { plan?: string }) =>
  isBrand(plan) ? null : plan === "signature" ? (
    <p className="made-with">ทำด้วย Phodee</p>
  ) : (
    <a className="make-own" href="/#card">
      ทำการ์ดของคุณเอง
      <span>
        Phodee<i>.</i>
      </span>
    </a>
  );
