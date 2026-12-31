const { contextBridge, ipcRenderer } = require("electron");

contextBridge.exposeInMainWorld("nova", {
  platform: process.platform,
  getStatus: () => ipcRenderer.invoke("nova:status"),
  sendMessage: (message) => ipcRenderer.invoke("nova:chat", message),
  sendVoiceMessage: (payload) => ipcRenderer.invoke("nova:voice-chat", payload),
  resetChat: () => ipcRenderer.invoke("nova:reset"),
  openApp: (appName) => ipcRenderer.invoke("desktop:open-app", appName),
  openWebsite: (site) => ipcRenderer.invoke("desktop:open-website", site),
  searchWeb: (query) => ipcRenderer.invoke("desktop:search-web", query),
  minimizeToOrb: () => ipcRenderer.send("nova:minimize-to-orb"),
  restore: () => ipcRenderer.send("nova:restore"),
  moveOrb: (dx, dy) => ipcRenderer.send("nova:move-orb", { dx, dy }),
  minimizeWindow: () => ipcRenderer.send("window:minimize"),
  toggleCompact: () => ipcRenderer.invoke("window:toggle-compact"),
  toggleAlwaysOnTop: () => ipcRenderer.invoke("window:toggle-pin"),
  closeWindow: () => ipcRenderer.send("window:close"),
  startWakeWord: (options) => ipcRenderer.invoke("wakeword:start", options),
  stopWakeWord: () => ipcRenderer.invoke("wakeword:stop"),
  getWakeWordStatus: () => ipcRenderer.invoke("wakeword:status"),
  onWakeWordEvent: (callback) => {
    if (typeof callback !== "function") {
      return () => {};
    }
    const listener = (_event, payload) => callback(payload);
    ipcRenderer.on("nova:wakeword-event", listener);
    return () => {
      ipcRenderer.removeListener("nova:wakeword-event", listener);
    };
  },
});
