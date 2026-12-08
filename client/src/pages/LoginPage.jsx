import { useEffect, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { apiRequest } from '../api/client';
import { useAuth } from '../context/AuthContext';

export default function LoginPage() {
  const { token, role, login } = useAuth();
  const navigate = useNavigate();

  const [mode, setMode] = useState('login');
  const [name, setName] = useState('');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [phone, setPhone] = useState('');
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');

  useEffect(() => {
    if (token) {
      navigate(role === 'doctor' ? '/doctor' : '/book', { replace: true });
    }
  }, [token, role, navigate]);

  async function handleSubmit(e) {
    e.preventDefault();
    setError('');
    setLoading(true);
    try {
      const endpoint = mode === 'login' ? '/auth/login' : '/auth/register';
      const payload =
        mode === 'login' ? { email, password } : { name, email, password, phone, role: 'patient' };
      const { data } = await apiRequest(endpoint, { method: 'POST', body: payload });
      login({ user: data.user, token: data.token, role: data.role });
      navigate(data.role === 'doctor' ? '/doctor' : '/book');
    } catch (err) {
      setError(err.message);
    } finally {
      setLoading(false);
    }
  }

  function fillDemo(demoEmail) {
    setMode('login');
    setEmail(demoEmail);
    setPassword('Password123');
    setError('');
  }

  return (
    <section className="page-container auth-layout">
      <div className="card auth-card">
        <div className="auth-header">
          <h1>MediSlot Clinic Portal</h1>
          <p>Book slots without double-bookings, track visits live, and skip the morning rush.</p>
        </div>

        <div className="tab-row">
          <button
            type="button"
            className={mode === 'login' ? 'tab-btn active' : 'tab-btn'}
            onClick={() => {
              setMode('login');
              setError('');
            }}
          >
            Sign In
          </button>
          <button
            type="button"
            className={mode === 'register' ? 'tab-btn active' : 'tab-btn'}
            onClick={() => {
              setMode('register');
              setError('');
            }}
          >
            Register Patient
          </button>
        </div>

        {error && <div className="alert alert-error">{error}</div>}

        <form onSubmit={handleSubmit} className="form-stack">
          {mode === 'register' && (
            <>
              <label className="field">
                <span>Full Name</span>
                <input
                  type="text"
                  value={name}
                  onChange={(e) => setName(e.target.value)}
                  placeholder="Riya Verma"
                  required
                />
              </label>
              <label className="field">
                <span>Phone (10 digits)</span>
                <input
                  type="tel"
                  value={phone}
                  onChange={(e) => setPhone(e.target.value)}
                  placeholder="9876543210"
                  pattern="[0-9]{10}"
                  required
                />
              </label>
            </>
          )}

          <label className="field">
            <span>Email</span>
            <input
              type="email"
              value={email}
              onChange={(e) => setEmail(e.target.value)}
              placeholder="patient@medislot.in"
              required
            />
          </label>

          <label className="field">
            <span>Password</span>
            <input
              type="password"
              value={password}
              onChange={(e) => setPassword(e.target.value)}
              placeholder="••••••••"
              minLength={6}
              required
            />
          </label>

          <button type="submit" className="btn-primary" disabled={loading}>
            {loading ? 'Please wait...' : mode === 'login' ? 'Sign In' : 'Create Account'}
          </button>
        </form>

        <div className="demo-box">
          <span>Quick Demo Credentials (Password123):</span>
          <div className="demo-buttons">
            <button type="button" onClick={() => fillDemo('patient@medislot.in')}>
              Patient Demo
            </button>
            <button type="button" onClick={() => fillDemo('doctor@medislot.in')}>
              Doctor Demo
            </button>
            <button type="button" onClick={() => fillDemo('admin@medislot.in')}>
              Admin Demo
            </button>
          </div>
        </div>
      </div>
    </section>
  );
}
