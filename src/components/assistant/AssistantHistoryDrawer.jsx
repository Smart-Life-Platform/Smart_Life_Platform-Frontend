import { useEffect, useMemo, useRef, useState } from 'react';
import { UilEllipsisH, UilSearch, UilTimes } from '@iconscout/react-unicons';

export function formatStamp(value) {
  const date = value ? new Date(value) : null;
  if (!date || Number.isNaN(date.getTime())) return '';
  const day = date.toLocaleDateString('en-US', { month: 'short', day: 'numeric', year: 'numeric' });
  const time = date.toLocaleTimeString('en-US', { hour: 'numeric', minute: '2-digit' });
  return `${day} · ${time}`;
}

export default function AssistantHistoryDrawer({
  conversations, activeId, loading = false, disabled = false, suspended = false, onClose, onOpen, onAction,
}) {
  const [query, setQuery] = useState('');
  const [menuId, setMenuId] = useState(null);
  const panelRef = useRef(null);

  const visible = useMemo(() => {
    const needle = query.trim().toLowerCase();
    if (!needle) return conversations;
    return conversations.filter((conversation) => (conversation.title || 'New conversation').toLowerCase().includes(needle));
  }, [conversations, query]);

  useEffect(() => {
    panelRef.current?.querySelector('input')?.focus();
  }, []);

  useEffect(() => {
    const onKey = (event) => {
      if (event.key !== 'Escape' || suspended) return;
      if (menuId !== null) setMenuId(null);
      else onClose();
    };
    const onPointer = (event) => {
      if (menuId !== null && !event.target.closest?.('.assistant-row-menu')) setMenuId(null);
    };
    document.addEventListener('keydown', onKey);
    document.addEventListener('mousedown', onPointer);
    return () => {
      document.removeEventListener('keydown', onKey);
      document.removeEventListener('mousedown', onPointer);
    };
  }, [menuId, onClose, suspended]);

  return (
    <div
      className="assistant-backdrop assistant-drawer-backdrop"
      onMouseDown={(event) => event.target === event.currentTarget && !suspended && onClose()}
    >
      <aside className="assistant-drawer" role="dialog" aria-modal="true" aria-label="Chat History" ref={panelRef}>
        <header className="assistant-drawer-head">
          <h3>Chat History</h3>
          <button type="button" className="assistant-dialog-close" aria-label="Close" onClick={onClose}>
            <UilTimes size="14" />
          </button>
        </header>

        <label className="assistant-drawer-search">
          <UilSearch size="14" />
          <input
            type="text"
            value={query}
            placeholder="Search conversations..."
            aria-label="Search conversations"
            onChange={(event) => setQuery(event.target.value)}
          />
          {query && (
            <button type="button" className="assistant-search-clear" aria-label="Clear search" onClick={() => setQuery('')}>
              <UilTimes size="12" />
            </button>
          )}
        </label>

        <ul className="assistant-drawer-list">
          {visible.map((conversation) => {
            const title = conversation.title || 'New conversation';
            const stamp = formatStamp(conversation.updated_at || conversation.created_at);
            return (
              <li key={conversation.id} className={conversation.id === activeId ? 'active' : ''}>
                <button
                  type="button"
                  className="assistant-drawer-open"
                  disabled={disabled}
                  title={title}
                  onClick={() => onOpen(conversation.id)}
                >
                  <strong>{title}</strong>
                  {stamp && <span>{stamp}</span>}
                </button>
                <div className="assistant-row-menu">
                  <button
                    type="button"
                    className="assistant-icon-button"
                    aria-label={`Actions for ${title}`}
                    aria-haspopup="menu"
                    aria-expanded={menuId === conversation.id}
                    disabled={disabled}
                    onClick={() => setMenuId((current) => (current === conversation.id ? null : conversation.id))}
                  >
                    <UilEllipsisH size="16" />
                  </button>
                  {menuId === conversation.id && (
                    <div className="assistant-menu-list" role="menu">
                      {[['rename', 'Rename chat'], ['delete', 'Delete chat']].map(([type, label]) => (
                        <button
                          key={type}
                          type="button"
                          role="menuitem"
                          className={type === 'delete' ? 'danger' : ''}
                          onClick={() => { setMenuId(null); onAction(type, conversation.id); }}
                        >
                          {label}
                        </button>
                      ))}
                    </div>
                  )}
                </div>
              </li>
            );
          })}
        </ul>
        {loading && <p className="assistant-hint">Loading…</p>}
        {!loading && conversations.length === 0 && (
          <div className="assistant-drawer-empty">
            <strong>No conversations yet</strong>
            <p>Your saved chats will appear here when you start a conversation.</p>
          </div>
        )}
        {!loading && conversations.length > 0 && visible.length === 0 && (
          <div className="assistant-drawer-empty">
            <strong>No matching conversations</strong>
            <p>Try a different title or clear your search.</p>
          </div>
        )}

        <footer className="assistant-drawer-foot">Conversations stay here when you start a new chat.</footer>
      </aside>
    </div>
  );
}
