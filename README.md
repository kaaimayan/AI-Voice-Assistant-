# NOVA — Neural Operating Virtual Assistant

NOVA is a floating **Windows 11 AI desktop companion** built with **Electron, React, Vite, Three.js, and the Google Gemini API (`@google/genai`)**. It combines a White + Lavender 3D assistant workspace, a draggable floating circular mini-orb window, allowlisted Windows desktop automation via Gemini function calling, and push-to-talk voice interaction.

---

## Features

- **Floating Dual-Window Companion**
  - **Workspace Mode (`960 × 680`)**: Frameless, translucent, rounded glass-like window with `alwaysOnTop` pin toggle, compact bar collapse (`430 × 74`), minimize-to-orb, and responsive sidebar/drawer below `768px`.
  - **Mini-Orb Mode (`100 × 100`, `#/orb`)**: Dedicated transparent circular floating orb window that stays above other apps, can be dragged anywhere on the desktop, and restores the full NOVA workspace on click.
- **3D Interactive AI Orb & Voice HUD**
  - Interactive Three.js / React Three Fiber 3D sphere (`AIOrb.jsx`) with orbital rings, particle ring, visibility-aware `frameloop` pausing, and a CSS fallback.
  - Header `VoiceOrb` status indicator supporting `Idle`, `Listening` (cyan animated sound waves), `Thinking` (rotating spinner), and `Speaking` (pulsating waveform).
- **Gemini AI & Allowlisted Windows Desktop Control**
  - Multi-turn session chat powered by `@google/genai` (default model: `gemini-3.5-flash-lite`).
  - Function calling (`open_app`, `open_website`, `search_web`) routed through a strict allowlist in `electron/services/appLauncher.cjs`—no arbitrary shell, PowerShell, CMD, or file deletion access.
- **Voice Agent (Push-to-Talk + Spoken Replies)**
  - Captures microphone audio via `MediaRecorder` (`audio/webm`), renders live audio levels with `AudioContext`/`AnalyserNode`, and sends audio directly to Gemini (`inlineData`) for natural responses and voice-triggered desktop actions.
  - Reads replies aloud via `window.speechSynthesis` (Markdown stripped and chunked for reliable playback) with a mute/unmute toggle in the header and Settings modal.
- **Rich Chat Workspace**
  - Multi-conversation history saved in `localStorage`, search filter, saved/bookmarked chats, file attachments (`.txt`, `.md`, `.json`, `.csv`, code files), Markdown + GFM tables, `highlight.js` syntax-highlighted code blocks with copy button, regenerate response, and thumbs-up/down feedback.

---

## Architecture & Security

```text
React Renderer (src/)
  ├── UI, 3D Orb, Voice Recorder (MediaRecorder) & TTS (speechSynthesis)
  └── Calls window.nova.* (contextBridge only)
          │
          ▼
Electron Preload (electron/preload.cjs)
  └── Exposes scoped IPC methods (contextIsolation: true, nodeIntegration: false)
          │
          ▼
Electron Main Process (electron/main.cjs)
  ├── Origin & mainFrame validation (validateSender)
  ├── Media permission handler (trusted origin only)
  ├── Chromium net.fetch + IPv4-first DNS resolution
  ├── Window manager (mainWindow + orbWindow)
  ├── Gemini AI Service (electron/aiService.cjs) — holds GEMINI_API_KEY
  └── Allowlisted Launcher (electron/services/appLauncher.cjs)
```

### Key Security Decisions
1. **API Key Isolation**: `GEMINI_API_KEY` is loaded from `.env` in the Electron main process (`dotenv`) and is never exposed to React or renderer bundles.
2. **IPC Sender Validation**: `validateSender(event)` verifies `event.senderFrame === event.sender.mainFrame` and restricts calls to `http://localhost:5173` in development or `file:` in packaged builds.
3. **Allowlisted Desktop Execution**: `appLauncher.cjs` resolves only approved executables (`spawn(..., { shell: false })`) and approved URLs (`shell.openExternal`), rejecting unknown apps, invalid queries (`> 200` chars), and arbitrary commands.

---

## Tech Stack

| Layer | Technologies |
| --- | --- |
| Desktop Runtime | Electron `^35.0.0`, Node.js `22+` |
| Frontend UI | React `^19.0.0`, Vite `^6.2.0`, Lucide React `^0.475.0`, Motion (`motion`) `^15.0.2` |
| 3D Graphics | Three.js `^0.187.0`, `@react-three/fiber` `^9.8.2`, `@react-three/drei` `^10.7.9` |
| Markdown & Code | `react-markdown`, `remark-gfm`, `rehype-highlight`, `highlight.js` |
| AI Integration | `@google/genai` `^1.0.0`, `dotenv` `^16.4.7` |
| Packaging & Dev | `electron-builder` `^26.18.0`, `concurrently`, `wait-on` |

---

## Project Structure

