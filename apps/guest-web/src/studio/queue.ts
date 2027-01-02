export type Outcome = "ok" | "bad" | "full";
export interface QueueState {
  total: number;
  sent: number;
  bad: number;
  /** offline: waiting for the line. stopped: the person pressed stop. full: the event takes no more. */
  state: "idle" | "sending" | "offline" | "stopped" | "full" | "done";
  /** Seconds left, once there is something to judge by. */
  left: number | null;
}

/**
 * Sends many files, a few at a time. A lost line never loses a file: it goes back to the front and is tried again.
 * `send` answers with what became of the file, and throws when it is worth trying again.
 */
export function makeQueue<T>(opts: { send: (item: T) => Promise<Outcome>; onChange: (s: QueueState) => void; lanes?: number; wait?: (tries: number) => number; now?: () => number }) {
  const { send, onChange, lanes = 3, wait = (n) => Math.min(20_000, 1500 * 2 ** Math.min(n, 4)), now = Date.now } = opts;
  let todo: T[] = [];
  let failed: T[] = [];
  let total = 0;
  let sent = 0;
  let going = 0;
  let tries = 0;
  let state: QueueState["state"] = "idle";
  let timer: ReturnType<typeof setTimeout> | undefined;
  let began = 0;
  let base = 0;
  const tell = () => {
    const rest = total - sent - failed.length;
    const done = sent - base;
    onChange({ total, sent, bad: failed.length, state, left: state === "sending" && done >= 3 ? Math.ceil(((now() - began) / done / 1000) * rest) : null });
  };
  const run = () => {
    if (state !== "sending") return;
    while (going < (tries ? 1 : lanes) && todo.length) void one(todo.shift()!);
    if (!going && !todo.length) {
      state = "done";
      tell();
    }
  };
  const one = async (item: T) => {
    going++;
    try {
      const r = await send(item);
      if (tries) {
        // The line is back: open every lane again, and judge the speed from here.
        tries = 0;
        began = now();
        base = sent;
        if (state === "offline") state = "sending";
      }
      if (r === "ok") sent++;
      else if (r === "bad") failed.push(item);
      else {
        todo.unshift(item);
        state = "full";
      }
    } catch {
      todo.unshift(item);
      if (state === "sending" || state === "offline") {
        state = "offline";
        clearTimeout(timer);
        timer = setTimeout(again, wait(tries++));
      }
    } finally {
      going--;
      tell();
      run();
    }
  };
  const again = () => {
    if (state !== "offline") return;
    clearTimeout(timer);
    state = "sending";
    run();
  };
  const start = () => {
    state = "sending";
    tries = 0;
    began = now();
    base = sent;
    tell();
    run();
  };
  return {
    add(items: T[]) {
      if (!items.length) return;
      if (state === "done" || state === "idle") {
        total = sent = 0;
        failed = [];
      }
      todo.push(...items);
      total += items.length;
      if (state !== "sending" && state !== "offline" && state !== "stopped") start();
      else {
        tell();
        run();
      }
    },
    stop() {
      if (state !== "sending" && state !== "offline") return;
      clearTimeout(timer);
      state = "stopped";
      tell();
    },
    carryOn: start,
    /** The browser says the line is back. */
    online: again,
    retryBad() {
      todo.push(...failed);
      failed = [];
      start();
    },
    clear() {
      clearTimeout(timer);
      todo = [];
      failed = [];
      total = sent = 0;
      state = "idle";
      tell();
    },
    failed: () => failed,
  };
}
