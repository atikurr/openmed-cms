import assert from "node:assert/strict";
import { once } from "node:events";
import type { ChildProcess } from "node:child_process";

export async function manualReview(
  child: ChildProcess,
  closed: Promise<unknown[]>,
  owned: () => void,
  email: string,
  password: string,
) {
  const { stdin, stdout } = process;
  const lost = closed.then(() => {
    throw new Error("Review frontend stopped");
  });
  const startup = AbortSignal.timeout(120000);
  let monitor: NodeJS.Timeout | undefined;
  const stop = new AbortController();
  const finish = () => stop.abort();
  const key = (value: Buffer) => {
    if (value.includes(3) || value.toString().toLowerCase() === "q") finish();
  };
  try {
    assert(stdin.isTTY && stdout.isTTY);
    const [message] = await Promise.race([
      once(child, "message", { signal: startup }),
      lost,
    ]);
    assert.equal(message, "ready");
    owned();
    stdin.setRawMode(true);
    stdin.on("data", key);
    stdin.once("end", finish);
    // Keep disposable credentials off disk, in the local alternate screen.
    stdout.write("\x1b[?1049h\x1b[2J\x1b[HOpenMed | Disposable review\n\n");
    stdout.write("http://localhost:3000/admin/login\n\n");
    stdout.write("Email: " + email + "\nPassword: " + password + "\n\n");
    stdout.write(
      "Keep this window open. Press Q or Ctrl+C here to stop and clean up.\n",
    );
    const stopped = once(stop.signal, "abort");
    monitor = setInterval(() => {
      try {
        owned();
      } catch {
        finish();
      }
    }, 10000);
    await Promise.race([stopped, lost]);
  } finally {
    clearInterval(monitor);
    stdin.off("data", key);
    stdin.off("end", finish);
    stdin.pause();
    if (stdin.isRaw) {
      stdout.write("\x1b[2J\x1b[?1049l");
      stdin.setRawMode(false);
    }
    const timeout = setTimeout(() => child.kill(), 10000);
    try {
      if (child.connected) child.send("stop");
      const [code] = await closed;
      assert.equal(code, 0);
    } finally {
      clearTimeout(timeout);
    }
  }
}
