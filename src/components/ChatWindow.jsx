import { useEffect, useRef } from "react";
import { KeyRound, AlertCircle, Mic, Square } from "lucide-react";
import ChatHeader from "./ChatHeader";
import WelcomeScreen from "./WelcomeScreen";
import ChatMessage from "./ChatMessage";
import MessageInput from "./MessageInput";

const LIVE_QUICK_CHIPS = [
  "What can you help me with today?",
  "Open Chrome",
  "Explain neural networks simply",
  "Write a Python quick sort function",
];

function getLiveStripMeta(orbState, continuousMode, wakeWordModel) {
  switch (orbState) {
    case "listening":
      return {
        heading: "Listening to you…",
        badge: "LIVE",
        badgeClass: "",
        sub: continuousMode
          ? 'Speak naturally — NOVA auto-sends after a pause, or say "Stop NOVA".'
          : "Push-to-talk active — tap Stop & Send when finished.",
      };
    case "thinking":
      return {
        heading: "Thinking…",
        badge: "PROCESSING",
        badgeClass: "is-thinking",
        sub: "Processing your request and preparing a response.",
      };
    case "speaking":
    case "responding":
      return {
        heading: "NOVA is speaking…",
        badge: "AUDIO OUT",
        badgeClass: "is-speaking",
        sub: "Tap the mic to interrupt, or click Stop to return to standby.",
      };
    case "standby":
      return {
        heading: `Standby · "${wakeWordModel || "Hey NOVA"}"`,
        badge: "STANDBY",
        badgeClass: "",
        sub: "Hands-free wake word active, or tap the mic below to speak now.",
      };
    case "error":
      return {
        heading: "Attention needed",
        badge: "ERROR",
        badgeClass: "is-thinking",
        sub: "Check the banner above or tap the mic to try again.",
      };
    default:
      return {
        heading: "Live Voice Session",
        badge: continuousMode ? "CONTINUOUS" : "PUSH-TO-TALK",
        badgeClass: "",
        sub: "Speak with NOVA or type a message below.",
      };
  }
}

