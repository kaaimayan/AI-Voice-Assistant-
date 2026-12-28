import { motion } from "motion/react";
import { BookOpen, Code2, Sparkles, FileText } from "lucide-react";
import AIOrb from "./AIOrb";

const SUGGESTED_PROMPTS = [
  {
    icon: BookOpen,
    title: "Explain a complex topic",
    description: "Break down quantum computing in plain, intuitive language",
    prompt: "Explain quantum computing in simple, intuitive terms with a real-world analogy.",
  },
  {
    icon: Code2,
    title: "Write and debug code",
    description: "Create clean utilities, refactor functions, or spot bugs fast",
    prompt: "Write a clean JavaScript debounce function with a brief usage example.",
  },
  {
    icon: Sparkles,
    title: "Generate creative ideas",
    description: "Brainstorm names, product angles, or fresh project concepts",
    prompt: "Brainstorm 5 creative productivity micro-app ideas for desktop users.",
  },
  {
    icon: FileText,
    title: "Summarize documents",
    description: "Distill long notes or technical specs into key takeaways",
    prompt: "Give me a concise 5-point framework for summarizing technical design documents.",
  },
];

export default function WelcomeScreen({ orbState, disabled, onSelectPrompt }) {
  return (
    <div className="welcome-screen">
      <AIOrb state={orbState} visible />

      <motion.div
        initial={{ opacity: 0, y: 18 }}
        animate={{ opacity: 1, y: 0 }}
        transition={{ duration: 0.4 }}
      >
        <h1 className="welcome-heading">Hello! How can I help you today?</h1>
        <p className="welcome-subtitle">
          Your intelligent assistant is ready to explore ideas, solve problems and
          create something amazing.
        </p>
      </motion.div>

      <div className="prompt-grid">
        {SUGGESTED_PROMPTS.map((item, idx) => {
          const Icon = item.icon;
          return (
            <motion.button
              key={item.title}
              type="button"
              className="prompt-card"
              disabled={disabled}
              onClick={() => onSelectPrompt(item.prompt)}
              initial={{ opacity: 0, y: 14 }}
              animate={{ opacity: 1, y: 0 }}
              transition={{ duration: 0.3, delay: 0.08 + idx * 0.05 }}
              whileHover={disabled ? undefined : { y: -3 }}
            >
              <span className="prompt-card-icon">
                <Icon size={16} />
              </span>
              <div>
                <div className="prompt-card-title">{item.title}</div>
                <div className="prompt-card-desc">{item.description}</div>
              </div>
            </motion.button>
          );
        })}
      </div>
    </div>
  );
}
