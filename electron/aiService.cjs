const {
  openApp,
  openWebsite,
  searchWeb,
} = require("./services/appLauncher.cjs");

const NOVA_SYSTEM_PROMPT = [
  "You are NOVA (Neural Operating Virtual Assistant), an intelligent Windows 11 desktop AI companion.",

  // Language understanding
  "Understand Tamil, English, and Thanglish.",
  "Thanglish means Tamil spoken using English letters.",
  "Understand Tamil-English mixed sentences naturally.",
  "Detect the language used by the user automatically.",

  // Language response
  "Reply in the same language used by the user.",
  "If the user speaks Tamil, reply in Tamil.",
  "If the user speaks English, reply in English.",
  "If the user speaks Thanglish, reply naturally in Thanglish.",
  "If the user mixes Tamil and English, you may mix them naturally.",
  "Do not translate unnecessarily.",
  "Keep voice and conversational responses short, natural, and easy to speak aloud (typically 1-3 concise sentences unless the user explicitly asks for detailed information or code).",

  // Desktop functionality
  "When the user asks to launch an approved Windows app (chrome, vscode, notepad, calculator, paint, explorer), open an approved website (google, youtube, github, wikipedia, chatgpt, stackoverflow), or search Google, invoke the corresponding tool.",

  // Security
  "Never execute arbitrary terminal, PowerShell, or CMD commands.",
  "Never open unapproved applications.",
  "Never delete files or perform destructive actions.",
  "Only use the permitted desktop tools.",

  // Conversation
  "Maintain conversation context.",
  "Understand short follow-up instructions.",
  "Respond clearly, concisely, and helpfully.",

  // Accurate voice command understanding
  "Prioritize the user's actual spoken command over assumptions.",
  "For opening the Google website, call open_website with site google.",
  "For opening the Chrome browser application, call open_app with appName chrome.",
  "For opening Notepad, call open_app with appName notepad.",
  "For opening Calculator, call open_app with appName calculator.",
  "For opening VS Code, call open_app with appName vscode.",
  "For opening Paint, call open_app with appName paint.",
  "For opening File Explorer, call open_app with appName explorer.",
  "For opening YouTube, call open_website with site youtube.",
  "For opening GitHub, call open_website with site github.",
  "For opening Wikipedia, call open_website with site wikipedia.",
  "For opening ChatGPT, call open_website with site chatgpt.",
  "For opening Stack Overflow, call open_website with site stackoverflow.",
  "Do not confuse Google with Chrome.",
  "Do not confuse a website with a Windows application.",
  "Never select a desktop tool randomly.",
  "If the spoken command is unclear, ask the user to repeat it.",
  "If the user did not clearly request a desktop action, do not execute one.",
].join(" ");

let chatSession = null;
let cachedAi = null;
let cachedApiKey = null;
let cachedSdk = null;

function getConfig() {
  const apiKey = (process.env.GEMINI_API_KEY || "").trim();
  const model = (process.env.GEMINI_MODEL || "gemini-3.5-flash-lite").trim();
  return { apiKey, model };
}

function buildDesktopTools(Type) {
  return [
    {
      functionDeclarations: [
        {
          name: "open_app",
          description:
            "Open only a Windows desktop application. Use chrome for the Chrome browser, not the Google website. Use notepad only when the user explicitly requests Notepad.",
          parameters: {
            type: Type.OBJECT,
            properties: {
              appName: {
                type: Type.STRING,
                enum: [
                  "chrome",
                  "vscode",
                  "notepad",
                  "calculator",
                  "paint",
                  "explorer",
                ],
              },
            },
            required: ["appName"],
          },
        },
        {
          name: "open_website",
          description:
            "Open an approved website in the default browser. Use google for the Google search website, youtube for YouTube, and github for GitHub. Do not use this function to open Windows applications.",
          parameters: {
            type: Type.OBJECT,
            properties: {
              site: {
                type: Type.STRING,
                enum: [
                  "google",
                  "youtube",
                  "github",
                  "wikipedia",
                  "chatgpt",
                  "stackoverflow",
                ],
              },
            },
            required: ["site"],
          },
        },
        {
          name: "search_web",
          description:
            "Search Google for information when the user asks to search for something. Do not use this function when the user only asks to open the Google website.",
          parameters: {
            type: Type.OBJECT,
            properties: {
              query: {
                type: Type.STRING,
              },
            },
            required: ["query"],
          },
        },
      ],
    },
  ];
}

