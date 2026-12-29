import { createClient } from '@supabase/supabase-js';

jest.mock('@supabase/supabase-js', () => ({ createClient: jest.fn(() => ({})) }));

const previousUrl = process.env.REACT_APP_SUPABASE_URL;
const previousKey = process.env.REACT_APP_SUPABASE_PUBLIC_KEY;

beforeEach(() => {
  createClient.mockClear();
  process.env.REACT_APP_SUPABASE_URL = 'https://test.supabase.co';
  process.env.REACT_APP_SUPABASE_PUBLIC_KEY = 'test-public-key';
});
afterEach(() => {
  window.history.replaceState({}, '', '/');
  if (previousUrl === undefined) delete process.env.REACT_APP_SUPABASE_URL;
  else process.env.REACT_APP_SUPABASE_URL = previousUrl;
  if (previousKey === undefined) delete process.env.REACT_APP_SUPABASE_PUBLIC_KEY;
  else process.env.REACT_APP_SUPABASE_PUBLIC_KEY = previousKey;
});

test.each(['/google-calendar/callback', '/google-calendar/callback/'])(
  'Supabase cannot consume Calendar query parameters on %s', path => {
    window.history.replaceState({}, '', `${path}?code=calendar-code&state=signed`);
    jest.isolateModules(() => { require('./supabase'); });
    expect(createClient).toHaveBeenCalledWith(expect.any(String), expect.any(String), {
      auth: expect.objectContaining({ detectSessionInUrl: false, persistSession: true, autoRefreshToken: true }),
    });
    expect(window.location.search).toBe('?code=calendar-code&state=signed');
  });

test('normal Supabase sign-in keeps automatic callback handling', () => {
  window.history.replaceState({}, '', '/auth/callback#access_token=test-token');
  jest.isolateModules(() => { require('./supabase'); });
  expect(createClient).toHaveBeenCalledWith(expect.any(String), expect.any(String), {
    auth: expect.objectContaining({ detectSessionInUrl: true, flowType: 'implicit' }),
  });
});
