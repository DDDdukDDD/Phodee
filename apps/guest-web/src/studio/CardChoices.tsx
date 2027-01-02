import type { SlotAdjustment } from "../../../../packages/shared/src/crop";
import { CardCanvas } from "../CardCanvas";
import type { CardInput } from "../lib/canvasComposer";
import { CLOUD_TEMPLATES, type CloudTemplate } from "../lib/templates";

/** Each design is shown as the card it would make, with the photos, words and colour in use now. */
export function CardChoices(props: {
  value: string;
  onChange: (id: string) => void;
  photos: Array<{ src: string; at?: SlotAdjustment; width?: number; height?: number }>;
  look: Pick<CardInput, "branding" | "fit" | "filter" | "fine" | "paper">;
  /** Only these designs. */
  only?: (t: CloudTemplate) => boolean;
  /** How finely each is drawn, in page pixels. */
  height?: number;
}) {
  const { photos } = props;
  // With no frame, the choice has the shape of the photo in use.
  const shape = (t: CloudTemplate) => (t.plain && photos[0]?.width && photos[0].height ? { ...t, width: photos[0].width, height: photos[0].height } : t);
  return (
    <div className="frames" role="group" aria-label="แบบการ์ด">
      {CLOUD_TEMPLATES.filter(props.only || (() => true)).map((t) => (
        <button type="button" key={t.id} aria-pressed={t.id === props.value} onClick={() => props.onChange(t.id)}>
          <span className="box">
            {photos.length > 0 && <CardCanvas {...props.look} template={shape(t)} photoUrls={photos.map((p) => p.src)} crops={photos.map((p) => p.at)} height={props.height || 180} />}
          </span>
          {t.name}
        </button>
      ))}
    </div>
  );
}
