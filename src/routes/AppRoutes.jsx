import { useState } from 'react';
import { Navigate, Outlet, Route, Routes, useLocation, useSearchParams } from 'react-router-dom';
import Header from '../components/layout/Header';
import ProtectedRoute from '../components/auth/ProtectedRoute';
import LoginPage from '../pages/LoginPage';
import RegisterPage from '../pages/RegisterPage';
import LandingPage from '../pages/LandingPage';
import PlannerPage from '../pages/PlannerPage';
import KanbanPage from '../pages/KanbanPage';
import NotFoundPage from '../pages/NotFoundPage';
import BudgetPage from '../pages/BudgetPage';
import SettingsPage from '../pages/SettingsPage';
import ProfilePage from '../pages/ProfilePage';
import SecurityPrivacyPage from '../pages/SecurityPrivacyPage';
import AuthCallbackPage from '../pages/AuthCallbackPage';
import AssistantGate from '../components/assistant/AssistantGate';
import HelpCenter from '../components/help/HelpCenter';
import GoogleCalendarCallbackPage from '../pages/GoogleCalendarCallbackPage';
import ConnectCalendarPrompt from '../components/integrations/ConnectCalendarPrompt';
import { TaskProvider } from '../context/TaskContext';
import { useAuth } from '../context/AuthContext';
import useThemeSync from '../hooks/useThemeSync';
import WorkspaceHeader from '../components/layout/WorkspaceHeader';
import NotificationsPage from '../pages/NotificationsPage';
import { NotificationsProvider } from '../context/NotificationsContext';
import OverviewPage from '../pages/OverviewPage';

/** The planner page now only hosts the calendar view; the board lives in /kanban. */
function PlannerRoute() {
  const [searchParams] = useSearchParams();
  return searchParams.get('view') === 'calendar' ? <PlannerPage /> : <Navigate to="/kanban" replace />;
}

/** The profile now lives in Settings & help. The query string is kept because the
    Google Calendar OAuth redirect comes back to /profile?calendar=connected|error. */
function ProfileRedirect() {
  const { search } = useLocation();
  return <Navigate to={`/settings${search}`} replace />;
}

function SiteLayout() {
  const location = useLocation();
  const { user, isAuthenticated, loading } = useAuth();
  useThemeSync();
  const [sidebarCollapsed, setSidebarCollapsed] = useState(false);
  const [sidebarMobileOpen, setSidebarMobileOpen] = useState(false);
  const isAuthPage = ['/login', '/register', '/auth/callback', '/google-calendar/callback'].includes(location.pathname.replace(/\/+$/, ''));

  // Login, registration and the OAuth callback are standalone screens: no sidebar, no
  // workspace header, no task store. They used to be drawn inside the workspace shell,
  // so a redirect to /login while a session was still present produced the login card
  // next to the full sidebar. Unauthenticated visitors of an app route get the bare
  // layout too, so ProtectedRoute redirects instead of flashing a sidebar.
  const withWorkspaceShell = !isAuthPage && (isAuthenticated || loading);
  if (!withWorkspaceShell) return <Outlet />;

  // Re-mount the task store when the account changes, so boards, statuses and tasks
  // of the previous account cannot survive in memory.
  return (
    <TaskProvider key={user?.id || 'anonymous'}>
      <NotificationsProvider>
        <Header
          collapsed={sidebarCollapsed}
          mobileOpen={sidebarMobileOpen}
          onCloseMobile={() => setSidebarMobileOpen(false)}
        />
        <main className={`site-content${sidebarCollapsed ? ' sidebar-collapsed' : ''}`}>
          <WorkspaceHeader
            sidebarCollapsed={sidebarCollapsed}
            onToggleSidebar={() => setSidebarCollapsed((current) => !current)}
            mobileSidebarOpen={sidebarMobileOpen}
            onToggleMobileSidebar={() => setSidebarMobileOpen((current) => !current)}
          />
          <Outlet />
          <ConnectCalendarPrompt />
        </main>
      </NotificationsProvider>
    </TaskProvider>
  );
}

export default function AppRoutes() {
  return (
    <Routes>
      {/* Landing page - completely outside SiteLayout, always accessible */}
      <Route path="/" element={<LandingPage />} />
      <Route element={<SiteLayout />}>
        {/* Public routes */}
        <Route path="/login" element={<LoginPage />} />
        <Route path="/register" element={<RegisterPage />} />
        {/* OAuth callback — must be outside ProtectedRoute so the session can be hydrated first */}
        <Route path="/auth/callback" element={<AuthCallbackPage />} />
        <Route path="/google-calendar/callback" element={<GoogleCalendarCallbackPage />} />
        {/* Protected routes */}
        <Route element={<ProtectedRoute />}>
          <Route>
            <Route path="/overview" element={<OverviewPage />} />
            <Route path="/planner" element={<PlannerRoute />} />
            <Route path="/kanban" element={<KanbanPage />} />
            <Route path="/budget" element={<BudgetPage />} />
            <Route path="/notifications" element={<NotificationsPage />} />
            <Route path="/profile" element={<ProfileRedirect />} />
            <Route path="/statistics" element={<NotFoundPage />} />
            {/* Settings & help: one page with tabs (Profile, Security & Privacy). */}
            <Route path="/settings" element={<SettingsPage />}>
              <Route index element={<ProfilePage />} />
              <Route path="security" element={<SecurityPrivacyPage />} />
              <Route path="help" element={<HelpCenter />} />
            </Route>
            <Route path="/ai-assistant" element={<AssistantGate />} />
          </Route>
        </Route>
        <Route path="*" element={<NotFoundPage />} />
      </Route>
    </Routes>
  );
}