// Authorized local fonts only. Generated assets are not committed.
import { copyFile, mkdir } from "node:fs/promises";
import { homedir } from "node:os";
import { join } from "node:path";

await mkdir("public/fonts", { recursive: true });
for (const weight of ["Regular", "Medium", "Bold"]) {
  const name = `EverydaySans-${weight}.ttf`;
  try {
    await copyFile(join(homedir(), ".config/d2/fonts", name), `public/fonts/${name}`);
  } catch (error) {
    if (error.code !== "ENOENT") throw error;
    console.warn(`Local ${name} unavailable; preview uses its system font fallback.`);
  }
}
