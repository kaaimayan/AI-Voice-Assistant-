import argparse
import json
import signal
import sys
import threading
import time
from pathlib import Path

import numpy as np
import sounddevice as sd
from openwakeword.model import Model

SAMPLE_RATE = 16000
CHANNELS = 1
DTYPE = "int16"
BLOCKSIZE = 1280
DEFAULT_THRESHOLD = 0.5
DETECTION_COOLDOWN_SEC = 1.5

_output_lock = threading.Lock()


def emit_event(payload: dict) -> None:
    """Write a single JSON line to stdout and flush immediately."""
    line = json.dumps(payload, ensure_ascii=False)
    with _output_lock:
        sys.stdout.write(line + "\n")
        sys.stdout.flush()


def resolve_model_spec(explicit_model: str | None) -> tuple[list[str], str]:
    """Resolve the wake-word model list and display label."""
    if explicit_model:
        candidate = Path(explicit_model)
        if candidate.exists():
            resolved = str(candidate.resolve())
            return [resolved], candidate.stem
        return [explicit_model], explicit_model

    default_nova = Path(__file__).resolve().parent / "models" / "nova.onnx"
    if default_nova.exists():
        return [str(default_nova)], default_nova.stem

    return ["hey_jarvis"], "hey_jarvis"


def start_stdin_watcher(stop_event: threading.Event) -> threading.Thread:
    """Watch stdin in a background thread and stop on EOF or 'stop'."""

    def _watch() -> None:
        try:
            while not stop_event.is_set():
                line = sys.stdin.readline()
                if line == "":
                    # EOF: parent closed pipe or exited
                    stop_event.set()
                    break
                cmd = line.strip().lower()
                if cmd in ("stop", "exit", "quit"):
                    stop_event.set()
                    break
        except Exception:
            stop_event.set()

    thread = threading.Thread(target=_watch, name="stdin-watcher", daemon=True)
    thread.start()
    return thread


def parse_args() -> argparse.Namespace:
    parser = argparse.ArgumentParser(description="NOVA openWakeWord IPC bridge")
    parser.add_argument(
        "model_arg",
        nargs="?",
        default=None,
        help="Optional wake-word model name or path to .onnx file",
    )
    parser.add_argument(
        "--model",
        dest="model_flag",
        default=None,
        help="Optional wake-word model name or path to .onnx file",
    )
    parser.add_argument(
        "--threshold",
        type=float,
        default=DEFAULT_THRESHOLD,
        help="Detection confidence threshold (default: 0.5)",
    )
    return parser.parse_args()


def main() -> int:
    args = parse_args()
    explicit_model = args.model_flag or args.model_arg
    threshold = float(args.threshold)

    stop_event = threading.Event()

    def _handle_signal(_signum, _frame) -> None:
        stop_event.set()

    signal.signal(signal.SIGINT, _handle_signal)
    signal.signal(signal.SIGTERM, _handle_signal)

    try:
        wakeword_models, fallback_label = resolve_model_spec(explicit_model)
        oww_model = Model(
            wakeword_models=wakeword_models,
            inference_framework="onnx",
        )
    except Exception as exc:
        emit_event({"type": "error", "error": f"Failed to load wake-word model: {exc}"})
        return 1

    loaded_keys = list(oww_model.models.keys())
    primary_model = loaded_keys[0] if loaded_keys else fallback_label

    last_detected_at = 0.0
    detection_lock = threading.Lock()

    def audio_callback(indata, _frames, _time_info, status) -> None:
        nonlocal last_detected_at
        if stop_event.is_set():
            return
        if status:
            # Non-fatal PortAudio status (e.g. input overflow); keep listening
            pass

        audio = np.squeeze(indata)
        if audio.dtype != np.int16:
            audio = (audio * 32767).astype(np.int16)

        try:
            prediction = oww_model.predict(audio)
        except Exception as exc:
            emit_event({"type": "error", "error": f"Wake-word inference failed: {exc}"})
            stop_event.set()
            return

        now = time.monotonic()
        for name, raw_score in prediction.items():
            score = float(raw_score)
            if score >= threshold:
                with detection_lock:
                    if now - last_detected_at < DETECTION_COOLDOWN_SEC:
                        continue
                    last_detected_at = now
                    if hasattr(oww_model, "reset"):
                        try:
                            oww_model.reset()
                        except Exception:
                            pass
                emit_event(
                    {
                        "type": "detected",
                        "model": name,
                        "score": round(score, 4),
                    }
                )
                break

    start_stdin_watcher(stop_event)

    try:
        with sd.InputStream(
            samplerate=SAMPLE_RATE,
            channels=CHANNELS,
            dtype=DTYPE,
            blocksize=BLOCKSIZE,
            callback=audio_callback,
        ):
            emit_event({"type": "ready", "model": primary_model})
            while not stop_event.is_set():
                stop_event.wait(0.1)
    except Exception as exc:
        emit_event({"type": "error", "error": f"Microphone stream error: {exc}"})
        return 1

    emit_event({"type": "stopped", "model": primary_model})
    return 0


if __name__ == "__main__":
    sys.exit(main())
