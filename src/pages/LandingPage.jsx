import { Link, Navigate } from 'react-router-dom';
import { useAuth } from '../context/AuthContext';
import logo from '../assets/Logo.svg';

export default function LandingPage() {
  const { isAuthenticated } = useAuth();

  // Landing page is only for unauthorized users
  // If authenticated, redirect to overview
  if (isAuthenticated) {
    return <Navigate to="/overview" replace />;
  }

  return (
    <main className="landing-page">
      <div className="landing-container">
        <header className="landing-header">
          <img src={logo} alt="Avenor" className="landing-logo" />
          <p className="landing-subtitle">Plan your days with clarity and achieve your goals with ease</p>
        </header>

        <section className="landing-cta">
          <h2>Ready to get started?</h2>
          <p>Join thousands of users who are already planning smarter.</p>
          <div className="cta-buttons">
            <Link to="/register" className="cta-button primary">Create Account</Link>
            <Link to="/login" className="cta-button secondary">Sign In</Link>
          </div>
        </section>
        
        <section className="landing-features">
          <div className="feature-card">
            
            <h3>Task Management</h3>
            <p>Organize your tasks with boards, categories, and priorities. Track progress and never miss a deadline.</p>
          </div>

          <div className="feature-card">
            <h3>Calendar Planning</h3>
            <p>View your tasks in a calendar view. Plan your week, month, or day with intuitive scheduling.</p>
          </div>

          <div className="feature-card">
            <h3>Budget Tracking</h3>
            <p>Monitor your income and expenses. Set budgets and stay on top of your financial goals.</p>
          </div>

          <div className="feature-card">
            
            <h3>AI Assistant</h3>
            <p>Get intelligent suggestions and insights powered by AI to help you make better decisions.</p>
          </div>

          <div className="feature-card">
            <h3>Smart Notifications</h3>
            <p>Stay informed with timely reminders and updates about your tasks and deadlines.</p>
          </div>

          <div className="feature-card">
            <h3>Overview Dashboard</h3>
            <p>Get a comprehensive view of your progress with detailed statistics and analytics.</p>
          </div>
        </section>

        

        <footer className="landing-footer">
          <div className="footer-links">
            <a href="https://lucent-kataifi-4b0962.netlify.app/" target="_blank" rel="noopener noreferrer">Privacy Policy</a>
            <span>•</span>
            <a href="https://lucent-kataifi-4b0962.netlify.app/terms_of_service" target="_blank" rel="noopener noreferrer">Terms of Service</a>
          </div>
        </footer>
      </div>
    </main>
  );
}
