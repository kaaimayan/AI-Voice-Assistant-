const { app, BrowserWindow, ipcMain, net, session } = require("electron");
const { spawn } = require("child_process");
const dns = require("dns");
const fs = require("fs");
const path = require("path");
const dotenv = require("dotenv");
const aiService = require("./aiService.cjs");
const {
  openApp,
  openWebsite,
  searchWeb,
} = require("./services/appLauncher.cjs");

// Prefer IPv4 to avoid Node/Windows IPv6 DNS/fetch timeouts
dns.setDefaultResultOrder("ipv4first");

// Load environment variables from .env in project root
dotenv.config({ path: path.join(__dirname, "..", ".env") });

const EXPANDED_SIZE = { width: 960, height: 680, minWidth: 380, minHeight: 500 };
const COMPACT_SIZE = { width: 430, height: 74, minHeight: 74 };
const ORB_SIZE = 100;

let mainWindow = null;
let orbWindow = null;
let isCompact = false;
let lastExpandedBounds = { width: EXPANDED_SIZE.width, height: EXPANDED_SIZE.height };
let isQuitting = false;

// Python openWakeWord bridge process state
let wakeWordProcess = null;
let wakeWordStopping = false;
let wakeWordStartGen = 0;
let wakeWordStartPromise = null;
let wakeWordStopPromise = null;
let wakeWordState = {
  running: false,
  ready: false,
  model: null,
  error: null,
};

function getWakeWordPaths() {
  const rootDir = path.join(__dirname, "..");
  const resourcesDir = process.resourcesPath || rootDir;

  const scriptCandidates = [
    path.join(rootDir, "wakeword_bridge.py"),
    path.join(resourcesDir, "wakeword_bridge.py"),
  ];
  const scriptPath = scriptCandidates.find((candidate) => fs.existsSync(candidate)) || null;

  const pythonCandidates = [
    path.join(rootDir, "wakeword-env", "Scripts", "python.exe"),
    path.join(rootDir, "wakeword-env", "bin", "python"),
    path.join(resourcesDir, "wakeword-env", "Scripts", "python.exe"),
    path.join(resourcesDir, "wakeword-env", "bin", "python"),
  ];
  const pythonPath = pythonCandidates.find((candidate) => fs.existsSync(candidate)) || null;

  return { pythonPath, scriptPath };
}

function getWakeWordStatus() {
  const { pythonPath, scriptPath } = getWakeWordPaths();
  return {
    ok: true,
    available: Boolean(pythonPath && scriptPath),
    running: wakeWordState.running,
    ready: wakeWordState.ready,
    model: wakeWordState.model,
    error: wakeWordState.error,
  };
}

function broadcastWakeWordEvent(payload) {
  for (const win of [mainWindow, orbWindow]) {
    if (win && !win.isDestroyed() && win.webContents && !win.webContents.isDestroyed()) {
      win.webContents.send("nova:wakeword-event", payload);
    }
  }
}

function forceKillProcess(proc) {
  if (!proc || proc.killed) return;
  try {
    proc.kill("SIGTERM");
  } catch {
    // Ignore kill error if process already exited
  }
  if (process.platform === "win32" && proc.pid) {
    try {
      const killer = spawn("taskkill", ["/pid", String(proc.pid), "/T", "/F"], {
        windowsHide: true,
        stdio: "ignore",
      });
      killer.unref();
    } catch {
      // Ignore taskkill fallback errors
    }
  }
}

async function stopWakeWord() {
  if (wakeWordStopPromise) {
    return wakeWordStopPromise;
  }

  // Cancel any in-progress startup
  wakeWordStartGen += 1;

  const proc = wakeWordProcess;
  if (!proc) {
    wakeWordState = {
      ...wakeWordState,
      running: false,
      ready: false,
    };
    return { ok: true, ...getWakeWordStatus() };
  }

  wakeWordStopping = true;

  wakeWordStopPromise = new Promise((resolve) => {
    let settled = false;

    const finalize = () => {
      if (settled) return;
      settled = true;
      clearTimeout(graceTimer);
      clearTimeout(hardTimer);
      if (wakeWordProcess === proc) {
        wakeWordProcess = null;
      }
      wakeWordStopping = false;
      wakeWordState = {
        ...wakeWordState,
        running: false,
        ready: false,
      };
      wakeWordStopPromise = null;
      resolve({ ok: true, ...getWakeWordStatus() });
    };

    proc.once("close", finalize);
    proc.once("exit", finalize);

    // Ask Python bridge to close sounddevice InputStream and exit cleanly
    try {
      if (proc.stdin && !proc.stdin.destroyed) {
        proc.stdin.write("stop\n");
        proc.stdin.end();
      }
    } catch {
      forceKillProcess(proc);
    }

    // Escalate if Python has not exited cleanly within 1.5s
    const graceTimer = setTimeout(() => {
      forceKillProcess(proc);
    }, 1500);

    // Guarantee resolution even if Windows process handle lingers
    const hardTimer = setTimeout(finalize, 2500);
  });

  return wakeWordStopPromise;
}

