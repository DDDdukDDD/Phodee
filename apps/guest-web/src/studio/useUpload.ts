import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { ApiError, type StudioEvent } from "./api";
import { makeQueue, type QueueState } from "./queue";
import { lookFor, preparePhoto, uploadPhoto, worthRetry } from "./upload";

const IDLE: QueueState = { total: 0, sent: 0, bad: 0, state: "idle", left: null };

/** Adds photos chosen or taken on this device. Kept above the screens, so moving between them does not stop it. */
export function useUpload(props: {
  event: StudioEvent | null;
  folder: string;
  /** Which duty of the event they belong to. Remembered per file, so changing page never misfiles the rest. */
  duty?: string;
  notify: (m: string) => void;
  onAdded: () => Promise<unknown>;
}) {
  const { event, notify } = props;
  const eventId = event?.id;
  const [q, setQ] = useState<QueueState>(IDLE);
  /** How many went through since the page opened. */
  const [added, setAdded] = useState(0);
  const latest = useRef(props);
  latest.current = props;
  const fullText = useRef("");
  type Item = { file: File; duty: string; folder: string };
  const queue = useMemo(() => {
    let fresh = 0;
    let gone = false;
    const made = makeQueue<Item>({
      send: async ({ file, duty, folder }) => {
        let ready;
        try {
          ready = await preparePhoto(file, lookFor(latest.current.event, duty));
        } catch {
          return "bad";
        }
        try {
          await uploadPhoto(eventId!, ready, folder, duty);
        } catch (err) {
          // A full trial event refuses every photo after this one: retrying would not help.
          if (err instanceof ApiError && err.code === "TRIAL_LIMIT") {
            fullText.current = err.message;
            return "full";
          }
          if (worthRetry(err)) throw err;
          return "bad";
        }
        if (gone) return "ok";
        setAdded((n) => n + 1);
        // The list is looked at now and then, not once per photo.
        if (Date.now() - fresh > 2500) {
          fresh = Date.now();
          void latest.current.onAdded();
        }
        return "ok";
      },
      onChange: (s) => {
        if (gone) return;
        setQ(s);
        if (s.state === "done") {
          void latest.current.onAdded();
          if (s.sent) notify(`ส่งครบ ${s.sent} รูปแล้ว`);
        }
        if (s.state === "full") notify(fullText.current);
      },
    });
    return Object.assign(made, { leave: () => ((gone = true), made.clear()) });
  }, [eventId, notify]);

  useEffect(() => {
    setQ(IDLE);
    const back = () => queue.online();
    window.addEventListener("online", back);
    return () => {
      window.removeEventListener("online", back);
      queue.leave();
    };
  }, [queue]);

  const busy = q.state === "sending" || q.state === "offline" || q.state === "stopped";
  // Closing the page now would leave photos behind, and a phone that sleeps stops sending.
  useEffect(() => {
    if (!busy) return;
    const stay = (e: BeforeUnloadEvent) => e.preventDefault();
    window.addEventListener("beforeunload", stay);
    let lock: { release(): Promise<void> } | null = null;
    let over = false;
    const wake = () => {
      if (document.visibilityState !== "visible") return;
      queue.online();
      void (navigator as any).wakeLock?.request("screen").then(
        (l: typeof lock) => (over ? void l?.release() : (lock = l)),
        () => {}
      );
    };
    wake();
    document.addEventListener("visibilitychange", wake);
    return () => {
      over = true;
      window.removeEventListener("beforeunload", stay);
      document.removeEventListener("visibilitychange", wake);
      void lock?.release().catch(() => {});
    };
  }, [busy, queue]);

  const upload = useCallback(
    async (files: File[], into?: string) => {
      if (!eventId) return;
      const { folder } = latest.current;
      const duty = into ?? latest.current.duty ?? "";
      queue.add(files.map((file) => ({ file, duty, folder })));
    },
    [eventId, queue]
  );

  /** For a file box: takes its files and empties it, so the same photo can be chosen again. */
  const box = (into?: string) => (e: React.ChangeEvent<HTMLInputElement>) => {
    const files = Array.from(e.target.files || []);
    e.target.value = "";
    void upload(files, into);
  };

  return {
    q,
    queue,
    progress: busy ? { done: q.sent + q.bad, total: q.total } : null,
    failed: q.bad && !busy ? queue.failed().map((x) => x.file) : [],
    added,
    upload,
    fromInput: box(),
    box,
  };
}
export type Uploads = ReturnType<typeof useUpload>;
