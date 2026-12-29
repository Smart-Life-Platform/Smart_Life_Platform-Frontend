import { useLocation } from 'react-router-dom';
import UserMenu from './UserMenu';
import NotificationBell from './NotificationBell';
import GlobalSearch from './GlobalSearch';
import { useBoardSpaces } from '../../hooks/useBoardSpaces';
import logo from '../../assets/Logo.svg';
import logoDark from '../../assets/LogoDark.svg';
import '../../styles/workspace.css';

const pageNames = {
  '/overview': 'Overview',
  '/kanban': 'Task board',
  '/planner': 'Calendar',
  '/budget': 'Budget',
  '/notifications': 'Notifications',
  '/settings': 'Profile',
  '/settings/security': 'Security & Privacy',
  '/settings/help': 'Help Center',
  '/ai-assistant': 'AI assistant',
};

export default function WorkspaceHeader({
  onToggleSidebar,
  sidebarCollapsed = false,
  mobileSidebarOpen = false,
  onToggleMobileSidebar,
}) {
  const location = useLocation();
  const pageName = pageNames[location.pathname] || 'Smart Life';
  const { activeSpace } = useBoardSpaces();
  // Only the board page belongs to a board's space; settings, profile and the
  // assistant are account pages and stay in the user's own space.
  const spaceLabel = location.pathname === '/kanban' ? activeSpace.label : 'Personal space';

  return (
    <header className="workspace-header global-workspace-header">
      <div className="workspace-header-left">
        <button
          type="button"
          className="icon-button sidebar-toggle"
          onClick={() => {
            const compactViewport = typeof window !== 'undefined'
              && typeof window.matchMedia === 'function'
              && window.matchMedia('(max-width: 1000px)').matches;
            if (compactViewport) onToggleMobileSidebar();
            else onToggleSidebar();
          }}
          aria-label="Toggle navigation panel"
          aria-controls="app-navigation-panel"
          title="Toggle navigation panel"
        >
          <span className="nav-icon icon-panel-left" aria-hidden="true" />
        </button>
        <span className="workspace-header-brand" aria-label="Avenor">
          <img src={logo} alt="" className="workspace-header-logo workspace-header-logo-light" />
          <img src={logoDark} alt="" className="workspace-header-logo workspace-header-logo-dark" />
        </span>
        <div className="breadcrumbs"><span>{spaceLabel}</span><b>›</b><strong>{pageName}</strong></div>
      </div>
      <div className="workspace-actions">
        <GlobalSearch />
        <NotificationBell />
        <UserMenu variant="header" size={26} />
      </div>
    </header>
  );
}
