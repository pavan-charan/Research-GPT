import { spawn } from "node:child_process";
import { once } from "node:events";
import { resolve } from "node:path";

// A dedicated API with temporary stores and model clients disabled. Closing
// stdin also stops the worker on Windows, where shell process groups differ.
export default async function startAPI() {
  const child = spawn("python", ["tests/browser_server.py"], {
    cwd: resolve(process.cwd(), "../backend"),
    stdio: ["pipe", "pipe", "inherit"],
  });
  const closed = once(child, "close");
  const stop = async () => {
    child.stdin.end();
    await closed;
  };
  try {
    const ready = await Promise.race([once(child.stdout, "data"), closed]);
    if (String(ready[0]).trim() !== "ready")
      throw new Error("Test API did not start on port 8012");
    child.stdout.resume();
  } catch (error) {
    child.stdin.end();
    throw error;
  }
  return stop;
}
