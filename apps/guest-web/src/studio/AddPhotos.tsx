import { useRef, type ReactNode } from "react";
import type { Uploads } from "./useUpload";

/** A device held in the hand, with its own camera. */
export const handheld = () => window.matchMedia("(pointer: coarse)").matches;

/** A button that opens the camera, or this device's photos. */
export function AddPhotos(props: { uploads: Uploads; camera?: boolean; className: string; label?: string; children: ReactNode }) {
  const box = useRef<HTMLInputElement>(null);
  return (
    <>
      <button
        type="button"
        className={props.className}
        aria-label={props.label}
        title={props.label}
        disabled={Boolean(props.uploads.progress)}
        onClick={() => box.current?.click()}
      >
        {props.children}
      </button>
      {props.camera ? (
        <input ref={box} type="file" accept="image/*" capture="environment" hidden onChange={props.uploads.fromInput} />
      ) : (
        <input ref={box} type="file" accept="image/jpeg,image/png,image/webp" multiple hidden onChange={props.uploads.fromInput} />
      )}
    </>
  );
}
