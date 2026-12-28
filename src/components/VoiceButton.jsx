import { Mic, MicOff } from "lucide-react";

export default function VoiceButton({
  isListening,
  disabled,
  supported,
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
      title={isListening ? "Stop listening" : "Push to talk to NOVA"}
      aria-label={isListening ? "Stop listening" : "Speak to NOVA"}
    >
      {isListening ? <MicOff size={17} /> : <Mic size={17} />}
    </button>
  );
}
