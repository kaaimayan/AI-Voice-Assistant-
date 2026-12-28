const { spawn } = require("child_process");
const electronPath = require("electron");

// Ensure Electron launches as a desktop app even if the parent IDE set ELECTRON_RUN_AS_NODE=1
const env = { ...process.env };
delete env.ELECTRON_RUN_AS_NODE;

const child = spawn(electronPath, process.argv.slice(2), {
  stdio: "inherit",
  env,
});

child.on("close", (code) => {
  process.exit(code ?? 0);
});
