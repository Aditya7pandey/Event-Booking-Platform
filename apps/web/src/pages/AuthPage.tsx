import { useState } from "react";
import type { FormEvent } from "react";
import { ArrowLeft, Calendar, Eye, EyeOff, Loader2 } from "lucide-react";
import { Link, useLocation, useNavigate } from "react-router-dom";
import { authApi, getApiErrorMessage } from "../services/apiClient";
import { useAuthStore } from "../store/authStore";
import { toast } from "../store/toastStore";

interface AuthPageProps {
  mode: "login" | "register";
}

export function AuthPage({ mode }: AuthPageProps) {
  const navigate = useNavigate();
  const location = useLocation();
  const setSession = useAuthStore((state) => state.setSession);

  const [name, setName] = useState("");
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [showPassword, setShowPassword] = useState(false);
  const [errors, setErrors] = useState<Record<string, string>>({});
  const [serverError, setServerError] = useState("");
  const [submitting, setSubmitting] = useState(false);

  const isRegister = mode === "register";
  const redirectTo =
    (location.state as { from?: string } | null)?.from || "/";

  async function handleSubmit(event: FormEvent) {
    event.preventDefault();

    const nextErrors: Record<string, string> = {};
    if (isRegister && !name.trim()) nextErrors.name = "Name is required";
    if (!email.trim()) nextErrors.email = "Email is required";
    else if (!/^\S+@\S+\.\S+$/.test(email.trim())) {
      nextErrors.email = "Enter a valid email address";
    }
    if (!password) nextErrors.password = "Password is required";

    setErrors(nextErrors);
    setServerError("");
    if (Object.keys(nextErrors).length > 0) return;

    setSubmitting(true);
    try {
      const response = isRegister
        ? await authApi.register({
            name: name.trim(),
            email: email.trim(),
            password,
          })
        : await authApi.login({ email: email.trim(), password });

      setSession(response.token, response.user);
      toast.success(
        isRegister
          ? "Account created successfully!"
          : `Welcome back${response.user.name ? `, ${response.user.name}` : ""}!`,
      );

      if (redirectTo === "/" && response.user.role === "admin") {
        navigate("/admin", { replace: true });
      } else {
        navigate(redirectTo, { replace: true });
      }
    } catch (error) {
      const message = getApiErrorMessage(
        error,
        isRegister ? "Unable to create account" : "Unable to sign in",
      );
      setServerError(message);
      toast.error(message);
    } finally {
      setSubmitting(false);
    }
  }

  return (
    <main className="auth-shell">
      <div className="auth-card-wrap">
        <div className="auth-top-bar">
          <Link className="brand-mark" to="/">
            <span className="brand-icon" aria-hidden="true">
              <Calendar size={17} strokeWidth={2.2} />
            </span>
            <span>Evently</span>
          </Link>

          <Link className="btn-link-subtle" to="/">
            <ArrowLeft size={14} aria-hidden="true" />
            <span>Explore Events</span>
          </Link>
        </div>

        <section className="auth-card" aria-labelledby="auth-title">
          <div className="auth-header">
            <h1 id="auth-title">{isRegister ? "Create an account" : "Login"}</h1>
            <p className="auth-subtitle">
              {isRegister
                ? "Sign up to book event tickets and manage your bookings."
                : "Sign in to your account to book tickets and view your passes."}
            </p>
          </div>

          {serverError && (
            <div className="alert-banner" role="alert">
              {serverError}
            </div>
          )}

          <form className="auth-form" onSubmit={handleSubmit} noValidate>
            {isRegister && (
              <div className="field">
                <label htmlFor="name">Name</label>
                <input
                  id="name"
                  type="text"
                  value={name}
                  onChange={(e) => setName(e.target.value)}
                  autoComplete="name"
                  placeholder="Your full name"
                  aria-invalid={Boolean(errors.name)}
                />
                {errors.name && <span className="field-error">{errors.name}</span>}
              </div>
            )}

            <div className="field">
              <label htmlFor="email">Email</label>
              <input
                id="email"
                type="email"
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                autoComplete="email"
                placeholder="you@example.com"
                aria-invalid={Boolean(errors.email)}
              />
              {errors.email && <span className="field-error">{errors.email}</span>}
            </div>

            <div className="field">
              <label htmlFor="password">Password</label>
              <div className="password-input-wrap">
                <input
                  id="password"
                  type={showPassword ? "text" : "password"}
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                  autoComplete={isRegister ? "new-password" : "current-password"}
                  placeholder="Enter your password"
                  aria-invalid={Boolean(errors.password)}
                />
                <button
                  type="button"
                  className="password-toggle-btn"
                  aria-label={showPassword ? "Hide password" : "Show password"}
                  onClick={() => setShowPassword((prev) => !prev)}
                >
                  {showPassword ? <EyeOff size={16} /> : <Eye size={16} />}
                </button>
              </div>
              {errors.password && (
                <span className="field-error">{errors.password}</span>
              )}
            </div>

            <button
              className="btn-primary btn-full"
              type="submit"
              disabled={submitting}
            >
              {submitting && <Loader2 size={16} className="spin" aria-hidden="true" />}
              <span>{submitting ? "Please wait..." : isRegister ? "Register" : "Login"}</span>
            </button>
          </form>

          <p className="auth-switch">
            {isRegister ? (
              <>
                Already have an account? <Link to="/login" state={location.state}>Login</Link>
              </>
            ) : (
              <>
                Don&apos;t have an account?{" "}
                <Link to="/register" state={location.state}>
                  Register
                </Link>
              </>
            )}
          </p>
        </section>
      </div>
    </main>
  );
}
