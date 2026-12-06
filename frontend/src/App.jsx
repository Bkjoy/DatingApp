import { useEffect, useState } from "react";
import { Heart, MessageCircle, Sparkles, Star, UserPlus, X } from "lucide-react";
import { api, createNotificationSocket, getToken, setToken } from "./api";
import AuthView from "./components/AuthView";
import ChatRequestsView from "./components/ChatRequestsView";
import ChatView from "./components/ChatView";
import DiscoverView from "./components/DiscoverView";
import LikesView from "./components/LikesView";
import Navbar from "./components/Navbar";
import OwnerPortal from "./components/OwnerPortal";
import ProfileView from "./components/ProfileView";
import QuestionnaireView from "./components/QuestionnaireView";
import SuggestionsView from "./components/SuggestionsView";

function isAdminRoute() {
  return window.location.pathname === "/admin" || window.location.hash === "#/admin";
}

function toastAvatarFallback(name = "Member") {
  const initial = (name[0] || "U").toUpperCase();
  const svg = `<svg xmlns='http://www.w3.org/2000/svg' viewBox='0 0 100 100'><rect width='100' height='100' fill='#e11d48'/><text x='50' y='58' text-anchor='middle' font-size='42' font-family='sans-serif' font-weight='700' fill='#fff'>${initial}</text></svg>`;
  return `data:image/svg+xml;utf8,${encodeURIComponent(svg)}`;
}

function defaultTabForUser(u) {
  if (!u.profile_completed) return "profile";
  if (!u.questionnaire_completed) return "questionnaire";
  return "suggested";
}

