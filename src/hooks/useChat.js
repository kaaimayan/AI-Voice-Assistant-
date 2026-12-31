import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import {
  fetchAssistantStatus,
  resetChatSession,
  sendChatMessage,
  sendVoiceAudioMessage,
} from "../services/chatService";

const STORAGE_KEY = "nova_conversations_v1";

function formatTime() {
  return new Date().toLocaleTimeString([], {
    hour: "2-digit",
    minute: "2-digit",
  });
}

function detectLangHint(text, explicitLang) {
  if (typeof explicitLang === "string" && explicitLang.trim()) {
    return explicitLang.trim();
  }
  return /[\u0B80-\u0BFF]/.test(text || "") ? "ta" : "en";
}

function createEmptyConversation() {
  return {
    id: `conv-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`,
    title: "New conversation",
    saved: false,
    updatedAt: Date.now(),
    messages: [],
  };
}

function loadStoredConversations() {
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    if (!raw) return null;
    const parsed = JSON.parse(raw);
    if (Array.isArray(parsed) && parsed.length > 0) {
      return parsed;
    }
  } catch {
    // Ignore corrupted storage
  }
  return null;
}

export function useChat() {
  const [conversations, setConversations] = useState(() => {
    const stored = loadStoredConversations();
    return stored || [createEmptyConversation()];
  });
  const [activeId, setActiveId] = useState(() => conversations[0].id);
  const [isLoading, setIsLoading] = useState(false);
  const [orbPhase, setOrbPhase] = useState("idle"); // idle | thinking | responding | error
  const [status, setStatus] = useState({
    hasApiKey: true,
    model: "gemini-3.5-flash-lite",
  });
  const phaseTimerRef = useRef(null);

  useEffect(() => {
    let active = true;
    fetchAssistantStatus()
      .then((res) => {
        if (active && res) setStatus(res);
      })
      .catch(() => {});
    return () => {
      active = false;
    };
  }, []);

  useEffect(() => {
    try {
      localStorage.setItem(STORAGE_KEY, JSON.stringify(conversations));
    } catch {
      // Storage quota full or unavailable
    }
  }, [conversations]);

  useEffect(() => {
    return () => {
      if (phaseTimerRef.current) clearTimeout(phaseTimerRef.current);
    };
  }, []);

  const scheduleIdle = useCallback((delayMs = 1400) => {
    if (phaseTimerRef.current) clearTimeout(phaseTimerRef.current);
    phaseTimerRef.current = setTimeout(() => {
      setOrbPhase((prev) => (prev === "listening" ? "listening" : "idle"));
    }, delayMs);
  }, []);

  const activeConversation = useMemo(() => {
    return conversations.find((c) => c.id === activeId) || conversations[0];
  }, [conversations, activeId]);

  const effectiveOrbState = orbPhase;

  const startNewChat = useCallback(async () => {
    // Reuse current conversation if it is already empty
    if (activeConversation && activeConversation.messages.length === 0) {
      await resetChatSession();
      setOrbPhase("idle");
      return;
    }
    const fresh = createEmptyConversation();
    setConversations((prev) => [fresh, ...prev]);
    setActiveId(fresh.id);
    setOrbPhase("idle");
    await resetChatSession();
  }, [activeConversation]);

  const selectConversation = useCallback(async (id) => {
    setActiveId(id);
    setOrbPhase("idle");
    await resetChatSession();
  }, []);

  const toggleSaveConversation = useCallback((id) => {
    setConversations((prev) =>
      prev.map((c) => (c.id === id ? { ...c, saved: !c.saved } : c))
    );
  }, []);

  const deleteConversation = useCallback(
    async (id) => {
      setConversations((prev) => {
        const remaining = prev.filter((c) => c.id !== id);
        if (remaining.length === 0) {
          const fresh = createEmptyConversation();
          setActiveId(fresh.id);
          return [fresh];
        }
        if (id === activeId) {
          setActiveId(remaining[0].id);
        }
        return remaining;
      });
      if (id === activeId) {
        await resetChatSession();
      }
    },
    [activeId]
  );

  const clearAllConversations = useCallback(async () => {
    const fresh = createEmptyConversation();
    setConversations([fresh]);
    setActiveId(fresh.id);
    setOrbPhase("idle");
    await resetChatSession();
  }, []);

  const setMessageFeedback = useCallback((convId, msgId, feedback) => {
    setConversations((prev) =>
      prev.map((c) =>
        c.id === convId
          ? {
              ...c,
              messages: c.messages.map((m) =>
                m.id === msgId
                  ? { ...m, feedback: m.feedback === feedback ? null : feedback }
                  : m
              ),
            }
          : c
      )
    );
  }, []);

  const sendMessage = useCallback(
    async (rawText, attachments = []) => {
      const trimmed = (rawText || "").trim();
      if (!trimmed && attachments.length === 0) return;

      const displayText =
        attachments.length > 0
          ? `${trimmed ? `${trimmed}\n\n` : ""}Attached: ${attachments
              .map((a) => `\`${a.name}\``)
              .join(", ")}`
          : trimmed;

      const promptForAI =
        attachments.length > 0
          ? `${trimmed || "Please analyze the attached file(s):"}\n\n${attachments
              .map(
                (a) =>
                  `--- File: ${a.name} ---\n\`\`\`\n${a.content.slice(0, 12000)}\n\`\`\``
              )
              .join("\n\n")}`
          : trimmed;

      const targetConvId = activeConversation.id;
      const userMessage = {
        id: `${Date.now()}-user`,
        role: "user",
        text: displayText,
        promptText: promptForAI,
        timestamp: formatTime(),
      };

      setConversations((prev) =>
        prev.map((c) => {
          if (c.id !== targetConvId) return c;
          const isFirst = c.messages.length === 0;
          const titleSeed = trimmed || attachments[0]?.name || "New conversation";
          return {
            ...c,
            title: isFirst
              ? titleSeed.length > 36
                ? `${titleSeed.slice(0, 36)}...`
                : titleSeed
              : c.title,
            updatedAt: Date.now(),
            messages: [...c.messages, userMessage],
          };
        })
      );

      setIsLoading(true);
      setOrbPhase("thinking");

      try {
        const result = await sendChatMessage(promptForAI);

        if (result.ok) {
          const lang = detectLangHint(result.text, result.lang);
          setOrbPhase("responding");
          const assistantMessage = {
            id: `${Date.now()}-nova`,
            role: "assistant",
            text: result.text,
            lang,
            timestamp: formatTime(),
            feedback: null,
          };
          setConversations((prev) =>
            prev.map((c) =>
              c.id === targetConvId
                ? {
                    ...c,
                    updatedAt: Date.now(),
                    messages: [...c.messages, assistantMessage],
                  }
                : c
            )
          );
          scheduleIdle(1500);
          return { ok: true, text: result.text, lang };
        } else {
          setOrbPhase("error");
          const errMessage = {
            id: `${Date.now()}-err`,
            role: "error",
            text: result.error || "Unable to generate a response.",
            timestamp: formatTime(),
          };
          setConversations((prev) =>
            prev.map((c) =>
              c.id === targetConvId
                ? { ...c, updatedAt: Date.now(), messages: [...c.messages, errMessage] }
                : c
            )
          );
          scheduleIdle(1800);
          return { ok: false, error: result.error };
        }
      } catch (err) {
        setOrbPhase("error");
        const errMessage = {
          id: `${Date.now()}-err`,
          role: "error",
          text: err?.message || "Unexpected communication error.",
          timestamp: formatTime(),
        };
        setConversations((prev) =>
          prev.map((c) =>
            c.id === targetConvId
              ? { ...c, updatedAt: Date.now(), messages: [...c.messages, errMessage] }
              : c
          )
        );
        scheduleIdle(1800);
        return { ok: false, error: err?.message };
      } finally {
        setIsLoading(false);
      }
    },
    [activeConversation, scheduleIdle]
  );

  const sendVoiceMessage = useCallback(
    async ({ base64Audio, mimeType, durationSec }) => {
      if (!base64Audio) {
        return { ok: false, text: null, transcript: null, lang: null };
      }

      const targetConvId = activeConversation.id;
      const userMsgId = `${Date.now()}-user`;
      const userMessage = {
        id: userMsgId,
        role: "user",
        text: `🎙️ Processing voice (${durationSec || 1}s)...`,
        timestamp: formatTime(),
      };

      setConversations((prev) =>
        prev.map((c) => {
          if (c.id !== targetConvId) return c;
          return {
            ...c,
            updatedAt: Date.now(),
            messages: [...c.messages, userMessage],
          };
        })
      );

      setIsLoading(true);
      setOrbPhase("thinking");

      try {
        const result = await sendVoiceAudioMessage({ base64Audio, mimeType });
        const recognized =
          typeof result.transcript === "string" && result.transcript.trim()
            ? result.transcript.trim()
            : null;
        const lang = detectLangHint(result.text || recognized, result.lang);

        if (result.ok) {
          setOrbPhase("responding");
          const assistantMessage = {
            id: `${Date.now()}-nova`,
            role: "assistant",
            text: result.text,
            lang,
            timestamp: formatTime(),
            feedback: null,
          };
          setConversations((prev) =>
            prev.map((c) => {
              if (c.id !== targetConvId) return c;
              const isPlaceholderTitle = c.title === "New conversation";
              return {
                ...c,
                title:
                  isPlaceholderTitle && recognized
                    ? recognized.length > 36
                      ? `${recognized.slice(0, 36)}...`
                      : recognized
                    : c.title,
                updatedAt: Date.now(),
                messages: [
                  ...c.messages.map((m) =>
                    m.id === userMsgId
                      ? {
                          ...m,
                          text: recognized
                            ? `🎙️ "${recognized}"`
                            : `🎙️ Voice message (${durationSec || 1}s)`,
                          promptText: recognized || undefined,
                          transcript: recognized || undefined,
                        }
                      : m
                  ),
                  assistantMessage,
                ],
              };
            })
          );
          scheduleIdle(1500);
          return { ok: true, text: result.text, transcript: recognized, lang };
        }

        setOrbPhase("error");
        const errMessage = {
          id: `${Date.now()}-err`,
          role: "error",
          text: result.error || "Unable to process voice message.",
          timestamp: formatTime(),
        };
        setConversations((prev) =>
          prev.map((c) =>
            c.id === targetConvId
              ? {
                  ...c,
                  updatedAt: Date.now(),
                  messages: [
                    ...c.messages
                      .filter((m) => !(m.id === userMsgId && !recognized))
                      .map((m) =>
                        m.id === userMsgId && recognized
                          ? {
                              ...m,
                              text: `🎙️ "${recognized}"`,
                              promptText: recognized,
                              transcript: recognized,
                            }
                          : m
                      ),
                    errMessage,
                  ],
                }
              : c
          )
        );
        scheduleIdle(1800);
        return {
          ok: false,
          text: null,
          transcript: recognized,
          lang,
          error: result.error,
        };
      } catch (err) {
        setOrbPhase("error");
        const errMessage = {
          id: `${Date.now()}-err`,
          role: "error",
          text: err?.message || "Unexpected voice communication error.",
          timestamp: formatTime(),
        };
        setConversations((prev) =>
          prev.map((c) =>
            c.id === targetConvId
              ? {
                  ...c,
                  updatedAt: Date.now(),
                  messages: [
                    ...c.messages.filter((m) => m.id !== userMsgId),
                    errMessage,
                  ],
                }
              : c
          )
        );
        scheduleIdle(1800);
        return {
          ok: false,
          text: null,
          transcript: null,
          lang: null,
          error: err?.message,
        };
      } finally {
        setIsLoading(false);
      }
    },
    [activeConversation, scheduleIdle]
  );

  const regenerateLastResponse = useCallback(
    async (assistantMsgId) => {
      if (isLoading || !activeConversation) return;
      const msgs = activeConversation.messages;
      const targetIndex = msgs.findIndex((m) => m.id === assistantMsgId);
      if (targetIndex <= 0) return;

      // Find preceding user message
      let userPrompt = null;
      for (let i = targetIndex - 1; i >= 0; i--) {
        if (msgs[i].role === "user") {
          userPrompt = msgs[i].promptText || msgs[i].text;
          break;
        }
      }
      if (!userPrompt) return;

      setIsLoading(true);
      setOrbPhase("thinking");

      try {
        const result = await sendChatMessage(userPrompt);
        if (result.ok) {
          setOrbPhase("responding");
          setConversations((prev) =>
            prev.map((c) =>
              c.id === activeConversation.id
                ? {
                    ...c,
                    updatedAt: Date.now(),
                    messages: c.messages.map((m) =>
                      m.id === assistantMsgId
                        ? { ...m, text: result.text, timestamp: formatTime(), feedback: null }
                        : m
                    ),
                  }
                : c
            )
          );
          scheduleIdle(1500);
        } else {
          setOrbPhase("error");
          scheduleIdle(1800);
        }
      } catch {
        setOrbPhase("error");
        scheduleIdle(1800);
      } finally {
        setIsLoading(false);
      }
    },
    [activeConversation, isLoading, scheduleIdle]
  );

  return {
    conversations,
    activeConversation,
    activeId: activeConversation?.id,
    messages: activeConversation?.messages || [],
    isLoading,
    orbState: effectiveOrbState,
    status,
    sendMessage,
    sendVoiceMessage,
    regenerateLastResponse,
    setMessageFeedback,
    startNewChat,
    selectConversation,
    toggleSaveConversation,
    deleteConversation,
    clearAllConversations,
  };
}
