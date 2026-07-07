// Points git at our .githooks dir. Silently no-ops if git isn't initialised yet
// (e.g. fresh `pnpm install` before `git init`). Cross-platform.
import { execSync } from "node:child_process";

try {
  execSync("git config core.hooksPath .githooks", { stdio: "ignore" });
} catch {
  // git not available or repo not initialised — fine, hook wiring happens after `git init`.
}
