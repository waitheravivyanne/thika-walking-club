import { useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { LockKeyhole, CheckCircle, AlertCircle } from 'lucide-react';
import '../styles/PasswordPages.css';

const API_BASE_URL = (
  import.meta.env.VITE_API_URL || 'http://127.0.0.1:5000'
).replace(/\/$/, '');

function ChangePassword() {
  const navigate = useNavigate();
  const [currentPassword, setCurrentPassword] = useState('');
  const [newPassword, setNewPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [loading, setLoading] = useState(false);
  const [feedback, setFeedback] = useState({ type: '', message: '' });

  const handleSubmit = async (event) => {
    event.preventDefault();

    const token = localStorage.getItem('twc_member_token');
    if (!token) {
      navigate('/login', { replace: true });
      return;
    }

    setLoading(true);
    setFeedback({ type: '', message: '' });

    try {
      const response = await fetch(`${API_BASE_URL}/api/auth/change-password`, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${token}`
        },
        body: JSON.stringify({
          current_password: currentPassword,
          new_password: newPassword,
          confirm_password: confirmPassword
        })
      });

      const result = await response.json();

      if (!response.ok) {
        if (response.status === 401) {
          localStorage.removeItem('twc_member_token');
          localStorage.removeItem('twc_member');
          navigate('/login', { replace: true });
          return;
        }
        throw new Error(result.message || 'Unable to change your password.');
      }

      setFeedback({ type: 'success', message: result.message });
      setCurrentPassword('');
      setNewPassword('');
      setConfirmPassword('');
    } catch (error) {
      setFeedback({
        type: 'error',
        message: error.message || 'Unable to connect. Please try again.'
      });
    } finally {
      setLoading(false);
    }
  };

  const member = JSON.parse(localStorage.getItem('twc_member') || 'null');
  const backPath = member?.role === 'admin' ? '/admin-dashboard' : '/member-dashboard';

  return (
    <main className="password-page">
      <section className="password-card">
        <div className="password-icon"><LockKeyhole size={32} /></div>
        <span className="password-eyebrow">THIKA WALKING CLUB</span>
        <h1>Change Password</h1>
        <p className="password-description">
          Update your account password. Your new password must contain at least 12 characters.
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
          <label htmlFor="current-password">CURRENT PASSWORD</label>
          <div className="password-input-wrap">
            <LockKeyhole size={18} />
            <input
              id="current-password"
              type="password"
              value={currentPassword}
              onChange={(event) => setCurrentPassword(event.target.value)}
              autoComplete="current-password"
              required
            />
          </div>

          <label htmlFor="new-password">NEW PASSWORD</label>
          <div className="password-input-wrap">
            <LockKeyhole size={18} />
            <input
              id="new-password"
              type="password"
              value={newPassword}
              onChange={(event) => setNewPassword(event.target.value)}
              minLength={12}
              maxLength={128}
              autoComplete="new-password"
              required
            />
          </div>

          <label htmlFor="confirm-new-password">CONFIRM NEW PASSWORD</label>
          <div className="password-input-wrap">
            <LockKeyhole size={18} />
            <input
              id="confirm-new-password"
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
            {loading ? 'SAVING...' : 'CHANGE PASSWORD'}
          </button>
        </form>

        <Link className="password-back-link" to={backPath}>Back to Dashboard</Link>
      </section>
    </main>
  );
}

export default ChangePassword;
