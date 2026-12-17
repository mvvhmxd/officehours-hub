import { useEffect, useRef, useState } from 'react';
import { NavLink, Outlet, useLocation, useNavigate } from 'react-router-dom';
import { useAuth, useUser } from '../features/auth/AuthProvider';
import { firstName, isStaff, navLinks } from '../features/auth/selectors';
import { useProfile } from '../features/local/store';
import { roleLabel } from '../lib/format';
import { Avatar } from './Avatar';
import { Icon } from './Icon';
import { BrandMark } from './BrandMark';
import { Tour } from '../features/tour/Tour';

export function AppShell() {
  const user = useUser();
  const { logout } = useAuth();
  const navigate = useNavigate();
  const { pathname } = useLocation();
  const [menuOpen, setMenuOpen] = useState(false);
  const menuRef = useRef<HTMLDivElement>(null);
  const toggleRef = useRef<HTMLButtonElement>(null);
  const first = useRef(true);
  const profile = useProfile(user.id);

  // Focus management: after a route change move focus to the new page's h1 (skipped on first load so the skip link stays first).
  useEffect(() => {
    if (first.current) { first.current = false; return; }
    document.querySelector<HTMLElement>('main h1')?.focus();
  }, [pathname]);

  useEffect(() => { setMenuOpen(false); }, [pathname]);

  useEffect(() => {
    if (!menuOpen) return;
    const onDown = (e: MouseEvent) => { if (menuRef.current && !menuRef.current.contains(e.target as Node)) setMenuOpen(false); };
    const onKey = (e: KeyboardEvent) => { if (e.key === 'Escape') { setMenuOpen(false); toggleRef.current?.focus(); } };
    document.addEventListener('mousedown', onDown);
    document.addEventListener('keydown', onKey);
    return () => { document.removeEventListener('mousedown', onDown); document.removeEventListener('keydown', onKey); };
  }, [menuOpen]);

  async function onLogout() {
    await logout();
    navigate('/login', { replace: true });
  }

  return (
    <div className="app-shell">
      <a className="skip-link" href="#main" onClick={(e) => { e.preventDefault(); const m = document.getElementById('main'); m?.focus(); m?.scrollIntoView(); }}>Skip to main content</a>
      <header className="topbar">
        <NavLink className="brand" to={isStaff(user) ? '/staff/slots' : '/find'}><BrandMark size={24} dark />OfficeHours Hub</NavLink>
        <nav className="topbar-nav" aria-label="Main">
          {navLinks(user).map((l) => (
            <NavLink key={l.to} to={l.to} end={l.to === '/'}>
              <Icon name={l.icon} size={18} />
              <span className="nav-label">{l.label}</span>
            </NavLink>
          ))}
        </nav>
        <div className="topbar-end">
          {user.role === 'student' && (
            <span className="points-pill" title="Reliability points">
              <Icon name="star" size={14} />
              <span className="num">{user.points}</span> pts<span className="sr-only"> reliability points</span>
            </span>
          )}
          <div className="user-menu" ref={menuRef}>
            <button ref={toggleRef} type="button" className="user-toggle" aria-expanded={menuOpen} aria-controls="user-panel" onClick={() => setMenuOpen((o) => !o)}>
              <Avatar name={user.name} src={profile.identity.avatarDataUrl} size={28} staff={isStaff(user)} />
              <span className="user-name">{firstName(user)}</span>
              <span className="sr-only"> account menu</span>
            </button>
            {menuOpen && (
              <div id="user-panel" className="user-panel">
                <div className="user-who">
                  <Avatar name={user.name} src={profile.identity.avatarDataUrl} size={44} staff={isStaff(user)} />
                  <p>
                    <strong>{user.name}</strong><br />
                    <span className="text-muted">{roleLabel(user.role)} · {user.email}</span>
                  </p>
                </div>
                <div className="stack stack-sm">
                  <NavLink className="btn btn-secondary btn-block" to="/profile">
                    <Icon name="user" size={18} />
                    My profile
                  </NavLink>
                  <button type="button" className="btn btn-ghost btn-block" onClick={onLogout}>
                    <Icon name="logout" size={18} />
                    Log out
                  </button>
                </div>
              </div>
            )}
          </div>
        </div>
      </header>
      <main id="main" className="app-main" tabIndex={-1}>
        <Outlet />
      </main>
      <Tour />
    </div>
  );
}
