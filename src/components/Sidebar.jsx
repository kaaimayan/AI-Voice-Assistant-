import { useMemo, useState } from "react";
import {
  Plus,
  Search,
  MessageSquare,
  Settings,
  PanelLeftClose,
  Bookmark,
  Trash2,
  Sparkles,
} from "lucide-react";

export default function Sidebar({
  conversations,
  activeId,
  isOpen,
  modelName,
  hasApiKey,
  onCloseSidebar,
  onNewChat,
  onSelectChat,
  onToggleSave,
  onDeleteChat,
  onOpenSettings,
}) {
  const [query, setQuery] = useState("");

  const filtered = useMemo(() => {
    const q = query.trim().toLowerCase();
    if (!q) return conversations;
    return conversations.filter(
      (c) =>
        c.title.toLowerCase().includes(q) ||
        c.messages.some((m) => m.text.toLowerCase().includes(q))
    );
  }, [conversations, query]);

  const savedChats = filtered.filter((c) => c.saved);
  const recentChats = filtered.filter((c) => !c.saved);

  const renderItem = (conv) => {
    const isActive = conv.id === activeId;
    return (
      <div
        key={conv.id}
        role="button"
        tabIndex={0}
        className={`sidebar-item ${isActive ? "is-active" : ""}`}
        onClick={() => onSelectChat(conv.id)}
        onKeyDown={(e) => {
          if (e.key === "Enter" || e.key === " ") {
            e.preventDefault();
            onSelectChat(conv.id);
          }
        }}
      >
        <MessageSquare size={14} color={isActive ? "#9270d9" : "#898397"} />
        <span className="sidebar-item-title">{conv.title}</span>
        <div className="sidebar-item-actions" onClick={(e) => e.stopPropagation()}>
          <button
            type="button"
            className={`mini-action-btn ${conv.saved ? "is-saved" : ""}`}
            onClick={() => onToggleSave(conv.id)}
            title={conv.saved ? "Remove from saved" : "Save chat"}
            aria-label={conv.saved ? "Remove from saved" : "Save chat"}
          >
            <Bookmark size={12} fill={conv.saved ? "currentColor" : "none"} />
          </button>
          <button
            type="button"
            className="mini-action-btn"
            onClick={() => onDeleteChat(conv.id)}
            title="Delete conversation"
            aria-label="Delete conversation"
          >
            <Trash2 size={12} />
          </button>
        </div>
      </div>
    );
  };

  return (
    <>
      {isOpen && (
        <div
          className="sidebar-backdrop"
          onClick={onCloseSidebar}
          aria-hidden="true"
        />
      )}
      <aside className={`sidebar ${isOpen ? "" : "is-collapsed"}`}>
        <div className="sidebar-top">
          <div className="sidebar-brand">
            <div className="brand-orb-badge">
              <Sparkles size={16} />
            </div>
            <div>
              <div className="brand-name">NOVA</div>
              <div className="brand-tag">AI Assistant</div>
            </div>
          </div>

          <button
            type="button"
            className="sidebar-icon-btn"
            onClick={onCloseSidebar}
            title="Collapse sidebar"
            aria-label="Collapse sidebar"
          >
            <PanelLeftClose size={17} />
          </button>
        </div>

        <button type="button" className="new-chat-btn" onClick={onNewChat}>
          <Plus size={16} />
          New Chat
        </button>

        <div className="sidebar-search">
          <Search size={14} />
          <input
            type="text"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder="Search conversations..."
            aria-label="Search conversations"
          />
        </div>

        <div className="sidebar-sections">
          {savedChats.length > 0 && (
            <div>
              <div className="sidebar-section-label">Saved Chats</div>
              <div className="sidebar-list">{savedChats.map(renderItem)}</div>
            </div>
          )}

          <div>
            <div className="sidebar-section-label">Recent Conversations</div>
            <div className="sidebar-list">
              {recentChats.length > 0 ? (
                recentChats.map(renderItem)
              ) : (
                <div className="sidebar-empty">
                  {query ? "No matching conversations" : "No recent chats"}
                </div>
              )}
            </div>
          </div>
        </div>

        <div className="sidebar-footer">
          <div className="profile-chip">
            <div className="profile-avatar">N</div>
            <div className="profile-meta">
              <div className="profile-name">Desktop Workspace</div>
              <div className="profile-status">
                {hasApiKey ? modelName : "API key needed"}
              </div>
            </div>
          </div>

          <button
            type="button"
            className="sidebar-icon-btn"
            onClick={onOpenSettings}
            title="Settings & profile"
            aria-label="Settings and profile"
          >
            <Settings size={16} />
          </button>
        </div>
      </aside>
    </>
  );
}
