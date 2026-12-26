import { useEffect, useState } from "react";
import { api } from "./api";
import { Invite } from "./Invite";

const size = (n: number) =>
  n < 1e8 ? `${(n / 1048576).toFixed(0)} MB` : `${(n / 1073741824).toFixed(1)} GB`;

export interface Health {
  privateBucketBound?: boolean;
  bridgeConfigured?: boolean;
}

export function SettingsPane(props: {
  health: Health | null;
  /** The studio that runs the site itself, with the print laptop and the file tools. */
  main: boolean;
  onRenamed: (name: string) => void;
  eventId?: string;
  onDemo: () => Promise<void>;
  onSignOut: () => void;
  notify: (m: string) => void;
}) {
  const { health } = props;
  const [stats, setStats] = useState<{ usedBytes: number; quotaBytes: number; quotaPct: number } | null>(null);
  const [busy, setBusy] = useState("");
  const [inviting, setInviting] = useState(false);

  const [studio, setStudio] = useState<{ name: string; bookingUrl: string } | null>(null);
  const [saved, setSaved] = useState("");
  useEffect(() => {
    api("/admin/stats").then(setStats).catch(() => {});
    api("/admin/studio")
      .then((d) => {
        setStudio(d);
        setSaved(JSON.stringify(d));
      })
      .catch(() => {});
  }, []);

  const saveStudio = async () => {
    if (!studio) return;
    const d = await api("/admin/studio", "PATCH", studio);
    setStudio(d);
    setSaved(JSON.stringify(d));
    props.onRenamed(d.name);
    props.notify("บันทึกแล้ว");
  };

  const run = async (label: string, job: () => Promise<void>) => {
    setBusy(label);
    try {
      await job();
    } catch (err) {
      props.notify((err as Error).message);
    } finally {
      setBusy("");
    }
  };

  const movePrivate = async () => {
    let after = "";
    let moved = 0;
    for (;;) {
      const d = await api(`/admin/move-private?after=${encodeURIComponent(after)}`, "POST");
      moved += d.moved;
      if (!d.next) break;
      after = d.next;
    }
    props.notify(moved ? `ย้าย ${moved} ไฟล์แล้ว` : "ไม่มีไฟล์ที่ต้องย้าย");
  };

  return (
    <div className="pane">
      <h1>ชื่อและทีมงาน</h1>
      <div className="system">
        {studio && (
          <section className="wide studio-card">
            <h3>ชื่อที่คนรับรูปเห็น</h3>
            <p className="small mute">ใช้ชื่อตัวเอง ชื่อทีม หรือชื่อร้านก็ได้ ส่วนปุ่มติดต่อขึ้นใต้รูปในแพ็ก Brand และงานบริษัท</p>
            <form
              className="two"
              onSubmit={(e) => {
                e.preventDefault();
                void run("studio", saveStudio);
              }}
            >
              <label className="field">
                ชื่อ
                <input
                  id="studio-name"
                  maxLength={80}
                  required
                  value={studio.name}
                  onChange={(e) => setStudio({ ...studio, name: e.target.value })}
                />
              </label>
              <label className="field">
                ลิงก์ติดต่อ (LINE, Instagram หรือเว็บ)
                <input
                  id="studio-booking"
                  maxLength={200}
                  placeholder="https://lin.ee/..."
                  value={studio.bookingUrl}
                  onChange={(e) => setStudio({ ...studio, bookingUrl: e.target.value })}
                />
              </label>
              <button className="go fit" disabled={Boolean(busy) || saved === JSON.stringify(studio)}>
                {busy === "studio" ? "กำลังบันทึก" : "บันทึก"}
              </button>
            </form>
          </section>
        )}
        <section>
          <h3>ทีมงาน</h3>
          <p>ผู้ช่วยเข้าด้วยลิงก์และ PIN ทำการ์ดได้ แต่แก้หรือลบงานไม่ได้</p>
          <button className="txt" onClick={() => setInviting(true)}>
            เชิญผู้ช่วย หรือเปลี่ยน PIN
          </button>
          {inviting && <Invite onClose={() => setInviting(false)} />}
        </section>
        <section>
          <h3>เครื่องที่เข้าอยู่</h3>
          <p>เครื่องที่ใช้ประจำจะจำไว้ 90 วันนับจากครั้งล่าสุดที่เข้า มือถือหายหรือเคยเข้าในเครื่องคนอื่น ออกทุกเครื่องได้ที่นี่</p>
          <button
            className="txt"
            disabled={Boolean(busy)}
            onClick={() =>
              void run("out", async () => {
                await api("/auth/logout-all", "POST");
                props.onSignOut();
              })
            }
          >
            {busy === "out" ? "กำลังออก" : "ออกจากระบบทุกเครื่อง"}
          </button>
          <p className="small mute">รวมเครื่องนี้ด้วย ส่วนผู้ช่วย ให้เปลี่ยน PIN ที่ “ทีมงาน”</p>
        </section>
        {health && (
          <section>
            <h3>รูปต้นฉบับ</h3>
            {health.privateBucketBound === false && props.main ? (
              <p>
                <span className="bad">ยังไม่เป็นส่วนตัว</span> ใครได้ลิงก์ไฟล์ไปจะเปิดได้ทันที
                สร้างที่เก็บส่วนตัวตามขั้นที่ 5 ใน CLOUD_STUDIO_SETUP.md แล้วกลับมาย้ายไฟล์ที่นี่
              </p>
            ) : (
              <>
                <p>อยู่ในที่เก็บส่วนตัว เปิดได้เฉพาะทีมงาน</p>
                {props.main && (
                  <button className="txt" disabled={Boolean(busy)} onClick={() => void run("move", movePrivate)}>
                    {busy === "move" ? "กำลังย้าย อย่าปิดหน้านี้" : "ย้ายไฟล์เก่าเข้าที่เก็บส่วนตัว"}
                  </button>
                )}
              </>
            )}
          </section>
        )}
        {stats && (
          <section>
            <h3>พื้นที่เก็บรูป</h3>
            <p className={props.main && stats.quotaPct >= 80 ? "bad" : undefined}>
              ใช้ไป {size(stats.usedBytes)}
              {props.main && ` จากโควตาฟรี ${size(stats.quotaBytes)}`}
            </p>
          </section>
        )}
        <section>
          <h3>ช่วยเหลือ</h3>
          <div className="links">
            <a className="txt" href={props.main ? "/manual?laptop=1" : "/manual"} target="_blank" rel="noreferrer">
              คู่มือ
            </a>
            <button className="txt" disabled={Boolean(busy)} onClick={() => void run("demo", props.onDemo)}>
              {busy === "demo" ? "กำลังเตรียม" : "เปิดงานตัวอย่าง 30 รูป"}
            </button>
          </div>
        </section>
        <section className="wide">
          <h3>เครื่องพิมพ์และกล้องที่หน้างาน</h3>
          {props.main ? (
          <>
          <p>
            {health?.bridgeConfigured ? "ใส่" : "ตั้ง BRIDGE_KEY บน Cloudflare ก่อน แล้วใส่"} 3
            บรรทัดนี้ในไฟล์ .env บนโน้ตบุ๊กที่ต่อเครื่องพิมพ์ จากนั้นเปิด START_STUDIO.bat
          </p>
          <pre>{`CLOUD_BRIDGE_URL=${window.location.origin}
CLOUD_BRIDGE_KEY=<ค่าเดียวกับ BRIDGE_KEY บน Cloudflare>
CLOUD_BRIDGE_EVENT_ID=${props.eventId || "<รหัสงาน>"}`}</pre>
          </>
          ) : (
            <p>ต่อกล้องได้จากหน้า “งาน” ส่วนเครื่องพิมพ์ยังไม่เปิดให้ใช้กับบัญชีใหม่</p>
          )}
        </section>
      </div>
    </div>
  );
}
