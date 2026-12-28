import { useCallback, useEffect, useRef, useState } from "react";

function stripMarkdownForSpeech(text) {
  if (!text) return "";
  return text
    .replace(/```[\s\S]*?```/g, " Code snippet shown on screen. ")
    .replace(/`([^`]+)`/g, "$1")
    .replace(/\[([^\]]+)\]\([^)]+\)/g, "$1")
    .replace(/^#{1,6}\s+/gm, "")
    .replace(/[*_~>-]/g, " ")
    .replace(/\s+/g, " ")
    .trim();
}

function splitSpeechChunks(text, maxLen = 180) {
  if (text.length <= maxLen) return [text];
  const sentences = text.match(/[^.!?]+[.!?]*\s*/g) || [text];
  const chunks = [];
  let current = "";

  for (const sentence of sentences) {
    if ((current + sentence).length > maxLen && current) {
      chunks.push(current.trim());
      current = sentence;
    } else {
      current += sentence;
    }
  }
  if (current.trim()) chunks.push(current.trim());
  return chunks;
}

function encodeWav16kBase64(chunks, inputSampleRate) {
  let totalLength = 0;
  for (const chunk of chunks) totalLength += chunk.length;

  const merged = new Float32Array(totalLength);
  let offset = 0;
  let peak = 0;
  for (const chunk of chunks) {
    merged.set(chunk, offset);
    for (let i = 0; i < chunk.length; i++) {
      const abs = Math.abs(chunk[i]);
      if (abs > peak) peak = abs;
    }
    offset += chunk.length;
  }

  const targetRate = 16000;
  const ratio = inputSampleRate / targetRate;
  const outLength = Math.max(1, Math.floor(merged.length / ratio));
  const buffer = new ArrayBuffer(44 + outLength * 2);
  const view = new DataView(buffer);

  const writeStr = (pos, str) => {
    for (let i = 0; i < str.length; i++) {
      view.setUint8(pos + i, str.charCodeAt(i));
    }
  };

  writeStr(0, "RIFF");
  view.setUint32(4, 36 + outLength * 2, true);
  writeStr(8, "WAVE");
  writeStr(12, "fmt ");
  view.setUint32(16, 16, true); // PCM chunk size
  view.setUint16(20, 1, true); // PCM format
  view.setUint16(22, 1, true); // Mono
  view.setUint32(24, targetRate, true);
  view.setUint32(28, targetRate * 2, true);
  view.setUint16(32, 2, true);
  view.setUint16(34, 16, true);
  writeStr(36, "data");
  view.setUint32(40, outLength * 2, true);

  let writeOffset = 44;
  for (let i = 0; i < outLength; i++) {
    const srcIndex = Math.min(merged.length - 1, Math.floor(i * ratio));
    const clamped = Math.max(-1, Math.min(1, merged[srcIndex]));
    view.setInt16(
      writeOffset,
      clamped < 0 ? clamped * 0x8000 : clamped * 0x7fff,
      true
    );
    writeOffset += 2;
  }

  // Convert ArrayBuffer to base64 safely in chunks
  const bytes = new Uint8Array(buffer);
  let binary = "";
  const sliceSize = 0x8000;
  for (let i = 0; i < bytes.length; i += sliceSize) {
    binary += String.fromCharCode(...bytes.subarray(i, i + sliceSize));
  }

  return {
    base64Audio: btoa(binary),
    peak,
    durationSec: Math.max(1, Math.round(outLength / targetRate)),
  };
}

export function useVoice({ onAudioCaptured }) {
  const [isListening, setIsListening] = useState(false);
  const [isSpeaking, setIsSpeaking] = useState(false);
  const [autoSpeak, setAutoSpeak] = useState(true);
  const [transcriptPreview, setTranscriptPreview] = useState("");
  const [voiceError, setVoiceError] = useState(null);
  const [audioLevel, setAudioLevel] = useState(0);

  const pcmChunksRef = useRef([]);
  const sampleRateRef = useRef(48000);
  const recordStartRef = useRef(0);
  const streamRef = useRef(null);
  const audioCtxRef = useRef(null);
  const processorRef = useRef(null);
  const sourceRef = useRef(null);
  const errorTimerRef = useRef(null);
  const speechTokenRef = useRef(0);
  const voicesRef = useRef([]);
  const listeningRef = useRef(false);

  const onAudioRef = useRef(onAudioCaptured);
  onAudioRef.current = onAudioCaptured;

  const micSupported =
    typeof navigator !== "undefined" &&
    Boolean(navigator.mediaDevices?.getUserMedia) &&
    Boolean(
      typeof window !== "undefined" &&
        (window.AudioContext || window.webkitAudioContext)
    );
  const ttsSupported =
    typeof window !== "undefined" && "speechSynthesis" in window;

  useEffect(() => {
    if (!ttsSupported) return;
    const loadVoices = () => {
      voicesRef.current = window.speechSynthesis.getVoices() || [];
    };
    loadVoices();
    window.speechSynthesis.onvoiceschanged = loadVoices;
    return () => {
      window.speechSynthesis.onvoiceschanged = null;
    };
  }, [ttsSupported]);

  const showVoiceError = useCallback((message) => {
    setVoiceError(message);
    if (errorTimerRef.current) clearTimeout(errorTimerRef.current);
    errorTimerRef.current = setTimeout(() => {
      setVoiceError(null);
    }, 4500);
  }, []);

  const cleanupAudioNodes = useCallback(() => {
    if (processorRef.current) {
      processorRef.current.disconnect();
      processorRef.current.onaudioprocess = null;
      processorRef.current = null;
    }
    if (sourceRef.current) {
      sourceRef.current.disconnect();
      sourceRef.current = null;
    }
    if (streamRef.current) {
      streamRef.current.getTracks().forEach((track) => track.stop());
      streamRef.current = null;
    }
    if (audioCtxRef.current) {
      audioCtxRef.current.close().catch(() => {});
      audioCtxRef.current = null;
    }
    setAudioLevel(0);
  }, []);

  const stopSpeaking = useCallback(() => {
    speechTokenRef.current += 1;
    if (ttsSupported) {
      window.speechSynthesis.cancel();
    }
    setIsSpeaking(false);
  }, [ttsSupported]);

  const speak = useCallback(
    (text) => {
      if (!ttsSupported || !text) return;
      const clean = stripMarkdownForSpeech(text);
      if (!clean) return;

      window.speechSynthesis.cancel();
      const token = ++speechTokenRef.current;
      const chunks = splitSpeechChunks(clean);
      const voices =
        voicesRef.current.length > 0
          ? voicesRef.current
          : window.speechSynthesis.getVoices();
      const preferredVoice =
        voices.find(
          (v) =>
            v.lang.startsWith("en") &&
            /natural|neural|aria|jenny|zira|david|google/i.test(v.name)
        ) || voices.find((v) => v.lang.startsWith("en"));

      setIsSpeaking(true);

      const speakNext = (index) => {
        if (token !== speechTokenRef.current || index >= chunks.length) {
          if (token === speechTokenRef.current) {
            setIsSpeaking(false);
          }
          return;
        }

        const utterance = new SpeechSynthesisUtterance(chunks[index]);
        utterance.rate = 1.02;
        utterance.pitch = 1.0;
        if (preferredVoice) {
          utterance.voice = preferredVoice;
        }

        utterance.onend = () => speakNext(index + 1);
        utterance.onerror = () => {
          if (token === speechTokenRef.current) {
            setIsSpeaking(false);
          }
        };

        window.speechSynthesis.speak(utterance);
      };

      speakNext(0);
    },
    [ttsSupported]
  );

  const stopListening = useCallback(() => {
    if (!listeningRef.current) return;
    listeningRef.current = false;

    const durationMs = Date.now() - recordStartRef.current;
    const chunks = pcmChunksRef.current;
    const sampleRate = sampleRateRef.current;
    pcmChunksRef.current = [];

    cleanupAudioNodes();
    setIsListening(false);
    setTranscriptPreview("");

    if (durationMs < 350 || chunks.length === 0) {
      showVoiceError("Recording was too short. Click mic, speak, then click again.");
      return;
    }

    const { base64Audio, peak, durationSec } = encodeWav16kBase64(
      chunks,
      sampleRate
    );

    if (peak < 0.006) {
      showVoiceError("No speech detected — check your microphone or speak closer.");
      return;
    }

    onAudioRef.current?.({
      base64Audio,
      mimeType: "audio/wav",
      durationSec,
    });
  }, [cleanupAudioNodes, showVoiceError]);

  const startListening = useCallback(async () => {
    if (!micSupported) {
      showVoiceError("Microphone recording is not available on this device.");
      return;
    }

    stopSpeaking();
    setVoiceError(null);

    let stream;
    try {
      stream = await navigator.mediaDevices.getUserMedia({
        audio: {
          echoCancellation: true,
          noiseSuppression: true,
          autoGainControl: true,
          channelCount: 1,
        },
      });
    } catch (err) {
      showVoiceError(
        err?.name === "NotAllowedError"
          ? "Microphone permission was denied."
          : "Could not access your microphone."
      );
      return;
    }

    const AudioCtx = window.AudioContext || window.webkitAudioContext;
    const audioCtx = new AudioCtx();
    if (audioCtx.state === "suspended") {
      await audioCtx.resume().catch(() => {});
    }

    streamRef.current = stream;
    audioCtxRef.current = audioCtx;
    sampleRateRef.current = audioCtx.sampleRate || 48000;
    pcmChunksRef.current = [];
    recordStartRef.current = Date.now();

    const source = audioCtx.createMediaStreamSource(stream);
    const processor = audioCtx.createScriptProcessor(4096, 1, 1);
    const silentGain = audioCtx.createGain();
    silentGain.gain.value = 0;

    processor.onaudioprocess = (event) => {
      if (!listeningRef.current) return;
      const input = event.inputBuffer.getChannelData(0);
      pcmChunksRef.current.push(new Float32Array(input));

      let sumSq = 0;
      for (let i = 0; i < input.length; i++) {
        sumSq += input[i] * input[i];
      }
      const rms = Math.sqrt(sumSq / input.length);
      setAudioLevel(Math.min(1, rms * 8));
    };

    source.connect(processor);
    processor.connect(silentGain);
    silentGain.connect(audioCtx.destination);

    sourceRef.current = source;
    processorRef.current = processor;
    listeningRef.current = true;
    setIsListening(true);
    setTranscriptPreview("Click mic to send");
  }, [micSupported, showVoiceError, stopSpeaking]);

  const toggleListening = useCallback(() => {
    if (listeningRef.current) {
      stopListening();
    } else {
      startListening();
    }
  }, [startListening, stopListening]);

  useEffect(() => {
    return () => {
      listeningRef.current = false;
      cleanupAudioNodes();
      stopSpeaking();
      if (errorTimerRef.current) clearTimeout(errorTimerRef.current);
    };
  }, [cleanupAudioNodes, stopSpeaking]);

  return {
    micSupported,
    ttsSupported,
    isListening,
    isSpeaking,
    autoSpeak,
    setAutoSpeak,
    transcriptPreview,
    voiceError,
    audioLevel,
    startListening,
    stopListening,
    toggleListening,
    speak,
    stopSpeaking,
  };
}
