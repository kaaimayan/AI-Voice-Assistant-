import { useRef } from "react";

export default function MiniOrb() {
  const dragStateRef = useRef({
    active: false,
    moved: false,
    lastX: 0,
    lastY: 0,
  });

  const handleMouseDown = (e) => {
    if (e.button !== 0) return;
    dragStateRef.current = {
      active: true,
      moved: false,
      lastX: e.screenX,
      lastY: e.screenY,
    };

    const handleMouseMove = (moveEvent) => {
      const state = dragStateRef.current;
      if (!state.active) return;

      const dx = moveEvent.screenX - state.lastX;
      const dy = moveEvent.screenY - state.lastY;
      if (Math.abs(dx) > 1 || Math.abs(dy) > 1) {
        state.moved = true;
        state.lastX = moveEvent.screenX;
        state.lastY = moveEvent.screenY;
        window.nova?.moveOrb?.(dx, dy);
      }
    };

    const handleMouseUp = () => {
      const wasMoved = dragStateRef.current.moved;
      dragStateRef.current.active = false;
      window.removeEventListener("mousemove", handleMouseMove);
      window.removeEventListener("mouseup", handleMouseUp);

      if (!wasMoved) {
        window.nova?.restore?.();
      }
    };

    window.addEventListener("mousemove", handleMouseMove);
    window.addEventListener("mouseup", handleMouseUp);
  };

  return (
    <div className="orb-window">
      <button
        type="button"
        className="nova-orb"
        onMouseDown={handleMouseDown}
        title="Click to restore N.O.V.A (drag to move)"
        aria-label="Restore NOVA Voice Assistant"
      >
        <span className="orb-glow" aria-hidden="true" />
        <span className="orb-ring" aria-hidden="true" />
        <span className="orb-inner-shell" aria-hidden="true">
          <svg viewBox="0 0 200 72" className="orb-mesh-wave">
            <path
              d="M8,36 Q42,36 62,14 T110,36 T158,28 T192,36"
              fill="none"
              stroke="#22D3EE"
              strokeWidth="3"
              strokeOpacity="0.95"
            />
            <path
              d="M8,36 Q45,36 68,20 T116,36 T160,32 T192,36"
              fill="none"
              stroke="#0055FF"
              strokeWidth="2.5"
              strokeOpacity="0.9"
            />
            <path
              d="M8,36 Q48,36 74,26 T120,36 T164,34 T192,36"
              fill="none"
              stroke="#67E8F9"
              strokeWidth="2"
              strokeOpacity="0.78"
            />
            <path
              d="M8,36 Q42,36 62,58 T110,36 T158,44 T192,36"
              fill="none"
              stroke="#22D3EE"
              strokeWidth="2.5"
              strokeOpacity="0.6"
            />
          </svg>
          <span className="orb-mini-label">NOVA</span>
        </span>
      </button>
    </div>
  );
}
