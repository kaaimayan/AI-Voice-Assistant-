import { motion } from "motion/react";
import { BookOpen, Code2, Sparkles, FileText, Mic, MicOff, Wifi } from "lucide-react";
import AIOrb from "./AIOrb";

const SUGGESTED_PROMPTS = [
  {
    icon: BookOpen,
    title: "Explain a complex topic",
    prompt: "Explain quantum computing in simple, intuitive terms with a real-world analogy.",
  },
  {
    icon: Code2,
    title: "Write and debug code",
    prompt: "Write a clean JavaScript debounce function with a brief usage example.",
  },
  {
    icon: Sparkles,
    title: "Generate creative ideas",
    prompt: "Brainstorm 5 creative productivity micro-app ideas for desktop users.",
  },
  {
    icon: FileText,
    title: "Summarize documents",
    prompt: "Give me a concise 5-point framework for summarizing technical design documents.",
  },
];

const WAVE_HEIGHTS = [10, 18, 13, 24, 28, 20, 25, 14, 19, 11];

function getVoiceModuleLabel(orbState, isStandbyListening, wakeWordEnabled) {
  switch (orbState) {
    case "listening":
      return { text: "LISTENING", tone: "is-ok" };
    case "thinking":
      return { text: "THINKING", tone: "is-warn" };
    case "speaking":
    case "responding":
      return { text: "SPEAKING", tone: "is-ok" };
    case "error":
      return { text: "ERROR", tone: "is-danger" };
    case "standby":
      return { text: "STANDBY", tone: "is-ok" };
    default:
      if (isStandbyListening) return { text: "STANDBY", tone: "is-ok" };
      return wakeWordEnabled
        ? { text: "ACTIVE", tone: "is-ok" }
        : { text: "READY", tone: "" };
  }
}

