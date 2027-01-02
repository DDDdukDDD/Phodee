import { useEffect, useRef, useState } from "react";
import { api } from "./api";
import { Door } from "./SignIn";

/** Where a phone lands after scanning the QR on the computer: signs it in, then straight to taking photos. */
export function PhonePage() {
  const [error, setError] = useState("");
  const begun = useRef(false);
  useEffect(() => {
    document.title = "ต่อมือถือ | Phodee";
    // The code works once, so it is sent once.
    if (begun.current) return;
    begun.current = true;
    const [code, duty = ""] = window.location.hash.slice(1).split(".");
    // The code is spent now; it need not stay in the address bar or the history.
    window.history.replaceState(null, "", "/phone");
    api("/auth/phone", "POST", { code })
      .then((d) => {
        window.location.replace(`/studio#e/${d.eventId}/${/^[a-z]+$/.test(duty) ? duty : "team"}`);
      })
      .catch((err) => setError((err as Error).message));
  }, []);
  return (
    <Door back={error ? <a className="door-back" href="/">← หน้าแรก</a> : undefined}>
      <div>
        <h1>{error ? "ต่อมือถือไม่สำเร็จ" : "กำลังต่อมือถือ"}</h1>
        <p className={error ? undefined : "mute"} role={error ? "alert" : "status"}>
          {error || "รอสักครู่"}
        </p>
      </div>
      {error && (
        <a className="go" href="/studio">
          ไปหน้าเข้าระบบ
        </a>
      )}
    </Door>
  );
}
