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
} from "lucide-react";
import VoiceOrb from "./VoiceOrb";

export default function ChatHeader({
  title,
  orbState,
  audioLevel,
  transcriptPreview,
  autoSpeak,
  isSpeaking,
  ttsSupported,
  isSidebarOpen,
  isCompact,
  alwaysOnTop,
  onToggleSidebar,
  onOrbClick,
  onToggleAutoSpeak,
  onTogglePin,
  onToggleCompact,
  onMinimize,
  onClose,
}) {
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

        <div className="header-title-wrap">
          <span className="header-title">
            {isCompact ? "NOVA Assistant" : title}
          </span>
          <VoiceOrb
            state={orbState}
            audioLevel={audioLevel}
            transcriptPreview={transcriptPreview}
            onClick={onOrbClick}
          />
        </div>
      </div>

      <div className="header-window-controls">
        {ttsSupported && (
          <button
            type="button"
            className={`header-btn ${autoSpeak || isSpeaking ? "is-active" : ""}`}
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
          className="header-btn"
          onClick={onMinimize}
          title="Minimize to floating orb"
          aria-label="Minimize to floating orb"
        >
          <Minus size={14} />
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
    </header>
  );
}
