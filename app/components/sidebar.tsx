"use client";

import type { ReactNode } from "react";
import { LogOut, MessageSquare, MessageSquarePlus, PanelLeftClose, PanelLeftOpen, UserRound, X } from "lucide-react";
import type { ConversationRecord, RunStatus, UserProfile } from "@/lib/types";

export function Sidebar({
  user,
  status,
  conversations,
  activeConversationId,
  importCount,
  settingsOpen,
  collapsed,
  settingsPanel,
  onNew,
  onLoad,
  onImport,
  onToggleSettings,
  onToggleCollapsed,
  onLogout
}: {
  user: UserProfile;
  status: RunStatus;
  conversations: ConversationRecord[];
  activeConversationId: string | null;
  importCount: number;
  settingsOpen: boolean;
  collapsed: boolean;
  settingsPanel: ReactNode;
  onNew: () => void;
  onLoad: (id: string) => void;
  onImport: () => void;
  onToggleSettings: () => void;
  onToggleCollapsed: () => void;
  onLogout: () => void;
}) {
  return (
    <aside className={`chat-sidebar${collapsed ? " chat-sidebar-collapsed" : ""}`} aria-label="Conversation history">
      <div className="sidebar-brand">
        <strong>{collapsed ? "ID" : "Idea Duel"}</strong>
        {!collapsed && <span>{statusLabel(status)}</span>}
        <button
          className="sidebar-collapse-button"
          type="button"
          onClick={onToggleCollapsed}
          aria-label={collapsed ? "Expand sidebar" : "Collapse sidebar"}
          title={collapsed ? "Expand sidebar" : "Collapse sidebar"}
        >
          {collapsed ? <PanelLeftOpen size={17} aria-hidden="true" /> : <PanelLeftClose size={17} aria-hidden="true" />}
        </button>
      </div>

      <button className="new-chat-button" type="button" onClick={onNew}>
        <MessageSquarePlus size={18} aria-hidden="true" />
        <span>New duel</span>
      </button>

      {!collapsed && importCount > 0 && (
        <button className="import-banner" type="button" onClick={onImport}>
          Import {importCount} local duel{importCount === 1 ? "" : "s"}
        </button>
      )}

      <div className="history-section">
        <span>Chats</span>
        <div className="history-list">
          {conversations.length === 0 ? (
            <p>No duels yet</p>
          ) : (
            conversations.map((conversation) => (
              <button
                key={conversation.id}
                type="button"
                className={conversation.id === activeConversationId ? "active" : ""}
                onClick={() => onLoad(conversation.id)}
              >
                <MessageSquare size={16} aria-hidden="true" />
                <span>{conversation.title}</span>
              </button>
            ))
          )}
        </div>
      </div>

      <div className="sidebar-bottom">
        <button
          className={`profile-chip${settingsOpen ? " active" : ""}`}
          type="button"
          title={collapsed ? `${user.displayName} · ${user.email}` : "Open profile settings"}
          onClick={onToggleSettings}
          aria-expanded={settingsOpen}
        >
          <div className="profile-avatar" aria-hidden="true">
            <UserRound size={17} />
          </div>
          <div>
            <strong>{user.displayName}</strong>
            <span>{user.email}</span>
          </div>
        </button>
      </div>

      {settingsOpen && (
        <div className="profile-modal-backdrop" role="presentation" onMouseDown={onToggleSettings}>
          <section
            className="profile-modal"
            role="dialog"
            aria-modal="true"
            aria-label="Profile settings"
            onMouseDown={(event) => event.stopPropagation()}
          >
            <div className="profile-modal-header">
              <div className="profile-modal-user">
                <div className="profile-avatar profile-avatar-large" aria-hidden="true">
                  <UserRound size={22} />
                </div>
                <div>
                  <strong>{user.displayName}</strong>
                  <span>{user.email}</span>
                </div>
              </div>
              <button className="profile-modal-close" type="button" onClick={onToggleSettings} aria-label="Close profile settings">
                <X size={17} aria-hidden="true" />
              </button>
            </div>

            {settingsPanel}

            <button className="profile-logout-button" type="button" onClick={onLogout}>
              <LogOut size={17} aria-hidden="true" />
              Log out
            </button>
          </section>
        </div>
      )}
    </aside>
  );
}

function statusLabel(status: RunStatus) {
  if (status === "max_rounds") return "max rounds";
  return status;
}