export default function App() {
  const [siteConfig, setSiteConfig] = useState({
    app_name: "Spark",
    site_tagline: "",
    require_email_verification: false,
  });
  const [ownerRoute, setOwnerRoute] = useState(isAdminRoute);
  const [user, setUser] = useState(null);
  const [booting, setBooting] = useState(true);
  const [activeTab, setActiveTab] = useState("suggested");
  const [matchCount, setMatchCount] = useState(0);
  const [unreadNotifCount, setUnreadNotifCount] = useState(0);
  const [pendingRequestCount, setPendingRequestCount] = useState(0);
  const [toasts, setToasts] = useState([]);
  const [chatMatchId, setChatMatchId] = useState(null);

  function goToRoute(path) {
    window.history.pushState({}, "", path);
    setOwnerRoute(path === "/admin");
  }

  async function refreshMatchCount() {
    try {
      const res = await api.listMatches();
      setMatchCount((res.matches || []).length);
    } catch {
      // ignore if unauthenticated
    }
  }

  async function refreshNotificationCount() {
    try {
      const res = await api.getNotifications();
      setUnreadNotifCount(res.unread_count || 0);
    } catch {
      // ignore
    }
  }

  async function refreshRequestCount() {
    try {
      const res = await api.getChatRequests();
      setPendingRequestCount(res.pending_incoming_count || 0);
    } catch {
      // ignore
    }
  }

  function applySiteConfig(cfg) {
    if (!cfg) return;
    setSiteConfig(cfg);
    document.title = cfg.site_tagline ? `${cfg.app_name} — ${cfg.site_tagline}` : `${cfg.app_name} — Meet People Near You`;
  }

  useEffect(() => {
    const onPopState = () => setOwnerRoute(isAdminRoute());
    window.addEventListener("popstate", onPopState);
    return () => window.removeEventListener("popstate", onPopState);
  }, []);

  useEffect(() => {
    api
      .getConfig()
      .then(applySiteConfig)
      .catch(() => {});

    const token = getToken();
    if (!token) {
      setBooting(false);
      return;
    }

    api
      .getMe()
      .then((res) => {
        setUser(res.user);
        setActiveTab(defaultTabForUser(res.user));
        refreshMatchCount();
        refreshNotificationCount();
        refreshRequestCount();
      })
      .catch(() => {
        setToken("");
      })
      .finally(() => setBooting(false));
  }, []);

  useEffect(() => {
    if (!user || ownerRoute) return undefined;

    const ws = createNotificationSocket((notif) => {
      setUnreadNotifCount((c) => c + 1);
      if (notif.kind === "match" || notif.kind === "chat_accepted") {
        refreshMatchCount();
      }
      if (notif.kind === "chat_request") {
        refreshRequestCount();
      }
      const toastId = `${notif.id}-${Date.now()}`;
      setToasts((prev) => [{ ...notif, toastId }, ...prev].slice(0, 3));
      setTimeout(() => {
        setToasts((prev) => prev.filter((t) => t.toastId !== toastId));
      }, 7000);
    });

    return () => {
      ws?.close();
    };
  }, [user?.id, ownerRoute]);

  function handleAuthenticated({ token, user: authedUser }) {
    setToken(token);
    setUser(authedUser);
    setActiveTab(defaultTabForUser(authedUser));
    refreshMatchCount();
    refreshNotificationCount();
    refreshRequestCount();
  }

  async function handleLogout() {
    try {
      await api.logout();
    } catch {
      // ignore
    }
    setToken("");
    setUser(null);
    setMatchCount(0);
    setUnreadNotifCount(0);
    setPendingRequestCount(0);
    setToasts([]);
    setChatMatchId(null);
  }

  if (ownerRoute) {
    return (
      <OwnerPortal
        onBackToSite={() => goToRoute("/")}
        onSiteSettingsChanged={applySiteConfig}
      />
    );
  }

  if (booting) {
    return (
      <div className="app-shell" style={{ display: "grid", placeItems: "center" }}>
        <div style={{ color: "var(--text-muted)", fontWeight: 600 }}>Loading {siteConfig.app_name}...</div>
      </div>
    );
  }

  if (!user) {
    return (
      <div className="app-shell">
        <AuthView
          siteConfig={siteConfig}
          onAuthenticated={handleAuthenticated}
        />
      </div>
    );
  }

  const mustCompleteProfile = !user.profile_completed;
  const mustCompleteQuiz = user.profile_completed && !user.questionnaire_completed;

  return (
    <div className="app-shell">
      <Navbar
        user={user}
        siteConfig={siteConfig}
        activeTab={activeTab}
        setActiveTab={setActiveTab}
        matchCount={matchCount}
        unreadNotifCount={unreadNotifCount}
        pendingRequestCount={pendingRequestCount}
        onLogout={handleLogout}
      />

      {toasts.length > 0 && (
        <div className="toast-container" aria-live="polite">
          {toasts.map((t) => {
            const isStar = t.kind === "superlike";
            const isMatch = t.kind === "match";
            const isChatReq = t.kind === "chat_request";
            const isChatAccepted = t.kind === "chat_accepted";

            const subText = isStar
              ? "Sent you a Star!"
              : isMatch
                ? "Matched with you!"
                : isChatReq
                  ? "Sent you a chat request!"
                  : isChatAccepted
                    ? "Accepted your chat request!"
                    : "Liked your profile";

            const targetTab = isChatReq ? "requests" : isChatAccepted ? "chat" : "likes";

            return (
              <div key={t.toastId} className="toast-card">
                <img
                  className="avatar-sm"
                  src={t.actor?.photo_url || toastAvatarFallback(t.actor?.name)}
                  alt={t.actor?.name || "Member"}
                />
                <div style={{ flex: 1, minWidth: 0 }}>
                  <div style={{ fontWeight: 700, fontSize: "0.9rem", display: "flex", alignItems: "center", gap: 6 }}>
                    {isStar ? (
                      <Star size={14} color="#4f46e5" fill="#4f46e5" />
                    ) : isMatch ? (
                      <Sparkles size={14} color="#059669" />
                    ) : isChatReq ? (
                      <UserPlus size={14} color="#4f46e5" />
                    ) : isChatAccepted ? (
                      <MessageCircle size={14} color="#059669" />
                    ) : (
                      <Heart size={14} color="#e11d48" fill="#e11d48" />
                    )}
                    <span>{t.actor?.name || "Someone"}</span>
                  </div>
                  <div style={{ fontSize: "0.8rem", color: "var(--text-muted)" }}>{subText}</div>
                </div>
                <button
                  type="button"
                  className="btn btn-secondary"
                  style={{ padding: "5px 10px", fontSize: "0.78rem" }}
                  onClick={() => {
                    setToasts((prev) => prev.filter((item) => item.toastId !== t.toastId));
                    setActiveTab(targetTab);
                  }}
                >
                  View
                </button>
                <button
                  type="button"
                  className="btn btn-ghost"
                  style={{ padding: 4, border: "none" }}
                  onClick={() => setToasts((prev) => prev.filter((item) => item.toastId !== t.toastId))}
                  aria-label="Dismiss notification"
                >
                  <X size={14} />
                </button>
              </div>
            );
          })}
        </div>
      )}

      <main className="main-content">
        {mustCompleteProfile ? (
          <ProfileView
            user={user}
            onUserUpdated={(updated) => {
              setUser(updated);
              if (!updated.questionnaire_completed) {
                setActiveTab("questionnaire");
              }
            }}
          />
        ) : mustCompleteQuiz ? (
          <QuestionnaireView
            user={user}
            mandatory
            onCompleted={(updated) => {
              setUser(updated);
              setActiveTab("suggested");
            }}
          />
        ) : (
          <>
            {activeTab === "suggested" && (
              <SuggestionsView
                onMatchCreated={refreshMatchCount}
                onOpenChat={(matchId) => {
                  setChatMatchId(matchId ?? null);
                  setActiveTab("chat");
                }}
              />
            )}
            {activeTab === "discover" && (
              <DiscoverView
                currentUser={user}
                onMatchCreated={refreshMatchCount}
                onOpenProfile={() => setActiveTab("profile")}
                onOpenLikes={() => setActiveTab("likes")}
                onOpenChat={(matchId) => {
                  setChatMatchId(matchId ?? null);
                  setActiveTab("chat");
                }}
              />
            )}
            {activeTab === "likes" && (
              <LikesView
                onNotificationsRead={() => setUnreadNotifCount(0)}
                onMatchCreated={refreshMatchCount}
                onOpenChat={(matchId) => {
                  setChatMatchId(matchId ?? null);
                  setActiveTab("chat");
                }}
              />
            )}
            {activeTab === "requests" && (
              <ChatRequestsView
                currentUser={user}
                onRequestsCountChanged={setPendingRequestCount}
                onMatchCreated={refreshMatchCount}
                onOpenProfile={() => setActiveTab("profile")}
                onOpenChat={(matchId) => {
                  setChatMatchId(matchId ?? null);
                  setActiveTab("chat");
                }}
              />
            )}
            {activeTab === "chat" && (
              <ChatView
                currentUser={user}
                initialMatchId={chatMatchId}
                onMatchesUpdated={setMatchCount}
              />
            )}
            {activeTab === "profile" && (
              <ProfileView
                user={user}
                onUserUpdated={setUser}
                onGoDiscover={() => setActiveTab("suggested")}
                onOpenQuestionnaire={() => setActiveTab("questionnaire")}
              />
            )}
            {activeTab === "questionnaire" && (
              <QuestionnaireView
                user={user}
                onCompleted={(updated) => {
                  setUser(updated);
                  setActiveTab("suggested");
                }}
                onBackToProfile={() => setActiveTab("profile")}
              />
            )}
          </>
        )}
      </main>
    </div>
  );
}
