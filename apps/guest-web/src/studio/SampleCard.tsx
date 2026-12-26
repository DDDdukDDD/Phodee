import { useEffect, useState } from "react";
import { DEFAULT_CLOUD_LAB, previewCard } from "../lib/canvasComposer";
import { getCloudTemplate } from "../lib/templates";
import { cardTitle } from "../lib/unnamed";
import type { EventKind, StudioEvent } from "./api";
import { savedStyle } from "./cardStyle";

export interface Sample {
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

/** Before the first photo: this event's own card with example photos, and what a guest will hold. */
export function SampleCard({ event }: { event: StudioEvent }) {
  const [card, setCard] = useState("");
  const title = cardTitle(event.name, event.title);
  const subtitle = event.subtitle || event.dateText;
  const { kind, footerText, themeAccent, logoCardUrl } = event;
  const { templateId, paper } = savedStyle(event);
  const credit = event.watermarkEnabled ? event.studioCredit : "";
  useEffect(() => {
    let gone = false;
    const template = getCloudTemplate(templateId);
    previewCard({
      template,
      photoUrls: samplesFor(kind)
        .slice(0, template.photosRequired)
        .map((s) => s.url),
      fit: "cover",
      filter: "original",
      photoLab: DEFAULT_CLOUD_LAB,
      paper,
      branding: { title, subtitle, footerText, watermarkText: credit, accent: themeAccent, logoUrl: logoCardUrl },
    })
      .then((url) => !gone && setCard(url))
      .catch(() => {});
    return () => {
      gone = true;
    };
  }, [kind, templateId, paper, title, subtitle, footerText, credit, themeAccent, logoCardUrl]);

  return (
    <figure className="s-try">
      <div aria-hidden="true">
        {card && (
          <>
            <img src={card} alt="" />
            <div className="s-phone">
              <span>
                <img src={card} alt="" />
              </span>
              <b>{title || "รูปของคุณ"}</b>
              <i>บันทึกรูป</i>
            </div>
          </>
        )}
      </div>
      <figcaption>
        <b>ตัวอย่าง</b> การ์ดและหน้ารับรูป
      </figcaption>
    </figure>
  );
}
