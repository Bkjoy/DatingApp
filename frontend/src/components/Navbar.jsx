import { useEffect, useRef, useState } from "react";
import {
  Bell,
  ChevronDown,
  Flame,
  Heart,
  LogOut,
  Menu,
  MessageCircle,
  Sparkles,
  User,
  UserPlus,
  X,
} from "lucide-react";

function fallbackAvatar(name = "Member") {
  const initial = (name[0] || "U").toUpperCase();
  const svg = `<svg xmlns='http://www.w3.org/2000/svg' viewBox='0 0 80 80'><rect width='80' height='80' fill='#e11d48'/><text x='40' y='48' text-anchor='middle' font-size='34' font-family='sans-serif' font-weight='700' fill='#fff'>${initial}</text></svg>`;
  return `data:image/svg+xml;utf8,${encodeURIComponent(svg)}`;
}

export default function Navbar({
  user,
  siteConfig,
  activeTab,
  setActiveTab,
  matchCount,
  unreadNotifCount,
  pendingRequestCount,
  onLogout,
}) {
  const [mobileOpen, setMobileOpen] = useState(false);
  const [menuOpen, setMenuOpen] = useState(false);
  const dropdownRef = useRef(null);

  const appName = siteConfig?.app_name || "Spark";
  const tagline = siteConfig?.site_tagline;

  useEffect(() => {
    function handleOutsideClick(e) {
      if (dropdownRef.current && !dropdownRef.current.contains(e.target)) {
        setMenuOpen(false);
      }
    }
    document.addEventListener("mousedown", handleOutsideClick);
    return () => document.removeEventListener("mousedown", handleOutsideClick);
  }, []);

  function navigateTab(tab) {
    setActiveTab(tab);
    setMobileOpen(false);
    setMenuOpen(false);
  }

  const onboardingLocked = !user?.profile_completed || !user?.questionnaire_completed;

  const navItems = onboardingLocked
    ? []
    : [
        { id: "suggested", label: "Suggested", icon: Sparkles, count: 0 },
        { id: "discover", label: "Discover", icon: Heart, count: 0 },
        { id: "likes", label: "Likes", icon: Bell, count: unreadNotifCount },
        { id: "requests", label: "Requests", icon: UserPlus, count: pendingRequestCount },
        { id: "chat", label: "Matches", icon: MessageCircle, count: matchCount },
        { id: "profile", label: "Profile", icon: User, count: 0 },
      ];

  return (
    <>
    <header className="navbar">
      <div className="navbar-inner">
        <div
          className="brand"
          style={{ cursor: "pointer" }}
          onClick={() => navigateTab("discover")}
        >
          <div className="brand-icon">
            <Flame size={20} />
          </div>
          <div>
            <span>{appName}</span>
            {tagline && <span className="brand-subtitle">{tagline}</span>}
          </div>
        </div>

        <nav className="nav-tabs desktop-nav" aria-label="Main menu">
          {navItems.map((item) => {
            const Icon = item.icon;
            return (
              <button
                key={item.id}
                type="button"
                className={`nav-tab ${activeTab === item.id ? "active" : ""}`}
                onClick={() => navigateTab(item.id)}
              >
                <Icon size={16} />
                {item.label}
                {item.count > 0 && <span className="badge-count">{item.count}</span>}
              </button>
            );
          })}
        </nav>

        <div className="nav-user" ref={dropdownRef}>
          <button
            type="button"
            className="user-menu-trigger"
            onClick={() => setMenuOpen((o) => !o)}
            aria-expanded={menuOpen}
          >
            <img
              className="user-menu-avatar"
              src={user.photo_url || fallbackAvatar(user.name || user.email)}
              alt={user.name || "Account"}
            />
            <span className="desktop-nav">{user.name || "Account"}</span>
            <ChevronDown size={14} />
          </button>

          {menuOpen && (
            <div className="user-dropdown" role="menu">
              <div style={{ padding: "8px 11px", borderBottom: "1px solid var(--border)", marginBottom: 4 }}>
                <div style={{ fontWeight: 700, fontSize: "0.86rem" }}>{user.name || "New Member"}</div>
                <div style={{ fontSize: "0.75rem", color: "var(--text-muted)", wordBreak: "break-all" }}>{user.email}</div>
              </div>
              <button type="button" className="user-dropdown-item" onClick={() => navigateTab("profile")}>
                <User size={15} />
                Edit Profile
              </button>
              <button type="button" className="user-dropdown-item" onClick={() => navigateTab("likes")}>
                <Bell size={15} />
                Likes &amp; Alerts
              </button>
              <button type="button" className="user-dropdown-item" onClick={() => navigateTab("requests")}>
                <UserPlus size={15} />
                Chat Requests
              </button>
              <button
                type="button"
                className="user-dropdown-item danger"
                onClick={() => {
                  setMenuOpen(false);
                  onLogout();
                }}
              >
                <LogOut size={15} />
                Sign out
              </button>
            </div>
          )}

          <button
            type="button"
            className="btn btn-ghost mobile-menu-btn"
            aria-label="Toggle menu"
            onClick={() => setMobileOpen((o) => !o)}
          >
            {mobileOpen ? <X size={18} /> : <Menu size={18} />}
          </button>
        </div>
      </div>

        {mobileOpen && (
        <nav className="mobile-menu-drawer" aria-label="Mobile menu">
          {navItems.map((item) => {
            const Icon = item.icon;
            return (
              <button
                key={item.id}
                type="button"
                className={`nav-tab ${activeTab === item.id ? "active" : ""}`}
                style={{ justifyContent: "space-between", width: "100%" }}
                onClick={() => navigateTab(item.id)}
              >
                <span style={{ display: "inline-flex", alignItems: "center", gap: 8 }}>
                  <Icon size={16} />
                  {item.label}
                </span>
                {item.count > 0 && <span className="badge-count">{item.count}</span>}
              </button>
            );
          })}
        </nav>
      )}
    </header>

    {!onboardingLocked && (
      <nav className="mobile-bottom-nav" aria-label="Mobile bottom navigation">
        {navItems
          .filter((item) => item.id !== "profile")
          .map((item) => {
            const Icon = item.icon;
            return (
              <button
                key={item.id}
                type="button"
                className={`mobile-bottom-btn ${activeTab === item.id ? "active" : ""}`}
                onClick={() => navigateTab(item.id)}
              >
                <Icon size={20} />
                <span>{item.label}</span>
                {item.count > 0 && <span className="mobile-bottom-badge">{item.count}</span>}
              </button>
            );
          })}
      </nav>
    )}
    </>
  );
}
