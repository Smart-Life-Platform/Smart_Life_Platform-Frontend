import { useCallback, useEffect, useRef, useState } from 'react';
import { useLocation, useNavigate } from 'react-router-dom';
import {
  UilArrowRight, UilCalendarAlt, UilCheckCircle, UilCommentAlt, UilEllipsisH, UilListUl, UilPlus,
  UilTrashAlt, UilWallet,
} from '@iconscout/react-unicons';
import { useTaskContext } from '../context/TaskContext';
import AssistantGlyph from '../components/common/AssistantGlyph';
import AssistantBrief from '../components/assistant/AssistantBrief';
import AssistantDialog from '../components/assistant/AssistantDialog';
import AssistantHistoryDrawer from '../components/assistant/AssistantHistoryDrawer';
import AssistantInsights from '../components/assistant/AssistantInsights';
import useAssistantBrief from '../hooks/useAssistantBrief';
import {
  clearConversation,
  deleteConversation,
  getConversation,
  getConversations,
  renameConversation,
  sendMessage,
} from '../api/assistantApi';
import '../styles/assistant.css';

const SUGGESTIONS = [
  { text: "Help me prioritize today's tasks.", Icon: UilListUl },
  { text: 'Analyze my spending this month.', Icon: UilWallet },
  { text: 'What events do I have planned this week?', Icon: UilCalendarAlt },
  { text: 'Help me organize my schedule.', Icon: UilCommentAlt },
  { text: 'Give me a summary of my productivity.', Icon: UilCheckCircle },
];

const TABS = [
  { id: 'assistant', label: 'Assistant', Icon: AssistantGlyph },
  { id: 'history', label: 'Conversation history', Icon: UilCommentAlt },
  { id: 'brief', label: 'Daily brief', Icon: UilCalendarAlt },
];

const toMessage = (message) => ({
  id: message.id || `message-${Math.random().toString(36).slice(2)}`,
  role: message.role === 'user' ? 'user' : 'assistant',
  content: message.content || '',
  action: message.metadata?.action || null,
  createdAt: message.created_at || message.createdAt || null,
});

const toDate = (value) => {
  const date = value ? new Date(value) : null;
  return date && !Number.isNaN(date.getTime()) ? date : null;
};

const dayKey = (date) => `${date.getFullYear()}-${date.getMonth()}-${date.getDate()}`;

export const formatTime = (value) => toDate(value)?.toLocaleTimeString('en-US', { hour: 'numeric', minute: '2-digit' }) || '';

/** "Today · November 12", "Yesterday · November 11", otherwise "November 9". */
export function formatDay(value, now = new Date()) {
  const date = toDate(value);
  if (!date) return '';
  const text = date.toLocaleDateString('en-US', { month: 'long', day: 'numeric' });
  const yesterday = new Date(now);
  yesterday.setDate(now.getDate() - 1);
  if (dayKey(date) === dayKey(now)) return `Today · ${text}`;
  if (dayKey(date) === dayKey(yesterday)) return `Yesterday · ${text}`;
  return text;
}

