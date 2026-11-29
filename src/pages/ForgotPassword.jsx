import { useState } from 'react';
import { Link } from 'react-router-dom';
import { LockKeyhole, Mail, CheckCircle, AlertCircle } from 'lucide-react';
import '../styles/PasswordPages.css';

const API_BASE_URL = (
  import.meta.env.VITE_API_URL || 'http://127.0.0.1:5000'
).replace(/\/$/, '');

function ForgotPassword() {
  const [email, setEmail] = useState('');
  const [loading, setLoading] = useState(false);
  const [feedback, setFeedback] = useState({ type: '', message: '' });

  const handleSubmit = async (event) => {
    event.preventDefault();
    setLoading(true);
    setFeedback({ type: '', message: '' });

    try {
      const response = await fetch(`${API_BASE_URL}/api/auth/forgot-password`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ email: email.trim() })
      });

      const result = await response.json();

      if (!response.ok) {
        throw new Error(result.message || 'Unable to process your request.');
      }

      setFeedback({
        type: 'success',
        message: result.message || 'If an account exists for that email address, a password reset link has been sent.'
      });
    } catch (error) {
      setFeedback({
        type: 'error',
        message: error.message || 'Unable to connect. Please try again.'
      });
    } finally {
      setLoading(false);
    }
  };

  return (
    <main className="password-page">
      <section className="password-card">
        <div className="password-icon"><LockKeyhole size={32} /></div>
        <span className="password-eyebrow">THIKA WALKING CLUB</span>
        <h1>Forgot Password?</h1>
        <p className="password-description">
          Enter the email address registered to your TWC account.
          If an account exists, we will send you a password reset link.
        </p>

        {feedback.message && (
          <div className={`password-feedback ${feedback.type}`}>
            {feedback.type === 'success'
              ? <CheckCircle size={19} />
              : <AlertCircle size={19} />}
            <p>{feedback.message}</p>
          </div>
        )}

        <form onSubmit={handleSubmit}>
          <label htmlFor="forgot-email">EMAIL ADDRESS</label>
          <div className="password-input-wrap">
            <Mail size={18} />
            <input
              id="forgot-email"
              type="email"
              value={email}
              onChange={(event) => setEmail(event.target.value)}
              placeholder="Enter your registered email"
              maxLength={120}
              autoComplete="email"
              required
            />
          </div>
          <button type="submit" disabled={loading}>
            {loading ? 'SENDING...' : 'SEND RESET LINK'}
          </button>
        </form>

        <Link className="password-back-link" to="/login">Back to Login</Link>
      </section>
    </main>
  );
}

export default ForgotPassword;
