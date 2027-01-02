import { useEffect, useState, type FormEvent, type ReactNode } from "react";
import { legalReady } from "../lib/offer";
import { useOffer } from "../lib/useOffer";
import { api, ApiError, type Session } from "./api";
import { DoorScene } from "./DoorScene";

export const readSaved = (key: string) => {
  try {
    return localStorage.getItem(key) || "";
  } catch {
    return "";
  }
};
export const save = (key: string, value: string) => {
  try {
    localStorage.setItem(key, value);
  } catch {}
};
/** The invite a helper last came in with, so an expired sign-in asks for the PIN again and not for an email. */
export const INVITE = "phodee_invite";
const EMAIL = "phodee_email";

/** What Phodee makes, beside one short form on a computer; the form alone on a phone. */
export function Door({ children, back }: { children: ReactNode; back?: ReactNode }) {
  return (
    <main className="page door">
      <DoorScene />
      <div className="door-form">
        <div className="door-top">
          <a className="brand-mark" href="/" aria-label="Phodee หน้าแรก">
            Phodee<i>.</i>
          </a>
          {back}
        </div>
        {children}
      </div>
    </main>
  );
}

export function Digits(props: { label: string; value: string; bad: boolean; onChange: (v: string) => void; code?: boolean }) {
  return (
    <label className="field">
      {props.label}
      <input
        id="digits"
        className="digits"
        inputMode="numeric"
        autoComplete={props.code ? "one-time-code" : "off"}
        placeholder="••••••"
        value={props.value}
        aria-invalid={props.bad}
        aria-describedby={props.bad ? "digits-error" : undefined}
        // Pasted codes may carry spaces.
        onChange={(e) => props.onChange(e.target.value.replace(/\D/g, "").slice(0, 6))}
        autoFocus
      />
    </label>
  );
}

const StillHere = () => (
  <ul className="still">
    <li>กล้องยังต่ออยู่</li>
    <li>รูปที่ถ่ายระหว่างนี้จะขึ้นเองเมื่อเข้าระบบ</li>
    <li>การ์ดที่ทำค้างไว้ยังอยู่</li>
  </ul>
);

