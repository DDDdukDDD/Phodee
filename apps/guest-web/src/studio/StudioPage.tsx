import { useCallback, useEffect, useRef, useState } from "react";
import { api, MAIN_STUDIO, SIGNED_OUT, type Session } from "./api";
import { SIGNED_IN } from "../lib/signed-in";
import { Dialog } from "./Dialog";
import { Flow } from "./flow/Flow";
import { useStudioLook } from "./flow/look";
import { SetupPage } from "./flow/SetupPage";
import { Door, INVITE, Join, readSaved, save, SignIn } from "./SignIn";
import "./studio.css";

/** The first page after signing up, in the Studio's own look. */
function Begin({ onDone }: { onDone: (name: string, logoUrl?: string | null) => void }) {
  const [look] = useStudioLook();
  return (
    <div className="flv" data-bg={look.bg} data-btn={look.btn}>
      <div className="fl">
        <SetupPage onDone={onDone} />
      </div>
    </div>
  );
}

export function StudioPage() {
  const [me, setMe] = useState<Session | null | undefined>(undefined);
  // When the sign-in runs out mid-event, it is asked for again over the Studio rather than in its place,
  // so the camera keeps its folder and the card keeps its frame. Signing out on purpose clears it.
  const [expired, setExpired] = useState(false);
  // Goes up at every sign-in and sign-out: what was asked during an earlier one says nothing about this one.
  const visit = useRef(0);
  const [remembered, setRemembered] = useState("");
  // Not reaching the server is not the same as being signed out, so it must not ask for an email.
  const [lost, setLost] = useState(false);
  const [leaving, setLeaving] = useState(false);
  const check = useCallback(async () => {
    setLost(false);
    for (let i = 0; ; i++) {
      try {
        const d = await api("/auth/me");
        setRemembered(d.remembered || "");
        return setMe(d.authenticated ? d : null);
      } catch {
        if (i === 2) return setLost(true);
        await new Promise((r) => window.setTimeout(r, 700 * (i + 1)));
      }
    }
  }, []);
  // The home page says "เข้า Studio" where someone is already signed in.
  useEffect(() => {
    if (me !== undefined) save(SIGNED_IN, me ? "1" : "");
  }, [me]);
  const leave = (remember: boolean) =>
    void api("/auth/logout", "POST", { remember })
      .catch(() => {})
      .finally(() => {
        visit.current++;
        setLeaving(false);
        setExpired(false);
        window.history.replaceState(null, "", window.location.pathname);
        setMe(undefined);
        void check();
      });
  useEffect(() => {
    document.title = "Phodee Studio";
    void check();
    // An answer to an older request may arrive after signing out and back in, so ask before believing it.
    let asking = false;
    const out = async () => {
      if (asking) return;
      asking = true;
      const during = visit.current;
      try {
        const d = await api("/auth/me");
        if (visit.current === during) setExpired(!d.authenticated);
      } catch {
        // No connection: the next refused request asks again.
      } finally {
        asking = false;
      }
    };
    window.addEventListener(SIGNED_OUT, out);
    return () => window.removeEventListener(SIGNED_OUT, out);
  }, []);

  if (me === undefined) {
    return lost ? (
      <Door>
        <div>
          <h1>
            ต่อเน็ต<mark>ไม่ได้</mark>
          </h1>
          <p className="mute">คุณยังไม่ได้ออกจากระบบ ตรวจอินเทอร์เน็ตแล้วลองใหม่</p>
        </div>
        <button className="go next" onClick={() => void check()}>
          ลองใหม่
        </button>
      </Door>
    ) : null;
  }
  const enter = (next: Session) => {
    visit.current++;
    setExpired(false);
    setMe(next);
    // The name, logo and team come with the full answer.
    void check();
  };
  if (!me) return <SignIn key={remembered} remembered={remembered} onDone={enter} />;
  if (me.needsSetup && me.role === "owner") {
    return (
      <Begin
        onDone={(studioName, logoUrl) => {
          window.location.hash = "home";
          setMe({ ...me, studioName, logoUrl, needsSetup: false });
        }}
      />
    );
  }
  const back = (next: Session) => {
    // Someone else's sign-in must not open onto the photos of the studio waiting behind.
    if (next.studioId !== me.studioId || next.role !== me.role || next.member?.id !== me.member?.id) return window.location.reload();
    setExpired(false);
  };
  const invite = me.role === "staff" ? readSaved(INVITE) : "";
  return (
    <>
      <div style={{ display: expired ? "none" : "contents" }}>
        <Flow
          me={me}
          onMe={(part) => setMe({ ...me, ...part })}
          onSignOut={() => (me.role === "owner" && me.studioId !== MAIN_STUDIO ? setLeaving(true) : leave(false))}
          onSignedOut={() => leave(false)}
        />
      </div>
      {leaving && (
        <Dialog title="ออกจากระบบ" onClose={() => setLeaving(false)}>
          <div className="stack">
            <p>ถ้าเป็นเครื่องของคุณเอง ให้จำไว้ ครั้งหน้ากดเข้าได้เลยโดยไม่ต้องขอรหัส คนอื่นที่ใช้เครื่องนี้ก็กดเข้าได้เช่นกัน</p>
            <button type="button" className="go" onClick={() => leave(true)}>
              ออก และจำเครื่องนี้ไว้
            </button>
            <button type="button" className="go quiet" onClick={() => leave(false)}>
              ออก และลืมเครื่องนี้
            </button>
          </div>
        </Dialog>
      )}
      {expired && (invite ? <Join again invite={invite} onDone={back} /> : <SignIn again onDone={back} />)}
    </>
  );
}
