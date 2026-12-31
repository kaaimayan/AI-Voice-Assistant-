// Frontend service layer preserving the existing Electron IPC backend contract.

export async function fetchAssistantStatus() {
  if (!window.nova?.getStatus) {
    return { hasApiKey: false, model: "gemini-3.5-flash-lite", bridgeMissing: true };
  }
  return window.nova.getStatus();
}

export async function sendChatMessage(message) {
  if (!window.nova?.sendMessage) {
    throw new Error("Electron IPC bridge not detected. Launch NOVA inside Electron.");
  }
  return window.nova.sendMessage(message);
}

export async function sendVoiceAudioMessage({ base64Audio, mimeType }) {
  if (!window.nova?.sendVoiceMessage) {
    throw new Error("Electron voice IPC bridge not detected. Launch NOVA inside Electron.");
  }
  return window.nova.sendVoiceMessage({ base64Audio, mimeType });
}

export async function resetChatSession() {
  if (window.nova?.resetChat) {
    return window.nova.resetChat();
  }
  return { ok: true };
}

export async function startWakeWord(options) {
  if (!window.nova?.startWakeWord) {
    return {
      ok: false,
      available: false,
      running: false,
      ready: false,
      model: null,
      error: "Electron wake-word IPC bridge not detected.",
      bridgeMissing: true,
    };
  }
  return window.nova.startWakeWord(options);
}

export async function stopWakeWord() {
  if (!window.nova?.stopWakeWord) {
    return {
      ok: false,
      available: false,
      running: false,
      ready: false,
      model: null,
      error: null,
      bridgeMissing: true,
    };
  }
  return window.nova.stopWakeWord();
}

export async function getWakeWordStatus() {
  if (!window.nova?.getWakeWordStatus) {
    return {
      ok: false,
      available: false,
      running: false,
      ready: false,
      model: null,
      error: "Electron wake-word IPC bridge not detected.",
      bridgeMissing: true,
    };
  }
  return window.nova.getWakeWordStatus();
}

export function onWakeWordEvent(callback) {
  if (typeof callback !== "function" || !window.nova?.onWakeWordEvent) {
    return () => {};
  }
  const unsubscribe = window.nova.onWakeWordEvent(callback);
  return typeof unsubscribe === "function" ? unsubscribe : () => {};
}

export const windowActions = {
  minimizeToOrb: () => window.nova?.minimizeToOrb?.(),
  restore: () => window.nova?.restore?.(),
  minimize: () => window.nova?.minimizeWindow?.(),
  close: () => window.nova?.closeWindow?.(),
  toggleCompact: () => window.nova?.toggleCompact?.(),
  togglePin: () => window.nova?.toggleAlwaysOnTop?.(),
};