/** `again`: the sign-in ran out while the Studio was open; it waits behind this screen. */
export function SignIn({ onDone, again, remembered }: { onDone: (me: Session) => void; again?: boolean; remembered?: string }) {
  const legal = legalReady(useOffer());
  const [step, setStep] = useState<"back" | "email" | "code" | "expired" | "pin">(remembered && !again ? "back" : "email");
  const [email, setEmail] = useState(() => readSaved(EMAIL));
  const [code, setCode] = useState("");
  const [pin, setPin] = useState("");
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);
  const [wait, setWait] = useState(0);
  const [localCode, setLocalCode] = useState("");
  const [ready, setReady] = useState({ email: true, pin: false });
  const invite = readSaved(INVITE);

  useEffect(() => {
    api("/health")
      .then((h) => setReady({ email: h.emailLogin === true, pin: h.authConfigured === true }))
      .catch(() => {});
  }, []);

  const counting = wait > 0;
  useEffect(() => {
    if (!counting) return;
    const t = window.setInterval(() => setWait((w) => Math.max(0, w - 1)), 1000);
    return () => window.clearInterval(t);
  }, [counting]);

  const run = async (job: () => Promise<void>) => {
    setBusy(true);
    setError("");
    try {
      await job();
    } catch (err) {
      if (err instanceof ApiError && err.code === "CODE_EXPIRED") {
        setCode("");
        setStep("expired");
      } else setError((err as Error).message);
    } finally {
      setBusy(false);
    }
  };
  const finish = async () => onDone(await api<Session>("/auth/me"));

  const resume = () =>
    run(async () => {
      try {
        await api("/auth/resume", "POST");
      } catch (err) {
        if (err instanceof ApiError && err.code === "NOT_REMEMBERED") setStep("email");
        throw err;
      }
      await finish();
    });

  const sendCode = () =>
    run(async () => {
      const d = await api("/auth/code", "POST", { email });
      save(EMAIL, email.trim());
      setLocalCode(d.localCode || "");
      setWait(d.wait);
      setCode("");
      setStep("code");
    });
  const submit = (job: () => void) => (e: FormEvent) => {
    e.preventDefault();
    job();
  };
  const verify = () =>
    run(async () => {
      await api("/auth/verify", "POST", { email, code });
      await finish();
    });
  const pinLogin = () =>
    run(async () => {
      await api("/auth/login", "POST", { pin });
      await finish();
    });
  const go = (to: typeof step) => {
    setError("");
    setStep(to);
  };

  const problem = error && (
    <p className="alert" role="alert" id="digits-error">
      {error}
    </p>
  );
  const toStart = (
    <button type="button" className="door-back" onClick={() => go("email")}>
      ← ย้อนกลับ
    </button>
  );

  if (step === "back") {
    return (
      <Door back={<a className="door-back" href="/">← หน้าแรก</a>}>
        <div>
          <h1>
            ยินดี<mark>ต้อนรับกลับ</mark>
          </h1>
          <p className="mute">
            เครื่องนี้ยืนยัน <b>{remembered}</b> ไว้แล้ว ไม่ต้องขอรหัสอีก
          </p>
        </div>
        {problem}
        <button className="go next" disabled={busy} onClick={() => void resume()}>
          {busy ? "กำลังเข้า" : "เข้า Studio"}
        </button>
        <button type="button" className="txt center" onClick={() => go("email")}>
          ใช้อีเมลอื่น
        </button>
      </Door>
    );
  }

  if (step === "code") {
    return (
      <Door back={toStart}>
        <div>
          <h1>
            ใส่<mark>รหัส 6 หลัก</mark>
          </h1>
          <p className="mute">
            ส่งไปที่ <b>{email.trim()}</b> แล้ว เปิดอีเมลจากเครื่องไหนก็ได้ แล้วนำรหัสมาใส่ที่นี่
          </p>
        </div>
        {localCode && (
          <p className="local-code">
            เครื่องทดสอบ ไม่ได้ส่งอีเมลจริง รหัสคือ <b>{localCode}</b>
          </p>
        )}
        <form onSubmit={submit(verify)}>
          <Digits label="รหัส 6 หลัก" code value={code} bad={Boolean(error)} onChange={setCode} />
          {problem}
          <button className="go next" disabled={busy || code.length < 6}>
            {busy ? "กำลังตรวจ" : "ไปต่อ"}
          </button>
        </form>
        {wait > 0 ? (
          <p className="small mute center">ไม่ได้รับรหัส? ดูในกล่องสแปม หรือขอใหม่ได้ใน {wait} วินาที</p>
        ) : (
          <button type="button" className="txt center" disabled={busy} onClick={() => void sendCode()}>
            ส่งรหัสใหม่
          </button>
        )}
      </Door>
    );
  }

  if (step === "expired") {
    return (
      <Door back={toStart}>
        <div>
          <h1>
            รหัสนี้<mark>ใช้ไม่ได้แล้ว</mark>
          </h1>
          <p className="mute">
            รหัสใช้ได้ 10 นาที และใส่ผิดได้ไม่เกิน 5 ครั้ง ขอรหัสใหม่ได้เลย เราจะส่งไปที่ <b>{email.trim()}</b>
          </p>
        </div>
        {problem}
        <button className="go next" disabled={busy || wait > 0} onClick={() => void sendCode()}>
          {wait > 0 ? `ส่งรหัสใหม่ได้ใน ${wait} วินาที` : "ส่งรหัสใหม่"}
        </button>
        <button type="button" className="txt center" onClick={() => go("email")}>
          เปลี่ยนอีเมล
        </button>
      </Door>
    );
  }

  if (step === "pin") {
    return (
      <Door back={toStart}>
        <div>
          <h1>เข้าด้วยรหัสร้าน</h1>
          <p className="mute">รหัสที่ผู้ดูแลระบบตั้งไว้</p>
        </div>
        <form onSubmit={submit(pinLogin)}>
          <label className="field">
            รหัสทีมงาน
            <input id="pin" type="password" autoComplete="current-password" autoFocus value={pin} onChange={(e) => setPin(e.target.value)} />
          </label>
          {problem}
          <button className="go next" disabled={busy || pin.length < 4}>
            {busy ? "กำลังเข้า" : "เข้าใช้งาน"}
          </button>
        </form>
      </Door>
    );
  }

  return (
    <Door back={again ? undefined : <a className="door-back" href="/">← หน้าแรก</a>}>
      {again ? (
        <div>
          <h1>
            เข้าระบบ<mark>อีกครั้ง</mark>
          </h1>
          <p className="mute">หมดเวลาเข้าระบบ งานของคุณยังอยู่ครบ</p>
        </div>
      ) : (
        <div>
          <h1>
            เข้า Phodee <mark>Studio</mark>
          </h1>
          <p className="mute">
            ถ่าย คัด แต่ง และส่งงาน ในที่เดียว
            <br />
            คนใหม่เริ่มฟรี คนเดิมใช้อีเมลเดิม
          </p>
        </div>
      )}
      {again && <StillHere />}
      <form onSubmit={submit(sendCode)}>
        <label className="field">
          อีเมล
          <input
            id="email"
            type="email"
            autoComplete="email"
            placeholder="you@email.com"
            required
            value={email}
            onChange={(e) => setEmail(e.target.value)}
          />
          <span>ครั้งแรกบนเครื่องนี้ เราจะส่งรหัส 6 หลักไปที่อีเมล ครั้งต่อไปเข้าได้เลย ไม่ต้องตั้งรหัสผ่าน</span>
        </label>
        {problem}
        {!ready.email && !error && <p className="alert">ยังเปิดเข้าใช้ด้วยอีเมลไม่ได้ กรุณาลองใหม่ภายหลัง</p>}
        <button className="go next" disabled={busy || !ready.email || !email.trim()}>
          {busy ? "กำลังส่ง" : "ไปต่อ"}
        </button>
        {legal && !again && (
          <p className="small mute agree">
            เมื่อเข้าใช้ถือว่ายอมรับ <a href="/terms">ข้อตกลงการใช้งาน</a> และรับทราบ <a href="/privacy">นโยบายความเป็นส่วนตัว</a>
          </p>
        )}
      </form>
      <div className="door-more">
        {invite ? (
          <a className="txt" href={`/join/${invite}`}>
            ผู้ช่วยหน้างาน? เข้าด้วย PIN
          </a>
        ) : (
          <p className="small mute">ผู้ช่วยหน้างาน? เปิดลิงก์หรือสแกน QR ที่เจ้าของส่งให้</p>
        )}
        {ready.pin && (
          <button type="button" className="txt" onClick={() => go("pin")}>
            เข้าด้วยรหัสร้าน
          </button>
        )}
      </div>
    </Door>
  );
}

