/**
 * ============================================================================
 * App.jsx — Root Application Component
 * ============================================================================
 *
 * This is the main application file. It handles:
 *
 *   1. Authentication   — Real Google OAuth via backend JWT
 *   2. Routing          — React Router with role-based route guards
 *   3. Layout           — AppLayout with bottom navigation + Outlet
 *   4. Inline Pages     — Login and Settings (small enough to live here)
 *
 * ARCHITECTURE OVERVIEW:
 *   - Three user roles: "student", "cr" (class representative), "admin"
 *   - Each role has a different default landing page (see getDefaultRoute)
 *   - Nested routes render inside <Outlet /> within AppLayout
 *   - Page components live in /pages/ and are imported here
 *
 * MAINTAINER NOTES:
 *   - To add a new role, update getDefaultRoute() and add nav items in AppLayout
 *   - To add a new page, create it in /pages/ and add a <Route> in App()
 * ============================================================================
 */

import { useState, useCallback, useEffect, useRef } from 'react';
import {
  BrowserRouter,
  Routes,
  Route,
  Navigate,
  useNavigate,
  useLocation,
  Outlet,
} from 'react-router-dom';
import { LayoutDashboard, Calendar, BarChart3, Settings, LogOut, Loader2, Users } from 'lucide-react';
import './App.css';

// Page components (each has its own .jsx + .css file under /pages/)
import StudentHome from './pages/StudentHome';
import CRTimetable from './pages/CRTimetable';
import AdminDashboard from './pages/AdminDashboard';
import CROnboarding from './pages/CROnboarding';
import StudentOnboarding from './pages/StudentOnboarding';
import AdminUsers from './pages/AdminUsers';
import AdminSettings from './pages/AdminSettings';

// Google Client ID from environment
const GOOGLE_CLIENT_ID = import.meta.env.GOOGLE_CLIENT_ID;


/* ── Authentication Hook ── */
/**
 * useAuth — Real JWT-backed authentication hook.
 *
 * Stores { token, user } in localStorage so sessions persist across
 * page refreshes. The login function sends the Google ID token to the
 * backend and receives a JWT + user object.
 *
 * @returns {{ user: Object|null, token: string|null, login: Function, logout: Function, loading: boolean }}
 */
const useAuth = () => {
  const [authState, setAuthState] = useState(() => {
    const stored = localStorage.getItem('qba_auth');
    if (stored) {
      try {
        return JSON.parse(stored);
      } catch {
        localStorage.removeItem('qba_auth');
      }
    }
    return { token: null, user: null };
  });
  const [loading, setLoading] = useState(false);

  /**
   * Log in with a Google ID token.
   * Sends it to the backend for verification, receives JWT + user.
   * @param {string} idToken — Google ID token from GIS
   * @returns {Promise<Object>} The authenticated user object
   */
  const login = useCallback(async (idToken) => {
    setLoading(true);
    try {
      const res = await fetch('/auth/google', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ idToken }),
      });

      if (!res.ok) {
        const err = await res.json();
        throw new Error(err.error || 'Authentication failed');
      }

      const data = await res.json();
      const authData = { token: data.token, user: data.user };
      localStorage.setItem('qba_auth', JSON.stringify(authData));
      setAuthState(authData);
      return data.user;
    } catch (error) {
      console.error('Login failed:', error.message);
      throw error;
    } finally {
      setLoading(false);
    }
  }, []);

  /** Log out — clears stored session data */
  const logout = useCallback(() => {
    localStorage.removeItem('qba_auth');
    setAuthState({ token: null, user: null });
  }, []);

  /** Update the stored user object (e.g. after class selection) */
  const updateUser = useCallback((updatedUser) => {
    setAuthState(prev => {
      const newState = { ...prev, user: updatedUser };
      localStorage.setItem('qba_auth', JSON.stringify(newState));
      return newState;
    });
  }, []);

  return { user: authState.user, token: authState.token, login, logout, updateUser, loading };
};


/* ── Layout Components ── */

