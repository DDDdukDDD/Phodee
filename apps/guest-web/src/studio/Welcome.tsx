import { useEffect, useState } from "react";
import { forgetTried, readTried } from "../lib/tried";
import { keepStyle, ownStyle } from "./cardStyle";
import { api, ApiError } from "./api";
import { Door } from "./SignIn";

let making: Promise<string> | null = null;
/** Makes the first event, from what was tried on the home page if anything was. Asked once, however often the screen is drawn. */
function firstEvent(): Promise<string> {
  making ??= (async () => {
    try {
      const tried = readTried();
      const d = await api("/setup", "POST", tried || {});
      if (tried?.paper) keepStyle(d.event, { ...ownStyle(d.event), paper: tried.paper });
      forgetTried();
      return d.studioName as string;
    } catch (err) {
      // Another tab was quicker.
      if (err instanceof ApiError && err.code === "SETUP_DONE") return "";
      throw err;
    } finally {
      making = null;
    }
  })();
  return making;
}

/** Nothing to fill in after signing in: the first event is made, and the Studio opens on it. */
export function Begin({ onDone }: { onDone: (studioName: string) => void }) {
  const [error, setError] = useState("");
  const go = () => {
    setError("");
    firstEvent().then(onDone, (err) => setError((err as Error).message));
  };
  useEffect(go, []);
  return (
    <Door>
      <h1>{error ? "เปิด Studio ไม่สำเร็จ" : "กำลังเปิด Studio"}</h1>
      {error && (
        <>
          <p className="alert" role="alert">
            {error}
          </p>
          <button className="go next" onClick={go}>
            ลองอีกครั้ง
          </button>
        </>
      )}
    </Door>
  );
}
