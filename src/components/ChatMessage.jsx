import { useState } from "react";
import { motion } from "motion/react";
import ReactMarkdown from "react-markdown";
import remarkGfm from "remark-gfm";
import rehypeHighlight from "rehype-highlight";
import "highlight.js/styles/github.css";
import { Copy, Check, RefreshCw, ThumbsUp, ThumbsDown } from "lucide-react";
import CodeBlock from "./CodeBlock";

export default function ChatMessage({
  message,
  isLastAssistant,
  isLoading,
  onRegenerate,
  onFeedback,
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
        initial={{ opacity: 0, y: 12 }}
        animate={{ opacity: 1, y: 0 }}
        transition={{ duration: 0.24 }}
      >
        <div className="user-bubble">
          <div className="markdown-content">
            <ReactMarkdown remarkPlugins={[remarkGfm]}>{message.text}</ReactMarkdown>
          </div>
        </div>
      </motion.div>
    );
  }

  if (message.role === "error") {
    return (
      <motion.div
        className="message-row is-error"
        initial={{ opacity: 0, y: 12 }}
        animate={{ opacity: 1, y: 0 }}
        transition={{ duration: 0.24 }}
      >
        <div className="error-card">{message.text}</div>
      </motion.div>
    );
  }

  return (
    <motion.div
      className="message-row is-assistant"
      initial={{ opacity: 0, y: 12 }}
      animate={{ opacity: 1, y: 0 }}
      transition={{ duration: 0.26 }}
    >
      <div className="assistant-message-wrap">
        <div className="assistant-avatar" aria-hidden="true" />
        <div className="assistant-body">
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

          <div className="message-actions">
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

            <span className="msg-timestamp">{message.timestamp}</span>
          </div>
        </div>
      </div>
    </motion.div>
  );
}
