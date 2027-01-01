import { useCallback, useEffect, useRef, useState } from "react";
import { X } from "lucide-react";
import { MotionConfig } from "motion/react";
import Sidebar from "./components/Sidebar";
import ChatWindow from "./components/ChatWindow";
import MiniOrb from "./components/MiniOrb";
import { useChat } from "./hooks/useChat";
import { playWakeChime, useVoice } from "./hooks/useVoice";
import { useWakeWord } from "./hooks/useWakeWord";
import { windowActions } from "./services/chatService";

const WAKE_THRESHOLD_KEY = "nova_wake_threshold_v2";

function loadInitialThreshold() {
  try {
    const raw = Number(localStorage.getItem(WAKE_THRESHOLD_KEY));
    if (Number.isFinite(raw) && raw >= 0.1 && raw <= 0.95) {
      return raw;
    }
  } catch {
    // Ignore storage read failures
  }
  return 0.25;
}

function isStopNovaCommand(text) {
  if (!text) return false;
  return /\b(stop\s+nova|nova\s+stop)\b/i.test(text);
}

export default function App() {
  const isOrbMode =
    typeof window !== "undefined" && window.location.hash === "#/orb";

  if (isOrbMode) {
    return <MiniOrb />;
  }

  return <NovaWorkspace />;
}

