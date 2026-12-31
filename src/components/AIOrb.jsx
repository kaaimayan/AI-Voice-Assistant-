const STATE_ACCENTS = {
  idle: {
    ringOuter: "#1D334A",
    ringMid: "#22D3EE",
    ringInner: "#67E8F9",
    coreBright: "#67E8F9",
    coreMid: "#22D3EE",
    coreOuter: "#0055FF",
    pupilStroke: "#22D3EE",
    pupilFill: "#67E8F9",
  },
  standby: {
    ringOuter: "#1D334A",
    ringMid: "#22D3EE",
    ringInner: "#67E8F9",
    coreBright: "#67E8F9",
    coreMid: "#22D3EE",
    coreOuter: "#0055FF",
    pupilStroke: "#22D3EE",
    pupilFill: "#67E8F9",
  },
  listening: {
    ringOuter: "#22D3EE",
    ringMid: "#67E8F9",
    ringInner: "#FFFFFF",
    coreBright: "#A5F3FC",
    coreMid: "#22D3EE",
    coreOuter: "#0055FF",
    pupilStroke: "#67E8F9",
    pupilFill: "#FFFFFF",
  },
  thinking: {
    ringOuter: "#0055FF",
    ringMid: "#FBBF24",
    ringInner: "#67E8F9",
    coreBright: "#FDE68A",
    coreMid: "#22D3EE",
    coreOuter: "#0055FF",
    pupilStroke: "#FBBF24",
    pupilFill: "#FDE68A",
  },
  speaking: {
    ringOuter: "#34D399",
    ringMid: "#22D3EE",
    ringInner: "#67E8F9",
    coreBright: "#6EE7B7",
    coreMid: "#22D3EE",
    coreOuter: "#0055FF",
    pupilStroke: "#34D399",
    pupilFill: "#A7F3D0",
  },
  responding: {
    ringOuter: "#34D399",
    ringMid: "#22D3EE",
    ringInner: "#67E8F9",
    coreBright: "#6EE7B7",
    coreMid: "#22D3EE",
    coreOuter: "#0055FF",
    pupilStroke: "#34D399",
    pupilFill: "#A7F3D0",
  },
  error: {
    ringOuter: "#FB7185",
    ringMid: "#FB7185",
    ringInner: "#FECDD3",
    coreBright: "#FECDD3",
    coreMid: "#FB7185",
    coreOuter: "#881337",
    pupilStroke: "#FB7185",
    pupilFill: "#FECDD3",
  },
};

export default function AIOrb({
  state = "idle",
  audioLevel = 0,
  disabled = false,
  onClick,
}) {
  const normalized = state === "responding" ? "speaking" : state;
  const palette = STATE_ACCENTS[normalized] || STATE_ACCENTS.idle;
  const dynamicScale =
    normalized === "listening" ? 1 + Math.min(0.1, audioLevel * 0.12) : 1;

  return (
    <button
      type="button"
      className={`hud-core-orb-btn is-${normalized}`}
      onClick={onClick}
      disabled={disabled}
      aria-label={`NOVA voice core (${normalized}). Click to toggle listening`}
      title={
        normalized === "listening"
          ? "Listening — click to stop and send"
          : normalized === "speaking"
          ? "Speaking — click to interrupt"
          : "Tap orb to speak with NOVA"
      }
      style={{ transform: `scale(${dynamicScale})` }}
    >
      <svg
        viewBox="0 0 280 280"
        className="hud-core-orb-svg"
        aria-hidden="true"
      >
        <defs>
          <radialGradient id="novaCoreGlow" cx="50%" cy="50%" r="50%">
            <stop offset="0%" stopColor={palette.coreBright} stopOpacity="0.95" />
            <stop offset="36%" stopColor={palette.coreMid} stopOpacity="0.48" />
            <stop offset="72%" stopColor={palette.coreOuter} stopOpacity="0.18" />
            <stop offset="100%" stopColor="#070B10" stopOpacity="0" />
          </radialGradient>
        </defs>

        {/* Outer segmented ring */}
        <circle
          cx="140"
          cy="140"
          r="132"
          fill="none"
          stroke={palette.ringOuter}
          strokeWidth="1.2"
          strokeOpacity={normalized === "idle" ? "0.85" : "0.75"}
          strokeDasharray="18 10 6 10"
          className="ring-spin-slow"
        />

        {/* Mid technical ring */}
        <circle
          cx="140"
          cy="140"
          r="108"
          fill="none"
          stroke={palette.ringMid}
          strokeWidth="1.6"
          strokeOpacity={normalized === "listening" ? "0.8" : "0.5"}
          strokeDasharray="48 16 12 16"
          className="ring-spin-rev"
        />

        {/* Inner reactor ring */}
        <circle
          cx="140"
          cy="140"
          r="82"
          fill="none"
          stroke={palette.ringInner}
          strokeWidth="2"
          strokeOpacity={normalized === "idle" ? "0.68" : "0.9"}
          strokeDasharray="80 22"
          className="ring-spin-slow"
        />

        {/* Core aura */}
        <circle cx="140" cy="140" r="66" fill="url(#novaCoreGlow)" />

        {/* Bright center pupil */}
        <circle
          cx="140"
          cy="140"
          r="24"
          fill="#0B121B"
          stroke={palette.pupilStroke}
          strokeWidth="2.2"
        />
        <circle
          cx="140"
          cy="140"
          r="10"
          fill={palette.pupilFill}
          className="hud-orb-pupil"
        />
      </svg>
    </button>
  );
}