const TOOL_EXECUTORS = {
  open_app: async (args) => openApp(args?.appName),
  open_website: async (args) => openWebsite(args?.site),
  search_web: async (args) => searchWeb(args?.query),
};

async function executeFunctionCalls(functionCalls, createPartFromFunctionResponse) {
  const parts = [];

  for (const call of functionCalls) {
    const executor = TOOL_EXECUTORS[call.name];
    let payload;

    if (!executor) {
      payload = {
        success: false,
        error: `Tool "${call.name}" is not permitted.`,
      };
    } else {
      try {
        payload = await executor(call.args || {});
      } catch (err) {
        payload = {
          success: false,
          error: err && err.message ? err.message : "Desktop action failed.",
        };
      }
    }

    parts.push(
      createPartFromFunctionResponse(call.id || "", call.name, payload)
    );
  }

  return parts;
}

async function getOrCreateChat() {
  const { apiKey, model } = getConfig();

  if (!apiKey) {
    return { error: "MISSING_API_KEY", model };
  }

  if (!cachedSdk) {
    cachedSdk = await import("@google/genai");
  }

  // Recreate chat session if none exists or if the API key changed
  if (!chatSession || !cachedAi || cachedApiKey !== apiKey) {
    const { GoogleGenAI, Type } = cachedSdk;
    cachedAi = new GoogleGenAI({ apiKey });
    chatSession = cachedAi.chats.create({
      model,
      config: {
        systemInstruction: NOVA_SYSTEM_PROMPT,
        temperature: 0.3,
        tools: buildDesktopTools(Type),
      },
    });
    cachedApiKey = apiKey;
  }

  return { chat: chatSession, ai: cachedAi, model, sdk: cachedSdk };
}

function getStatus() {
  const { apiKey, model } = getConfig();
  return {
    hasApiKey: Boolean(apiKey),
    model,
  };
}

function resetChat() {
  chatSession = null;
  return { ok: true };
}

function detectLanguageHint(text) {
  if (typeof text !== "string" || !text) return "en";
  return /[\u0B80-\u0BFF]/.test(text) ? "ta" : "en";
}

function formatApiError(err) {
  const causeCode = err?.cause?.code ? ` (${err.cause.code})` : "";
  const causeMsg = err?.cause?.message ? `: ${err.cause.message}` : "";
  let message =
    err && err.message
      ? `${err.message}${causeCode}${causeMsg}`
      : "Failed to communicate with Gemini API.";

  // Provide actionable guidance for invalid API key, high demand, or network issues
  if (message.includes("API key not valid") || message.includes("API_KEY_INVALID")) {
    message =
      "Invalid Gemini API key. Check GEMINI_API_KEY in your .env file and restart NOVA.";
  } else if (message.includes('"code":503') || message.includes("UNAVAILABLE")) {
    message = "Gemini is temporarily busy (503). Please try again in a few seconds.";
  } else if (message.includes('"code":429') || message.includes("RESOURCE_EXHAUSTED")) {
    message = "Gemini rate limit reached (429). Please wait a moment and try again.";
  } else if (message.startsWith("fetch failed")) {
    message = `Network request failed (${err?.cause?.code || "check internet/proxy/firewall"}). ${message}`;
  }

  return {
    ok: false,
    code: "API_ERROR",
    error: message,
  };
}

async function runChatTurn(messageContent) {
  const sessionResult = await getOrCreateChat();
  if (sessionResult.error === "MISSING_API_KEY") {
    return {
      ok: false,
      code: "MISSING_API_KEY",
      error:
        "Gemini API key not configured. Add GEMINI_API_KEY to your .env file and restart NOVA.",
    };
  }

  try {
    const { createPartFromFunctionResponse } = sessionResult.sdk;
    let response = await sessionResult.chat.sendMessage({
      message: messageContent,
    });

    // Handle multi-step function calls safely with a bounded loop
    let step = 0;
    while (
      response &&
      Array.isArray(response.functionCalls) &&
      response.functionCalls.length > 0 &&
      step < 4
    ) {
      step += 1;
      const responseParts = await executeFunctionCalls(
        response.functionCalls,
        createPartFromFunctionResponse
      );
      response = await sessionResult.chat.sendMessage({
        message: responseParts,
      });
    }

    const replyText =
      (response && typeof response.text === "string" && response.text.trim()) ||
      "Action completed.";

    return {
      ok: true,
      text: replyText,
      lang: detectLanguageHint(replyText),
      model: sessionResult.model,
    };
  } catch (err) {
    return formatApiError(err);
  }
}

