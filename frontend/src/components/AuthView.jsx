import { useEffect, useState } from "react";
import { ArrowRight, Eye, EyeOff, Flame, Heart, KeyRound, Menu, MessageCircle, ShieldCheck, UserPlus, X } from "lucide-react";
import { api } from "../api";

export default function AuthView({ siteConfig, onAuthenticated }) {
  const [menuTab, setMenuTab] = useState("signin");
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);
  const [authMode, setAuthMode] = useState("login"); // "login" | "register"
  const [step, setStep] = useState("email");
  const [email, setEmail] = useState("");
  const [name, setName] = useState("");
  const [password, setPassword] = useState("");
  const [confirmPassword, setConfirmPassword] = useState("");
  const [showPassword, setShowPassword] = useState(false);
  const [code, setCode] = useState("");
  const [statusMsg, setStatusMsg] = useState("");
  const [cooldown, setCooldown] = useState(0);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState("");

  useEffect(() => {
    if (cooldown <= 0) return;
    const timer = setTimeout(() => setCooldown((c) => c - 1), 1000);
    return () => clearTimeout(timer);
  }, [cooldown]);

  const appName = siteConfig?.app_name || "Spark";
  const tagline = siteConfig?.site_tagline;
  const requireEmailVerification = Boolean(siteConfig?.require_email_verification);
  const domainHint = siteConfig?.allowed_domains?.length
    ? `you@${siteConfig.allowed_domains[0]}`
    : "you@example.com";

  async function handlePasswordAuth(e) {
    e.preventDefault();
    setError("");
    if (authMode === "register") {
      if (password.length < 6) {
        setError("Password must be at least 6 characters.");
        return;
      }
      if (password !== confirmPassword) {
        setError("Passwords do not match.");
        return;
      }
    }

    setLoading(true);
    try {
      const res =
        authMode === "register"
          ? await api.register(email, password, name)
          : await api.login(email, password);
      onAuthenticated(res);
    } catch (err) {
      setError(err.message);
    } finally {
      setLoading(false);
    }
  }

  async function handleRequestOtp(e) {
    e?.preventDefault();
    setError("");
    setStatusMsg("");
    setLoading(true);
    try {
      const res = await api.requestOtp(email);
      setEmail(res.email);
      setStatusMsg(res.message);
      setCooldown(30);
      setStep("otp");
    } catch (err) {
      setError(err.message);
    } finally {
      setLoading(false);
    }
  }

  async function handleVerifyOtp(e) {
    e.preventDefault();
    setError("");
    setLoading(true);
    try {
      const res = await api.verifyOtp(email, code);
      onAuthenticated(res);
    } catch (err) {
      setError(err.message);
    } finally {
      setLoading(false);
    }
  }

  function selectMenu(tab) {
    setMenuTab(tab);
    setMobileMenuOpen(false);
  }

  function switchAuthMode(nextMode) {
    setAuthMode(nextMode);
    setError("");
  }

  return (
    <>
      <header className="navbar">
        <div className="navbar-inner">
          <div className="brand" style={{ cursor: "pointer" }} onClick={() => selectMenu("signin")}>
            <div className="brand-icon">
              <Flame size={20} />
            </div>
            <div>
              <span>{appName}</span>
              {tagline && <span className="brand-subtitle">{tagline}</span>}
            </div>
          </div>

          <nav className="nav-tabs desktop-nav" aria-label="Menu bar">
            <button
              type="button"
              className={`nav-tab ${menuTab === "signin" ? "active" : ""}`}
              onClick={() => selectMenu("signin")}
            >
              Sign In
            </button>
            <button
              type="button"
              className={`nav-tab ${menuTab === "how" ? "active" : ""}`}
              onClick={() => selectMenu("how")}
            >
              How It Works
            </button>
            <button
              type="button"
              className={`nav-tab ${menuTab === "safety" ? "active" : ""}`}
              onClick={() => selectMenu("safety")}
            >
              Safety
            </button>
          </nav>

          <div className="nav-user">
            <button
              type="button"
              className="btn btn-ghost mobile-menu-btn"
              aria-label="Toggle menu"
              onClick={() => setMobileMenuOpen((o) => !o)}
            >
              {mobileMenuOpen ? <X size={18} /> : <Menu size={18} />}
            </button>
          </div>
        </div>

        {mobileMenuOpen && (
          <nav className="mobile-menu-drawer" aria-label="Mobile menu">
            <button type="button" className={`nav-tab ${menuTab === "signin" ? "active" : ""}`} onClick={() => selectMenu("signin")}>
              Sign In
            </button>
            <button type="button" className={`nav-tab ${menuTab === "how" ? "active" : ""}`} onClick={() => selectMenu("how")}>
              How It Works
            </button>
            <button type="button" className={`nav-tab ${menuTab === "safety" ? "active" : ""}`} onClick={() => selectMenu("safety")}>
              Safety
            </button>
          </nav>
        )}
      </header>

      <div className="auth-page">
        {menuTab === "how" ? (
          <section className="card auth-card" style={{ maxWidth: 520, width: "100%" }}>
            <h2 style={{ margin: "0 0 14px" }}>How {appName} Works</h2>
            <div style={{ display: "grid", gap: 12 }}>
              <div className="feature-item">
                <Heart size={20} color="#e11d48" />
                <div>
                  <strong>1. Create Your Profile</strong>
                  <span>Add your photo, city, interests, and answer 26 compatibility questions.</span>
                </div>
              </div>
              <div className="feature-item">
                <UserPlus size={20} color="#4f46e5" />
                <div>
                  <strong>2. Like, Star, or Request Chat</strong>
                  <span>See suggested matches, send likes or stars, and request to chat.</span>
                </div>
              </div>
              <div className="feature-item">
                <MessageCircle size={20} color="#059669" />
                <div>
                  <strong>3. Match &amp; Chat Live</strong>
                  <span>Once you match or a chat request is accepted, start messaging in real time.</span>
                </div>
              </div>
            </div>
            <button type="button" className="btn btn-primary auth-submit" style={{ marginTop: 18 }} onClick={() => selectMenu("signin")}>
              Go to Sign In
              <ArrowRight size={16} />
            </button>
          </section>
        ) : menuTab === "safety" ? (
          <section className="card auth-card" style={{ maxWidth: 520, width: "100%" }}>
            <h2 style={{ margin: "0 0 14px", display: "flex", alignItems: "center", gap: 8 }}>
              <ShieldCheck size={20} color="#059669" />
              Safety &amp; Privacy
            </h2>
            <div style={{ display: "grid", gap: 10, fontSize: "0.92rem", color: "var(--text-muted)", lineHeight: 1.55 }}>
              <p style={{ margin: 0 }}>• Members must be 18+ and sign in with their own password.</p>
              <p style={{ margin: 0 }}>• Private chats only open after mutual matching or an accepted chat request.</p>
              <p style={{ margin: 0 }}>• Block, unmatch, or report any account in one click at any time.</p>
            </div>
            <button type="button" className="btn btn-primary auth-submit" style={{ marginTop: 18 }} onClick={() => selectMenu("signin")}>
              Go to Sign In
              <ArrowRight size={16} />
            </button>
          </section>
        ) : (
          <div className="auth-shell">
            <div className="auth-brand-header">
              <div className="brand-icon auth-logo">
                <Flame size={22} />
              </div>
              <h1>{appName}</h1>
              <p>{tagline || "Meet genuine people near you."}</p>
            </div>

            <section className="card auth-card">
              {!requireEmailVerification && (
                <div className="auth-mode-tabs" role="tablist">
                  <button
                    type="button"
                    role="tab"
                    aria-selected={authMode === "login"}
                    className={`auth-mode-tab ${authMode === "login" ? "active" : ""}`}
                    onClick={() => switchAuthMode("login")}
                  >
                    Sign In
                  </button>
                  <button
                    type="button"
                    role="tab"
                    aria-selected={authMode === "register"}
                    className={`auth-mode-tab ${authMode === "register" ? "active" : ""}`}
                    onClick={() => switchAuthMode("register")}
                  >
                    Create Account
                  </button>
                </div>
              )}

              <div className="auth-card-head">
                <h2>
                  {requireEmailVerification
                    ? step === "otp"
                      ? "Enter verification code"
                      : "Sign in"
                    : authMode === "register"
                      ? "Create your account"
                      : "Welcome back"}
                </h2>
                <span>
                  {requireEmailVerification
                    ? step === "otp"
                      ? `Sent to ${email}`
                      : "Enter your email to receive a code"
                    : authMode === "register"
                      ? "Choose a password to protect your account"
                      : "Sign in with your email and password"}
                </span>
              </div>

              {error && (
                <div className="alert-error" style={{ marginTop: 14 }}>
                  {error}
                </div>
              )}

              {statusMsg && step === "otp" && (
                <div className="alert-info" style={{ marginTop: 14 }}>
                  {statusMsg}
                </div>
              )}

              {!requireEmailVerification ? (
                <form onSubmit={handlePasswordAuth} className="auth-form">
                  <label className="auth-label">
                    Email
                    <input
                      className="input"
                      type="email"
                      required
                      autoFocus
                      placeholder={domainHint}
                      value={email}
                      onChange={(e) => setEmail(e.target.value)}
                    />
                  </label>

                  {authMode === "register" && (
                    <label className="auth-label">
                      Name
                      <input
                        className="input"
                        type="text"
                        maxLength={60}
                        placeholder="Your full name"
                        value={name}
                        onChange={(e) => setName(e.target.value)}
                      />
                    </label>
                  )}

                  <label className="auth-label">
                    Password
                    <div className="password-field">
                      <input
                        className="input"
                        type={showPassword ? "text" : "password"}
                        required
                        minLength={authMode === "register" ? 6 : 1}
                        placeholder={authMode === "register" ? "Min 6 characters" : "Enter your password"}
                        value={password}
                        onChange={(e) => setPassword(e.target.value)}
                      />
                      <button
                        type="button"
                        className="password-toggle"
                        onClick={() => setShowPassword((s) => !s)}
                        aria-label={showPassword ? "Hide password" : "Show password"}
                      >
                        {showPassword ? <EyeOff size={16} /> : <Eye size={16} />}
                      </button>
                    </div>
                  </label>

                  {authMode === "register" && (
                    <label className="auth-label">
                      Confirm Password
                      <input
                        className="input"
                        type={showPassword ? "text" : "password"}
                        required
                        minLength={6}
                        placeholder="Re-enter password"
                        value={confirmPassword}
                        onChange={(e) => setConfirmPassword(e.target.value)}
                      />
                    </label>
                  )}

                  <button type="submit" className="btn btn-primary auth-submit" disabled={loading}>
                    {loading
                      ? authMode === "register"
                        ? "Creating account..."
                        : "Signing in..."
                      : authMode === "register"
                        ? "Create Account"
                        : "Sign In"}
                    <ArrowRight size={16} />
                  </button>
                </form>
              ) : step === "email" ? (
                <form onSubmit={handleRequestOtp} className="auth-form">
                  <label className="auth-label">
                    Email
                    <input
                      className="input"
                      type="email"
                      required
                      autoFocus
                      placeholder={domainHint}
                      value={email}
                      onChange={(e) => setEmail(e.target.value)}
                    />
                  </label>

                  <button type="submit" className="btn btn-primary auth-submit" disabled={loading}>
                    {loading ? "Sending code..." : "Continue"}
                    <ArrowRight size={16} />
                  </button>
                </form>
              ) : (
                <form onSubmit={handleVerifyOtp} className="auth-form">
                  <label className="auth-label">
                    6-digit code
                    <input
                      className="input"
                      style={{ letterSpacing: "0.24em", fontWeight: 700, fontSize: "1.1rem", textAlign: "center" }}
                      type="text"
                      inputMode="numeric"
                      maxLength={6}
                      required
                      autoFocus
                      placeholder="000000"
                      value={code}
                      onChange={(e) => setCode(e.target.value.replace(/\D/g, ""))}
                    />
                  </label>

                  <div style={{ display: "flex", gap: 10 }}>
                    <button
                      type="button"
                      className="btn btn-ghost"
                      onClick={() => {
                        setStep("email");
                        setCode("");
                        setStatusMsg("");
                        setError("");
                      }}
                    >
                      Back
                    </button>
                    <button type="submit" className="btn btn-primary" style={{ flex: 1 }} disabled={loading || code.length < 6}>
                      <KeyRound size={16} />
                      {loading ? "Verifying..." : "Verify"}
                    </button>
                  </div>

                  <div style={{ textAlign: "center" }}>
                    <button
                      type="button"
                      className="btn btn-ghost"
                      style={{ border: "none", fontSize: "0.82rem", padding: "4px 8px" }}
                      disabled={cooldown > 0 || loading}
                      onClick={handleRequestOtp}
                    >
                      {cooldown > 0 ? `Resend in ${cooldown}s` : "Resend code"}
                    </button>
                  </div>
                </form>
              )}

              <div className="auth-footer-note">
                <span>18+ only</span>
              </div>
            </section>
          </div>
        )}
      </div>
    </>
  );
}
