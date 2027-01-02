// Reads faces beside the page, so taking and showing photos never waits for it.
import { load, readFaces } from "./engine";

self.onmessage = async ({ data }: MessageEvent<{ id: number; file?: Blob; longest?: number; light?: boolean }>) => {
  try {
    await load((part) => self.postMessage({ part }), data.light);
    self.postMessage({ id: data.id, faces: data.file ? await readFaces(data.file, data.longest) : [] });
  } catch (err) {
    self.postMessage({ id: data.id, bad: String(err) });
  }
};