export default function AssistantPage() {
  const { loadTasks, loadMetadata } = useTaskContext();
  const location = useLocation();
  const navigate = useNavigate();
  const { insights, brief, updatedAt } = useAssistantBrief();

  // A task card can open the assistant with a prepared question ("send to assistant").
  const pendingPrompt = useRef(location.state?.assistantPrompt || '');

  const [tab, setTab] = useState('assistant');
  const [menuOpen, setMenuOpen] = useState(false);
  const [conversations, setConversations] = useState([]);
  const [activeId, setActiveId] = useState(null);
  const [messages, setMessages] = useState([]);
  const [input, setInput] = useState('');
  const [sending, setSending] = useState(false);
  const [loadingList, setLoadingList] = useState(true);
  const [loadingThread, setLoadingThread] = useState(false);
  const [error, setError] = useState('');
  // Відкрите модальне вікно: { type: 'rename' | 'clear' | 'delete', id }
  const [dialog, setDialog] = useState(null);
  const [historyOpen, setHistoryOpen] = useState(false);
  const [dialogBusy, setDialogBusy] = useState(false);
  const [dialogError, setDialogError] = useState('');
  const [renameValue, setRenameValue] = useState('');

  const threadRef = useRef(null);
  const inputRef = useRef(null);
  const menuRef = useRef(null);
  const threadRequestId = useRef(0);
  const sendingRef = useRef(false);

  /** The assistant changes boards, tasks and lists, so refresh what is on screen. */
  const refreshWorkspace = useCallback((action) => {
    if (!action) return;
    if (action.includes('board')) {
      loadMetadata().catch(() => {});
      loadTasks().catch(() => {});
      return;
    }
    if (action.includes('task')) loadTasks().catch(() => {});
  }, [loadMetadata, loadTasks]);

  const openConversation = useCallback(async (id) => {
    if (sendingRef.current) return;
    const requestId = ++threadRequestId.current;
    setActiveId(id);
    setMessages([]);
    setError('');
    setTab('assistant');
    setLoadingThread(true);
    try {
      const data = await getConversation(id);
      if (requestId === threadRequestId.current) setMessages((data?.messages || []).map(toMessage));
    } catch (loadError) {
      if (requestId === threadRequestId.current) setError(loadError.message);
    } finally {
      if (requestId === threadRequestId.current) setLoadingThread(false);
    }
  }, []);

  useEffect(() => {
    let cancelled = false;
    const requestId = threadRequestId.current;

    (async () => {
      try {
        const list = await getConversations();
        if (cancelled) return;
        setConversations(list);
        if (list.length && !pendingPrompt.current && requestId === threadRequestId.current) {
          setActiveId(list[0].id);
          setLoadingThread(true);
          const data = await getConversation(list[0].id);
          if (!cancelled && requestId === threadRequestId.current) setMessages((data?.messages || []).map(toMessage));
        }
      } catch (loadError) {
        if (!cancelled && requestId === threadRequestId.current) setError(loadError.message);
      } finally {
        if (!cancelled) {
          setLoadingList(false);
          if (requestId === threadRequestId.current) setLoadingThread(false);
        }
      }

      if (pendingPrompt.current && !cancelled && requestId === threadRequestId.current) {
        const prompt = pendingPrompt.current;
        pendingPrompt.current = '';
        // Drop the router state so a refresh does not ask the same question again.
        navigate(location.pathname, { replace: true });
        handleSend(prompt);
      }
    })();

    return () => { cancelled = true; };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  useEffect(() => {
    const node = threadRef.current;
    if (node) node.scrollTop = node.scrollHeight;
  }, [messages, sending, tab]);

  // The composer is disabled while the assistant answers; put the cursor back when it is done.
  useEffect(() => {
    if (!sending) inputRef.current?.focus();
  }, [sending]);

  useEffect(() => {
    if (!menuOpen) return undefined;
    const close = (event) => {
      if (event.type === 'keydown' ? event.key === 'Escape' : !menuRef.current?.contains(event.target)) setMenuOpen(false);
    };
    document.addEventListener('mousedown', close);
    document.addEventListener('keydown', close);
    return () => {
      document.removeEventListener('mousedown', close);
      document.removeEventListener('keydown', close);
    };
  }, [menuOpen]);

  // Якщо в чаті вже є повідомлення, спершу просимо підтвердження (макет «Start a new chat?»).
  function requestNewChat() {
    if (sendingRef.current) return;
    if (messages.length > 0) {
      setMenuOpen(false);
      setDialogError('');
      setDialogBusy(false);
      setDialog({ type: 'newchat' });
    } else {
      startNewChat();
    }
  }

  function startNewChat() {
    if (sendingRef.current) return;
    threadRequestId.current += 1;
    pendingPrompt.current = '';
    setMenuOpen(false);
    setTab('assistant');
    setLoadingThread(false);
    setActiveId(null);
    setMessages([]);
    setError('');
    setInput('');
    inputRef.current?.focus();
  }

  function openDialog(type, id = activeId) {
    if (sendingRef.current || !id) return;
    setMenuOpen(false);
    setDialogError('');
    setDialogBusy(false);
    if (type === 'rename') {
      setRenameValue(conversations.find((conversation) => conversation.id === id)?.title || '');
    }
    setDialog({ type, id });
  }

  const closeDialog = useCallback(() => setDialog(null), []);

  async function submitDialog() {
    if (!dialog || sendingRef.current) return;
    const { type, id } = dialog;
    if (type === 'newchat') {
      setDialog(null);
      startNewChat();
      return;
    }
    const requestId = threadRequestId.current;
    setDialogBusy(true);
    setDialogError('');
    try {
      if (type === 'rename') {
        const title = renameValue.trim();
        await renameConversation(id, title);
        setConversations((current) => current.map((conversation) => (
          conversation.id === id ? { ...conversation, title } : conversation
        )));
      } else if (type === 'clear') {
        await clearConversation(id);
        if (activeId === id) {
          threadRequestId.current += 1;
          setLoadingThread(false);
          setMessages([]);
          setError('');
        }
      } else {
        await deleteConversation(id);
        setConversations((current) => current.filter((conversation) => conversation.id !== id));
        if (activeId === id && requestId === threadRequestId.current) {
          threadRequestId.current += 1;
          setLoadingThread(false);
          setActiveId(null);
          setMessages([]);
        }
      }
      setDialog(null);
    } catch (dialogFailure) {
      setDialogError(dialogFailure.message || 'Something went wrong. Please try again.');
    } finally {
      setDialogBusy(false);
    }
  }

  async function handleSend(text = input) {
    const content = text.trim();
    if (!content || sendingRef.current || loadingThread) return;
    sendingRef.current = true;

    setError('');
    setInput('');
    setTab('assistant');
    if (inputRef.current) inputRef.current.style.height = 'auto';
    setSending(true);

    const localId = `local-${Date.now()}`;
    setMessages((current) => [...current, { id: localId, role: 'user', content, createdAt: new Date().toISOString() }]);

    try {
      const result = await sendMessage({ message: content, conversationId: activeId });
      setMessages((current) => [
        ...current,
        {
          id: `reply-${Date.now()}`,
          role: 'assistant',
          content: result?.response || '',
          action: result?.action || null,
          createdAt: new Date().toISOString(),
        },
      ]);

      if (result?.conversation_id && result.conversation_id !== activeId) {
        setActiveId(result.conversation_id);
      }
      getConversations().then(setConversations).catch(() => {});
      refreshWorkspace(result?.action);
    } catch (sendError) {
      // Put the question back so it can be sent again once the problem is fixed.
      setMessages((current) => current.filter((message) => message.id !== localId));
      setInput(content);
      setError(sendError.message);
    } finally {
      sendingRef.current = false;
      setSending(false);
    }
  }

  function handleKeyDown(event) {
    if (event.key === 'Enter' && !event.shiftKey) {
      event.preventDefault();
      handleSend();
    }
  }

  function resizeComposer() {
    const node = inputRef.current;
    if (!node) return;
    node.style.height = 'auto';
    node.style.height = `${Math.min(node.scrollHeight, 120)}px`;
  }

  const busy = loadingList || loadingThread;
  const placeholder = sending
    ? 'Wait for the assistant to finish…'
    : messages.length ? 'Ask a follow-up…' : 'Ask anything about your day…';
  const hint = sending
    ? 'Smart Life Assistant is thinking · Your response will appear here.'
    : input.length > 0
      ? `${input.length} characters · Enter to send · Shift + Enter for a new line`
      : 'Enter to send · Shift + Enter for a new line · Review important AI suggestions.';

  let lastDay = '';

  const chatCard = (
    <section className="assistant-card assistant-chat" aria-label="Chat with Avenor">
      <header className="assistant-chat-header">
        <span className="assistant-avatar"><AssistantGlyph size={18} /></span>
        <div>
          <h2>Avenor</h2>
          <p>Your tasks, budget and plans — connected.</p>
        </div>
        <div className="assistant-menu" ref={menuRef}>
          <button
            type="button"
            className="assistant-icon-button"
            aria-label="Conversation menu"
            aria-haspopup="menu"
            aria-expanded={menuOpen}
            onClick={() => setMenuOpen((open) => !open)}
          >
            <UilEllipsisH size="18" />
          </button>
          {menuOpen && (
            <div className="assistant-menu-list" role="menu">
              <button type="button" role="menuitem" onClick={() => openDialog('rename')} disabled={sending || !activeId}>
                Rename chat
              </button>
              <button type="button" role="menuitem" onClick={() => openDialog('clear')} disabled={sending || !activeId}>
                Clear chat
              </button>
              <button type="button" role="menuitem" className="danger" onClick={() => openDialog('delete')} disabled={sending || !activeId}>
                Delete chat
              </button>
            </div>
          )}
        </div>
      </header>

      <div className="assistant-thread" ref={threadRef} aria-live="polite">
        {loadingThread && <p className="assistant-hint">Loading conversation…</p>}

        {!loadingThread && messages.length === 0 && !sending && (
          <div className="assistant-empty">
            <span className="assistant-empty-icon"><AssistantGlyph size={22} /></span>
            <h2>How can I make your day easier?</h2>
            <p>I’m your Smart Life Assistant. I bring your tasks, finances and schedule together so you can focus on what matters.</p>
            <div className="assistant-suggestions">
              {SUGGESTIONS.map(({ text, Icon }) => (
                <button type="button" key={text} onClick={() => handleSend(text)} disabled={sending || busy}>
                  <Icon size="14" /> {text}
                </button>
              ))}
            </div>
          </div>
        )}

        {messages.map((message) => {
          const day = formatDay(message.createdAt);
          const showDay = day && day !== lastDay;
          if (day) lastDay = day;
          const time = formatTime(message.createdAt);
          const author = message.role === 'user' ? 'You' : 'Smart Life Assistant';
          return (
            <div key={message.id} className="assistant-entry">
              {showDay && <p className="assistant-day">{day}</p>}
              <div className={`assistant-message ${message.role}`}>
                <span className="assistant-meta">{time ? `${author} · ${time}` : author}</span>
                <div className="assistant-bubble">
                  <div className="assistant-text">{message.content}</div>
                  {message.action && !['chat', 'error'].includes(message.action) && (
                    <span className="assistant-action">{message.action.replace(/_/g, ' ')}</span>
                  )}
                </div>
              </div>
            </div>
          );
        })}

        {sending && (
          <div className="assistant-message assistant">
            <span className="assistant-meta">Smart Life Assistant · {formatTime(new Date().toISOString())}</span>
            <div className="assistant-bubble assistant-typing" role="status" aria-label="Assistant is typing">
              <span className="assistant-dots"><i /><i /><i /></span>
              <span>Reviewing your tasks, deadlines and schedule…</span>
            </div>
          </div>
        )}
      </div>

      {error && <p className="assistant-error" role="alert">{error}</p>}

      <form className="assistant-composer" onSubmit={(event) => { event.preventDefault(); handleSend(); }}>
        <div className="assistant-composer-row">
          <textarea
            ref={inputRef}
            rows={1}
            value={input}
            placeholder={placeholder}
            aria-label="Message the assistant"
            maxLength={2000}
            disabled={busy || sending}
            onChange={(event) => { setInput(event.target.value); resizeComposer(); }}
            onKeyDown={handleKeyDown}
          />
          <button
            type="submit"
            className="assistant-send"
            disabled={!input.trim() || sending || busy}
            aria-label="Send message"
          >
            <UilArrowRight size="14" /> Send
          </button>
        </div>
        <p className="assistant-composer-hint">{hint}</p>
      </form>
    </section>
  );

  const historyCard = (
    <section className="assistant-card assistant-history" aria-label="Conversation history">
      <header className="assistant-card-head">
        <h2><UilCommentAlt size="14" /> Conversation history</h2>
        <span>{conversations.length} {conversations.length === 1 ? 'conversation' : 'conversations'}</span>
      </header>
      {loadingList && <p className="assistant-hint">Loading…</p>}
      {!loadingList && conversations.length === 0 && <p className="assistant-hint">No conversations yet.</p>}
      <ul className="assistant-conversation-list">
        {conversations.map((conversation) => {
          const when = formatDay(conversation.updated_at || conversation.created_at);
          return (
            <li key={conversation.id} className={conversation.id === activeId ? 'active' : ''}>
              <button
                type="button"
                className="assistant-conversation-open"
                disabled={sending}
                onClick={() => openConversation(conversation.id)}
                title={conversation.title || 'Conversation'}
              >
                <strong>{conversation.title || 'New conversation'}</strong>
                {when && <span>{when}</span>}
              </button>
              <button
                type="button"
                className="assistant-conversation-delete"
                disabled={sending}
                onClick={() => openDialog('delete', conversation.id)}
                aria-label={`Delete ${conversation.title || 'conversation'}`}
              >
                <UilTrashAlt size="14" />
              </button>
            </li>
          );
        })}
      </ul>
    </section>
  );

  const planDay = () => handleSend('Plan my day with these insights.');

  return (
    <div className="workspace-page assistant-page">
      <header className="assistant-head">
        <div>
          <h1>AI Assistant</h1>
          <p>A little clarity for everything on your plate.</p>
        </div>
        <div className="assistant-head-actions">
          <button type="button" className="assistant-ghost" onClick={() => setHistoryOpen(true)}>
            <UilCommentAlt size="14" /> History
          </button>
          <button type="button" className="assistant-primary" onClick={requestNewChat} disabled={sending}>
            <UilPlus size="14" /> New chat
          </button>
        </div>
      </header>

      <div className="assistant-tabs-row">
        <div className="assistant-tabs" role="tablist" aria-label="Assistant sections">
          {TABS.map(({ id, label, Icon }) => (
            <button
              key={id}
              type="button"
              role="tab"
              aria-selected={tab === id}
              className={tab === id ? 'active' : ''}
              onClick={() => setTab(id)}
            >
              <Icon size={14} /> {label}
            </button>
          ))}
        </div>
        <span className="assistant-connected">Connected to Tasks, Budget, Events &amp; Statistics</span>
      </div>

      <div className="assistant-grid">
        <div className="assistant-main">
          {tab === 'assistant' && chatCard}
          {tab === 'history' && historyCard}
          {tab === 'brief' && <AssistantBrief brief={brief} onPlan={planDay} disabled={sending || busy} />}
        </div>
        <aside className="assistant-rail">
          <AssistantInsights insights={insights} updatedAt={updatedAt} />
          {tab !== 'brief' && <AssistantBrief brief={brief} onPlan={planDay} disabled={sending || busy} />}
        </aside>
      </div>

      {historyOpen && (
        <AssistantHistoryDrawer
          conversations={conversations}
          activeId={activeId}
          loading={loadingList}
          disabled={sending}
          suspended={Boolean(dialog)}
          onClose={() => setHistoryOpen(false)}
          onOpen={(id) => { setHistoryOpen(false); openConversation(id); }}
          onAction={(type, id) => openDialog(type, id)}
        />
      )}
      {dialog?.type === 'newchat' && (
        <AssistantDialog
          title="Start a new chat?"
          onClose={closeDialog}
          onSubmit={submitDialog}
          confirmLabel="Start New Chat"
        >
          <p>Your current conversation will be saved in History. You can return to it at any time.</p>
        </AssistantDialog>
      )}
      {dialog?.type === 'rename' && (
        <AssistantDialog
          title="Rename chat"
          onClose={closeDialog}
          onSubmit={submitDialog}
          confirmLabel="Save"
          confirmDisabled={!renameValue.trim()}
          busy={dialogBusy}
          error={dialogError}
        >
          <p>Choose a clear title so you can find this conversation later.</p>
          <input
            type="text"
            aria-label="Chat title"
            value={renameValue}
            maxLength={80}
            onChange={(event) => setRenameValue(event.target.value)}
          />
        </AssistantDialog>
      )}
      {dialog?.type === 'clear' && (
        <AssistantDialog
          title="Clear chat?"
          onClose={closeDialog}
          onSubmit={submitDialog}
          confirmLabel="Clear"
          busy={dialogBusy}
          error={dialogError}
        >
          <p>Are you sure you want to clear this conversation?</p>
          <p>All messages will be removed. This cannot be undone.</p>
        </AssistantDialog>
      )}
      {dialog?.type === 'delete' && (
        <AssistantDialog
          title="Delete chat?"
          onClose={closeDialog}
          onSubmit={submitDialog}
          confirmLabel="Delete"
          busy={dialogBusy}
          error={dialogError}
        >
          <p>Are you sure you want to delete this conversation?</p>
          <p>The conversation and its messages will be permanently removed from History. This cannot be undone.</p>
        </AssistantDialog>
      )}
    </div>
  );
}
