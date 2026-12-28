const { spawn } = require("node:child_process");
const fs = require("node:fs");
const path = require("node:path");
const { shell } = require("electron");

const windows = process.env.WINDIR || "C:\\Windows";
const programFiles = process.env.PROGRAMFILES || "C:\\Program Files";
const programFilesX86 =
  process.env["PROGRAMFILES(X86)"] || "C:\\Program Files (x86)";
const localAppData = process.env.LOCALAPPDATA || "";

const APP_REGISTRY = {
  notepad: [path.join(windows, "System32", "notepad.exe")],
  calculator: [path.join(windows, "System32", "calc.exe")],
  paint: [path.join(windows, "System32", "mspaint.exe")],
  explorer: [path.join(windows, "explorer.exe")],
  chrome: [
    path.join(programFiles, "Google", "Chrome", "Application", "chrome.exe"),
    path.join(programFilesX86, "Google", "Chrome", "Application", "chrome.exe"),
    path.join(localAppData, "Google", "Chrome", "Application", "chrome.exe"),
  ],
  vscode: [
    path.join(localAppData, "Programs", "Microsoft VS Code", "Code.exe"),
    path.join(programFiles, "Microsoft VS Code", "Code.exe"),
  ],
};

const WEBSITE_REGISTRY = {
  google: "https://www.google.com",
  youtube: "https://www.youtube.com",
  github: "https://github.com",
  wikipedia: "https://www.wikipedia.org",
  chatgpt: "https://chatgpt.com",
  stackoverflow: "https://stackoverflow.com",
};

function findApplication(appName) {
  const normalized = typeof appName === "string" ? appName.trim().toLowerCase() : "";
  const candidates = APP_REGISTRY[normalized];

  if (!candidates) {
    throw new Error(`Application "${appName}" is not in the approved list.`);
  }

  const executable = candidates.find((file) => fs.existsSync(file));
  if (!executable) {
    throw new Error(`${normalized} is not installed in the expected location.`);
  }

  return { executable, appName: normalized };
}

function openApp(appName) {
  if (typeof appName !== "string" || !appName.trim()) {
    throw new Error("Invalid application name.");
  }

  const { executable, appName: normalized } = findApplication(appName);

  return new Promise((resolve, reject) => {
    const child = spawn(executable, [], {
      detached: true,
      stdio: "ignore",
      windowsHide: true,
      shell: false,
    });

    child.once("error", reject);

    child.once("spawn", () => {
      child.unref();
      resolve({
        success: true,
        message: `Successfully opened ${normalized}.`,
      });
    });
  });
}

async function openWebsite(site) {
  const normalized = typeof site === "string" ? site.trim().toLowerCase() : "";
  const url = WEBSITE_REGISTRY[normalized];

  if (!url) {
    throw new Error(`Website "${site}" is not in the approved list.`);
  }

  await shell.openExternal(url);

  return {
    success: true,
    message: `Opening ${normalized} (${url}).`,
  };
}

async function searchWeb(query) {
  if (typeof query !== "string" || !query.trim() || query.length > 200) {
    throw new Error("Invalid search query.");
  }

  const trimmed = query.trim();
  const url = new URL("https://www.google.com/search");
  url.searchParams.set("q", trimmed);

  await shell.openExternal(url.toString());

  return {
    success: true,
    message: `Searching Google for "${trimmed}".`,
  };
}

module.exports = {
  APP_REGISTRY,
  WEBSITE_REGISTRY,
  openApp,
  openWebsite,
  searchWeb,
};
