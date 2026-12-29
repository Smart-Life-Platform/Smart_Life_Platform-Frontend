import { NavLink, useLocation, useNavigate } from 'react-router-dom';
import { useEffect, useRef, useState } from 'react';
import { UilCalendarAlt, UilHome, UilMoon, UilPlus, UilSort, UilSun, UilWallet } from '@iconscout/react-unicons';
import { useAuth } from '../../context/AuthContext';
import { useTaskContext } from '../../context/TaskContext';
import UserMenu from './UserMenu';
import CreateBoardModal from '../board/CreateBoardModal';
import { useBoardSpaces } from '../../hooks/useBoardSpaces';
import { spaceTitle } from '../../utils/boardSpace';
import { applyTheme, readLocalTheme } from '../../utils/theme';
import logo from '../../assets/Logo.svg';
import logoDark from '../../assets/LogoDark.svg';

const items = [
  { to: '/overview', icon: 'overview', label: 'Overview' },
  { to: '/ai-assistant', icon: 'assistant', label: 'AI assistant' },
  { to: '/kanban', icon: 'task-board', label: 'Task board', countsTasks: true },
  { to: '/planner?view=calendar', Icon: UilCalendarAlt, label: 'Calendar', view: 'calendar' },
  { to: '/budget', Icon: UilWallet, label: 'Budget' },
];

