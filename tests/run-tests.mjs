import { mkdtempSync, readdirSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import path from "node:path";
import { spawnSync } from "node:child_process";
import { fileURLToPath } from "node:url";

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const projectRoot = path.resolve(__dirname, "..");
const outDir = mkdtempSync(path.join(tmpdir(), "tendermatch-tests-"));

try {
  const tscBin = path.join(projectRoot, "node_modules", ".bin", "tsc");
  const compile = spawnSync(
    tscBin,
    ["-p", path.join(__dirname, "tsconfig.test.json"), "--outDir", outDir],
    { cwd: projectRoot, stdio: "inherit" }
  );

  if (compile.status !== 0) {
    process.exit(compile.status ?? 1);
  }

  const aliasHookPath = path.join(outDir, "register-alias.cjs");
  writeFileSync(
    aliasHookPath,
    `
const Module = require("module");
const path = require("path");
const origResolve = Module._resolveFilename;
const srcRoot = ${JSON.stringify(path.join(outDir, "src"))};
const nodeModulesRoot = ${JSON.stringify(path.join(projectRoot, "node_modules"))};

Module._resolveFilename = function (request, parent, isMain, options) {
  if (request.startsWith("@/")) {
    return origResolve.call(this, path.join(srcRoot, request.slice(2)), parent, isMain, options);
  }
  try {
    return origResolve.call(this, request, parent, isMain, options);
  } catch (err) {
    if (!request.startsWith(".") && !path.isAbsolute(request) && !request.startsWith("node:")) {
      try {
        return origResolve.call(this, path.join(nodeModulesRoot, request), parent, isMain, options);
      } catch {
        throw err;
      }
    }
    throw err;
  }
};
`
  );

  const compiledTestsDir = path.join(outDir, "tests");
  const testFiles = readdirSync(compiledTestsDir)
    .filter((f) => f.endsWith(".test.js"))
    .sort()
    .map((f) => path.join(compiledTestsDir, f));

  const testRun = spawnSync(
    process.execPath,
    ["-r", aliasHookPath, "--test", ...testFiles],
    { cwd: projectRoot, stdio: "inherit" }
  );

  process.exit(testRun.status ?? 1);
} finally {
  rmSync(outDir, { recursive: true, force: true });
}