async function startWakeWord(options = {}) {
  const rawThreshold = Number(options?.threshold);
  const threshold =
    Number.isFinite(rawThreshold)
      ? Math.min(0.95, Math.max(0.1, Math.round(rawThreshold * 100) / 100))
      : 0.25;

  if (wakeWordStopPromise) {
    await wakeWordStopPromise;
  }

  if (wakeWordProcess && wakeWordState.ready) {
    if (wakeWordState.threshold === threshold) {
      return { ok: true, ...getWakeWordStatus() };
    }
    await stopWakeWord();
  }

  if (wakeWordStartPromise) {
    return wakeWordStartPromise;
  }

  const { pythonPath, scriptPath } = getWakeWordPaths();
  if (!pythonPath || !scriptPath) {
    const missing = !pythonPath
      ? "Python venv not found at wakeword-env/Scripts/python.exe."
      : "wakeword_bridge.py not found in project root.";
    wakeWordState = {
      running: false,
      ready: false,
      model: null,
      error: missing,
    };
    return { ok: false, ...getWakeWordStatus(), error: missing };
  }

  const myGen = ++wakeWordStartGen;

  wakeWordStartPromise = new Promise((resolve) => {
    let settled = false;
    let stdoutBuffer = "";
    let stderrTail = "";

    const finishStart = (ok, extra = {}) => {
      if (settled) return;
      settled = true;
      clearTimeout(startupTimer);
      wakeWordStartPromise = null;
      resolve({ ok, ...getWakeWordStatus(), ...extra });
    };

    const proc = spawn(
      pythonPath,
      ["-u", scriptPath, "--threshold", String(threshold)],
      {
        cwd: path.dirname(scriptPath),
        windowsHide: true,
        stdio: ["pipe", "pipe", "pipe"],
      }
    );

    wakeWordProcess = proc;
    wakeWordStopping = false;
    wakeWordState = {
      running: true,
      ready: false,
      model: null,
      threshold,
      error: null,
    };

    const startupTimer = setTimeout(() => {
      const errMsg = "Wake-word bridge timed out while starting.";
      wakeWordState.error = errMsg;
      broadcastWakeWordEvent({ type: "error", error: errMsg });
      stopWakeWord().finally(() => {
        finishStart(false, { error: errMsg });
      });
    }, 25000);

    const handleBridgeMessage = (msg) => {
      if (!msg || typeof msg !== "object") return;
      if (myGen !== wakeWordStartGen) return;

      if (msg.type === "ready") {
        wakeWordState = {
          running: true,
          ready: true,
          model: msg.model || null,
          threshold,
          error: null,
        };
        broadcastWakeWordEvent({ type: "ready", model: wakeWordState.model });
        finishStart(true);
      } else if (msg.type === "detected") {
        broadcastWakeWordEvent({
          type: "detected",
          model: msg.model || wakeWordState.model,
          score: typeof msg.score === "number" ? msg.score : undefined,
        });
      } else if (msg.type === "error") {
        const errMsg = msg.error || "Wake-word bridge error.";
        wakeWordState = {
          ...wakeWordState,
          error: errMsg,
        };
        broadcastWakeWordEvent({ type: "error", error: errMsg });
        if (!settled) {
          finishStart(false, { error: errMsg });
        }
      }
    };

    proc.stdout.on("data", (chunk) => {
      stdoutBuffer += chunk.toString("utf8");
      const lines = stdoutBuffer.split(/\r?\n/);
      stdoutBuffer = lines.pop() || "";
      for (const rawLine of lines) {
        const line = rawLine.trim();
        if (!line) continue;
        try {
          handleBridgeMessage(JSON.parse(line));
        } catch {
          // Ignore non-JSON stdout noise from underlying audio libraries
        }
      }
    });

    proc.stderr.on("data", (chunk) => {
      const text = chunk.toString("utf8").trim();
      if (text) {
        stderrTail = `${stderrTail}\n${text}`.slice(-1000).trim();
      }
    });

    proc.on("error", (err) => {
      const errMsg = err?.message || "Failed to spawn wake-word process.";
      if (wakeWordProcess === proc) {
        wakeWordProcess = null;
      }
      wakeWordState = {
        running: false,
        ready: false,
        model: null,
        error: errMsg,
      };
      broadcastWakeWordEvent({ type: "error", error: errMsg });
      finishStart(false, { error: errMsg });
    });

    proc.on("close", (code) => {
      const wasStopping = wakeWordStopping || myGen !== wakeWordStartGen;
      if (wakeWordProcess === proc) {
        wakeWordProcess = null;
      }
      wakeWordStopping = false;

      if (!wasStopping && code !== 0 && !wakeWordState.error) {
        const errMsg = stderrTail || `Wake-word bridge exited with code ${code}.`;
        wakeWordState.error = errMsg;
        broadcastWakeWordEvent({ type: "error", error: errMsg });
      }

      wakeWordState = {
        ...wakeWordState,
        running: false,
        ready: false,
      };
      broadcastWakeWordEvent({ type: "stopped", code });

      if (!settled) {
        finishStart(false, {
          cancelled: wasStopping,
          error: wasStopping ? undefined : wakeWordState.error || "Wake-word bridge stopped before ready.",
        });
      }
    });
  });

  return wakeWordStartPromise;
}

