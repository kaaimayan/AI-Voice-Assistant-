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
        title="Click to restore NOVA (drag to move)"
        aria-label="Restore NOVA Assistant"
      >
        <span className="orb-glow" aria-hidden="true" />
        <span className="orb-ring" aria-hidden="true" />
        <span className="orb-core" aria-hidden="true" />
      </button>
    </div>
  );
}
