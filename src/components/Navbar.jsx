import { useEffect, useState } from 'react';
import { Link, NavLink, useLocation } from 'react-router-dom';
import { Menu, X, UserRound } from 'lucide-react';
import '../styles/Navbar.css';

function Navbar() {
  const [menuOpen, setMenuOpen] = useState(false);
  const location = useLocation();

  const closeMenu = () => setMenuOpen(false);

  useEffect(() => {
    closeMenu();
  }, [location.pathname]);

  useEffect(() => {
    if (!menuOpen) return;

    const handleKeyDown = (event) => {
      if (event.key === 'Escape') {
        closeMenu();
      }
    };

    window.addEventListener('keydown', handleKeyDown);

    return () => {
      window.removeEventListener('keydown', handleKeyDown);
    };
  }, [menuOpen]);

  let member = null;

  try {
    member = JSON.parse(localStorage.getItem('twc_member') || 'null');
  } catch {
    member = null;
  }

  const memberToken = localStorage.getItem('twc_member_token');
  const isLoggedIn = Boolean(memberToken && member);
  const isAdmin = member?.role?.toLowerCase() === 'admin';

  const links = [
    { name: 'HOME', path: '/' },
    { name: 'ABOUT', path: '/about' },
    { name: 'EVENTS', path: '/events' },
    { name: 'GALLERY', path: '/gallery' },
    { name: 'VIDEOS', path: '/videos' },
    { name: 'PARTNERSHIPS', path: '/partnerships' },
    { name: 'SHOP', path: '/shop' },
    { name: 'PERSONAL TRAINING', path: '/personal-training' },
    { name: 'ADVERTISE', path: '/advertise' },
    { name: 'CONTACT US', path: '/contact' }
  ];

  return (
    <header className="navbar">
      <div className="nav-container">

        <Link to="/" className="nav-brand" onClick={closeMenu}>
          <img
            src="/images/IMG-20261109-WA0019.jpg"
            alt="Thika Walking Club official logo"
            className="brand-logo"
          />

          <div className="brand-text">
            <span>THIKA</span>
            <strong>WALKING CLUB</strong>
          </div>
        </Link>

        <button
          type="button"
          className="menu-toggle"
          onClick={() => setMenuOpen((previous) => !previous)}
          aria-label={menuOpen ? 'Close navigation menu' : 'Open navigation menu'}
          aria-expanded={menuOpen}
          aria-controls="twc-primary-navigation"
        >
          {menuOpen ? <X size={25} /> : <Menu size={25} />}
        </button>

        <nav
          id="twc-primary-navigation"
          className={`nav-links ${menuOpen ? 'active' : ''}`}
          aria-label="Main navigation"
        >
          {links.map((link) => (
            <NavLink
              key={link.path}
              to={link.path}
              onClick={closeMenu}
              className={({ isActive }) =>
                isActive ? 'nav-link active-link' : 'nav-link'
              }
              end={link.path === '/'}
            >
              {link.name}
            </NavLink>
          ))}

          {isLoggedIn ? (
            <Link
              to={isAdmin ? '/admin-dashboard' : '/member-dashboard'}
              className="nav-member-login"
              onClick={closeMenu}
            >
              <UserRound size={17} />
              <span>{isAdmin ? 'ADMIN ACCOUNT' : 'MY ACCOUNT'}</span>
            </Link>
          ) : (
            <>
              <Link
                to="/login"
                className="nav-member-login"
                onClick={closeMenu}
              >
                <UserRound size={17} />
                <span>MEMBER LOGIN</span>
              </Link>

              <Link
                to="/register"
                className="nav-join"
                onClick={closeMenu}
              >
                JOIN TWC
              </Link>
            </>
          )}
        </nav>

      </div>
    </header>
  );
}

export default Navbar;
