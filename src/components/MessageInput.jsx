import { useRef, useState } from "react";
import { motion } from "motion/react";
import { Paperclip, SendHorizontal, Loader2, X, Square } from "lucide-react";
import VoiceButton from "./VoiceButton";

export default function MessageInput({
  onSend,
  isLoading,
  disabled,
  micSupported,
  isListening,
  isSpeaking,
  activeVoiceSession,
  continuousMode,
  onToggleContinuous,
  onToggleListening,
  onManualStop,
}) {
  const [value, setValue] = useState("");
  const [attachments, setAttachments] = useState([]);

  const textareaRef = useRef(null);
  const fileInputRef = useRef(null);

  const adjustHeight = () => {
    const el = textareaRef.current;
    if (!el) return;
    el.style.height = "auto";
    el.style.height = `${Math.min(el.scrollHeight, 120)}px`;
  };

  const handleSubmit = () => {
    const trimmed = value.trim();
    if ((!trimmed && attachments.length === 0) || isLoading || disabled) return;
    onSend(trimmed, attachments);
    setValue("");
    setAttachments([]);
    if (textareaRef.current) {
      textareaRef.current.style.height = "auto";
    }
  };

  const handleKeyDown = (e) => {
    if (e.key === "Enter" && !e.shiftKey) {
      e.preventDefault();
      handleSubmit();
    }
  };

  const handleFilePick = async (e) => {
    const files = Array.from(e.target.files || []);
    if (files.length === 0) return;

    const loaded = await Promise.all(
      files.slice(0, 3).map(
        (file) =>
          new Promise((resolve) => {
            const reader = new FileReader();
            reader.onload = () =>
              resolve({
                name: file.name,
                content: typeof reader.result === "string" ? reader.result : "",
              });
            reader.onerror = () => resolve(null);
            reader.readAsText(file);
          })
      )
    );

    setAttachments((prev) => [...prev, ...loaded.filter(Boolean)]);
    e.target.value = "";
  };

  const canSend =
    (value.trim().length > 0 || attachments.length > 0) &&
    !isLoading &&
    !disabled;

  const showStopButton = isListening || isSpeaking || activeVoiceSession;

  return (
    <div className="composer-outer">
      <form
        className={`composer-card ${isListening ? "is-listening" : ""}`}
        onSubmit={(e) => {
          e.preventDefault();
          handleSubmit();
        }}
      >
        {attachments.length > 0 && (
          <div className="attachment-strip">
            {attachments.map((file, idx) => (
              <span key={`${file.name}-${idx}`} className="attachment-chip">
                {file.name}
                <button
                  type="button"
                  onClick={() =>
                    setAttachments((prev) => prev.filter((_, i) => i !== idx))
                  }
                  aria-label={`Remove ${file.name}`}
                >
                  <X size={12} />
                </button>
              </span>
            ))}
          </div>
        )}

        <div className="composer-row">
          <input
            ref={fileInputRef}
            type="file"
            multiple
            accept=".txt,.md,.json,.csv,.js,.jsx,.ts,.tsx,.py,.html,.css"
            style={{ display: "none" }}
            onChange={handleFilePick}
          />

          <button
            type="button"
            className="composer-tool-btn"
            onClick={() => fileInputRef.current?.click()}
            disabled={isLoading || disabled}
            title="Attach text or code file"
            aria-label="Attach file"
          >
            <Paperclip size={16} />
          </button>

          <textarea
            ref={textareaRef}
            className="composer-textarea"
            rows={1}
            value={value}
            onChange={(e) => {
              setValue(e.target.value);
              adjustHeight();
            }}
            onKeyDown={handleKeyDown}
            placeholder={
              disabled
                ? "Add GEMINI_API_KEY in .env to start..."
                : isListening
                ? continuousMode
                  ? 'Listening... speak naturally (auto-sends on pause, or say "Stop NOVA")'
                  : "Listening... click Stop & Send when finished"
                : "Message or speak to NOVA..."
            }
            disabled={isLoading || disabled}
          />

          {showStopButton && (
            <button
              type="button"
              className="composer-stop-btn"
              onClick={onManualStop}
              title="Stop voice session and return to standby"
              aria-label="End voice session"
            >
              <Square size={11} fill="currentColor" />
              <span>Stop</span>
            </button>
          )}

          <VoiceButton
            supported={micSupported}
            isListening={isListening}
            continuousMode={continuousMode}
            disabled={isLoading || disabled}
            onClick={onToggleListening}
          />

          <motion.button
            type="submit"
            className="composer-send-btn"
            disabled={!canSend}
            whileHover={canSend ? { scale: 1.05 } : undefined}
            whileTap={canSend ? { scale: 0.95 } : undefined}
            title="Send message"
            aria-label="Send message"
          >
            {isLoading ? (
              <Loader2 size={16} className="spin-icon" />
            ) : (
              <SendHorizontal size={16} />
            )}
          </motion.button>
        </div>
      </form>

      <div className="composer-hint">
        <span>Enter to send • Shift + Enter for new line</span>
        <button
          type="button"
          className="hud-mode-switch-btn"
          onClick={onToggleContinuous}
          title="Toggle Continuous auto-send vs Push-to-Talk"
        >
          Mode: {continuousMode ? "Continuous Voice" : "Push-to-Talk"}
        </button>
      </div>
    </div>
  );
}