/**
 * AppLayout — Shared layout wrapper for authenticated pages.
 *
 * Renders the page content via React Router's <Outlet /> and
 * a bottom navigation bar with role-specific tabs.
 *
 * Navigation tabs by role:
 *   - Student:  Home, Settings
 *   - CR:       Home, Timetable, Settings
 *   - Admin:    Dashboard, Settings
 */
const AppLayout = ({ user }) => {
  const location = useLocation();
  const currentPath = location.pathname;

  return (
    <>
      {/* Page content rendered by nested <Route> elements */}
      <div className="view-container">
        <Outlet context={{ user }} />
      </div>

      {/* Bottom navigation — tabs change based on role */}
      <div className="bottom-nav">
        {user?.role === 'admin' ? (
          // Admin sees: Dashboard + Users + Settings
          <>
            <NavItem to="/admin" icon={<BarChart3 />} label="Dashboard" currentPath={currentPath} exact />
            <NavItem to="/admin/users" icon={<Users />} label="Users" currentPath={currentPath} />
            <NavItem to="/admin/settings" icon={<Settings />} label="Settings" currentPath={currentPath} />
          </>
        ) : (
          // Student & CR see: Home + (Timetable if CR) + Settings
          <>
            <NavItem to="/dashboard" icon={<LayoutDashboard />} label="Dashboard" currentPath={currentPath} />
            {user?.role === 'cr' && (
              <NavItem to="/timetable" icon={<Calendar />} label="Timetable" currentPath={currentPath} />
            )}
            <NavItem to="/settings" icon={<Settings />} label="Settings" currentPath={currentPath} />
          </>
        )}
      </div>
    </>
  );
};

/**
 * NavItem — Single bottom navigation tab.
 *
 * Highlights automatically when the current route matches.
 * Uses `startsWith` to support nested routes (e.g. /settings/profile).
 */
const NavItem = ({ to, icon, label, currentPath, exact }) => {
  const navigate = useNavigate();
  const isActive = exact
    ? currentPath === to
    : currentPath === to || currentPath.startsWith(`${to}/`);

  return (
    <button
      className={`nav-item ${isActive ? 'active' : ''}`}
      onClick={() => navigate(to)}
    >
      {icon}
      <span>{label}</span>
    </button>
  );
};


/* ── Inline Page Components ── */
/* Login and Settings are small enough to live in App.jsx rather than /pages/ */

/**
 * Login — Google OAuth sign-in screen.
 *
 * Uses Google Identity Services (GIS) to show the native Google
 * account picker popup, then sends the credential to the backend.
 */
