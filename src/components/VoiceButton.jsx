import { Mic, MicOff } from "lucide-react";

export default function VoiceButton({
  isListening,
  disabled,
  supported,
  continuousMode = false,
  onClick,
}) {
  if (!supported) return null;

  return (
    <button
      type="button"
      className={`composer-tool-btn voice-ptt-btn ${
        isListening ? "is-listening" : ""
      }`}
      onClick={onClick}
      disabled={disabled}
      title={
        isListening
          ? "Stop listening & send"
          : continuousMode
          ? "Start live voice session"
          : "Push to talk to NOVA"
      }
      aria-label={isListening ? "Stop listening" : "Speak to NOVA"}
    >
      {isListening ? <MicOff size={15} /> : <Mic size={15} />}
      <span>{isListening ? "Stop & Send" : "Speak"}</span>
    </button>
  );
}