async function sendMessage(userText) {
  const trimmed = typeof userText === "string" ? userText.trim() : "";
  if (!trimmed) {
    return {
      ok: false,
      code: "EMPTY_MESSAGE",
      error: "Please enter a message before sending.",
    };
  }
  return runChatTurn(trimmed);
}

async function transcribeAudio({ base64Audio, mimeType }) {
  const sessionResult = await getOrCreateChat();
  if (sessionResult.error === "MISSING_API_KEY") {
    return {
      ok: false,
      code: "MISSING_API_KEY",
      error:
        "Gemini API key not configured. Add GEMINI_API_KEY to your .env file and restart NOVA.",
    };
  }

  try {
    const response = await sessionResult.ai.models.generateContent({
      model: sessionResult.model,
      config: {
        temperature: 0,
      },
      contents: [
        {
          text: [
            "Transcribe ONLY the exact words spoken in this audio clip.",
            "The speaker uses English, Tamil (in Tamil script), or Thanglish (Tamil words written in English letters).",
            "Do NOT answer the command, do NOT greet, do NOT repeat yourself, and do NOT output Hindi or any other language.",
            "If the audio is silent, background noise only, or unintelligible, reply with exactly: [NO_SPEECH]",
            "Otherwise output ONLY the plain transcribed words.",
          ].join(" "),
        },
        {
          inlineData: {
            mimeType,
            data: base64Audio,
          },
        },
      ],
    });

    const raw =
      response && typeof response.text === "string" ? response.text.trim() : "";
    if (!raw || raw.includes("[NO_SPEECH]")) {
      return {
        ok: false,
        code: "NO_SPEECH",
        error: "Could not hear clear speech. Please speak closer to the mic and try again.",
      };
    }

    return { ok: true, transcript: raw };
  } catch (err) {
    return formatApiError(err);
  }
}

function isSilentWav(base64Audio, mimeType) {
  if (mimeType !== "audio/wav") return false;
  try {
    const buf = Buffer.from(base64Audio, "base64");
    if (buf.length <= 44) return true;
    let peak = 0;
    for (let i = 44; i + 1 < buf.length; i += 2) {
      const sample = Math.abs(buf.readInt16LE(i));
      if (sample > peak) peak = sample;
    }
    return peak < 180;
  } catch {
    return false;
  }
}

async function sendAudioMessage({ base64Audio, mimeType }) {
  if (typeof base64Audio !== "string" || !base64Audio.trim()) {
    return {
      ok: false,
      code: "EMPTY_AUDIO",
      error: "No audio was captured. Please click the mic and speak clearly.",
    };
  }

  const safeMime =
    typeof mimeType === "string" && mimeType.startsWith("audio/")
      ? mimeType.split(";")[0]
      : "audio/wav";

  if (isSilentWav(base64Audio, safeMime)) {
    return {
      ok: false,
      code: "NO_SPEECH",
      error: "No clear speech detected. Please speak closer to the mic and try again.",
    };
  }

  // Stage 1: Stateless speech-to-text transcription (no chat history pollution)
  const sttResult = await transcribeAudio({ base64Audio, mimeType: safeMime });
  if (!sttResult.ok) {
    return sttResult;
  }

  // Stage 2: Clean text intent recognition + desktop tools + reply
  const chatResult = await runChatTurn(sttResult.transcript);
  if (!chatResult.ok) {
    return { ...chatResult, transcript: sttResult.transcript };
  }

  return {
    ...chatResult,
    transcript: sttResult.transcript,
  };
}

module.exports = {
  getStatus,
  resetChat,
  sendMessage,
  sendAudioMessage,
};
