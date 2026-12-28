const { app, BrowserWindow, ipcMain, net, session } = require("electron");
const dns = require("dns");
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

app.on("window-all-closed", () => {
  if (process.platform !== "darwin") {
    app.quit();
  }
});
