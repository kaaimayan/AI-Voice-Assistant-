import { useEffect, useRef } from "react";
import { KeyRound, AlertCircle } from "lucide-react";
import ChatHeader from "./ChatHeader";
import WelcomeScreen from "./WelcomeScreen";
import ChatMessage from "./ChatMessage";
import MessageInput from "./MessageInput";

export default function ChatWindow({
  conversationTitle,
  messages,
  isLoading,
  orbState,
  voice,
  status,
  isSidebarOpen,
  isCompact,
  alwaysOnTop,
  onToggleSidebar,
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
      voice.toggleListening();
    }
  };

  const handleToggleAutoSpeak = () => {
    if (voice.isSpeaking) {
      voice.stopSpeaking();
    } else {
      voice.setAutoSpeak((prev) => !prev);
    }
  };

  return (
    <div className="chat-container">
      <ChatHeader
        title={conversationTitle || "New conversation"}
        orbState={orbState}
        audioLevel={voice.audioLevel}
        transcriptPreview={voice.transcriptPreview}
        autoSpeak={voice.autoSpeak}
        isSpeaking={voice.isSpeaking}
        ttsSupported={voice.ttsSupported}
        isSidebarOpen={isSidebarOpen}
        isCompact={isCompact}
        alwaysOnTop={alwaysOnTop}
        onToggleSidebar={onToggleSidebar}
        onOrbClick={handleOrbClick}
        onToggleAutoSpeak={handleToggleAutoSpeak}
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
                <strong>API Key Missing:</strong> Add <code>GEMINI_API_KEY=...</code> to{" "}
                <code>.env</code> in the project root, then restart NOVA.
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
            {messages.length === 0 ? (
              <WelcomeScreen
                orbState={orbState}
                disabled={missingKey || isLoading}
                onSelectPrompt={(prompt) => onSend(prompt, [])}
              />
            ) : (
              <div className="chat-messages-inner">
                {messages.map((msg) => (
                  <ChatMessage
                    key={msg.id}
                    message={msg}
                    isLastAssistant={msg.id === lastAssistantId}
                    isLoading={isLoading}
                    onRegenerate={onRegenerate}
                    onFeedback={onFeedback}
                  />
                ))}

                {isLoading && (
                  <div className="thinking-row">
                    <div className="assistant-avatar" aria-hidden="true" />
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
            )}
          </main>

          <MessageInput
            onSend={onSend}
            isLoading={isLoading}
            disabled={missingKey}
            micSupported={voice.micSupported}
            isListening={voice.isListening}
            onToggleListening={voice.toggleListening}
          />
        </>
      )}
    </div>
  );
}