export default function ChatWindow({
  conversationTitle,
  messages,
  isLoading,
  orbState,
  voice,
  wakeWord,
  wakeWordEnabled,
  activeVoiceSession,
  status,
  isSidebarOpen,
  isCompact,
  alwaysOnTop,
  onToggleSidebar,
  onToggleWakeWord,
  onToggleMic,
  onManualStop,
  onTogglePin,
  onToggleCompact,
  onMinimize,
  onClose,
  onSend,
  onRegenerate,
  onFeedback,
}) {
  const scrollEndRef = useRef(null);

  useEffect(() => {
    if (!isCompact && messages.length > 0) {
      scrollEndRef.current?.scrollIntoView({ behavior: "smooth" });
    }
  }, [messages, isLoading, isCompact]);

  const missingKey = status && !status.hasApiKey;

  let lastAssistantId = null;
  for (let i = messages.length - 1; i >= 0; i--) {
    if (messages[i].role === "assistant") {
      lastAssistantId = messages[i].id;
      break;
    }
  }

  const handleOrbClick = () => {
    if (voice.isSpeaking) {
      voice.stopSpeaking();
    } else if (!missingKey && !isLoading) {
      onToggleMic();
    }
  };

  const handleToggleAutoSpeak = () => {
    if (voice.isSpeaking) {
      voice.stopSpeaking();
    } else {
      voice.setAutoSpeak((prev) => !prev);
    }
  };

  const handleToggleContinuous = () => {
    voice.setContinuousMode((prev) => !prev);
  };

  const showHomeHud = messages.length === 0 && !activeVoiceSession;
  const normalizedState = orbState === "responding" ? "speaking" : orbState;
  const stripMeta = getLiveStripMeta(
    normalizedState,
    voice.continuousMode,
    wakeWord?.model
  );

  return (
    <div className="chat-container">
      <ChatHeader
        title={conversationTitle || "New conversation"}
        orbState={orbState}
        audioLevel={voice.audioLevel}
        transcriptPreview={voice.transcriptPreview}
        autoSpeak={voice.autoSpeak}
        isSpeaking={voice.isSpeaking}
        isListening={voice.isListening}
        activeVoiceSession={activeVoiceSession}
        ttsSupported={voice.ttsSupported}
        wakeWordConfigured={wakeWord?.isConfigured}
        wakeWordEnabled={wakeWordEnabled}
        isStandbyListening={wakeWord?.isStandbyListening}
        isSidebarOpen={isSidebarOpen}
        isCompact={isCompact}
        alwaysOnTop={alwaysOnTop}
        onToggleSidebar={onToggleSidebar}
        onOrbClick={handleOrbClick}
        onToggleAutoSpeak={handleToggleAutoSpeak}
        onToggleWakeWord={onToggleWakeWord}
        onManualStop={onManualStop}
        onTogglePin={onTogglePin}
        onToggleCompact={onToggleCompact}
        onMinimize={onMinimize}
        onClose={onClose}
      />

      {!isCompact && (
        <>
          {missingKey && (
            <div className="api-key-banner">
              <KeyRound size={16} />
              <div>
                <strong>API Key Missing:</strong> Add{" "}
                <code>GEMINI_API_KEY=...</code> to <code>.env</code> in the
                project root, then restart NOVA.
              </div>
            </div>
          )}

          {voice.voiceError && (
            <div className="voice-error-banner">
              <AlertCircle size={15} />
              <span>{voice.voiceError}</span>
            </div>
          )}

          <main className="chat-window">
            {showHomeHud ? (
              <WelcomeScreen
                orbState={orbState}
                audioLevel={voice.audioLevel}
                isListening={voice.isListening}
                continuousMode={voice.continuousMode}
                wakeWordConfigured={wakeWord?.isConfigured}
                wakeWordEnabled={wakeWordEnabled}
                isStandbyListening={wakeWord?.isStandbyListening}
                wakeModel={wakeWord?.model}
                modelName={status?.model || "gemini-3.5-flash-lite"}
                hasApiKey={!missingKey}
                disabled={missingKey || isLoading}
                onToggleMic={handleOrbClick}
                onToggleContinuous={handleToggleContinuous}
                onSelectPrompt={(prompt) => onSend(prompt, [])}
              />
            ) : (
              <>
                {/* Stitch Live Voice Session Visualizer Strip */}
                <section
                  aria-label="Live voice session status"
                  className={`live-voice-strip is-${normalizedState}`}
                >
                  <div className="live-voice-strip-left">
                    <div
                      className="live-visualizer-pill"
                      aria-hidden="true"
                    >
                      {[0.45, 0.85, 1, 0.78, 0.5].map((mult, idx) => {
                        if (normalizedState === "listening") {
                          return (
                            <span
                              key={idx}
                              className="live-vbar"
                              style={{
                                height: `${Math.max(
                                  6,
                                  Math.round(7 + voice.audioLevel * 20 * mult)
                                )}px`,
                              }}
                            />
                          );
                        }
                        return (
                          <span
                            key={idx}
                            className={`live-vbar ${
                              normalizedState === "speaking"
                                ? "is-speaking"
                                : normalizedState === "thinking"
                                ? "is-thinking"
                                : "is-idle"
                            }`}
                            style={{ animationDelay: `${idx * 120}ms` }}
                          />
                        );
                      })}
                    </div>

                    <div className="live-voice-copy">
                      <div className="live-voice-heading-row">
                        <h2 className="live-voice-heading">
                          {stripMeta.heading}
                        </h2>
                        <span
                          className={`live-voice-badge ${stripMeta.badgeClass}`}
                        >
                          {stripMeta.badge}
                        </span>
                      </div>
                      <p className="live-voice-sub">{stripMeta.sub}</p>
                    </div>
                  </div>

                  <div className="live-voice-controls">
                    <button
                      type="button"
                      className={`live-chip-btn ${
                        voice.continuousMode ? "is-selected" : ""
                      }`}
                      onClick={() => voice.setContinuousMode(true)}
                      aria-pressed={voice.continuousMode}
                    >
                      Continuous
                    </button>
                    <button
                      type="button"
                      className={`live-chip-btn ${
                        !voice.continuousMode ? "is-selected" : ""
                      }`}
                      onClick={() => voice.setContinuousMode(false)}
                      aria-pressed={!voice.continuousMode}
                    >
                      Push-to-Talk
                    </button>

                    {(voice.isListening ||
                      voice.isSpeaking ||
                      activeVoiceSession) && (
                      <button
                        type="button"
                        className="live-chip-btn is-danger"
                        onClick={onManualStop}
                        title="End voice session"
                      >
                        <Square size={10} fill="currentColor" />
                        Stop
                      </button>
                    )}
                  </div>
                </section>

                <div className="chat-messages-inner">
                  {messages.length === 0 && activeVoiceSession && (
                    <div
                      style={{
                        display: "flex",
                        flexWrap: "wrap",
                        gap: "8px",
                        marginTop: "6px",
                      }}
                    >
                      {LIVE_QUICK_CHIPS.map((prompt) => (
                        <button
                          key={prompt}
                          type="button"
                          className="live-chip-btn"
                          disabled={missingKey || isLoading}
                          onClick={() => onSend(prompt, [])}
                        >
                          <Mic size={11} />
                          {prompt}
                        </button>
                      ))}
                    </div>
                  )}

                  {messages.map((msg) => (
                    <ChatMessage
                      key={msg.id}
                      message={msg}
                      isLastAssistant={msg.id === lastAssistantId}
                      isLoading={isLoading}
                      onRegenerate={onRegenerate}
                      onFeedback={onFeedback}
                      onSpeakMessage={(text, lang) => voice.speak(text, lang)}
                    />
                  ))}

                  {isLoading && (
                    <div className="thinking-row">
                      <div className="assistant-avatar" aria-hidden="true">
                        N
                      </div>
                      <div className="thinking-pill">
                        <span>NOVA is thinking</span>
                        <span className="thinking-dots">
                          <span />
                          <span />
                          <span />
                        </span>
                      </div>
                    </div>
                  )}

                  <div ref={scrollEndRef} />
                </div>
              </>
            )}
          </main>

          <MessageInput
            onSend={onSend}
            isLoading={isLoading}
            disabled={missingKey}
            micSupported={voice.micSupported}
            isListening={voice.isListening}
            isSpeaking={voice.isSpeaking}
            activeVoiceSession={activeVoiceSession}
            continuousMode={voice.continuousMode}
            onToggleContinuous={handleToggleContinuous}
            onToggleListening={onToggleMic}
            onManualStop={onManualStop}
          />
        </>
      )}
    </div>
  );
}
