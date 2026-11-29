import { useState } from 'react';
import { Link, useSearchParams } from 'react-router-dom';
import { LockKeyhole, CheckCircle, AlertCircle } from 'lucide-react';
import '../styles/PasswordPages.css';

const API_BASE_URL = (
  import.meta.env.VITE_API_URL || 'http://127.0.0.1:5000'
).replace(/\/$/, '');

function ResetPassword() {
  const [searchParams] = useSearchParams();
  const token = searchParams.get('token') || '';

  const [password, setPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [loading, setLoading] = useState(false);
  const [completed, setCompleted] = useState(false);
  const [feedback, setFeedback] = useState({ type: '', message: '' });

  const handleSubmit = async (event) => {
    event.preventDefault();
    setLoading(true);
    setFeedback({ type: '', message: '' });

    try {
      const response = await fetch(`${API_BASE_URL}/api/auth/reset-password`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          token,
          password,
          confirm_password: confirmPassword
        })
      });

      const result = await response.json();

      if (!response.ok) {
        throw new Error(result.message || 'Unable to reset your password.');
      }

      setCompleted(true);
      setPassword('');
      setConfirmPassword('');
      setFeedback({ type: 'success', message: result.message });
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
        <h1>Reset Password</h1>

        {!token ? (
          <>
            <p className="password-description">
              This reset link is missing or invalid. Please request a new one.
            </p>
            <Link className="password-primary-link" to="/forgot-password">
              REQUEST A NEW LINK
            </Link>
          </>
        ) : completed ? (
          <>
            {feedback.message && (
              <div className="password-feedback success">
                <CheckCircle size={19} /><p>{feedback.message}</p>
              </div>
            )}
            <Link className="password-primary-link" to="/login">GO TO LOGIN</Link>
          </>
        ) : (
          <>
            <p className="password-description">
              Choose a new password for your account. Use at least 12 characters.
            </p>

            {feedback.message && (
              <div className={`password-feedback ${feedback.type}`}>
                <AlertCircle size={19} /><p>{feedback.message}</p>
              </div>
            )}

            <form onSubmit={handleSubmit}>
              <label htmlFor="reset-password">NEW PASSWORD</label>
              <div className="password-input-wrap">
                <LockKeyhole size={18} />
                <input
                  id="reset-password"
                  type="password"
                  value={password}
                  onChange={(event) => setPassword(event.target.value)}
                  minLength={12}
                  maxLength={128}
                  autoComplete="new-password"
                  required
                />
              </div>

              <label htmlFor="reset-confirm-password">CONFIRM NEW PASSWORD</label>
              <div className="password-input-wrap">
                <LockKeyhole size={18} />
                <input
                  id="reset-confirm-password"
                  type="password"
                  value={confirmPassword}
                  onChange={(event) => setConfirmPassword(event.target.value)}
                  minLength={12}
                  maxLength={128}
                  autoComplete="new-password"
                  required
                />
              </div>

              <button type="submit" disabled={loading}>
                {loading ? 'RESETTING...' : 'SAVE NEW PASSWORD'}
              </button>
            </form>
          </>
        )}

        {!completed && (
          <Link className="password-back-link" to="/login">Back to Login</Link>
        )}
      </section>
    </main>
  );
}

export default ResetPassword;
