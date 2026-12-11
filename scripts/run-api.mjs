// Starts the FastAPI backend for local development.
// Cross-platform replacement for the old backend/run-api.sh:
//   1. creates backend/venv if it does not exist
//   2. installs backend/requirements.txt when it changed since the last install
//   3. trains model.pkl / scaler.pkl with train.py if they are missing
//   4. runs uvicorn on 127.0.0.1:8000 with --reload
import { spawn, spawnSync } from "node:child_process";
import { createHash } from "node:crypto";
import { existsSync, readFileSync, writeFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";

const isWin = process.platform === "win32";
const backendDir = join(dirname(fileURLToPath(import.meta.url)), "..", "backend");
const venvDir = join(backendDir, "venv");
const venvPython = isWin ? join(venvDir, "Scripts", "python.exe") : join(venvDir, "bin", "python");
const requirements = join(backendDir, "requirements.txt");
const stampFile = join(venvDir, ".requirements.sha256");

function fail(message) {
  console.error(`[api] ${message}`);
  process.exit(1);
}

function runOrFail(cmd, args, label) {
  const result = spawnSync(cmd, args, { cwd: backendDir, stdio: "inherit" });
  if (result.status !== 0) fail(`${label} failed (exit ${result.status ?? result.error?.message}).`);
}

/** Finds a working system Python 3 to create the venv with. */
function findPython() {
  const candidates = isWin
    ? [["py", ["-3"]], ["python", []], ["python3", []]]
    : [["python3", []], ["python", []]];
  for (const [cmd, pre] of candidates) {
    const probe = spawnSync(cmd, [...pre, "-c", "import sys; print(sys.version_info[0])"], {
      encoding: "utf8",
    });
    if (probe.status === 0 && probe.stdout.trim() === "3") return [cmd, pre];
  }
  return null;
}

if (!existsSync(venvPython)) {
  const python = findPython();
  if (!python) fail("Python 3 was not found. Install Python 3.10+ and make sure it is on PATH.");
  const [cmd, pre] = python;
  console.log("[api] Creating Python virtual environment in backend/venv ...");
  runOrFail(cmd, [...pre, "-m", "venv", "venv"], "Creating the virtual environment");
}

const reqHash = createHash("sha256").update(readFileSync(requirements)).digest("hex");
const installedHash = existsSync(stampFile) ? readFileSync(stampFile, "utf8").trim() : "";
if (reqHash !== installedHash) {
  console.log("[api] Installing backend dependencies ...");
  runOrFail(venvPython, ["-m", "pip", "install", "-r", "requirements.txt"], "pip install");
  writeFileSync(stampFile, reqHash);
}

if (!existsSync(join(backendDir, "model.pkl")) || !existsSync(join(backendDir, "scaler.pkl"))) {
  console.log("[api] Training the risk model (model.pkl / scaler.pkl) ...");
  runOrFail(venvPython, ["train.py"], "Training the model");
}

console.log("[api] Starting FastAPI on http://127.0.0.1:8000 ...");
const server = spawn(
  venvPython,
  ["-m", "uvicorn", "main:app", "--host", "127.0.0.1", "--port", "8000", "--reload"],
  { cwd: backendDir, stdio: "inherit" },
);

for (const signal of ["SIGINT", "SIGTERM"]) {
  process.on(signal, () => server.kill(signal));
}
server.on("exit", (code) => process.exit(code ?? 0));
