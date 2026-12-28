import { useCallback, useEffect, useRef, useState } from "react";
import { X } from "lucide-react";
import { MotionConfig } from "motion/react";
import Sidebar from "./components/Sidebar";
import ChatWindow from "./components/ChatWindow";
import MiniOrb from "./components/MiniOrb";
import { useChat } from "./hooks/useChat";
import { useVoice } from "./hooks/useVoice";
import { windowActions } from "./services/chatService";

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

  const voiceSpeakRef = useRef(null);
  const autoSpeakRef = useRef(true);

  const handleSendWithSpeech = useCallback(
    async (text, attachments = []) => {
      const result = await sendMessage(text, attachments);
      if (result?.ok && result.text && autoSpeakRef.current) {
        voiceSpeakRef.current?.(result.text);
      }
      return result;
    },
    [sendMessage]
  );

  const handleVoiceAudio = useCallback(
    async (audioPayload) => {
      const result = await sendVoiceMessage(audioPayload);
      if (result?.ok && result.text) {
        voiceSpeakRef.current?.(result.text);
      }
      return result;
    },
    [sendVoiceMessage]
  );

  const voice = useVoice({
    onAudioCaptured: handleVoiceAudio,
  });

  voiceSpeakRef.current = voice.speak;
  autoSpeakRef.current = voice.autoSpeak;

  const effectiveOrbState = voice.isListening
    ? "listening"
    : isLoading
    ? "thinking"
    : voice.isSpeaking
    ? "speaking"
    : chatOrbState;

  const [isSidebarOpen, setIsSidebarOpen] = useState(() =>
    typeof window !== "undefined" ? window.innerWidth > 768 : true
  );
  const [isCompact, setIsCompact] = useState(false);
  const [alwaysOnTop, setAlwaysOnTop] = useState(true);
  const [settingsOpen, setSettingsOpen] = useState(false);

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
          status={status}
          isSidebarOpen={isSidebarOpen}
          isCompact={isCompact}
          alwaysOnTop={alwaysOnTop}
          onToggleSidebar={() => setIsSidebarOpen((prev) => !prev)}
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
                <h3>Settings &amp; Workspace</h3>
                <button
                  type="button"
                  className="sidebar-icon-btn"
                  onClick={() => setSettingsOpen(false)}
                  aria-label="Close settings"
                >
                  <X size={16} />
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
                  className={`settings-pill ${status?.hasApiKey ? "" : "is-warn"}`}
                >
                  {status?.hasApiKey ? "Connected" : "Missing"}
                </span>
              </div>

              <div className="settings-row">
                <div>
                  <div className="settings-label">Spoken Voice Responses</div>
                  <div className="settings-sub">Read NOVA replies aloud via TTS</div>
                </div>
                <button
                  type="button"
                  className="code-copy-btn"
                  onClick={() => voice.setAutoSpeak((p) => !p)}
                >
                  {voice.autoSpeak ? "Enabled" : "Muted"}
                </button>
              </div>

              <div className="settings-row">
                <div>
                  <div className="settings-label">Floating Always-on-Top</div>
                  <div className="settings-sub">Keep NOVA above other windows</div>
                </div>
                <button
                  type="button"
                  className="code-copy-btn"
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
