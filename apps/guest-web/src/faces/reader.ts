import type { Face } from "./engine";

export interface Reader {
  /** Fetches what it needs. Fails when the line is gone; may be called again. */
  ready: () => Promise<void>;
  read: (file: Blob, longest?: number) => Promise<Face[]>;
  close: () => void;
}

/** One reader (light: see engine) in a worker of its own, or on the page for browsers whose workers cannot draw. */
export function makeReader(onPart: (part: number) => void = () => {}, light = false): Reader {
  if (typeof Worker === "undefined" || typeof OffscreenCanvas === "undefined") {
    const engine = () => import("./engine");
    return {
      ready: async () => (await engine()).load(onPart, light),
      read: async (file, longest) => {
        const e = await engine();
        await e.load(onPart, light);
        return e.readFaces(file, longest);
      },
      close: () => {},
    };
  }
  const w = new Worker(new URL("./worker.ts", import.meta.url), { type: "module" });
  const wait = new Map<number, { ok: (f: Face[]) => void; no: (e: Error) => void }>();
  let seq = 0;
  w.onmessage = ({ data }) => {
    if (data.part !== undefined) return onPart(data.part);
    const p = wait.get(data.id);
    wait.delete(data.id);
    if (data.bad) p?.no(new Error(data.bad));
    else p?.ok(data.faces);
  };
  // The worker itself could not start.
  w.onerror = () => {
    for (const p of wait.values()) p.no(new Error("worker"));
    wait.clear();
  };
  const ask = (m: { file?: Blob; longest?: number }) =>
    new Promise<Face[]>((ok, no) => {
      const id = ++seq;
      wait.set(id, { ok, no });
      w.postMessage({ ...m, id, light });
    });
  return { ready: () => ask({}).then(() => {}), read: (file, longest) => ask({ file, longest }), close: () => w.terminate() };
}