/** A helper's way in: the owner's link says which studio, the PIN says they were invited. */
export function Join({ invite, onDone, again }: { invite: string; onDone: (me: Session) => void; again?: boolean }) {
  const [studio, setStudio] = useState<string | null>(null);
  const [gone, setGone] = useState("");
  const [pin, setPin] = useState("");
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    api(`/auth/join/${encodeURIComponent(invite)}`)
      .then((d) => setStudio(d.studio))
      .catch((err) => setGone((err as Error).message));
  }, [invite]);

  const enter = async (e: FormEvent) => {
    e.preventDefault();
    setBusy(true);
    setError("");
    try {
      await api("/auth/join", "POST", { invite, pin });
      save(INVITE, invite);
      onDone(await api<Session>("/auth/me"));
    } catch (err) {
      setError((err as Error).message);
      setBusy(false);
    }
  };

  if (gone) {
    return (
      <Door back={<a className="door-back" href="/">← หน้าแรก</a>}>
        <h1>เปิดลิงก์นี้ไม่ได้</h1>
        <p className="mute">{gone}</p>
        <a className="txt" href="/studio">
          เป็นเจ้าของสตูดิโอ? เข้าใช้ที่นี่
        </a>
      </Door>
    );
  }
  if (studio === null) return null;
  return (
    <Door back={again ? undefined : <a className="door-back" href="/">← หน้าแรก</a>}>
      <div className="joining">
        <span aria-hidden="true">{Array.from(studio || "P")[0].toUpperCase()}</span>
        <p>
          <span className="small mute">คุณกำลังเข้าช่วยงานของ</span>
          <b>{studio || "เพื่อนของคุณ"}</b>
        </p>
      </div>
      <div>
        <h1>
          ใส่ <mark>PIN ผู้ช่วย</mark>
        </h1>
        <p className="mute">
          {again ? "หมดเวลาเข้าระบบ ใส่ PIN อีกครั้ง" : "ขอ PIN 6 หลักจากเจ้าของสตูดิโอ ไม่ต้องสมัครบัญชี"}
        </p>
      </div>
      {again && <StillHere />}
      <form onSubmit={(e) => void enter(e)}>
        <Digits label="PIN 6 หลัก" value={pin} bad={Boolean(error)} onChange={setPin} />
        {error && (
          <p className="alert" role="alert" id="digits-error">
            {error}
          </p>
        )}
        <button className="go next" disabled={busy || pin.length < 6}>
          {busy ? "กำลังเข้า" : "เข้าช่วยงาน"}
        </button>
      </form>
      {!again && (
        <a className="txt center" href="/studio">
          เป็นเจ้าของสตูดิโอ? เข้าใช้ที่นี่
        </a>
      )}
    </Door>
  );
}
