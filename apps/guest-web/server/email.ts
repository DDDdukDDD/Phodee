// Email sent through Resend: sign-in codes, and notices to the person who runs Phodee. The key lives in Cloudflare as a secret, never in the code.

/** Needs phodee.com verified in Resend. */
const FROM = "Phodee <login@phodee.com>";
const TIMEOUT_MS = 8000;

/** `address`: this email cannot receive. `later`: the sending quota is used up. `again`: worth another try now. */
export class EmailError extends Error {
  constructor(
    readonly kind: "address" | "later" | "again",
    detail: string,
  ) {
    super(detail);
  }
}

export interface Notice {
  subject: string;
  text: string;
  html?: string;
}

export function codeEmail(code: string): Notice {
  const text = [
    `รหัสเข้าใช้ Phodee ของคุณคือ ${code}`,
    "",
    "ใส่รหัสนี้ในหน้าที่เปิดค้างไว้ ใช้ได้ 10 นาที และใช้ได้ครั้งเดียว",
    "",
    "ถ้าคุณไม่ได้ขอรหัสนี้ ไม่ต้องทำอะไร และอย่าส่งรหัสให้ใคร ทีมงาน Phodee จะไม่ขอรหัสจากคุณ",
  ].join("\n");
  const font = "font-family:'Leelawadee UI',Thonburi,'Noto Sans Thai',Tahoma,Arial,sans-serif";
  const html = `<!doctype html>
<html lang="th">
<head><meta charset="utf-8"><meta name="viewport" content="width=device-width"><title>รหัสเข้าใช้ Phodee</title></head>
<body style="margin:0;padding:0;background:#F4F7FB">
<table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="background:#F4F7FB"><tr><td align="center" style="padding:32px 16px">
<table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="max-width:480px;background:#FFFFFF;border-radius:20px"><tr><td style="padding:32px 28px;${font};color:#0B1B2B">
<p style="margin:0 0 24px;font-size:24px;font-weight:700;line-height:1.3">Phodee<span style="color:#F2B705">.</span></p>
<h1 style="margin:0 0 16px;font-size:22px;font-weight:700;line-height:1.5">รหัสเข้าใช้ของคุณ</h1>
<p style="margin:0 0 20px;padding:18px 8px;border-radius:14px;background:#FFF3C4;text-align:center;font-family:Consolas,Menlo,monospace;font-size:36px;font-weight:700;letter-spacing:8px;line-height:1.3;color:#0B1B2B">${code}</p>
<p style="margin:0 0 20px;font-size:16px;line-height:1.7">ใส่รหัสนี้ในหน้าที่เปิดค้างไว้ ใช้ได้ 10 นาที และใช้ได้ครั้งเดียว</p>
<p style="margin:0;padding-top:18px;border-top:1px solid #D9E2EC;font-size:14px;line-height:1.7;color:#4B5B6B">ถ้าคุณไม่ได้ขอรหัสนี้ ไม่ต้องทำอะไร และอย่าส่งรหัสให้ใคร ทีมงาน Phodee จะไม่ขอรหัสจากคุณ</p>
</td></tr></table>
</td></tr></table>
</body>
</html>`;
  return { subject: `${code} คือรหัสเข้าใช้ Phodee`, text, html };
}

async function attempt(key: string, once: string, body: string): Promise<EmailError | null> {
  let res: Response;
  try {
    res = await fetch("https://api.resend.com/emails", {
      method: "POST",
      headers: { Authorization: `Bearer ${key}`, "Content-Type": "application/json", "Idempotency-Key": once },
      body,
      signal: AbortSignal.timeout(TIMEOUT_MS),
    });
  } catch (err) {
    return new EmailError("again", `no answer (${(err as Error)?.name})`);
  }
  if (res.ok) return null;
  // Only the error's name is kept: its message can contain the person's address.
  const { name } = ((await res.json().catch(() => null)) || {}) as { name?: string };
  const detail = `${res.status} ${name || ""}`.trim();
  if (res.status === 422) return new EmailError("address", detail);
  if (name === "daily_quota_exceeded" || name === "monthly_quota_exceeded") return new EmailError("later", detail);
  return new EmailError(res.status === 429 || res.status === 409 || res.status >= 500 ? "again" : "later", detail);
}

/** Undefined until a key is set, which is what keeps email sign-in closed. */
export function mailSender(key: string | undefined): ((to: string, notice: Notice) => Promise<void>) | undefined {
  const secret = (key || "").trim();
  if (!secret) return undefined;
  return async (to, notice) => {
    const once = crypto.randomUUID();
    const body = JSON.stringify({ from: FROM, to: [to], ...notice });
    let failed = await attempt(secret, once, body);
    if (failed?.kind === "again") {
      await new Promise((r) => setTimeout(r, 600));
      // The same key both times, so a first try that did get through is not sent twice.
      failed = await attempt(secret, once, body);
    }
    if (failed) throw failed;
  };
}