```text
ProjectNova/
├── electron/
│   ├── services/
│   │   └── appLauncher.cjs      # Allowlisted Windows apps, websites, and Google search
│   ├── aiService.cjs            # Gemini chat session, audio input, and function calling
│   ├── launch.cjs               # Clears ELECTRON_RUN_AS_NODE before spawning Electron
│   ├── main.cjs                 # Dual windows, IPC handlers, permissions, network config
│   └── preload.cjs              # Secure contextBridge API (window.nova)
├── src/
│   ├── components/
│   │   ├── AIOrb.jsx            # 3D Three.js orb on the Welcome screen
│   │   ├── ChatHeader.jsx       # Draggable header, VoiceOrb pill, window & audio controls
│   │   ├── ChatMessage.jsx      # User/AI Markdown messages, copy, regenerate, feedback
│   │   ├── ChatWindow.jsx       # Main chat workspace and banners
│   │   ├── CodeBlock.jsx        # Syntax-highlighted code block with copy button
│   │   ├── MessageInput.jsx     # Floating composer with file attachments & VoiceButton
│   │   ├── MiniOrb.jsx          # 100x100 draggable/clickable floating orb (#/orb)
│   │   ├── Sidebar.jsx          # Collapsible chat history, search, saved chats, settings
│   │   ├── VoiceButton.jsx      # Push-to-talk microphone toggle
│   │   ├── VoiceOrb.jsx         # 4-state voice status pill & audio waveform
│   │   └── WelcomeScreen.jsx    # Welcome view with 3D AIOrb and starter prompt cards
│   ├── hooks/
│   │   ├── useChat.js           # Conversation state, localStorage persistence, AI calls
│   │   └── useVoice.js          # MediaRecorder capture, AudioContext meter, TTS playback
│   ├── services/
│   │   └── chatService.js       # Frontend wrapper over window.nova
│   ├── styles/
│   │   ├── animations.css       # Keyframes for floating, pulsing, spinning, waveforms
│   │   ├── chat.css             # Workspace, messages, VoiceOrb, and composer styles
│   │   ├── global.css           # Design tokens (White + Lavender), modal & layout shell
│   │   ├── orb.css              # MiniOrb window styling
│   │   └── sidebar.css          # Sidebar and responsive mobile drawer styles
│   ├── App.jsx                  # Route switch (#/orb vs workspace) and Settings modal
│   └── main.jsx                 # React entry point and style imports
├── .env.example                 # Environment variable template
├── .gitignore
├── index.html
├── package.json
└── vite.config.js               # Vite config on strict port 5173
```

---

## Setup & Installation

### Prerequisites
- **Windows 11**
- **Node.js 22 or later** (recommended by `@google/genai`)
- A **Google Gemini API key** from [Google AI Studio](https://aistudio.google.com/apikey)

### 1. Install Dependencies
```powershell
npm install
```

### 2. Configure Environment Variables
Copy `.env.example` to `.env` (or edit `.env`) in the project root:
```env
GEMINI_API_KEY=your_gemini_api_key_here
GEMINI_MODEL=gemini-3.5-flash-lite
```

### 3. Run in Development
```powershell
npm run dev
```
This starts the Vite dev server on `http://localhost:5173` and launches Electron via `electron/launch.cjs`.

### 4. Build & Package for Windows
Build the frontend bundle:
```powershell
npm run build
```
Package the Windows NSIS installer (outputs to `release/`):
```powershell
npx electron-builder --win
```

---

## Desktop Control Allowlist

Gemini invokes tools automatically when you type or speak matching requests:

| Tool | Approved Values / Behavior |
| --- | --- |
| `open_app` | `notepad`, `calculator`, `paint`, `explorer`, `chrome`, `vscode` |
| `open_website` | `google`, `youtube`, `github`, `wikipedia`, `chatgpt`, `stackoverflow` |
| `search_web` | Builds `https://www.google.com/search?q=...` (max 200 chars) and opens default browser |

Requests for unlisted apps, shell execution, or file deletion are rejected by `appLauncher.cjs` and `aiService.cjs`.

---

## IPC API Reference (`window.nova`)

Exposed to the renderer via `electron/preload.cjs`:

- `getStatus()` → `nova:status` — Returns `{ hasApiKey, model }` (never returns the key).
- `sendMessage(message)` → `nova:chat` — Runs a text turn with Gemini + tool calling.
- `sendVoiceMessage({ base64Audio, mimeType })` → `nova:voice-chat` — Sends recorded audio (`inlineData`) to Gemini + tool calling.
- `resetChat()` → `nova:reset` — Resets the active main-process Gemini chat session.
- `openApp(appName)` → `desktop:open-app` — Direct allowlisted app launch.
- `openWebsite(site)` → `desktop:open-website` — Direct allowlisted site launch.
- `searchWeb(query)` → `desktop:search-web` — Direct Google search launch.
- `minimizeToOrb()` / `restore()` / `moveOrb(dx, dy)` — Dual-window circular orb controls.
- `minimizeWindow()` / `toggleCompact()` / `toggleAlwaysOnTop()` / `closeWindow()` — Window controls.

---

## Troubleshooting

- **`Error: Port 5173 is already in use`**: Another `vite` or `npm run dev` instance is running. Stop the existing process before starting a new one (`vite.config.js` uses `strictPort: true`).
- **`Cannot read properties of undefined (reading 'whenReady')`**: Occurs if `ELECTRON_RUN_AS_NODE=1` is inherited from an IDE terminal. Always run `npm run dev` (which uses `electron/launch.cjs` to clear `ELECTRON_RUN_AS_NODE`).
- **API key or model errors**: Confirm `GEMINI_API_KEY` is set in `.env` with no extra whitespace, and use a supported model such as `gemini-3.5-flash-lite` (note: `gemini-2.5-flash` returns `404` for newer accounts).
- **Microphone access**: Ensure Windows microphone privacy permissions are enabled for desktop apps; NOVA automatically grants `"media"` permission to its trusted origin in `electron/main.cjs`.