function NovaWorkspace() {
  const {
    conversations,
    activeConversation,
    activeId,
    messages,
    isLoading,
    orbState: chatOrbState,
    status,
    sendMessage,
    sendVoiceMessage,
    regenerateLastResponse,
    setMessageFeedback,
    startNewChat,
    selectConversation,
    toggleSaveConversation,
    deleteConversation,
    clearAllConversations,
  } = useChat();

  const [wakeWordEnabled, setWakeWordEnabled] = useState(true);
  const [wakeThreshold, setWakeThreshold] = useState(loadInitialThreshold);
  const [activeVoiceSession, setActiveVoiceSession] = useState(false);

  useEffect(() => {
    try {
      localStorage.setItem(WAKE_THRESHOLD_KEY, String(wakeThreshold));
    } catch {
      // Ignore storage write failures
    }
  }, [wakeThreshold]);

  const activeVoiceSessionRef = useRef(false);
  activeVoiceSessionRef.current = activeVoiceSession;

  const voiceSpeakRef = useRef(null);
  const autoSpeakRef = useRef(true);
  const continuousModeRef = useRef(true);
  const voiceStartRef = useRef(null);
  const voiceStopRef = useRef(null);
  const voiceCancelRef = useRef(null);
  const stopStandbyRef = useRef(null);

  const handleSpeakEnd = useCallback(({ completed } = {}) => {
    if (
      completed &&
      activeVoiceSessionRef.current &&
      continuousModeRef.current
    ) {
      // Brief pause prevents catching speaker tail before re-arming mic
      setTimeout(() => {
        if (activeVoiceSessionRef.current && continuousModeRef.current) {
          voiceStartRef.current?.();
        }
      }, 220);
    }
  }, []);

  const handleSendWithSpeech = useCallback(
    async (text, attachments = []) => {
      const result = await sendMessage(text, attachments);
      if (result?.ok && result.text && autoSpeakRef.current) {
        voiceSpeakRef.current?.(result.text, result.lang);
      }
      return result;
    },
    [sendMessage]
  );

  const handleVoiceAudio = useCallback(
    async (audioPayload) => {
      const result = await sendVoiceMessage(audioPayload);

      // Voice command: "Stop NOVA" returns to wake-word standby
      if (result?.transcript && isStopNovaCommand(result.transcript)) {
        activeVoiceSessionRef.current = false;
        setActiveVoiceSession(false);
        voiceSpeakRef.current?.("Returning to standby.", "en");
        return result;
      }

      if (result?.ok && result.text) {
        const spoke =
          autoSpeakRef.current &&
          voiceSpeakRef.current?.(result.text, result.lang);

        // If TTS is muted or unavailable in continuous mode, re-arm listening immediately
        if (
          !spoke &&
          activeVoiceSessionRef.current &&
          continuousModeRef.current
        ) {
          setTimeout(() => {
            if (activeVoiceSessionRef.current && continuousModeRef.current) {
              voiceStartRef.current?.();
            }
          }, 220);
        }
      } else if (
        activeVoiceSessionRef.current &&
        continuousModeRef.current
      ) {
        setTimeout(() => {
          if (activeVoiceSessionRef.current && continuousModeRef.current) {
            voiceStartRef.current?.();
          }
        }, 400);
      }

      return result;
    },
    [sendVoiceMessage]
  );

  const handleNoSpeechTimeout = useCallback(() => {
    // Auto-return to standby after 6s of silence without speech
    activeVoiceSessionRef.current = false;
    setActiveVoiceSession(false);
  }, []);

  const voice = useVoice({
    onAudioCaptured: handleVoiceAudio,
    onSpeakEnd: handleSpeakEnd,
    onNoSpeechTimeout: handleNoSpeechTimeout,
    continuous: true,
    noSpeechTimeoutMs: 6000,
  });

  voiceSpeakRef.current = voice.speak;
  autoSpeakRef.current = voice.autoSpeak;
  continuousModeRef.current = voice.continuousMode;
  voiceStartRef.current = voice.startListening;
  voiceStopRef.current = voice.stopListening;
  voiceCancelRef.current = voice.cancelListening;

  const handleWakeDetected = useCallback(async () => {
    // Restore floating NOVA window if minimized to circular orb, chime, and start listening
    windowActions.restore();
    playWakeChime();
    await stopStandbyRef.current?.();
    activeVoiceSessionRef.current = true;
    setActiveVoiceSession(true);
    voiceStartRef.current?.();
  }, []);

  const wakeWord = useWakeWord({
    onWakeDetected: handleWakeDetected,
  });

  stopStandbyRef.current = wakeWord.stopStandby;

  // Automatically manage wake-word standby when idle
  useEffect(() => {
    const busy =
      voice.isListening ||
      voice.isSpeaking ||
      isLoading ||
      activeVoiceSession;

    if (
      wakeWordEnabled &&
      wakeWord.isConfigured &&
      wakeWord.isLoaded &&
      !busy
    ) {
      wakeWord.startStandby({ threshold: wakeThreshold });
    } else if (wakeWord.isStandbyListening && (busy || !wakeWordEnabled)) {
      wakeWord.stopStandby();
    }
  }, [
    wakeWordEnabled,
    wakeThreshold,
    wakeWord.isConfigured,
    wakeWord.isLoaded,
    wakeWord.isStandbyListening,
    wakeWord.startStandby,
    wakeWord.stopStandby,
    voice.isListening,
    voice.isSpeaking,
    isLoading,
    activeVoiceSession,
  ]);

  const handleToggleMic = useCallback(async () => {
    if (!voice.isListening) {
      await wakeWord.stopStandby();
      activeVoiceSessionRef.current = true;
      setActiveVoiceSession(true);
    }
    voice.toggleListening();
  }, [voice, wakeWord]);

  const handleManualStop = useCallback(() => {
    activeVoiceSessionRef.current = false;
    setActiveVoiceSession(false);
    voice.cancelListening();
    voice.stopSpeaking();
  }, [voice]);

  const [isSidebarOpen, setIsSidebarOpen] = useState(() =>
    typeof window !== "undefined" ? window.innerWidth > 768 : true
  );
  const [isCompact, setIsCompact] = useState(false);
  const [alwaysOnTop, setAlwaysOnTop] = useState(true);
  const [settingsOpen, setSettingsOpen] = useState(false);

  const handleToggleWakeWord = useCallback(() => {
    if (!wakeWord.isConfigured) {
      setSettingsOpen(true);
      return;
    }
    setWakeWordEnabled((prev) => !prev);
  }, [wakeWord.isConfigured]);

  const effectiveOrbState = voice.isListening
    ? "listening"
    : isLoading
    ? "thinking"
    : voice.isSpeaking
    ? "speaking"
    : wakeWord.isStandbyListening
    ? "standby"
    : chatOrbState;

  useEffect(() => {
    const handleResize = () => {
      if (window.innerWidth <= 768) {
        setIsSidebarOpen(false);
      }
    };
    window.addEventListener("resize", handleResize);
    return () => window.removeEventListener("resize", handleResize);
  }, []);

  const handleToggleCompact = async () => {
    const res = await windowActions.toggleCompact();
    if (res && typeof res.isCompact === "boolean") {
      setIsCompact(res.isCompact);
    }
  };

  const handleTogglePin = async () => {
    const res = await windowActions.togglePin();
    if (res && typeof res.alwaysOnTop === "boolean") {
      setAlwaysOnTop(res.alwaysOnTop);
    }
  };

  const handleSelectChat = (id) => {
    selectConversation(id);
    if (window.innerWidth <= 768) {
      setIsSidebarOpen(false);
    }
  };

  const handleNewChat = () => {
    handleManualStop();
    startNewChat();
    if (window.innerWidth <= 768) {
      setIsSidebarOpen(false);
    }
  };

  return (
    <MotionConfig reducedMotion="user">
      <div className={`app-layout ${isCompact ? "is-compact" : ""}`}>
        {!isCompact && (
          <Sidebar
            conversations={conversations}
            activeId={activeId}
            isOpen={isSidebarOpen}
            modelName={status?.model || "gemini-3.5-flash-lite"}
            hasApiKey={Boolean(status?.hasApiKey)}
            onCloseSidebar={() => setIsSidebarOpen(false)}
            onNewChat={handleNewChat}
            onSelectChat={handleSelectChat}
            onToggleSave={toggleSaveConversation}
            onDeleteChat={deleteConversation}
            onOpenSettings={() => setSettingsOpen(true)}
          />
        )}

        <ChatWindow
          conversationTitle={activeConversation?.title}
          messages={messages}
          isLoading={isLoading}
          orbState={effectiveOrbState}
          voice={voice}
          wakeWord={wakeWord}
          wakeWordEnabled={wakeWordEnabled}
          activeVoiceSession={activeVoiceSession}
          status={status}
          isSidebarOpen={isSidebarOpen}
          isCompact={isCompact}
          alwaysOnTop={alwaysOnTop}
          onToggleSidebar={() => setIsSidebarOpen((prev) => !prev)}
          onToggleWakeWord={handleToggleWakeWord}
          onToggleMic={handleToggleMic}
          onManualStop={handleManualStop}
          onTogglePin={handleTogglePin}
          onToggleCompact={handleToggleCompact}
          onMinimize={windowActions.minimizeToOrb}
          onClose={windowActions.close}
          onSend={(text, attachments) => handleSendWithSpeech(text, attachments)}
          onRegenerate={regenerateLastResponse}
          onFeedback={(msgId, fb) =>
            activeId && setMessageFeedback(activeId, msgId, fb)
          }
        />

        {settingsOpen && (
          <div
            className="modal-backdrop"
            onClick={() => setSettingsOpen(false)}
          >
            <div
              className="settings-modal"
              onClick={(e) => e.stopPropagation()}
            >
              <div className="settings-modal-header">
                <div className="settings-modal-title-wrap">
                  <span className="settings-modal-dot" aria-hidden="true" />
                  <h3>System &amp; Voice Configuration</h3>
                </div>
                <button
                  type="button"
                  className="sidebar-icon-btn"
                  onClick={() => setSettingsOpen(false)}
                  aria-label="Close settings"
                >
                  <X size={15} />
                </button>
              </div>

              <div className="settings-row">
                <div>
                  <div className="settings-label">AI Model</div>
                  <div className="settings-sub">Configured in .env (GEMINI_MODEL)</div>
                </div>
                <span className="settings-pill">
                  {status?.model || "gemini-3.5-flash-lite"}
                </span>
              </div>

              <div className="settings-row">
                <div>
                  <div className="settings-label">Gemini API Key</div>
                  <div className="settings-sub">Stored securely in main process</div>
                </div>
                <span
                  className={`settings-pill ${
                    status?.hasApiKey ? "is-ok" : "is-warn"
                  }`}
                >
                  {status?.hasApiKey ? "Connected" : "Missing"}
                </span>
              </div>

              <div className="settings-row">
                <div>
                  <div className="settings-label">
                    Wake Word ({wakeWord.model || "Hey NOVA"})
                  </div>
                  <div className="settings-sub">
                    {wakeWord.isConfigured
                      ? wakeWord.wakeError
                        ? wakeWord.wakeError
                        : "Local openWakeWord standby + 'Stop NOVA'"
                      : `Unavailable: ${wakeWord.missingItems.join(", ")}`}
                  </div>
                </div>
                {wakeWord.isConfigured ? (
                  <button
                    type="button"
                    className={`settings-action-btn ${
                      wakeWordEnabled ? "is-active" : ""
                    }`}
                    onClick={() => setWakeWordEnabled((p) => !p)}
                  >
                    {wakeWordEnabled ? "Standby On" : "Standby Off"}
                  </button>
                ) : (
                  <span className="settings-pill is-warn">Unavailable</span>
                )}
              </div>

              {wakeWord.isConfigured && (
                <div className="settings-row">
                  <div>
                    <div className="settings-label">
                      Wake-Word Sensitivity ({wakeThreshold.toFixed(2)})
                    </div>
                    <div className="settings-sub">
                      Lower triggers easier; higher reduces false wakes
                    </div>
                  </div>
                  <input
                    type="range"
                    min="0.10"
                    max="0.80"
                    step="0.05"
                    value={wakeThreshold}
                    onChange={(e) => setWakeThreshold(Number(e.target.value))}
                    className="settings-slider"
                    aria-label="Wake-word sensitivity threshold"
                  />
                </div>
              )}

              <div className="settings-row">
                <div>
                  <div className="settings-label">Voice Session Mode</div>
                  <div className="settings-sub">
                    Continuous auto-sends on ~1.5s silence
                  </div>
                </div>
                <button
                  type="button"
                  className={`settings-action-btn ${
                    voice.continuousMode ? "is-active" : ""
                  }`}
                  onClick={() => voice.setContinuousMode((p) => !p)}
                >
                  {voice.continuousMode ? "Continuous" : "Push-to-Talk"}
                </button>
              </div>

              <div className="settings-row">
                <div>
                  <div className="settings-label">Spoken Voice Responses</div>
                  <div className="settings-sub">
                    Language-aware Tamil &amp; English TTS
                  </div>
                </div>
                <button
                  type="button"
                  className={`settings-action-btn ${
                    voice.autoSpeak ? "is-active" : ""
                  }`}
                  onClick={() => voice.setAutoSpeak((p) => !p)}
                >
                  {voice.autoSpeak ? "Enabled" : "Muted"}
                </button>
              </div>

              <div className="settings-row">
                <div>
                  <div className="settings-label">Floating Always-on-Top</div>
                  <div className="settings-sub">
                    Keep NOVA HUD above other windows
                  </div>
                </div>
                <button
                  type="button"
                  className={`settings-action-btn ${
                    alwaysOnTop ? "is-active" : ""
                  }`}
                  onClick={handleTogglePin}
                >
                  {alwaysOnTop ? "Pinned" : "Unpinned"}
                </button>
              </div>

              <button
                type="button"
                className="settings-danger-btn"
                onClick={async () => {
                  await clearAllConversations();
                  setSettingsOpen(false);
                }}
              >
                Clear All Conversation History
              </button>
            </div>
          </div>
        )}
      </div>
    </MotionConfig>
  );
}
