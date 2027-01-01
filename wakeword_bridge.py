import argparse
import json
import math
import signal
import sys
import threading
import time
from pathlib import Path

import numpy as np
import sounddevice as sd
from openwakeword.model import Model
from scipy.signal import resample_poly

TARGET_SAMPLE_RATE = 16000
CHANNELS = 1
DTYPE = "int16"
TARGET_BLOCKSIZE = 1280
DEFAULT_THRESHOLD = 0.25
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
        help=f"Detection confidence threshold (default: {DEFAULT_THRESHOLD})",
    )
    parser.add_argument(
        "--debug",
        action="store_true",
        help="Emit score telemetry above 0.05 for calibration",
    )
    return parser.parse_args()


def normalize_speech_chunk(audio_int16: np.ndarray) -> np.ndarray:
    """Apply gentle gain boost to quiet voice chunks without amplifying silence."""
    float_audio = audio_int16.astype(np.float32)
    rms = float(np.sqrt(np.mean(float_audio * float_audio)))
    if 120.0 < rms < 2200.0:
        gain = min(5.0, 2200.0 / rms)
        float_audio = np.clip(float_audio * gain, -32768.0, 32767.0)
        return float_audio.astype(np.int16)
    return audio_int16


def pick_capture_rate() -> int:
    """Prefer native input rate when supported, falling back to 16000 Hz."""
    try:
        dev = sd.query_devices(kind="input")
        native_rate = int(round(float(dev.get("default_samplerate") or 16000)))
        if native_rate in (16000, 32000, 44100, 48000):
            return native_rate
    except Exception:
        pass
    return TARGET_SAMPLE_RATE


def main() -> int:
    args = parse_args()
    explicit_model = args.model_flag or args.model_arg
    threshold = float(args.threshold)
    debug_mode = bool(args.debug)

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

    capture_rate = pick_capture_rate()
    gcd = math.gcd(capture_rate, TARGET_SAMPLE_RATE)
    up = TARGET_SAMPLE_RATE // gcd
    down = capture_rate // gcd
    capture_blocksize = int(round(TARGET_BLOCKSIZE * capture_rate / TARGET_SAMPLE_RATE))

    pcm_buffer = np.empty(0, dtype=np.int16)
    last_detected_at = 0.0
    detection_lock = threading.Lock()

    def process_16k_frame(frame_16k: np.ndarray) -> None:
        nonlocal last_detected_at
        normalized = normalize_speech_chunk(frame_16k)
        try:
            prediction = oww_model.predict(normalized)
        except Exception as exc:
            emit_event({"type": "error", "error": f"Wake-word inference failed: {exc}"})
            stop_event.set()
            return

        now = time.monotonic()
        for name, raw_score in prediction.items():
            score = float(raw_score)
            if debug_mode and score >= 0.05:
                emit_event({"type": "score", "model": name, "score": round(score, 4)})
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

    def audio_callback(indata, _frames, _time_info, _status) -> None:
        nonlocal pcm_buffer
        if stop_event.is_set():
            return

        audio = np.squeeze(indata)
        if audio.ndim > 1:
            audio = audio[:, 0]
        if audio.dtype != np.int16:
            audio = (audio * 32767).astype(np.int16)

        if capture_rate != TARGET_SAMPLE_RATE:
            resampled = resample_poly(audio.astype(np.float32), up, down)
            audio_16k = np.clip(resampled, -32768.0, 32767.0).astype(np.int16)
        else:
            audio_16k = audio

        pcm_buffer = np.concatenate((pcm_buffer, audio_16k))
        while len(pcm_buffer) >= TARGET_BLOCKSIZE:
            frame = pcm_buffer[:TARGET_BLOCKSIZE]
            pcm_buffer = pcm_buffer[TARGET_BLOCKSIZE:]
            process_16k_frame(frame)

    start_stdin_watcher(stop_event)

    try:
        with sd.InputStream(
            samplerate=capture_rate,
            channels=CHANNELS,
            dtype=DTYPE,
            blocksize=capture_blocksize,
            callback=audio_callback,
        ):
            emit_event(
                {
                    "type": "ready",
                    "model": primary_model,
                    "samplerate": capture_rate,
                    "threshold": threshold,
                }
            )
            while not stop_event.is_set():
                stop_event.wait(0.1)
    except Exception as exc:
        emit_event({"type": "error", "error": f"Microphone stream error: {exc}"})
        return 1

    emit_event({"type": "stopped", "model": primary_model})
    return 0


if __name__ == "__main__":
    sys.exit(main())