export default function Header({ collapsed = false, mobileOpen = false, onCloseMobile = () => {} }) {
  const { isAuthenticated, user } = useAuth();
  const { boards, activeBoard, setActiveBoard, tasks, loadMetadata, createBoardForUser } = useTaskContext();
  // Personal / public / other space of the selected board, plus every board grouped
  // the same way for the dropdown.
  const { groups, activeSpace, spaceFor } = useBoardSpaces();
  const navigate = useNavigate();
  const location = useLocation();
  const [boardModal, setBoardModal] = useState(false);
  const [boardMenuOpen, setBoardMenuOpen] = useState(false);
  const [theme, setTheme] = useState(readLocalTheme());
  const switcherRef = useRef(null);

  const boardLabel = activeBoard?.name || (boards.length ? 'Select board' : 'No boards yet');

  useEffect(() => {
    if (boards.length) return;
    loadMetadata().catch((loadError) => {
      console.error('Failed to load workspace boards:', loadError);
    });
  }, [boards.length, loadMetadata]);

  useEffect(() => {
    function syncTheme() {
      setTheme(document.documentElement.getAttribute('data-theme') === 'dark' ? 'dark' : 'light');
    }
    window.addEventListener('smart-life-theme-change', syncTheme);
    return () => window.removeEventListener('smart-life-theme-change', syncTheme);
  }, []);

  function selectBoard(board) {
    setActiveBoard(board);
    setBoardMenuOpen(false);
    onCloseMobile();
    navigate('/kanban');
  }

  useEffect(() => {
    if (!boardMenuOpen) return undefined;
    function handlePointerDown(event) {
      if (switcherRef.current && !switcherRef.current.contains(event.target)) setBoardMenuOpen(false);
    }
    function handleKeyDown(event) {
      if (event.key === 'Escape') {
        setBoardMenuOpen(false);
        switcherRef.current?.querySelector('button')?.focus();
      }
    }
    document.addEventListener('mousedown', handlePointerDown);
    document.addEventListener('keydown', handleKeyDown);
    return () => {
      document.removeEventListener('mousedown', handlePointerDown);
      document.removeEventListener('keydown', handleKeyDown);
    };
  }, [boardMenuOpen]);

  useEffect(() => {
    if (!mobileOpen) return undefined;
    function handleKeyDown(event) {
      if (event.key === 'Escape') onCloseMobile();
    }
    document.addEventListener('keydown', handleKeyDown);
    return () => document.removeEventListener('keydown', handleKeyDown);
  }, [mobileOpen, onCloseMobile]);

  const pathname = location.pathname;
  const onCalendar = pathname === '/planner' && location.search.includes('view=calendar');

  // Exactly one entry may be active: the previous version highlighted "Task board"
  // on every page that was not the calendar.
  function isActive(item) {
    if (item.view === 'calendar') return onCalendar;
    if (pathname !== item.to.split('?')[0]) return false;
    return !onCalendar;
  }

  async function handleCreateBoard(formData) {
    await createBoardForUser({ user_id: user?.id, ...formData });
    navigate('/kanban');
  }

  function toggleTheme() {
    const newTheme = theme === 'light' ? 'dark' : 'light';
    setTheme(newTheme);
    applyTheme(newTheme);
  }

  return (
    <>
      {mobileOpen && (
        <button
          type="button"
          className="mobile-sidebar-overlay"
          onClick={onCloseMobile}
          aria-label="Close navigation panel"
        />
      )}
      
      <aside id="app-navigation-panel" className={`app-sidebar${!isAuthenticated ? ' auth-sidebar' : ''}${collapsed ? ' sidebar-collapsed' : ''}${mobileOpen ? ' mobile-open' : ''}`}>
        <img src={theme === 'dark' ? logoDark : logo} style={{ width: '140px', height: 'auto' }} alt="Avenor" />
        
      {isAuthenticated && (
        <>
          {/* The label follows the selected board: a board of the user's own with no
              other members is a personal space, the same board once people are invited
              is a public space, and a board owned by somebody else is an "other" space. */}
          <div className="workspace-switcher-wrap" ref={switcherRef}>
            <button
              type="button"
              className={`workspace-switcher${boardMenuOpen ? ' is-open' : ''}`}
              title={spaceTitle(activeSpace, activeBoard)}
              aria-label={`Select board (${activeSpace.label})`}
              aria-haspopup="listbox"
              aria-expanded={boardMenuOpen}
              onClick={() => setBoardMenuOpen((open) => !open)}
            >
              <span className="workspace-icon" aria-hidden="true"><UilHome size="22" /></span>
              <span className="workspace-switcher-copy">
                <small className="workspace-switcher-space">{activeSpace.label}</small>
                <strong className="workspace-switcher-board">{boardLabel}</strong>
              </span>
              <span className="workspace-chevron" aria-hidden="true"><UilSort size="18" /></span>
            </button>
            {boardMenuOpen && (
              <div className="workspace-switcher-menu" role="listbox" aria-label="Select a space or board">
                {groups.map((group) => (
                  <div className="workspace-switcher-group" role="group" aria-label={group.label} key={group.kind}>
                    <p className="workspace-switcher-group-label">{group.label}</p>
                    {group.boards.map(({ board, space }) => {
                      const selected = String(board.id) === String(activeBoard?.id);
                      return (
                        <button
                          type="button"
                          role="option"
                          aria-selected={selected}
                          className={`workspace-switcher-option${selected ? ' selected' : ''}`}
                          title={spaceTitle(space, board)}
                          onClick={() => selectBoard(board)}
                          key={board.id}
                        >
                          {board.name}
                        </button>
                      );
                    })}
                  </div>
                ))}
                {!boards.length && <p className="workspace-switcher-empty">No boards yet</p>}
              </div>
            )}
          </div>
          <nav className="sidebar-nav" aria-label="Main navigation">
            {items.map((item) => (
              <NavLink 
                key={item.label} 
                to={item.to} 
                className={`nav-link${isActive(item) ? ' active' : ''}`}
                onClick={onCloseMobile}
              >
                {item.icon
                  ? <span className={`nav-icon icon-${item.icon}`} aria-hidden="true" />
                  : <item.Icon />}
                <span>{item.label}</span>
                {item.countsTasks && <b className="nav-count">{tasks.length}</b>}
              </NavLink>
            ))}
          </nav>
          <div className="sidebar-section-label">MY BOARDS <button aria-label="Add board" onClick={() => setBoardModal(true)}><UilPlus size="15" /></button></div>
          <nav className="sidebar-boards">
            {boards.length > 0 ? (
              boards.map((board, index) => <button className={`sidebar-board${String(board.id) === String(activeBoard?.id) ? ' active' : ''}`} title={spaceTitle(spaceFor(board), board)} onClick={() => { setActiveBoard(board); onCloseMobile(); navigate('/kanban'); }} key={board.id}><i className={`board-dot ${['purple', 'blue', 'green'][index % 3]}`} />{board.name}</button>)
            ) : (
              <button className="sidebar-board empty-state" onClick={() => { setBoardModal(true); onCloseMobile(); }}>
                <span className="empty-text">No boards yet. Create one!</span>
              </button>
            )}
          </nav>
          <div className="sidebar-spacer" />
          <button className="sidebar-theme-toggle" onClick={toggleTheme} aria-label={`Switch to ${theme === 'light' ? 'dark' : 'light'} mode`}>
            {theme === 'light' ? <UilMoon size="18" /> : <UilSun size="18" />}
            <span>{theme === 'light' ? 'Dark mode' : 'Light mode'}</span>
          </button>
          <NavLink className="sidebar-settings" to="/settings">
            <span className="nav-icon icon-settings" aria-hidden="true" />Settings &amp; help
          </NavLink>
          <div className="sidebar-user"><UserMenu showDetails /></div>
        </>
      )}
      {boardModal && (
        <CreateBoardModal
          onClose={() => setBoardModal(false)}
          onSubmit={handleCreateBoard}
        />
      )}
    </aside>
    </>
  );
}
