import { StrictMode, useState } from 'react';
import { act, fireEvent, render, screen } from '@testing-library/react';
import { MemoryRouter, Route, Routes, useLocation } from 'react-router-dom';
import GoogleCalendarCallbackPage from '../pages/GoogleCalendarCallbackPage';
import { connectGoogleCalendar } from '../api/googleCalendarApi';

jest.mock('../api/googleCalendarApi', () => ({ connectGoogleCalendar: jest.fn() }));
const mockAuth = { loading: false, isAuthenticated: true };
jest.mock('../context/AuthContext', () => ({ useAuth: () => mockAuth }));

beforeEach(() => {
  jest.resetAllMocks();
  Object.assign(mockAuth, { loading: false, isAuthenticated: true });
});

function ProfileStub() {
  const location = useLocation();
  return <div>My profile page{location.search}</div>;
}

function renderAt(path, strict = false) {
  const tree = <MemoryRouter initialEntries={[path]} future={{ v7_startTransition: true, v7_relativeSplatPath: true }}>
      <Routes>
        <Route path="/google-calendar/callback" element={<GoogleCalendarCallbackPage />} />
        <Route path="/profile" element={<ProfileStub />} />
        <Route path="/settings" element={<div>Settings page</div>} />
      </Routes>
    </MemoryRouter>;
  return render(strict ? <StrictMode>{tree}</StrictMode> : tree);
}

test('a successful connection lands on My profile with the connected flag', async () => {
  connectGoogleCalendar.mockResolvedValueOnce({ id: 1 });

  renderAt('/google-calendar/callback?code=abc&state=signed');

  expect(await screen.findByText('My profile page?calendar=connected')).toBeInTheDocument();
  expect(screen.queryByText(/Settings page/)).not.toBeInTheDocument();
});

test('a failed connection lands on My profile with the error flag', async () => {
  connectGoogleCalendar.mockRejectedValueOnce(new Error('nope'));

  renderAt('/google-calendar/callback?code=abc&state=signed');

  expect(await screen.findByText('My profile page?calendar=error')).toBeInTheDocument();
});

test('a missing code goes straight back to My profile', async () => {
  renderAt('/google-calendar/callback?state=signed');

  expect(await screen.findByText('My profile page?calendar=error')).toBeInTheDocument();
  expect(connectGoogleCalendar).not.toHaveBeenCalled();
});

test('waits for session recovery without exchanging or navigating away', async () => {
  mockAuth.loading = true;
  connectGoogleCalendar.mockResolvedValue({ id: 1 });
  function Recovery() {
    const [, rerender] = useState(0);
    return <><button onClick={() => {
      Object.assign(mockAuth, { loading: false, isAuthenticated: true });
      rerender(value => value + 1);
    }}>Recover session</button><GoogleCalendarCallbackPage /></>;
  }
  render(<MemoryRouter initialEntries={['/google-calendar/callback?code=kept-code&state=kept-state']}
    future={{ v7_startTransition: true, v7_relativeSplatPath: true }}>
    <Routes>
      <Route path="/google-calendar/callback" element={<Recovery />} />
      <Route path="/profile" element={<ProfileStub />} />
    </Routes>
  </MemoryRouter>);
  expect(connectGoogleCalendar).not.toHaveBeenCalled();
  fireEvent.click(screen.getByRole('button', { name: 'Recover session' }));
  expect(await screen.findByText('My profile page?calendar=connected')).toBeInTheDocument();
  expect(connectGoogleCalendar).toHaveBeenCalledWith('kept-code', 'kept-state');
});

test('an absent session shows an explicit action instead of silently dropping the callback', () => {
  mockAuth.isAuthenticated = false;
  renderAt('/google-calendar/callback?code=kept-code&state=kept-state');
  expect(screen.getByRole('alert')).toHaveTextContent('Sign in and reconnect');
  expect(screen.getByRole('link', { name: 'Sign in' })).toHaveAttribute('href', '/login');
  expect(connectGoogleCalendar).not.toHaveBeenCalled();
  expect(screen.queryByText(/My profile page/)).not.toBeInTheDocument();
});

test('StrictMode exchanges a single-use code once and still handles the result', async () => {
  let finish;
  connectGoogleCalendar.mockImplementation(() => new Promise(resolve => { finish = resolve; }));
  renderAt('/google-calendar/callback?code=one-use&state=signed', true);
  expect(connectGoogleCalendar).toHaveBeenCalledTimes(1);
  await act(async () => { finish({ id: 1 }); });
  expect(await screen.findByText('My profile page?calendar=connected')).toBeInTheDocument();
  expect(connectGoogleCalendar).toHaveBeenCalledTimes(1);
});
