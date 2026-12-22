// npm run dev: the app, and next to it `pocketsflow listen`, which brings
// payments made with your test key to this computer.
import { spawn } from "node:child_process";
import { createRequire } from "node:module";
import { dirname, join } from "node:path";

try {
  process.loadEnvFile(".env");
} catch {}

const require = createRequire(import.meta.url);
const next = require.resolve("next/dist/bin/next");
const cli = join(dirname(require.resolve("pocketsflow")), "cli.js");
const port = new URL(process.env.APP_URL || "http://localhost:3000").port || "3000";
// Node calls its built-in SQLite experimental. It works, so no warning on every start.
const env = { ...process.env, NODE_OPTIONS: `${process.env.NODE_OPTIONS ?? ""} --disable-warning=ExperimentalWarning`.trim() };

const children = [spawn(process.execPath, [next, "dev", "-p", port, ...process.argv.slice(2)], { stdio: "inherit", env })];

if (process.env.POCKETSFLOW_API_KEY) {
  const listen = spawn(process.execPath, [cli, "listen", "--quiet", "--port", port], { stdio: ["ignore", "pipe", "pipe"], env });
  for (const stream of [listen.stdout, listen.stderr]) {
    stream.setEncoding("utf8").on("data", (text) => {
      for (const line of text.split("\n")) if (line.trim()) console.log(` payments  ${line.trim()}`);
    });
  }
  children.push(listen);
} else {
  console.log("Not connected to Pocketsflow yet, so nobody can pay. Run: npx pocketsflow login --test, then npm run setup\n");
}

let stopping = false;
const stop = (code = 0) => {
  if (stopping) return;
  stopping = true;
  process.exitCode = code;
  for (const child of children) child.kill("SIGTERM");
};
for (const signal of ["SIGINT", "SIGTERM"]) process.on(signal, () => stop());
children[0].on("exit", (code) => stop(code ?? 0));
