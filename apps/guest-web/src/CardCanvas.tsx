import { useEffect, useRef } from "react";
import { DEFAULT_CLOUD_LAB, smallCard, type CardInput } from "./lib/canvasComposer";

/** A card drawn small on the page, by the same code that makes the real one. The box around it sets its size through --tall. */
export function CardCanvas(props: Pick<CardInput, "template" | "photoUrls" | "branding"> & Partial<CardInput> & { height: number }) {
  const spot = useRef<HTMLSpanElement>(null);
  const { height, ...input } = props;
  const key = JSON.stringify(input);
  useEffect(() => {
    let gone = false;
    void smallCard({ fit: "cover", filter: "original", photoLab: DEFAULT_CLOUD_LAB, ...input }, height * Math.min(2, window.devicePixelRatio || 1))
      // The old picture stays until the new one is ready, so nothing blinks.
      .then((canvas) => !gone && spot.current?.replaceChildren(canvas))
      .catch(() => {});
    return () => {
      gone = true;
    };
  }, [key, height]);
  const { width, height: tall } = input.template;
  return <span ref={spot} className="card-canvas" style={{ "--ratio": width / tall } as React.CSSProperties} />;
}