const Login = ({ login }) => {
  const navigate = useNavigate();
  const [error, setError] = useState(null);
  const [signingIn, setSigningIn] = useState(false);
  const googleClientRef = useRef(null);
  const btnContainerRef = useRef(null);

  const handleCredentialResponse = async (response) => {
    setSigningIn(true);
    setError(null);
    try {
      const user = await login(response.credential);
      // Navigate based on role and classId
      navigate(getDefaultRoute(user), { replace: true });
    } catch (err) {
      setError(err.message);
      setSigningIn(false);
    }
  };

  // Initialize GIS on mount
  useEffect(() => {
    const initGIS = () => {
      if (!window.google?.accounts?.id) {
        // GIS script not loaded yet, retry
        setTimeout(initGIS, 200);
        return;
      }

      window.google.accounts.id.initialize({
        client_id: GOOGLE_CLIENT_ID,
        callback: handleCredentialResponse,
        // hosted_domain: 'iiitn.ac.in'
      });

      const renderGoogleButton = () => {
        if (!btnContainerRef.current) return;
        
        // Calculate 70% of screen width, max width 400, min width 200
        const btnWidth = Math.max(200, Math.min(400, window.innerWidth * 0.70));
        
        btnContainerRef.current.innerHTML = ''; // clear existing button if re-rendering
        window.google.accounts.id.renderButton(btnContainerRef.current, {
          theme: 'outline',
          size: 'large',
          text: 'continue_with',
          shape: 'rectangular',
          width: btnWidth
        });
      };

      renderGoogleButton();
      
      // Re-render button on window resize to maintain 70% width
      window.addEventListener('resize', renderGoogleButton);
      
      googleClientRef.current = { cleanup: () => window.removeEventListener('resize', renderGoogleButton) };
    };

    initGIS();
    
    return () => {
      if (googleClientRef.current?.cleanup) {
        googleClientRef.current.cleanup();
      }
    };
  }, [login, navigate]);

  return (
    <div className="login-screen animate-slide-up">
      <div className="logo-container">
        <div className="logo-text">QBA</div>
      </div>
      <div className="login-content">
        <h1>Welcome to Quicktec Bus App (QBA)</h1>
        <p>Optimizing your campus commute</p>
      </div>
      <div className="login-actions">
        {error && (
          <p style={{ marginBottom: 16, textAlign: 'center', color: 'var(--color-danger)', fontSize: 14 }}>
            {error}
          </p>
        )}
        <div 
          style={{ display: signingIn ? 'none' : 'flex', justifyContent: 'center', minHeight: 44, marginBottom: 16 }}
          ref={btnContainerRef}
        ></div>
        {signingIn && (
          <button
            className="btn-google"
            disabled
            style={{ display: 'flex', alignItems: 'center', justifyContent: 'center', gap: 10, width: 280, margin: '0 auto 16px auto', borderRadius: 24 }}
          >
            <Loader2 size={20} className="spinner" />
            Signing in...
          </button>
        )}
        <p style={{ textAlign: 'center', color: 'var(--color-text-muted)', fontSize: 13 }}>
          Only @iiitn.ac.in accounts are accepted
        </p>
      </div>
    </div>
  );
};

/**
 * SettingsView — User profile and sign-out page.
 *
 * Displays the current user's name, email, and role badge.
 * The sign-out button clears the session and redirects to /login.
 */
const SettingsView = ({ user, logout }) => {
  const navigate = useNavigate();

  return (
    <div className="animate-slide-up">
      <div className="screen-header">
        <h2>Settings</h2>
        <p>Manage your account</p>
      </div>

      {/* User profile card */}
      <div className="card" style={{ display: 'flex', alignItems: 'center', gap: 16, marginBottom: 24 }}>
        {/* Avatar circle with user initial */}
        <div style={{
          width: 48, height: 48, borderRadius: '50%',
          backgroundColor: 'var(--color-primary)',
          display: 'flex', alignItems: 'center', justifyContent: 'center',
          color: '#000', fontSize: 20, fontWeight: 'bold',
        }}>
          {user.name.charAt(0)}
        </div>
        <div>
          <h3 style={{ margin: 0 }}>{user.name}</h3>
          <p style={{ margin: 0, color: 'var(--color-text-muted)', fontSize: 14 }}>{user.email}</p>
          <span className="badge" style={{ marginTop: 4, backgroundColor: 'rgba(255,255,255,0.1)' }}>
            {user.role.toUpperCase()}
          </span>
        </div>
      </div>

      {/* Role-specific settings */}
      {(user.role === 'student' || user.role === 'cr') && (
        <div style={{ marginBottom: 24 }}>
          <button
            className="btn-secondary"
            onClick={() => navigate(user.role === 'student' ? '/onboarding/student' : '/onboarding/cr')}
          >
            {user.role === 'student' ? 'Reselect Class' : 'Reselect Section'}
          </button>
        </div>
      )}

      {/* Sign out button (styled as danger) */}
      <button
        className="btn-secondary"
        onClick={logout}
        style={{ color: 'var(--color-danger)', borderColor: 'var(--color-danger)' }}
      >
        <LogOut size={18} />
        Sign Out
      </button>
    </div>
  );
};


/* ── Route Helpers ── */

/**
 * getDefaultRoute — Returns the landing page path for a given user.
 *
 * If the user has no classId and is not an admin, they are sent to
 * the class/section selection onboarding screen first.
 *
 * @param {Object|string} userOrRole — User object or role string
 * @returns {string} The default route path
 */
