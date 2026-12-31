import { useEffect, useState } from "react";
import {
  PanelLeftOpen,
  Pin,
  PinOff,
  ChevronUp,
  ChevronDown,
  Minus,
  X,
  Volume2,
  VolumeX,
  Radio,
  Square,
} from "lucide-react";
import VoiceOrb from "./VoiceOrb";

const STATUS_PILL_LABELS = {
  idle: "SYSTEM ONLINE",
  standby: "STANDBY · HEY NOVA",
  listening: "LISTENING · VOICE ACTIVE",
  thinking: "PROCESSING REQUEST",
  speaking: "AUDIO OUTPUT ACTIVE",
  responding: "AUDIO OUTPUT ACTIVE",
  error: "SYSTEM ATTENTION",
};

function formatClockParts(date) {
  const weekday = date
    .toLocaleDateString("en-US", { weekday: "long" })
    .toUpperCase();
  const monthDay = date
    .toLocaleDateString("en-US", { month: "short", day: "numeric" })
    .toUpperCase();
  const timeStr = date.toLocaleTimeString("en-US", {
    hour: "2-digit",
    minute: "2-digit",
    hour12: true,
  });
  const [hhmm, ampm = ""] = timeStr.split(" ");
  return { weekday, monthDay, hhmm, ampm: ampm.toUpperCase() };
}

export default function ChatHeader({
  title,
  orbState,
  audioLevel,
  transcriptPreview,
  autoSpeak,
  isSpeaking,
  isListening,
  activeVoiceSession,
  ttsSupported,
  wakeWordConfigured,
  wakeWordEnabled,
  isStandbyListening,
  isSidebarOpen,
  isCompact,
  alwaysOnTop,
  onToggleSidebar,
  onOrbClick,
  onToggleAutoSpeak,
  onToggleWakeWord,
  onManualStop,
  onTogglePin,
  onToggleCompact,
  onMinimize,
  onClose,
}) {
  const [now, setNow] = useState(() => new Date());

  useEffect(() => {
    const timer = setInterval(() => setNow(new Date()), 15000);
    return () => clearInterval(timer);
  }, []);

  const showManualStop = isListening || isSpeaking || activeVoiceSession;
  const normalizedState = orbState === "responding" ? "speaking" : orbState;
  const { weekday, monthDay, hhmm, ampm } = formatClockParts(now);

  return (
    <header className="chat-header">
      <div className="header-left">
        {!isSidebarOpen && !isCompact && (
          <button
            type="button"
            className="header-btn"
            onClick={onToggleSidebar}
            title="Open sidebar"
            aria-label="Open sidebar"
          >
            <PanelLeftOpen size={15} />
          </button>
        )}

        {(!isSidebarOpen || isCompact) && (
          <div className="header-brand-inline">
            <div className="header-brand-bars" aria-hidden="true">
              <span className="bar-wide" />
              <span className="bar-dot" />
              <span className="bar-dot" />
            </div>
            <span className="header-brand-text">N.O.V.A</span>
          </div>
        )}

        <div className="header-title-wrap">
          {!isCompact && title && title !== "New conversation" && (
            <span className="header-title">{title}</span>
          )}
          {(isCompact || activeVoiceSession || isListening || isSpeaking) && (
            <VoiceOrb
              state={orbState}
              audioLevel={audioLevel}
              transcriptPreview={transcriptPreview}
              onClick={onOrbClick}
            />
          )}
        </div>
      </div>

      {!isCompact && (
        <div
          className={`header-center-pill is-${normalizedState}`}
          aria-live="polite"
        >
          <span className="header-pill-dot" aria-hidden="true" />
          <span className="header-pill-text">
            {STATUS_PILL_LABELS[normalizedState] || "SYSTEM ONLINE"}
          </span>
          <span className="header-pill-dot" aria-hidden="true" />
        </div>
      )}

      <div className="header-right">
        {!isCompact && (
          <div className="hud-clock tabular-nums" aria-hidden="true">
            <div className="hud-clock-date">
              <span>{weekday}</span>
              <span>{monthDay}</span>
            </div>
            <span className="hud-clock-sep" />
            <div>
              <span className="hud-clock-time">{hhmm}</span>
              <span className="hud-clock-ampm">{ampm}</span>
            </div>
          </div>
        )}

        <div className="header-window-controls">
          {showManualStop && (
            <button
              type="button"
              className="header-btn is-stop"
              onClick={onManualStop}
              title="Stop listening and return to standby"
              aria-label="Stop NOVA listening"
            >
              <Square size={11} fill="currentColor" />
              {!isCompact && <span>STOP</span>}
            </button>
          )}

          <button
            type="button"
            className={`header-btn ${
              wakeWordEnabled && (isStandbyListening || wakeWordConfigured)
                ? "is-active"
                : ""
            }`}
            onClick={onToggleWakeWord}
            title={
              !wakeWordConfigured
                ? "Wake word standby (open Settings for details)"
                : wakeWordEnabled
                ? "Wake-word standby enabled (click to disable)"
                : "Enable wake-word standby"
            }
            aria-label="Toggle wake-word standby"
          >
            <Radio size={14} />
          </button>

          {ttsSupported && (
            <button
              type="button"
              className={`header-btn ${
                autoSpeak || isSpeaking ? "is-active" : ""
              }`}
              onClick={onToggleAutoSpeak}
              title={
                isSpeaking
                  ? "Stop speaking"
                  : autoSpeak
                  ? "Voice replies enabled (click to mute)"
                  : "Voice replies muted (click to enable)"
              }
              aria-label="Toggle spoken responses"
            >
              {autoSpeak || isSpeaking ? (
                <Volume2 size={14} />
              ) : (
                <VolumeX size={14} />
              )}
            </button>
          )}

          <button
            type="button"
            className={`header-btn ${alwaysOnTop ? "is-active" : ""}`}
            onClick={onTogglePin}
            title={alwaysOnTop ? "Pinned above other windows" : "Unpinned"}
            aria-label="Toggle always on top"
          >
            {alwaysOnTop ? <Pin size={14} /> : <PinOff size={14} />}
          </button>

          <button
            type="button"
            className="header-btn"
            onClick={onToggleCompact}
            title={isCompact ? "Expand workspace" : "Collapse to compact bar"}
            aria-label={isCompact ? "Expand window" : "Collapse window"}
          >
            {isCompact ? <ChevronDown size={15} /> : <ChevronUp size={15} />}
          </button>

          <button
            type="button"
            className={`header-btn ${!isCompact ? "is-minimize-pill" : ""}`}
            onClick={onMinimize}
            title="Minimize to floating desktop orb"
            aria-label="Minimize to floating orb"
          >
            <Minus size={14} />
            {!isCompact && <span>MINIMIZE</span>}
          </button>

          <button
            type="button"
            className="header-btn is-close"
            onClick={onClose}
            title="Close NOVA"
            aria-label="Close window"
          >
            <X size={14} />
          </button>
        </div>
      </div>
    </header>
  );
}
