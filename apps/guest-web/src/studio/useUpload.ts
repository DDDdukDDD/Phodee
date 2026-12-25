import { useCallback, useEffect, useState } from "react";
import { ApiError, type StudioEvent } from "./api";
import { preparePhoto, uploadPhoto } from "./upload";

/** Adds photos chosen or taken on this device. Kept above the screens, so moving between them does not stop it. */
export function useUpload(props: {
  event: StudioEvent | null;
  folder: string;
  notify: (m: string) => void;
  onAdded: () => Promise<unknown>;
}) {
  const { event, folder, notify, onAdded } = props;
  const [progress, setProgress] = useState<{ done: number; total: number } | null>(null);
  const [failed, setFailed] = useState<File[]>([]);
  /** How many went through since the page opened. */
  const [added, setAdded] = useState(0);

  // Closing the page now would leave photos behind.
  useEffect(() => {
    if (!progress) return;
    const stay = (e: BeforeUnloadEvent) => e.preventDefault();
    window.addEventListener("beforeunload", stay);
    return () => window.removeEventListener("beforeunload", stay);
  }, [progress]);

  const eventId = event?.id;
  const upload = useCallback(
    async (files: File[]) => {
      if (!eventId || files.length === 0) return;
      const bad: File[] = [];
      let good = 0;
      let full = "";
      setFailed([]);
      for (let i = 0; i < files.length; i++) {
        setProgress({ done: i, total: files.length });
        try {
          await uploadPhoto(eventId, await preparePhoto(files[i]), folder);
          good++;
        } catch (err) {
          // A full trial event refuses every photo after this one: retrying would not help.
          if (err instanceof ApiError && err.code === "TRIAL_LIMIT") {
            full = err.message;
            break;
          }
          bad.push(files[i]);
        }
      }
      setProgress(null);
      setFailed(bad);
      setAdded((n) => n + good);
      if (full) notify(full);
      else if (good) notify(`เพิ่ม ${good} รูป${folder ? `ใน “${folder}”` : ""} แล้ว`);
      await onAdded();
    },
    [eventId, folder, notify, onAdded]
  );

  return {
    progress,
    failed,
    added,
    upload,
    /** For a file box: takes its files and empties it, so the same photo can be chosen again. */
    fromInput: (e: React.ChangeEvent<HTMLInputElement>) => {
      const files = Array.from(e.target.files || []);
      e.target.value = "";
      void upload(files);
    },
  };
}
export type Uploads = ReturnType<typeof useUpload>;
