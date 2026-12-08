import { Link, useLocation, useNavigate } from 'react-router-dom';
import { useAuth } from '../context/AuthContext';

export default function NavBar() {
  const { user, token, role, logout } = useAuth();
  const location = useLocation();
  const navigate = useNavigate();

  function handleLogout() {
    logout();
    navigate('/');
  }

  return (
    <header className="navbar">
      <div className="navbar-inner">
        <Link to={token ? '/book' : '/'} className="brand">
          <span className="brand-dot" />
          MediSlot
        </Link>

        <nav className="nav-links" aria-label="Main navigation">
          {!token && (
            <Link to="/" className={location.pathname === '/' ? 'nav-link active' : 'nav-link'}>
              Login
            </Link>
          )}
          {token && (
            <>
              <Link
                to="/book"
                className={location.pathname === '/book' ? 'nav-link active' : 'nav-link'}
              >
                Book Appointment
              </Link>
              <Link
                to="/my-appointments"
                className={
                  location.pathname === '/my-appointments' ? 'nav-link active' : 'nav-link'
                }
              >
                My Appointments
              </Link>
              {role === 'doctor' && (
                <Link
                  to="/doctor"
                  className={location.pathname === '/doctor' ? 'nav-link active' : 'nav-link'}
                >
                  Doctor Panel
                </Link>
              )}
            </>
          )}
        </nav>

        {token && (
          <div className="nav-user">
            <span className="user-badge">
              {user?.name || 'User'} <small>({role})</small>
            </span>
            <button type="button" className="btn-outline" onClick={handleLogout}>
              Logout
            </button>
          </div>
        )}
      </div>
    </header>
  );
}
