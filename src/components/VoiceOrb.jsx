import { VolumeX } from "lucide-react";

const STATE_TEXT = {
  idle: "Ready",
  standby: "Hey NOVA",
  listening: "Listening...",
  thinking: "Thinking...",
  speaking: "Speaking...",
  responding: "Speaking...",
  error: "Attention",
};

export default function VoiceOrb({
  state = "idle",
  audioLevel = 0,
  transcriptPreview = "",
  onClick,
}) {
  const normalizedState = state === "responding" ? "speaking" : state;
  const waveScale = 1 + Math.min(0.42, audioLevel * 0.45);

  return (
    <div className={`voice-orb-hud is-${normalizedState}`}>
      <button
        type="button"
        className="voice-orb-trigger"
        onClick={onClick}
        title={
          normalizedState === "speaking"
            ? "Click to stop speaking"
            : normalizedState === "listening"
            ? "Click to stop listening"
            : "Click to talk to NOVA"
        }
        aria-label={`NOVA voice state: ${STATE_TEXT[normalizedState] || "Ready"}`}
      >
        <span
          className="voice-orb-core"
          style={
            normalizedState === "listening"
              ? { transform: `scale(${waveScale})` }
              : undefined
          }
        />
        {normalizedState === "thinking" && (
          <span className="voice-orb-spinner" aria-hidden="true" />
        )}
        {normalizedState === "listening" && (
          <span className="voice-orb-waves" aria-hidden="true">
            <i />
            <i />
          </span>
        )}
      </button>

      <div className="voice-orb-meta">
        <span className="voice-orb-label">
          {STATE_TEXT[normalizedState] || "Ready"}
        </span>

        {normalizedState === "listening" && (
          <div className="voice-waveform is-cyan" aria-hidden="true">
            {[0.55, 0.9, 1, 0.8, 0.5].map((mult, i) => (
              <span
                key={i}
                style={{
                  height: `${Math.max(4, Math.round(5 + audioLevel * 13 * mult))}px`,
                }}
              />
            ))}
          </div>
        )}

        {normalizedState === "speaking" && (
          <div className="voice-waveform is-emerald" aria-hidden="true">
            <span />
            <span />
            <span />
            <span />
            <span />
          </div>
        )}
      </div>

      {normalizedState === "speaking" && (
        <span className="voice-stop-hint" aria-hidden="true">
          <VolumeX size={13} />
        </span>
      )}

      {transcriptPreview && normalizedState === "listening" && (
        <span className="voice-transcript-pill" title={transcriptPreview}>
          {transcriptPreview}
        </span>
      )}
    </div>
  );
}
