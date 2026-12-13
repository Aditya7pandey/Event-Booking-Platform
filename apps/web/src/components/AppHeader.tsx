import { useState } from "react";
import { Calendar, LogOut, Menu, Shield, User, X } from "lucide-react";
import { Link, useLocation, useNavigate } from "react-router-dom";
import { useAuthStore } from "../store/authStore";
import { toast } from "../store/toastStore";

export function AppHeader() {
  const navigate = useNavigate();
  const location = useLocation();
  const token = useAuthStore((state) => state.token);
  const user = useAuthStore((state) => state.user);
  const clearSession = useAuthStore((state) => state.clearSession);
  const [menuOpen, setMenuOpen] = useState(false);

  const isAdmin = user?.role === "admin";
  const isExploreActive =
    location.pathname === "/" ||
    location.pathname === "/events" ||
    location.pathname.startsWith("/events/");

  function handleLogout() {
    clearSession();
    setMenuOpen(false);
    toast.info("You have been logged out.");
    navigate("/login", { replace: true });
  }

  return (
    <header className="app-header">
      <div className="app-header-inner">
        <div className="app-header-left">
          <Link className="brand-mark" to="/" onClick={() => setMenuOpen(false)}>
            <span className="brand-icon" aria-hidden="true">
              <Calendar size={17} strokeWidth={2.2} />
            </span>
            <span>Evently</span>
          </Link>

          <nav className="app-nav" aria-label="Main navigation">
            <Link
              to="/"
              className={isExploreActive ? "nav-active" : undefined}
            >
              Explore Events
            </Link>

            {(!token || !isAdmin) && (
              <Link
                to="/bookings"
                className={location.pathname === "/bookings" ? "nav-active" : undefined}
              >
                My Bookings
              </Link>
            )}

            {token && isAdmin && (
              <Link
                to="/admin"
                className={location.pathname === "/admin" ? "nav-active" : undefined}
              >
                Admin
              </Link>
            )}
          </nav>
        </div>

        <div className="app-header-right">
          {token ? (
            <>
              <div className="user-pill" title={user?.email || ""}>
                <span className="user-avatar" aria-hidden="true">
                  {isAdmin ? <Shield size={13} /> : <User size={13} />}
                </span>
                <span className="user-name">{user?.name || user?.email || "Account"}</span>
                {isAdmin && <span className="user-role-tag">Admin</span>}
              </div>
              <button
                type="button"
                className="btn-secondary-sm"
                onClick={handleLogout}
              >
                <LogOut size={14} aria-hidden="true" />
                <span>Logout</span>
              </button>
            </>
          ) : (
            <>
              <Link className="btn-ghost-sm" to="/login">
                Login
              </Link>
              <Link className="btn-primary-sm" to="/register">
                Register
              </Link>
            </>
          )}
        </div>

        <button
          type="button"
          className="mobile-menu-toggle"
          aria-label={menuOpen ? "Close menu" : "Open menu"}
          aria-expanded={menuOpen}
          onClick={() => setMenuOpen((prev) => !prev)}
        >
          {menuOpen ? <X size={20} /> : <Menu size={20} />}
        </button>
      </div>

      {menuOpen && (
        <div className="mobile-drawer">
          <nav className="mobile-nav" aria-label="Mobile navigation">
            <Link
              to="/"
              className={isExploreActive ? "nav-active" : undefined}
              onClick={() => setMenuOpen(false)}
            >
              Explore Events
            </Link>

            {(!token || !isAdmin) && (
              <Link
                to="/bookings"
                className={location.pathname === "/bookings" ? "nav-active" : undefined}
                onClick={() => setMenuOpen(false)}
              >
                My Bookings
              </Link>
            )}

            {token && isAdmin && (
              <Link
                to="/admin"
                className={location.pathname === "/admin" ? "nav-active" : undefined}
                onClick={() => setMenuOpen(false)}
              >
                Admin
              </Link>
            )}
          </nav>

          <div className="mobile-auth">
            {token ? (
              <>
                <div className="mobile-user-info">
                  <User size={15} aria-hidden="true" />
                  <span>{user?.name || user?.email}</span>
                  {isAdmin && <span className="user-role-tag">Admin</span>}
                </div>
                <button
                  type="button"
                  className="btn-secondary btn-full"
                  onClick={handleLogout}
                >
                  <LogOut size={15} aria-hidden="true" />
                  <span>Logout</span>
                </button>
              </>
            ) : (
              <div className="mobile-auth-buttons">
                <Link
                  className="btn-secondary btn-full"
                  to="/login"
                  onClick={() => setMenuOpen(false)}
                >
                  Login
                </Link>
                <Link
                  className="btn-primary btn-full"
                  to="/register"
                  onClick={() => setMenuOpen(false)}
                >
                  Register
                </Link>
              </div>
            )}
          </div>
        </div>
      )}
    </header>
  );
}
