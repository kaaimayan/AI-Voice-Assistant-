import { useState } from "react";
import { motion } from "motion/react";
import ReactMarkdown from "react-markdown";
import remarkGfm from "remark-gfm";
import rehypeHighlight from "rehype-highlight";
import "highlight.js/styles/tokyo-night-dark.css";
import {
  Copy,
  Check,
  RefreshCw,
  ThumbsUp,
  ThumbsDown,
  Volume2,
} from "lucide-react";
import CodeBlock from "./CodeBlock";

export default function ChatMessage({
  message,
  isLastAssistant,
  isLoading,
  onRegenerate,
  onFeedback,
  onSpeakMessage,
}) {
  const [copied, setCopied] = useState(false);

  const handleCopy = async () => {
    try {
      await navigator.clipboard.writeText(message.text);
      setCopied(true);
      setTimeout(() => setCopied(false), 1600);
    } catch {
      // Clipboard write may fail
    }
  };

  if (message.role === "user") {
    return (
      <motion.div
        className="message-row is-user"
        initial={{ opacity: 0, y: 10 }}
        animate={{ opacity: 1, y: 0 }}
        transition={{ duration: 0.22 }}
      >
        <article className="turn-card-user">
          <header className="turn-card-header">
            <div className="turn-card-author">
              <span className="user-avatar" aria-hidden="true">
                U
              </span>
              <span className="turn-author-name">You</span>
            </div>
            <span className="msg-timestamp tabular-nums">
              {message.timestamp}
            </span>
          </header>
          <div className="markdown-content">
            <ReactMarkdown remarkPlugins={[remarkGfm]}>
              {message.text}
            </ReactMarkdown>
          </div>
        </article>
      </motion.div>
    );
  }

  if (message.role === "error") {
    return (
      <motion.div
        className="message-row is-error"
        initial={{ opacity: 0, y: 10 }}
        animate={{ opacity: 1, y: 0 }}
        transition={{ duration: 0.22 }}
      >
        <div className="error-card">{message.text}</div>
      </motion.div>
    );
  }

  return (
    <motion.div
      className="message-row is-assistant"
      initial={{ opacity: 0, y: 10 }}
      animate={{ opacity: 1, y: 0 }}
      transition={{ duration: 0.24 }}
    >
      <article className="turn-card-assistant">
        <header className="turn-card-header">
          <div className="turn-card-author">
            <span className="assistant-avatar" aria-hidden="true">
              N
            </span>
            <span className="turn-author-name">NOVA</span>
            <span className="turn-author-role">Assistant</span>
          </div>

          <div className="turn-header-right">
            {onSpeakMessage && (
              <button
                type="button"
                className="msg-action-btn"
                onClick={() => onSpeakMessage(message.text, message.lang)}
                title="Play voice reply"
                aria-label="Play voice reply"
              >
                <Volume2 size={13} />
                Play
              </button>
            )}
            <span className="msg-timestamp tabular-nums">
              {message.timestamp}
            </span>
          </div>
        </header>

        <div className="markdown-content">
          <ReactMarkdown
            remarkPlugins={[remarkGfm]}
            rehypePlugins={[rehypeHighlight]}
            components={{
              code: CodeBlock,
            }}
          >
            {message.text}
          </ReactMarkdown>
        </div>

        <footer className="message-actions">
          <button
            type="button"
            className="msg-action-btn"
            onClick={handleCopy}
            title="Copy response"
          >
            {copied ? <Check size={13} /> : <Copy size={13} />}
            {copied ? "Copied" : "Copy"}
          </button>

          {isLastAssistant && (
            <button
              type="button"
              className="msg-action-btn"
              onClick={() => onRegenerate(message.id)}
              disabled={isLoading}
              title="Regenerate response"
            >
              <RefreshCw size={13} />
              Regenerate
            </button>
          )}

          <button
            type="button"
            className={`msg-action-btn ${
              message.feedback === "up" ? "is-selected" : ""
            }`}
            onClick={() => onFeedback(message.id, "up")}
            title="Helpful"
            aria-label="Helpful"
          >
            <ThumbsUp size={13} />
          </button>

          <button
            type="button"
            className={`msg-action-btn ${
              message.feedback === "down" ? "is-selected" : ""
            }`}
            onClick={() => onFeedback(message.id, "down")}
            title="Not helpful"
            aria-label="Not helpful"
          >
            <ThumbsDown size={13} />
          </button>
        </footer>
      </article>
    </motion.div>
  );
}
