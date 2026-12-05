#!/usr/bin/env node
/**
 * Points this checkout at the versioned .githooks directory so the pre-commit
 * gate runs for everyone. Runs from `pnpm install` (the "prepare" script).
 */

import { execFileSync } from "node:child_process";
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

const REPO_ROOT = path.resolve(
  path.dirname(fileURLToPath(import.meta.url)),
  "..",
);

if (!fs.existsSync(path.join(REPO_ROOT, ".git"))) {
  console.log("install-git-hooks: not a git checkout, skipping");
  process.exit(0);
}

function gitConfigGet(key) {
  try {
    return execFileSync("git", ["config", "--get", key], {
      cwd: REPO_ROOT,
      encoding: "utf-8",
      stdio: ["ignore", "pipe", "ignore"],
    }).trim();
  } catch {
    return "";
  }
}

if (gitConfigGet("core.hooksPath") === ".githooks") {
  console.log("install-git-hooks: core.hooksPath already set to .githooks");
  process.exit(0);
}

execFileSync("git", ["config", "core.hooksPath", ".githooks"], {
  cwd: REPO_ROOT,
  stdio: "inherit",
});
console.log("install-git-hooks: core.hooksPath -> .githooks");
