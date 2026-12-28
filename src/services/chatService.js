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

export const windowActions = {
  minimizeToOrb: () => window.nova?.minimizeToOrb?.(),
  restore: () => window.nova?.restore?.(),
  minimize: () => window.nova?.minimizeWindow?.(),
  close: () => window.nova?.closeWindow?.(),
  toggleCompact: () => window.nova?.toggleCompact?.(),
  togglePin: () => window.nova?.toggleAlwaysOnTop?.(),
};
