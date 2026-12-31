import sys
from pathlib import Path
import sounddevice as sd
import numpy as np
from openwakeword.model import Model

# Default to pretrained hey_jarvis; pass a custom .onnx path (e.g. models/nova.onnx) to test it
custom_arg = sys.argv[1] if len(sys.argv) > 1 else None
if custom_arg:
    model_path = str(Path(custom_arg).resolve())
    if not Path(model_path).exists():
        raise FileNotFoundError(f"Wake-word model not found: {model_path}")
    wakeword_models = [model_path]
    target_phrase = Path(model_path).stem
else:
    wakeword_models = ["hey_jarvis"]
    target_phrase = "Hey Jarvis"

if __name__ == "__main__":
    model = Model(
        wakeword_models=wakeword_models,
        inference_framework="onnx",
    )

    print("NOVA wake-word test started.")
    print(f"Loaded model(s): {list(model.models.keys())}")
    print(f"Say: {target_phrase}")

    def audio_callback(indata, frames, time, status):
        if status:
            print("Audio status:", status)

        audio = np.squeeze(indata)

        if audio.dtype != np.int16:
            audio = (audio * 32767).astype(np.int16)

        prediction = model.predict(audio)

        for name, score in prediction.items():
            if score > 0.5:
                print(f"Wake word detected! {name} (score={score:.2f})")

    with sd.InputStream(
        samplerate=16000,
        channels=1,
        dtype="int16",
        blocksize=1280,
        callback=audio_callback,
    ):
        print("Listening... Press Ctrl+C to stop.")
        try:
            while True:
                sd.sleep(1000)
        except KeyboardInterrupt:
            print("\nStopped wake-word test.")