export default function WelcomeScreen({
  orbState = "idle",
  audioLevel = 0,
  isListening = false,
  continuousMode = true,
  wakeWordConfigured = false,
  wakeWordEnabled = true,
  isStandbyListening = false,
  wakeModel = null,
  modelName = "gemini-3.5-flash-lite",
  hasApiKey = false,
  disabled = false,
  onToggleMic,
  onToggleContinuous,
  onSelectPrompt,
}) {
  const voiceStatus = getVoiceModuleLabel(
    orbState,
    isStandbyListening,
    wakeWordEnabled
  );

  const promptLine = isListening
    ? continuousMode
      ? 'Listening… speak naturally (auto-sends on pause, or say "Stop NOVA")'
      : "Listening… click mic or orb again to send"
    : isStandbyListening
    ? `Standby active (${wakeModel || "Hey NOVA"}) — say wake phrase or tap mic`
    : 'Tap mic or orb to speak — "Hi, how can I help you..."';

  return (
    <div className="hud-home-stage">
      {/* Main 3-Column HUD Stage */}
      <div className="hud-home-grid">
        {/* Left Hero & Mic Trigger */}
        <motion.section
          className="hud-hero-col"
          initial={{ opacity: 0, x: -12 }}
          animate={{ opacity: 1, x: 0 }}
          transition={{ duration: 0.35 }}
        >
          <div>
            <div className="hud-hero-eyebrow">MAKE YOUR OWN</div>
            <h1 className="hud-hero-title">NOVA</h1>
            <div className="hud-hero-divider" />
            <div className="hud-hero-sub">VOICE ASSISTANT</div>
          </div>

          <div className="hud-mic-cta-row">
            <button
              type="button"
              className={`hud-mic-circle-btn ${isListening ? "is-listening" : ""}`}
              onClick={onToggleMic}
              disabled={disabled}
              aria-label={isListening ? "Stop listening" : "Activate voice assistant"}
              title={isListening ? "Stop & send audio" : "Start live voice session"}
            >
              {isListening ? <MicOff size={20} /> : <Mic size={20} />}
            </button>
            <div className="hud-mic-vsep" aria-hidden="true" />
            <div className="hud-tagline">
              <span>
                BUILT BY <strong>YOU.</strong>
              </span>
              <span>
                POWERED BY <strong>INTELLIGENCE.</strong>
              </span>
            </div>
          </div>

          <p className="hud-voice-prompt">{promptLine}</p>
        </motion.section>

        {/* Center Concentric NOVA Core Orb */}
        <section className="hud-orb-col" aria-label="NOVA voice core">
          <AIOrb
            state={orbState}
            audioLevel={audioLevel}
            disabled={disabled}
            onClick={onToggleMic}
          />
        </section>

        {/* Right System Status Panel */}
        <motion.aside
          className="hud-status-col"
          initial={{ opacity: 0, x: 12 }}
          animate={{ opacity: 1, x: 0 }}
          transition={{ duration: 0.35 }}
        >
          <div className="hud-status-card">
            <div className="hud-status-card-header">
              <span>SYSTEM STATUS</span>
              <div className="hud-status-dots" aria-hidden="true">
                <span />
                <span />
                <span />
              </div>
            </div>

            <dl className="hud-status-list">
              <div className="hud-status-row">
                <dt>POWER CORE</dt>
                <dd>100%</dd>
              </div>
              <div className="hud-status-row">
                <dt>SYSTEMS</dt>
                <dd className={hasApiKey ? "is-ok" : "is-warn"}>
                  {hasApiKey ? "ONLINE" : "KEY NEEDED"}
                </dd>
              </div>
              <div className="hud-status-row">
                <dt>NETWORK</dt>
                <dd>{hasApiKey ? "SECURE" : "OFFLINE"}</dd>
              </div>
              <div className="hud-status-row">
                <dt>VOICE MODULE</dt>
                <dd className={voiceStatus.tone}>{voiceStatus.text}</dd>
              </div>
              <div className="hud-status-row">
                <dt>SESSION MODE</dt>
                <dd>
                  <button
                    type="button"
                    className="hud-mode-switch-btn"
                    onClick={onToggleContinuous}
                    title="Switch between Continuous Voice and Push-to-Talk"
                  >
                    {continuousMode ? "CONTINUOUS" : "PUSH-TO-TALK"}
                  </button>
                </dd>
              </div>
            </dl>
          </div>
        </motion.aside>
      </div>

      {/* Quick Prompt Chips */}
      <section className="hud-quick-prompts" aria-label="Quick prompts">
        {SUGGESTED_PROMPTS.map((item) => {
          const Icon = item.icon;
          return (
            <button
              key={item.title}
              type="button"
              className="hud-prompt-chip"
              disabled={disabled}
              onClick={() => onSelectPrompt(item.prompt)}
            >
              <span className="hud-prompt-chip-icon">
                <Icon size={14} />
              </span>
              <span className="hud-prompt-chip-title">{item.title}</span>
            </button>
          );
        })}
      </section>

      {/* Bottom HUD Telemetry & Waveform */}
      <footer className="hud-telemetry-footer">
        <div className="hud-telemetry-metrics tabular-nums">
          <div className="hud-telemetry-item">
            <span className="hud-telemetry-label">MODEL</span>
            <span className="hud-telemetry-val">{modelName}</span>
          </div>
          <div className="hud-telemetry-item">
            <span className="hud-telemetry-label">WAKE</span>
            <span className="hud-telemetry-val">
              {wakeWordConfigured
                ? isStandbyListening
                  ? wakeModel || "STANDBY"
                  : "ARMED"
                : "MANUAL"}
            </span>
          </div>
        </div>

        <div className="hud-waveform-strip" aria-hidden="true">
          {WAVE_HEIGHTS.map((baseH, idx) => {
            const dynamicH = isListening
              ? Math.max(5, Math.round(baseH * (0.45 + audioLevel * 1.1)))
              : baseH;
            return (
              <span
                key={idx}
                className={`hud-wave-bar ${idx % 3 === 1 ? "is-bright" : ""}`}
                style={{
                  height: `${dynamicH}px`,
                  animationDelay: `${idx * 100}ms`,
                  animationPlayState:
                    orbState === "thinking" ? "paused" : "running",
                }}
              />
            );
          })}
        </div>

        <div className="hud-connected-badge">
          <span>{hasApiKey ? "CONNECTED" : "STANDBY"}</span>
          <Wifi size={14} color={hasApiKey ? "#22D3EE" : "#8FAEC4"} />
        </div>
      </footer>
    </div>
  );
}