function loadRenderer(win, hashRoute = "") {
  if (app.isPackaged) {
    const filePath = path.join(__dirname, "..", "dist", "index.html");
    win.loadFile(filePath, hashRoute ? { hash: hashRoute } : undefined);
  } else {
    const url = hashRoute
      ? `http://localhost:5173/#${hashRoute}`
      : "http://localhost:5173";
    win.loadURL(url);
  }
}

function createMainWindow() {
  mainWindow = new BrowserWindow({
    width: EXPANDED_SIZE.width,
    height: EXPANDED_SIZE.height,
    minWidth: EXPANDED_SIZE.minWidth,
    minHeight: EXPANDED_SIZE.minHeight,
    title: "NOVA AI Assistant",
    alwaysOnTop: true,
    frame: false,
    transparent: true,
    backgroundColor: "#00000000",
    autoHideMenuBar: true,
    show: false,
    webPreferences: {
      preload: path.join(__dirname, "preload.cjs"),
      contextIsolation: true,
      nodeIntegration: false,
    },
  });

  loadRenderer(mainWindow);

  mainWindow.once("ready-to-show", () => {
    mainWindow.show();
  });

  mainWindow.on("closed", () => {
    mainWindow = null;
    stopWakeWord().catch(() => {});
    if (orbWindow && !orbWindow.isDestroyed()) {
      orbWindow.close();
    }
  });
}

function createOrbWindow() {
  orbWindow = new BrowserWindow({
    width: ORB_SIZE,
    height: ORB_SIZE,
    frame: false,
    transparent: true,
    alwaysOnTop: true,
    skipTaskbar: true,
    resizable: false,
    hasShadow: false,
    backgroundColor: "#00000000",
    show: false,
    webPreferences: {
      preload: path.join(__dirname, "preload.cjs"),
      contextIsolation: true,
      nodeIntegration: false,
    },
  });

  loadRenderer(orbWindow, "/orb");

  orbWindow.on("closed", () => {
    orbWindow = null;
  });
}

function validateSender(event) {
  const frame = event.senderFrame;

  if (!frame || frame !== event.sender.mainFrame) {
    throw new Error("Untrusted IPC sender.");
  }

  const url = new URL(frame.url);
  const trusted = app.isPackaged
    ? url.protocol === "file:"
    : url.origin === "http://localhost:5173";

  if (!trusted) {
    throw new Error("Untrusted application origin.");
  }
}

