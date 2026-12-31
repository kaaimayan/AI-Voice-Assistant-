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
  const sentences = text.match(/[^.!?\n]+[.!?\n]*\s*/g) || [text];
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

const TAMIL_UNICODE_RE = /[\u0B80-\u0BFF]/;

function isTamilSpeech(text, langHint) {
  if (typeof langHint === "string" && langHint.toLowerCase().startsWith("ta")) {
    return true;
  }
  return Boolean(text && TAMIL_UNICODE_RE.test(text));
}

function selectPreferredVoice(voices, isTamil) {
  if (!Array.isArray(voices) || voices.length === 0) return null;
  const normLang = (v) => (v.lang || "").toLowerCase().replace("_", "-");

  if (isTamil) {
    return (
      voices.find(
        (v) =>
          (normLang(v).startsWith("ta") || /tamil/i.test(v.name)) &&
          /natural|neural|online|valluvar|kalai|google/i.test(v.name)
      ) ||
      voices.find((v) => normLang(v).startsWith("ta-in")) ||
      voices.find(
        (v) => normLang(v).startsWith("ta") || /tamil/i.test(v.name)
      ) ||
      voices.find((v) => normLang(v).startsWith("en-in")) ||
      voices.find((v) => normLang(v).startsWith("en")) ||
      null
    );
  }

  return (
    voices.find(
      (v) =>
        normLang(v).startsWith("en-in") &&
        /natural|neural|online|neerja|prabhat|heera|ravi|google/i.test(v.name)
    ) ||
    voices.find(
      (v) =>
        normLang(v).startsWith("en") &&
        /natural|neural|online|aria|jenny|guy|zira|david|google/i.test(v.name)
    ) ||
    voices.find((v) => normLang(v).startsWith("en-in")) ||
    voices.find((v) => normLang(v).startsWith("en")) ||
    null
  );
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

export function playWakeChime() {
  try {
    const AudioCtx = window.AudioContext || window.webkitAudioContext;
    if (!AudioCtx) return;
    const ctx = new AudioCtx();
    const now = ctx.currentTime;

    const notes = [
      { freq: 587.33, start: 0, duration: 0.09 },
      { freq: 880, start: 0.075, duration: 0.14 },
    ];

    for (const note of notes) {
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      osc.type = "sine";
      osc.frequency.setValueAtTime(note.freq, now + note.start);
      gain.gain.setValueAtTime(0.0001, now + note.start);
      gain.gain.exponentialRampToValueAtTime(0.08, now + note.start + 0.02);
      gain.gain.exponentialRampToValueAtTime(
        0.0001,
        now + note.start + note.duration
      );
      osc.connect(gain);
      gain.connect(ctx.destination);
      osc.start(now + note.start);
      osc.stop(now + note.start + note.duration + 0.02);
    }

    setTimeout(() => {
      ctx.close().catch(() => {});
    }, 350);
  } catch {
    // Ignore audio feedback errors if playback is unavailable
  }
}

export function useVoice({
  onAudioCaptured,
  onSpeakEnd,
  onNoSpeechTimeout,
  continuous,
  silenceTimeoutMs = 1500,
  noSpeechTimeoutMs = 6000,
  speechThreshold = 0.014,
} = {}) {
  const [isListening, setIsListening] = useState(false);
  const [isSpeaking, setIsSpeaking] = useState(false);
  const [autoSpeak, setAutoSpeak] = useState(true);
  const [continuousMode, setContinuousMode] = useState(() => Boolean(continuous));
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
  const activeUtteranceRef = useRef(null);
  const listeningRef = useRef(false);

  const hasSpeechRef = useRef(false);
  const lastSpeechAtRef = useRef(0);
  const autoStopOverrideRef = useRef(null);
  const autoStopTriggeredRef = useRef(false);
  const stopListeningRef = useRef(null);
  const cancelListeningRef = useRef(null);

  const onAudioRef = useRef(onAudioCaptured);
  onAudioRef.current = onAudioCaptured;
  const onSpeakEndRef = useRef(onSpeakEnd);
  onSpeakEndRef.current = onSpeakEnd;
  const onNoSpeechTimeoutRef = useRef(onNoSpeechTimeout);
  onNoSpeechTimeoutRef.current = onNoSpeechTimeout;
  const continuousModeRef = useRef(continuousMode);
  continuousModeRef.current = continuousMode;
  const silenceTimeoutRef = useRef(silenceTimeoutMs);
  silenceTimeoutRef.current = silenceTimeoutMs;
  const noSpeechTimeoutRef = useRef(noSpeechTimeoutMs);
  noSpeechTimeoutRef.current = noSpeechTimeoutMs;
  const speechThresholdRef = useRef(speechThreshold);
  speechThresholdRef.current = speechThreshold;

  useEffect(() => {
    if (typeof continuous === "boolean") {
      setContinuousMode(continuous);
    }
  }, [continuous]);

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
    activeUtteranceRef.current = null;
    if (ttsSupported) {
      window.speechSynthesis.cancel();
    }
    setIsSpeaking(false);
  }, [ttsSupported]);

  const speak = useCallback(
    (text, langHint, onEndOrOptions) => {
      if (!ttsSupported || !text) return false;
      const clean = stripMarkdownForSpeech(text);
      if (!clean) return false;

      const perCallOnEnd =
        typeof onEndOrOptions === "function"
          ? onEndOrOptions
          : onEndOrOptions?.onEnd;

      window.speechSynthesis.cancel();
      const token = ++speechTokenRef.current;
      const chunks = splitSpeechChunks(clean);
      const voices =
        voicesRef.current.length > 0
          ? voicesRef.current
          : window.speechSynthesis.getVoices();

      const useTamil = isTamilSpeech(text, langHint);
      const detectedLang = useTamil ? "ta" : "en";
      const preferredVoice = selectPreferredVoice(voices, useTamil);

      setIsSpeaking(true);

      const finishSpeech = (completed) => {
        if (token !== speechTokenRef.current) return;
        activeUtteranceRef.current = null;
        setIsSpeaking(false);
        if (completed) {
          perCallOnEnd?.({ completed: true, lang: detectedLang });
          onSpeakEndRef.current?.({ completed: true, lang: detectedLang });
        }
      };

      const speakNext = (index) => {
        if (token !== speechTokenRef.current) return;
        if (index >= chunks.length) {
          finishSpeech(true);
          return;
        }

        const utterance = new SpeechSynthesisUtterance(chunks[index]);
        activeUtteranceRef.current = utterance;
        utterance.lang = preferredVoice?.lang || (useTamil ? "ta-IN" : "en-IN");
        utterance.rate = useTamil ? 0.96 : 1.02;
        utterance.pitch = useTamil ? 1.02 : 1.0;
        if (preferredVoice) {
          utterance.voice = preferredVoice;
        }

        utterance.onend = () => speakNext(index + 1);
        utterance.onerror = (event) => {
          const cancelled =
            event?.error === "canceled" || event?.error === "interrupted";
          finishSpeech(!cancelled);
        };

        window.speechSynthesis.speak(utterance);
      };

      speakNext(0);
      return true;
    },
    [ttsSupported]
  );

  const cancelListening = useCallback(() => {
    listeningRef.current = false;
    autoStopOverrideRef.current = null;
    autoStopTriggeredRef.current = false;
    hasSpeechRef.current = false;
    pcmChunksRef.current = [];
    cleanupAudioNodes();
    setIsListening(false);
    setTranscriptPreview("");
  }, [cleanupAudioNodes]);

  const stopListening = useCallback(() => {
    if (!listeningRef.current) return;
    listeningRef.current = false;

    const durationMs = Date.now() - recordStartRef.current;
    const chunks = pcmChunksRef.current;
    const sampleRate = sampleRateRef.current;
    pcmChunksRef.current = [];
    autoStopOverrideRef.current = null;
    autoStopTriggeredRef.current = false;
    hasSpeechRef.current = false;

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

  stopListeningRef.current = stopListening;
  cancelListeningRef.current = cancelListening;

  const startListening = useCallback(
    async (maybeOptions) => {
      if (listeningRef.current) return;
      if (!micSupported) {
        showVoiceError("Microphone recording is not available on this device.");
        return;
      }

      const hasExplicitAutoStop =
        maybeOptions &&
        typeof maybeOptions === "object" &&
        "autoStop" in maybeOptions &&
        typeof maybeOptions.autoStop === "boolean";
      autoStopOverrideRef.current = hasExplicitAutoStop
        ? maybeOptions.autoStop
        : null;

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
      hasSpeechRef.current = false;
      lastSpeechAtRef.current = 0;
      autoStopTriggeredRef.current = false;

      const source = audioCtx.createMediaStreamSource(stream);
      const processor = audioCtx.createScriptProcessor(4096, 1, 1);
      const silentGain = audioCtx.createGain();
      silentGain.gain.value = 0;

      processor.onaudioprocess = (event) => {
        if (!listeningRef.current) return;
        const input = event.inputBuffer.getChannelData(0);
        pcmChunksRef.current.push(new Float32Array(input));

        let sumSq = 0;
        let chunkPeak = 0;
        for (let i = 0; i < input.length; i++) {
          const sample = input[i];
          sumSq += sample * sample;
          const abs = sample < 0 ? -sample : sample;
          if (abs > chunkPeak) chunkPeak = abs;
        }
        const rms = Math.sqrt(sumSq / input.length);
        setAudioLevel(Math.min(1, rms * 8));

        const shouldAutoStop =
          autoStopOverrideRef.current !== null
            ? autoStopOverrideRef.current
            : continuousModeRef.current;

        const now = Date.now();
        const isSpeechFrame =
          rms >= speechThresholdRef.current || chunkPeak >= 0.035;

        if (isSpeechFrame) {
          if (!hasSpeechRef.current) {
            hasSpeechRef.current = true;
            if (shouldAutoStop) {
              setTranscriptPreview("Listening... (auto-sends on pause)");
            }
          }
          lastSpeechAtRef.current = now;
        } else if (
          shouldAutoStop &&
          hasSpeechRef.current &&
          !autoStopTriggeredRef.current &&
          now - lastSpeechAtRef.current >= silenceTimeoutRef.current
        ) {
          autoStopTriggeredRef.current = true;
          setTimeout(() => stopListeningRef.current?.(), 0);
        } else if (
          shouldAutoStop &&
          !hasSpeechRef.current &&
          !autoStopTriggeredRef.current &&
          noSpeechTimeoutRef.current > 0 &&
          now - recordStartRef.current >= noSpeechTimeoutRef.current
        ) {
          autoStopTriggeredRef.current = true;
          setTimeout(() => {
            cancelListeningRef.current?.();
            onNoSpeechTimeoutRef.current?.();
          }, 0);
        }
      };

      source.connect(processor);
      processor.connect(silentGain);
      silentGain.connect(audioCtx.destination);

      sourceRef.current = source;
      processorRef.current = processor;
      listeningRef.current = true;
      setIsListening(true);

      const willAutoStop =
        autoStopOverrideRef.current !== null
          ? autoStopOverrideRef.current
          : continuousModeRef.current;
      setTranscriptPreview(
        willAutoStop ? "Listening... speak now" : "Click mic to send"
      );
    },
    [micSupported, showVoiceError, stopSpeaking]
  );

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
    continuousMode,
    setContinuousMode,
    transcriptPreview,
    voiceError,
    audioLevel,
    startListening,
    stopListening,
    cancelListening,
    toggleListening,
    speak,
    stopSpeaking,
  };
}
