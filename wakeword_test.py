import math
import sys
from pathlib import Path
import sounddevice as sd
import numpy as np
from openwakeword.model import Model
from scipy.signal import resample_poly

THRESHOLD = 0.25
TARGET_RATE = 16000
TARGET_BLOCKSIZE = 1280

# Default to models/nova.onnx if present, else hey_jarvis; override via CLI arg
custom_arg = sys.argv[1] if len(sys.argv) > 1 else None
default_nova = Path(__file__).resolve().parent / "models" / "nova.onnx"
if custom_arg:
    model_path = str(Path(custom_arg).resolve())
    if not Path(model_path).exists():
        raise FileNotFoundError(f"Wake-word model not found: {model_path}")
    wakeword_models = [model_path]
    target_phrase = Path(model_path).stem
elif default_nova.exists():
    wakeword_models = [str(default_nova)]
    target_phrase = "Hey NOVA"
else:
    wakeword_models = ["hey_jarvis"]
    target_phrase = "Hey Jarvis"

if __name__ == "__main__":
    model = Model(
        wakeword_models=wakeword_models,
        inference_framework="onnx",
    )

    dev = sd.query_devices(kind="input")
    capture_rate = int(round(float(dev.get("default_samplerate") or TARGET_RATE)))
    if capture_rate not in (16000, 32000, 44100, 48000):
        capture_rate = TARGET_RATE

    gcd = math.gcd(capture_rate, TARGET_RATE)
    up = TARGET_RATE // gcd
    down = capture_rate // gcd
    blocksize = int(round(TARGET_BLOCKSIZE * capture_rate / TARGET_RATE))

    print("NOVA wake-word test started.")
    print(f"Input device: {dev.get('name')} ({capture_rate} Hz -> 16000 Hz)")
    print(f"Loaded model(s): {list(model.models.keys())} | Threshold: {THRESHOLD}")
    print(f"Say: {target_phrase}")

    pcm_buffer = np.empty(0, dtype=np.int16)

    def audio_callback(indata, frames, time, status):
        global pcm_buffer
        audio = np.squeeze(indata)
        if audio.dtype != np.int16:
            audio = (audio * 32767).astype(np.int16)

        if capture_rate != TARGET_RATE:
            audio = np.clip(
                resample_poly(audio.astype(np.float32), up, down),
                -32768.0,
                32767.0,
            ).astype(np.int16)

        pcm_buffer = np.concatenate((pcm_buffer, audio))
        while len(pcm_buffer) >= TARGET_BLOCKSIZE:
            chunk = pcm_buffer[:TARGET_BLOCKSIZE]
            pcm_buffer = pcm_buffer[TARGET_BLOCKSIZE:]
            rms = float(np.sqrt(np.mean(chunk.astype(np.float32) ** 2)))
            if 120.0 < rms < 2200.0:
                gain = min(5.0, 2200.0 / rms)
                chunk = np.clip(chunk.astype(np.float32) * gain, -32768.0, 32767.0).astype(np.int16)

            prediction = model.predict(chunk)
            for name, score in prediction.items():
                val = float(score)
                if val >= THRESHOLD:
                    print(f"Wake word detected! {name} (score={val:.3f})")
                    model.reset()
                elif val >= 0.05:
                    print(f"  [near-match] {name} score={val:.3f} (threshold={THRESHOLD})")

    with sd.InputStream(
        samplerate=capture_rate,
        channels=1,
        dtype="int16",
        blocksize=blocksize,
        callback=audio_callback,
    ):
        print("Listening... Press Ctrl+C to stop.")
        try:
            while True:
                sd.sleep(1000)
        except KeyboardInterrupt:
            print("\nStopped wake-word test.")
