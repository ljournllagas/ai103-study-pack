// Compiles input.css -> out.css. Tailwind's resolver breaks on a '#' in the path (this repo lives in "#AI-103"),
// so on Windows we map a temporary drive letter to the repo and run the CLI from there.
import { execFileSync } from "node:child_process";
import { existsSync } from "node:fs";
import { fileURLToPath } from "node:url";
import path from "node:path";

const dir = path.dirname(fileURLToPath(import.meta.url));
const run = cwd => execFileSync("npx", ["tailwindcss", "-i", "./input.css", "-o", "./out.css", "--minify"], { cwd, stdio: "inherit", shell: true });

if (!dir.includes("#")) run(dir);
else {
  const drive = "Q:";   // shortcut: fixed drive letter, change it if Q: is taken on your machine
  const mapped = path.join(drive + path.sep, "tailwind");
  execFileSync("subst", [drive, path.dirname(dir)], { stdio: "inherit" });
  try {
    // the new drive is visible to this process a moment late
    for (let i = 0; i < 50 && !existsSync(mapped); i++) execFileSync("ping", ["-n", "1", "-w", "100", "127.0.0.1"], { stdio: "ignore" });
    run(mapped);
  } finally {
    execFileSync("subst", [drive, "/d"], { stdio: "inherit" });
  }
}
