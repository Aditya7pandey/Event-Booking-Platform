import { Navigate, Route, Routes } from "react-router-dom";
import "./App.css";
import { AuthPage } from "./pages/AuthPage";
import { useAuthStore } from "./store/authStore";

function Home() {
  const user = useAuthStore((state) => state.user);
  const clearSession = useAuthStore((state) => state.clearSession);

  return (
    <main className="home-page">
      <section className="home-card">
        <div className="auth-brand">Evently</div>
        <h1>{user ? `Welcome, ${user.name || user.email}` : "Welcome"}</h1>
        <p>
          {user
            ? "You are signed in."
            : "Create an account or sign in to continue."}
        </p>
        {user ? (
          <button
            className="auth-button"
            type="button"
            onClick={clearSession}
          >
            Sign out
          </button>
        ) : (
          <div className="home-actions">
            <a className="auth-button" href="/login">
              Sign in
            </a>
            <a className="secondary-button" href="/register">
              Create account
            </a>
          </div>
        )}
      </section>
    </main>
  );
}

function App() {
  return (
    <Routes>
      <Route path="/" element={<Home />} />
      <Route path="/login" element={<AuthPage mode="login" />} />
      <Route path="/register" element={<AuthPage mode="register" />} />
      <Route path="*" element={<Navigate to="/" replace />} />
    </Routes>
  );
}

export default App;
