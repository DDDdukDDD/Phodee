import { lineLink } from "../../lib/offer";
import { useOffer } from "../../lib/useOffer";
import { Sheet } from "./parts";
import { TIPS } from "./tips";

/** The quick answers first, a person second. The LINE button appears once Phodee's LINE account is set on the admin page. */
export function Help({ eventName, onClose }: { eventName?: string; onClose: () => void }) {
  const { line } = useOffer();
  return (
    <Sheet label="ขอความช่วยเหลือ" onClose={onClose}>
      <div className="stack hlp">
        <div className="ch">
          <h2>ติดตรงไหน</h2>
          <button type="button" className="pill" onClick={onClose}>ปิด</button>
        </div>
        {TIPS.map((t) => (
          <section key={t.id}>
            <h3>{t.name}</h3>
            {t.rows.map(([q, a]) => (
              <details key={q}>
                <summary>{q}</summary>
                <p>{a}</p>
              </details>
            ))}
          </section>
        ))}
        {line ? (
          <>
            <a className="go wide" href={lineLink(line)} target="_blank" rel="noreferrer">ทักทีม Phodee ทาง LINE</a>
            <a className="pill wide" href="/manual" target="_blank" rel="noreferrer">เปิดคู่มือ</a>
            {eventName && <p className="mute sm">บอกชื่องาน “{eventName}” แล้วส่งภาพหน้าจอมา จะช่วยได้เร็วขึ้น</p>}
          </>
        ) : (
          <a className="go wide" href="/manual" target="_blank" rel="noreferrer">เปิดคู่มือ</a>
        )}
      </div>
    </Sheet>
  );
}
