// Frees a TCP port (default 8000) before `npm run dev` starts the API.
// Cross-platform: uses netstat/taskkill on Windows and lsof/kill elsewhere.
// Always exits 0 so a missing tool or an already-free port never blocks dev.
import { execSync } from "node:child_process";

const port = Number(process.argv[2] ?? 8000);

function run(cmd) {
  try {
    return execSync(cmd, { encoding: "utf8", stdio: ["ignore", "pipe", "ignore"] });
  } catch {
    return "";
  }
}

const pids = new Set();

if (process.platform === "win32") {
  for (const line of run("netstat -ano -p tcp").split(/\r?\n/)) {
    const cols = line.trim().split(/\s+/);
    // Proto  Local Address  Foreign Address  State  PID
    if (cols.length >= 5 && cols[3] === "LISTENING" && cols[1].endsWith(`:${port}`)) {
      pids.add(cols[4]);
    }
  }
} else {
  for (const pid of run(`lsof -t -i:${port} -sTCP:LISTEN`).split(/\s+/)) {
    if (pid) pids.add(pid);
  }
}

pids.delete("0");
pids.delete(String(process.pid));

for (const pid of pids) {
  const cmd = process.platform === "win32" ? `taskkill /PID ${pid} /T /F` : `kill -9 ${pid}`;
  run(cmd);
  console.log(`[free-port] stopped PID ${pid} listening on :${port}`);
}
