import { useCallback, useEffect, useRef, useState } from "react";
import {
  getWakeWordStatus,
  onWakeWordEvent,
  startWakeWord,
  stopWakeWord,
} from "../services/chatService";

export function useWakeWord({ onWakeDetected } = {}) {
  const [isConfigured, setIsConfigured] = useState(false);
  const [isLoaded, setIsLoaded] = useState(false);
  const [isReady, setIsReady] = useState(false);
  const [isStandbyListening, setIsStandbyListening] = useState(false);
  const [model, setModel] = useState(null);
  const [missingItems, setMissingItems] = useState([]);
  const [wakeError, setWakeError] = useState(null);
  const [lastDetection, setLastDetection] = useState(null);

  const onWakeRef = useRef(onWakeDetected);
  onWakeRef.current = onWakeDetected;

  const isConfiguredRef = useRef(false);
  const isStandbyRef = useRef(false);
  const isStartingRef = useRef(false);
  const lastDetectAtRef = useRef(0);
  const mountedRef = useRef(true);

  isConfiguredRef.current = isConfigured;
  isStandbyRef.current = isStandbyListening;

  useEffect(() => {
    mountedRef.current = true;

    const unsubscribe = onWakeWordEvent((event) => {
      if (!mountedRef.current || !event || typeof event !== "object") return;

      switch (event.type) {
        case "ready": {
          isStartingRef.current = false;
          setIsConfigured(true);
          setIsLoaded(true);
          setIsReady(true);
          setIsStandbyListening(true);
          if (event.model) setModel(event.model);
          setWakeError(null);
          break;
        }
        case "detected": {
          const now = Date.now();
          if (now - lastDetectAtRef.current < 1000) break;
          lastDetectAtRef.current = now;
          const payload = {
            label: event.model || "Hey NOVA",
            model: event.model || null,
            score: typeof event.score === "number" ? event.score : null,
            timestamp: now,
          };
          setLastDetection(payload);
          onWakeRef.current?.(payload);
          break;
        }
        case "error": {
          isStartingRef.current = false;
          setIsReady(false);
          setIsStandbyListening(false);
          setWakeError(event.error || "Wake-word standby encountered an error.");
          break;
        }
        case "stopped": {
          isStartingRef.current = false;
          setIsReady(false);
          setIsStandbyListening(false);
          break;
        }
        default:
          break;
      }
    });

    async function loadInitialStatus() {
      try {
        const res = await getWakeWordStatus();
        if (!mountedRef.current) return;

        if (!res || res.bridgeMissing || !res.available) {
          setIsConfigured(false);
          setIsLoaded(false);
          setIsReady(false);
          setIsStandbyListening(false);
          setModel(res?.model || null);
          setMissingItems(
            res?.bridgeMissing
              ? ["Electron IPC bridge (launch NOVA in Electron)"]
              : [res?.error || "Python wakeword-env / openWakeWord runtime"]
          );
          setWakeError(res?.bridgeMissing ? null : res?.error || null);
          return;
        }

        setIsConfigured(true);
        setIsLoaded(true);
        setMissingItems([]);
        setIsStandbyListening(Boolean(res.running));
        setIsReady(Boolean(res.ready));
        setModel(res.model || null);
        setWakeError(res.error || null);
      } catch (err) {
        if (!mountedRef.current) return;
        setIsConfigured(false);
        setIsLoaded(false);
        setMissingItems(["Wake-word status check failed"]);
        setWakeError(err?.message || "Failed to query wake-word status.");
      }
    }

    loadInitialStatus();

    return () => {
      mountedRef.current = false;
      unsubscribe();
      if (isStandbyRef.current || isStartingRef.current) {
        stopWakeWord().catch(() => {});
      }
    };
  }, []);

  const startStandby = useCallback(async (options) => {
    if (!isConfiguredRef.current || isStartingRef.current) {
      return { ok: isStandbyRef.current };
    }

    isStartingRef.current = true;
    try {
      const res = await startWakeWord(options);
      if (!mountedRef.current) return res;

      isStartingRef.current = false;
      const available = Boolean(res?.available);
      setIsConfigured(available);
      setIsLoaded(available);
      setIsStandbyListening(Boolean(res?.running));
      setIsReady(Boolean(res?.ready));
      if (res?.model) setModel(res.model);

      if (res?.ok) {
        setWakeError(null);
      } else if (!res?.cancelled) {
        setWakeError(res?.error || "Could not start wake-word standby.");
      }
      return res;
    } catch (err) {
      isStartingRef.current = false;
      if (mountedRef.current) {
        setIsStandbyListening(false);
        setIsReady(false);
        setWakeError(err?.message || "Could not start wake-word standby.");
      }
      return { ok: false, error: err?.message };
    }
  }, []);

  const stopStandby = useCallback(async () => {
    if (!isConfiguredRef.current && !isStandbyRef.current && !isStartingRef.current) {
      return { ok: true, running: false };
    }

    isStartingRef.current = false;
    try {
      const res = await stopWakeWord();
      if (mountedRef.current) {
        setIsStandbyListening(false);
        setIsReady(false);
        if (res?.model) setModel(res.model);
      }
      return res;
    } catch (err) {
      if (mountedRef.current) {
        setIsStandbyListening(false);
        setIsReady(false);
      }
      return { ok: false, error: err?.message };
    }
  }, []);

  return {
    isConfigured,
    isLoaded,
    isReady,
    isStandbyListening,
    model,
    missingItems,
    wakeError,
    lastDetection,
    startStandby,
    stopStandby,
  };
}