const getDefaultRoute = (userOrRole) => {
  // Support being called with just a role string (e.g. from index route)
  const role = typeof userOrRole === 'string' ? userOrRole : userOrRole?.role;
  const classId = typeof userOrRole === 'object' ? userOrRole?.classId : undefined;

  if (role === 'admin') return '/admin';

  // If user has no class assigned yet, send to onboarding
  if (!classId) {
    if (role === 'cr') return '/onboarding/cr';
    return '/onboarding/student';
  }

  if (role === 'cr') return '/timetable';
  return '/dashboard';
};


/* ── App Component (Route Configuration) ── */

/**
 * App — Root component. Configures all routes and guards.
 *
 * Route structure:
 *   /login       — Login screen (public)
 *   /            — Redirects to role-specific default page
 *   /dashboard   — Student/CR home (schedule submission)
 *   /timetable   — CR-only timetable editor
 *   /admin       — Admin-only analytics dashboard
 *   /settings    — User settings (all roles)
 *   /onboarding/student — Class selection for new students
 *   /onboarding/cr      — Section selection for new CRs
 *   *            — Catch-all redirect to /
 */
function App() {
  const { user, token, login, logout, updateUser, loading } = useAuth();

  return (
    <BrowserRouter>
      <Routes>
        {/* Public: Login screen (redirects if already authenticated) */}
        <Route
          path="/login"
          element={
            !user
              ? <Login login={login} />
              : <Navigate to={getDefaultRoute(user)} replace />
          }
        />

        {/* Post-login: Student class selection */}
        <Route
          path="/onboarding/student"
          element={
            user
              ? <StudentOnboarding user={user} token={token} updateUser={updateUser} logout={logout} />
              : <Navigate to="/login" replace />
          }
        />

        {/* Post-login: CR section selection */}
        <Route
          path="/onboarding/cr"
          element={
            user
              ? <CROnboarding user={user} token={token} updateUser={updateUser} logout={logout} />
              : <Navigate to="/login" replace />
          }
        />

        {/* Protected: All authenticated routes share AppLayout */}
        <Route
          path="/"
          element={
            user
              ? <AppLayout user={user} logout={logout} />
              : <Navigate to="/login" replace />
          }
        >
          {/* Index route: redirect "/" to role-specific landing page */}
          <Route index element={<Navigate to={getDefaultRoute(user)} replace />} />

          {/* Student & CR: Home / schedule submission page */}
          <Route
            path="dashboard"
            element={
              user?.role === 'student' || user?.role === 'cr'
                ? <StudentHome user={user} />
                : <Navigate to="/admin" replace />
            }
          />

          {/* CR only: Timetable editor */}
          <Route
            path="timetable"
            element={
              user?.role === 'cr'
                ? <CRTimetable />
                : <Navigate to="/dashboard" replace />
            }
          />

          {/* Admin only: Analytics dashboard */}
          <Route
            path="admin"
            element={
              user?.role === 'admin'
                ? <AdminDashboard token={token} />
                : <Navigate to="/dashboard" replace />
            }
          />

          {/* Admin only: User management */}
          <Route
            path="admin/users"
            element={
              user?.role === 'admin'
                ? <AdminUsers token={token} />
                : <Navigate to="/dashboard" replace />
            }
          />

          {/* Admin only: System settings */}
          <Route
            path="admin/settings"
            element={
              user?.role === 'admin'
                ? <AdminSettings token={token} user={user} logout={logout} />
                : <Navigate to="/dashboard" replace />
            }
          />

          {/* All roles: Settings / profile page */}
          <Route path="settings" element={<SettingsView user={user} logout={logout} />} />
        </Route>

        {/* Catch-all: unknown routes redirect to "/" */}
        <Route path="*" element={<Navigate to="/" replace />} />
      </Routes>
    </BrowserRouter>
  );
}

export default App;
