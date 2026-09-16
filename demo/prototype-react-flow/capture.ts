// Prototype capture command. Uses the installed agent-browser, not a new browser SDK.
import { execFile, execFileSync } from "node:child_process";
import { createHash, randomUUID } from "node:crypto";
import { mkdir, readFile, readdir, writeFile } from "node:fs/promises";
import { dirname, join, resolve } from "node:path";
import { parseArgs, promisify } from "node:util";
import { preview } from "vite";
import { scenarios, exampleId } from "./examples/catalog";

const { values } = parseArgs({ options: {
  example: { type: "string", default: "checkout" }, scenario: { type: "string" }, at: { type: "string", default: "end" },
  variant: { type: "string", default: "inspect" }, out: { type: "string", default: ".tmp/checkout.png" },
} });
const example = exampleId(values.example);
if (example !== values.example) throw new Error("Example must be checkout, retry, or quorum.");
const scenario = values.scenario ?? scenarios[example][0]!.id;
if (!scenarios[example].some((item) => item.id === scenario)) throw new Error(`Unknown ${example} scenario: ${scenario}`);
if (!["inspect", "story", "workbench"].includes(values.variant)) throw new Error("Unknown prototype variant.");
const at = values.at === "end" ? 1 : Number(values.at);
if (!Number.isFinite(at) || at < 0 || at > 1) throw new Error("Time must be end or a progress value from 0 to 1.");
const output = resolve(values.out);
await mkdir(dirname(output), { recursive: true });
const session = `dioram-capture-${randomUUID().slice(0, 8)}`;
const run = promisify(execFile);
async function browser(...args: string[]) {
  const result = await run("agent-browser", ["--session", session, ...args], { encoding: "utf8", timeout: 45000 });
  return result.stdout;
}
const server = await preview({ configFile: resolve("vite.config.ts"), preview: { host: "127.0.0.1", port: 0, strictPort: true, open: false } });
const address = server.httpServer.address();
if (!address || typeof address === "string") throw new Error("No preview address.");
const url = new URL(`http://127.0.0.1:${address.port}/`);
url.searchParams.set("example", example);
url.searchParams.set("scenario", scenario);
url.searchParams.set("at", String(at));
url.searchParams.set("variant", values.variant);
try {
  await browser("open", "about:blank");
  await browser("set", "viewport", "1440", "1100");
  await browser("open", url.href);
  await browser("wait", "--fn", "document.querySelector('.diagram')?.dataset.ready === 'true' && document.fonts.status === 'loaded'");
  // Keep the full target inside the viewport. The installed browser CLI's
  // element capture otherwise leaves off-screen portions blank.
  const height = Math.max(1100, Number((await browser("eval", "Math.ceil(document.querySelector('.figure-card').getBoundingClientRect().bottom + scrollY + 24)")).trim()));
  await browser("set", "viewport", "1440", String(height));
  await browser("screenshot", ".figure-card", output);
  await readFile(output); // Missing output is a failed capture, not a success message.
  const assets: Record<string, string> = {};
  async function hashFiles(path: string) {
    for (const item of await readdir(path, { withFileTypes: true })) {
      const name = join(path, item.name);
      if (item.isDirectory()) await hashFiles(name);
      else assets[name] = createHash("sha256").update(await readFile(name)).digest("hex");
    }
  }
  await hashFiles("dist");
  const font = (await browser("eval", "document.fonts.check('16px \"Everyday Sans\"')")).trim();
  const frame = (await browser("get", "text", "[data-testid=scene-state]")).trim();
  const motion = JSON.parse((await browser("eval", `({ detail: document.querySelector('[aria-label="Motion detail"]')?.value, reduced: matchMedia('(prefers-reduced-motion: reduce)').matches })`)).trim());
  const metadata = {
    sourceCommit: execFileSync("git", ["rev-parse", "HEAD"], { encoding: "utf8" }).trim(),
    dirty: execFileSync("git", ["status", "--porcelain"], { encoding: "utf8" }).trim().length > 0,
    example, scenario, progress: at, variant: values.variant,
    viewport: { width: 1440, height }, theme: "light", everydaySansLoaded: font === "true",
    frame: JSON.parse(frame), motion, assets,
    note: "Browser raster capture. No promise of byte-identical images or vector export.",
  };
  await writeFile(`${output}.json`, JSON.stringify(metadata, null, 2) + "\n");
  console.log(`Captured ${output} and ${output}.json`);
} finally {
  try { await browser("close"); }
  finally { await new Promise<void>((done) => server.httpServer.close(() => done())); }
}
