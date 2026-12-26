import type { EventKind, Photo, StudioEvent } from "./api";

interface Sample {
  url: string;
  thumb: string;
  alt: string;
}

const WEDDING: Sample[] = [
  ["backdrop_01_couple_classic.jpg", "คู่บ่าวสาวหน้าซุ้มดอกไม้"],
  ["backdrop_02_couple_heart.jpg", "คู่บ่าวสาวทำมือรูปหัวใจ"],
  ["backdrop_03_family_four.jpg", "ครอบครัวสี่คน"],
  ["backdrop_04_bridesmaids.jpg", "เจ้าสาวกับเพื่อนเจ้าสาว"],
  ["backdrop_05_groomsmen.jpg", "เจ้าบ่าวกับเพื่อนเจ้าบ่าว"],
  ["backdrop_06_besties_trio.jpg", "เพื่อนสามคน"],
].map(([file, alt]) => ({ url: `/demo-photos/${file}`, thumb: `/demo-photos/thumbs/${file}`, alt }));

/** The home page's example photos, which are small enough to be their own thumbnails. */
const examples = (id: string, what: string): Sample[] =>
  [1, 2, 3, 4].map((n) => ({ url: `/landing/${id}-${n}.jpg`, thumb: `/landing/${id}-${n}.jpg`, alt: `${what} รูปที่ ${n}` }));

/** Example photos that suit the event: a company party should not see a bride. */
export function samplesFor(kind?: EventKind): Sample[] {
  if (kind === "company") return examples("corp", "งานบริษัท");
  if (kind === "school") return examples("grad", "รับปริญญา");
  if (kind === "party" || kind === "restaurant" || kind === "other") return examples("party", "ปาร์ตี้");
  return WEDDING;
}

/** Events to play with: the real card screen, with example photos. The same looks as on the home page. */
const SAMPLES = [
  { kind: "wedding", name: "งานแต่ง", title: "มิ้นท์ & ต้น", date: "14 ก.พ. 2027", design: "garden-strip", card: "/cards/wedding.jpg" },
  { kind: "school", name: "รับปริญญา", title: "บัณฑิต 2027", date: "12 มี.ค. 2027", design: "scrap-strip", card: "/cards/grad.jpg" },
  { kind: "company", name: "งานบริษัท", title: "ปีใหม่ 2027", date: "8 ม.ค. 2027", design: "film-strip", card: "/cards/corp.jpg" },
  { kind: "party", name: "ปาร์ตี้", title: "HBD ข้าวหอม", date: "5 มิ.ย. 2027", design: "pop-strip", card: "/cards/party.jpg" },
] as const;
export type SampleKind = (typeof SAMPLES)[number]["kind"];

/** The example closest to the person's own event. */
export const sampleKindOf = (kind?: EventKind): SampleKind => SAMPLES.find((s) => s.kind === kind)?.kind ?? (kind === "wedding" ? "wedding" : "party");

/** Lives in this page only: nothing about it is ever sent to the server or kept. */
const PREFIX = "sample-";
export const isSample = (eventId: string) => eventId.startsWith(PREFIX);

export function sampleEvent(kind: SampleKind): StudioEvent {
  const s = SAMPLES.find((x) => x.kind === kind)!;
  return {
    id: PREFIX + kind,
    name: s.name,
    dateText: s.date,
    studioCredit: "",
    themeAccent: "#0C4369",
    templateId: s.design,
    folders: [],
    activeFolder: "",
    shareAll: false,
    title: s.title,
    subtitle: s.date,
    footerText: "ขอบคุณที่มาร่วมงาน",
    watermarkEnabled: false,
    retentionDays: 0,
    expiresAt: null,
    archivedAt: null,
    coverUrl: null,
    plan: "trial",
    kind,
  };
}

/** The example photos in the shape of an event's own list. */
export function samplePhotos(kind: SampleKind) {
  const createdAt = new Date().toISOString();
  const items: Photo[] = samplesFor(kind).map((s, i) => ({ id: `${PREFIX}${kind}-${i}`, folder: "", filename: s.alt, url: s.url, thumbUrl: s.thumb, share: "", createdAt }));
  const nothing = async () => {};
  return { items, total: items.length, next: null, offline: false, loaded: true, refresh: nothing, loadMore: nothing, change: () => {} };
}

/** One finished card for each kind of event; a tap opens it to be played with. */
export function SampleTiles({ onTry }: { onTry: (kind: SampleKind) => void }) {
  return (
    <section className="s-samples" aria-label="งานตัวอย่าง">
      <h2>ลองเล่นกับงานตัวอย่าง</h2>
      <div>
        {SAMPLES.map((s) => (
          <button key={s.kind} type="button" onClick={() => onTry(s.kind)}>
            <img src={s.card} alt="" />
            <b>{s.name}</b>
          </button>
        ))}
      </div>
      <p>เปลี่ยนแบบ สี และข้อความได้ ไม่นับในรูปฟรี</p>
    </section>
  );
}

/** Switches between the examples without leaving the card. */
export function SampleKinds({ value, onChange }: { value: SampleKind; onChange: (kind: SampleKind) => void }) {
  return (
    <div className="s-chips" role="group" aria-label="ประเภทงานตัวอย่าง">
      {SAMPLES.map((s) => (
        <button key={s.kind} type="button" aria-pressed={s.kind === value} onClick={() => onChange(s.kind)}>
          {s.name}
        </button>
      ))}
    </div>
  );
}
