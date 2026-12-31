Place your exported custom openWakeWord ONNX model here after training in Google Colab:
- models/nova.onnx

Then test it locally with:
.\wakeword-env\Scripts\python.exe wakeword_test.py models/nova.onnx