function registerIpcHandlers() {
  // AI Chat IPC handlers (API key stays strictly in Main Process)
  ipcMain.handle("nova:status", (event) => {
    validateSender(event);
    return aiService.getStatus();
  });

  ipcMain.handle("nova:chat", async (event, message) => {
    validateSender(event);
    return aiService.sendMessage(message);
  });

  ipcMain.handle("nova:voice-chat", async (event, payload) => {
    validateSender(event);
    return aiService.sendAudioMessage(payload || {});
  });

  ipcMain.handle("nova:reset", (event) => {
    validateSender(event);
    return aiService.resetChat();
  });

  // Allowlisted Desktop Control IPC handlers
  ipcMain.handle("desktop:open-app", async (event, appName) => {
    validateSender(event);
    return openApp(appName);
  });

  ipcMain.handle("desktop:open-website", async (event, site) => {
    validateSender(event);
    return openWebsite(site);
  });

  ipcMain.handle("desktop:search-web", async (event, query) => {
    validateSender(event);
    return searchWeb(query);
  });

  // Wake-word (openWakeWord Python bridge) IPC handlers
  ipcMain.handle("wakeword:start", async (event, options) => {
    validateSender(event);
    return startWakeWord(options);
  });

  ipcMain.handle("wakeword:stop", async (event) => {
    validateSender(event);
    return stopWakeWord();
  });

  ipcMain.handle("wakeword:status", (event) => {
    validateSender(event);
    return getWakeWordStatus();
  });

  // Switch to circular mini-orb mode
  ipcMain.on("nova:minimize-to-orb", () => {
    if (!mainWindow || mainWindow.isDestroyed()) return;
    if (!orbWindow || orbWindow.isDestroyed()) {
      createOrbWindow();
    }

    const bounds = mainWindow.getBounds();
    // Place the orb near the top-right corner of the main window
    const orbX = bounds.x + Math.max(0, bounds.width - ORB_SIZE - 16);
    const orbY = bounds.y + 12;
    orbWindow.setPosition(orbX, orbY);

    mainWindow.hide();
    orbWindow.show();
    orbWindow.setAlwaysOnTop(true);
  });

  // Restore full floating NOVA assistant
  ipcMain.on("nova:restore", () => {
    if (orbWindow && !orbWindow.isDestroyed()) {
      orbWindow.hide();
    }
    if (!mainWindow || mainWindow.isDestroyed()) {
      createMainWindow();
      return;
    }
    if (mainWindow.isMinimized()) {
      mainWindow.restore();
    }
    mainWindow.show();
    mainWindow.focus();
  });

  // Allow dragging the circular orb anywhere on the desktop while preserving click-to-restore
  ipcMain.on("nova:move-orb", (_event, { dx, dy }) => {
    if (!orbWindow || orbWindow.isDestroyed()) return;
    const [x, y] = orbWindow.getPosition();
    orbWindow.setPosition(Math.round(x + dx), Math.round(y + dy));
  });

  // Floating Window controls
  ipcMain.on("window:minimize", () => {
    if (mainWindow && !mainWindow.isDestroyed()) mainWindow.minimize();
  });

  ipcMain.on("window:close", () => {
    stopWakeWord().catch(() => {});
    if (orbWindow && !orbWindow.isDestroyed()) {
      orbWindow.close();
    }
    if (mainWindow && !mainWindow.isDestroyed()) {
      mainWindow.close();
    }
  });

  ipcMain.handle("window:toggle-compact", () => {
    if (!mainWindow) return { isCompact };

    if (!isCompact) {
      const [width, height] = mainWindow.getSize();
      lastExpandedBounds = { width, height };
      mainWindow.setMinimumSize(360, COMPACT_SIZE.minHeight);
      mainWindow.setSize(COMPACT_SIZE.width, COMPACT_SIZE.height, true);
      isCompact = true;
    } else {
      mainWindow.setMinimumSize(EXPANDED_SIZE.minWidth, EXPANDED_SIZE.minHeight);
      mainWindow.setSize(
        lastExpandedBounds.width || EXPANDED_SIZE.width,
        Math.max(lastExpandedBounds.height || EXPANDED_SIZE.height, EXPANDED_SIZE.minHeight),
        true
      );
      isCompact = false;
    }

    return { isCompact };
  });

  ipcMain.handle("window:toggle-pin", () => {
    if (!mainWindow) return { alwaysOnTop: true };
    const next = !mainWindow.isAlwaysOnTop();
    mainWindow.setAlwaysOnTop(next);
    return { alwaysOnTop: next };
  });
}

function configurePermissions() {
  const isTrustedOrigin = (originUrl) => {
    try {
      const parsed = new URL(originUrl);
      return app.isPackaged
        ? parsed.protocol === "file:"
        : parsed.origin === "http://localhost:5173";
    } catch {
      return false;
    }
  };

  session.defaultSession.setPermissionCheckHandler(
    (_webContents, permission, requestingOrigin) => {
      if (permission === "media") {
        return isTrustedOrigin(requestingOrigin);
      }
      return false;
    }
  );

  session.defaultSession.setPermissionRequestHandler(
    (webContents, permission, callback) => {
      if (permission === "media" && isTrustedOrigin(webContents.getURL())) {
        callback(true);
        return;
      }
      callback(false);
    }
  );
}

app.whenReady().then(() => {
  // Route fetch through Chromium's network stack so Windows proxy/TLS settings work reliably
  if (net && typeof net.fetch === "function") {
    globalThis.fetch = net.fetch.bind(net);
  }
  configurePermissions();
  registerIpcHandlers();
  createMainWindow();
  createOrbWindow();

  app.on("activate", () => {
    if (BrowserWindow.getAllWindows().length === 0) {
      createMainWindow();
      createOrbWindow();
    }
  });
});

app.on("before-quit", async (event) => {
  if (isQuitting) return;
  if (wakeWordProcess || wakeWordStopPromise) {
    event.preventDefault();
    isQuitting = true;
    try {
      await stopWakeWord();
    } finally {
      app.quit();
    }
  }
});

app.on("window-all-closed", () => {
  stopWakeWord().catch(() => {});
  if (process.platform !== "darwin") {
    app.quit();
  }
});
