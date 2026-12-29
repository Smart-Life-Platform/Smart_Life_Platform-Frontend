import { useState } from 'react';
import { Link, useLocation, useNavigate } from 'react-router-dom';
import { useAuth } from '../../context/AuthContext';
import GoogleLoginButton from './GoogleLoginButton';
// import logo from '../../assets/Logo.svg';

export default function AuthForm() {
  const isRegister = useLocation().pathname === '/register';
  const navigate = useNavigate();
  const { signIn, signUp } = useAuth();
  const [form, setForm] = useState({ email: '', password: '' });
  const [error, setError] = useState('');
  const [loading, setLoading] = useState(false);

  async function submit(event) {
    event.preventDefault();
    setError('');
    // Require a real address shape: something@domain.tld — an "@" and a dot after it.
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(form.email.trim())) {
      setError('Enter a valid email address (name@domain.com).');
      return;
    }
    setLoading(true);
    try {
      const auth = await (isRegister ? signUp(form) : signIn(form));
      navigate(isRegister && !auth?.access_token ? '/login' : '/overview', { replace: true });
    } catch (submitError) {
      setError(submitError.message);
    } finally {
      setLoading(false);
    }
  }

  return (
    <main className="auth-page">
      <section className="auth-card">
        {/* <img className="auth-logo" src={logo} alt="Avenor" /> */}
        <h1>{isRegister ? 'Create your account' : 'Welcome back'}</h1>
        <p className="auth-subtitle">{isRegister ? 'Start planning your days with clarity.' : 'Sign in to continue to your planner.'}</p>
        <form onSubmit={submit}>
          <label>Email<input type="email" required pattern="[^\s@]+@[^\s@]+\.[^\s@]+" title="Enter a valid email address (name@domain.com)" value={form.email} onChange={(event) => setForm({ ...form, email: event.target.value })} placeholder="you@example.com" /></label>
          <label>Password<input type="password" required minLength="6" value={form.password} onChange={(event) => setForm({ ...form, password: event.target.value })} placeholder="••••••••" /></label>
          {error && <p className="form-error">{error}</p>}
          <button className="primary-button full-width" disabled={loading}>{loading ? 'Please wait…' : isRegister ? 'Create account' : 'Sign in'}</button>
        </form>
        <div className="auth-divider"><span>or</span></div>
        <GoogleLoginButton label={isRegister ? 'Sign up with Google' : 'Continue with Google'} />
        <Link className="text-button" to={isRegister ? '/login' : '/register'}>{isRegister ? 'Already have an account? Sign in' : 'New here? Create an account'}</Link>
        <div className="auth-footer-links">
          <a href="https://lucent-kataifi-4b0962.netlify.app/" target="_blank" rel="noopener noreferrer">Privacy Policy</a>
          <span>•</span>
          <a href="https://lucent-kataifi-4b0962.netlify.app/terms_of_service" target="_blank" rel="noopener noreferrer">Terms of Service</a>
        </div>
      </section>
    </main>
  );
}
