import { NavLink, Outlet, useLocation } from 'react-router-dom';
import '../styles/settings-hub.css';

const tabs = [
  { to: '/settings', label: 'Profile', title: 'Profile', text: 'Manage your personal information and workspace preferences.', end: true },
  { to: '/settings/security', label: 'Security & Privacy', title: 'Security & Privacy', text: 'Manage your password, active devices, and personal data.' },
  { to: '/settings/help', label: 'Help Center', title: 'Help Center', text: 'Find answers, explore guides, and get help with Avenor.' },
];

export default function SettingsPage() {
  const { pathname } = useLocation();
  const current = tabs.find((tab) => tab.to === pathname.replace(/\/+$/, '')) || tabs[0];

  return (
    <main className="pf-page sh-page">
      <div className="pf-inner">
        <header className="pf-title">
          <h1>{current.title}</h1>
          <p>{current.text}</p>
        </header>

        <nav className="sh-tabs" aria-label="Settings sections">
          {tabs.map((tab) => (
            <NavLink className="sh-tab" to={tab.to} end={tab.end} key={tab.to}>{tab.label}</NavLink>
          ))}
        </nav>

        <div className="sh-content">
          <Outlet />
        </div>
      </div>
    </main>
  );
}