import { useEffect, useState } from "react";
import { Bell, Briefcase, CheckCheck, Heart, MapPin, MessageCircle, Send, Sparkles, Star, UserPlus, X } from "lucide-react";
import { api } from "../api";
import ChatRequestModal from "./ChatRequestModal";

function fallbackAvatar(name = "Member") {
  const initials =
    name
      .split(" ")
      .filter(Boolean)
      .map((p) => p[0])
      .join("")
      .slice(0, 2)
      .toUpperCase() || "U";
  const svg = `<svg xmlns='http://www.w3.org/2000/svg' viewBox='0 0 300 300'><defs><linearGradient id='g' x1='0' y1='0' x2='1' y2='1'><stop offset='0%' stop-color='#e11d48'/><stop offset='100%' stop-color='#4f46e5'/></linearGradient></defs><rect width='300' height='300' fill='url(#g)'/><text x='150' y='162' text-anchor='middle' font-size='72' font-family='sans-serif' font-weight='700' fill='#ffffff'>${initials}</text></svg>`;
  return `data:image/svg+xml;utf8,${encodeURIComponent(svg)}`;
}

function formatDateTime(iso) {
  if (!iso) return "";
  const date = new Date(iso.endsWith("Z") ? iso : `${iso}Z`);
  if (Number.isNaN(date.getTime())) return "";
  return date.toLocaleString([], { month: "short", day: "numeric", hour: "2-digit", minute: "2-digit" });
}

export default function LikesView({ onNotificationsRead, onMatchCreated, onOpenChat }) {
  const [likes, setLikes] = useState([]);
  const [notifications, setNotifications] = useState([]);
  const [loading, setLoading] = useState(true);
  const [busyId, setBusyId] = useState(null);
  const [matchedModal, setMatchedModal] = useState(null);
  const [chatRequestTarget, setChatRequestTarget] = useState(null);
  const [banner, setBanner] = useState("");

  async function loadAll() {
    setLoading(true);
    try {
      const [likesRes, notifRes] = await Promise.all([api.getLikesReceived(), api.getNotifications()]);
      setLikes(likesRes.likes || []);
      setNotifications(notifRes.notifications || []);
      if ((notifRes.unread_count || 0) > 0) {
        await api.markNotificationsRead();
        onNotificationsRead?.();
      }
    } finally {
      setLoading(false);
    }
  }

  useEffect(() => {
    loadAll();
  }, []);

  async function handleRespond(sender, direction) {
    setBusyId(sender.id);
    try {
      const res = await api.swipe(sender.id, direction);
      if (res.matched && res.match) {
        setMatchedModal(res.match);
        onMatchCreated?.();
      }
      await loadAll();
    } finally {
      setBusyId(null);
    }
  }

  async function handleMarkAllRead() {
    await api.markNotificationsRead();
    onNotificationsRead?.();
    setNotifications((prev) => prev.map((n) => ({ ...n, is_read: true })));
  }

  if (loading) {
    return (
      <div className="card" style={{ padding: 48, textAlign: "center", color: "var(--text-muted)" }}>
        Loading who liked and starred you...
      </div>
    );
  }

  return (
    <div style={{ display: "grid", gap: 24 }}>
      {banner && (
        <div className="alert-success" style={{ display: "flex", justifyContent: "space-between", alignItems: "center" }}>
          <span>{banner}</span>
          <button type="button" className="btn btn-ghost" style={{ padding: 2, border: "none" }} onClick={() => setBanner("")}>
            <X size={14} />
          </button>
        </div>
      )}
      <section className="card" style={{ padding: 22 }}>
        <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", gap: 10, marginBottom: 14, flexWrap: "wrap" }}>
          <div>
            <h2 style={{ margin: 0, display: "flex", alignItems: "center", gap: 8, fontSize: "1.35rem" }}>
              <Bell size={20} color="#e11d48" />
              Notifications
            </h2>
            <span style={{ fontSize: "0.86rem", color: "var(--text-muted)" }}>
              See everyone who liked you, sent a star, or matched with you
            </span>
          </div>

          {notifications.some((n) => !n.is_read) && (
            <button type="button" className="btn btn-secondary" onClick={handleMarkAllRead}>
              <CheckCheck size={15} />
              Mark all read
            </button>
          )}
        </div>

        {notifications.length === 0 ? (
          <p style={{ color: "var(--text-muted)", margin: 0 }}>
            No notifications yet. When someone likes or stars your profile, you&apos;ll see them right here.
          </p>
        ) : (
          <div style={{ display: "grid", gap: 10 }}>
            {notifications.slice(0, 10).map((n) => {
              const isStar = n.kind === "superlike";
              const isMatch = n.kind === "match";
              const isChatReq = n.kind === "chat_request";
              const isChatAccepted = n.kind === "chat_accepted";
              return (
                <div
                  key={n.id}
                  style={{
                    display: "flex",
                    alignItems: "center",
                    justifyContent: "space-between",
                    gap: 12,
                    padding: "10px 14px",
                    borderRadius: 14,
                    border: "1px solid var(--border)",
                    background: n.is_read ? "#fff" : "#fff5f7",
                    flexWrap: "wrap",
                  }}
                >
                  <div style={{ display: "flex", alignItems: "center", gap: 12 }}>
                    <img
                      className="avatar-sm"
                      src={n.actor.photo_url || fallbackAvatar(n.actor.name)}
                      alt={n.actor.name}
                    />
                    <div>
                      <div style={{ fontWeight: 700, fontSize: "0.94rem", display: "flex", alignItems: "center", gap: 7, flexWrap: "wrap" }}>
                        <span>
                          {n.actor.name}, {n.actor.age}
                        </span>
                        {isStar ? (
                          <span className="like-badge-star">
                            <Star size={12} fill="currentColor" />
                            Sent you a Star
                          </span>
                        ) : isMatch ? (
                          <span className="pill-verified">
                            <Sparkles size={12} />
                            Matched with you
                          </span>
                        ) : isChatReq ? (
                          <span className="like-badge-star">
                            <UserPlus size={12} />
                            Sent you a Chat Request
                          </span>
                        ) : isChatAccepted ? (
                          <span className="pill-verified">
                            <MessageCircle size={12} />
                            Accepted your Chat Request
                          </span>
                        ) : (
                          <span className="like-badge-heart">
                            <Heart size={12} fill="currentColor" />
                            Liked your profile
                          </span>
                        )}
                      </div>
                      <div style={{ fontSize: "0.8rem", color: "var(--text-muted)" }}>
                        {[n.actor.location, n.actor.occupation].filter(Boolean).join(" · ")} · {formatDateTime(n.created_at)}
                      </div>
                    </div>
                  </div>
                </div>
              );
            })}
          </div>
        )}
      </section>

      <section>
        <div style={{ marginBottom: 14 }}>
          <h2 style={{ margin: 0, fontSize: "1.35rem" }}>People Who Liked or Starred You ({likes.length})</h2>
          <span style={{ fontSize: "0.88rem", color: "var(--text-muted)" }}>
            Starred profiles appear at the top — like someone back to start chatting immediately
          </span>
        </div>

        {likes.length === 0 ? (
          <div className="card" style={{ padding: 40, textAlign: "center", color: "var(--text-muted)" }}>
            Nobody has liked or starred your profile yet. Check back soon!
          </div>
        ) : (
          <div className="likes-grid">
            {likes.map((item) => {
              const s = item.sender;
              const isStar = item.direction === "superlike";
              return (
                <article key={s.id} className="card profile-card">
                  <div className="profile-photo-wrap" style={{ height: 240 }}>
                    <img
                      src={s.photo_url || fallbackAvatar(s.name)}
                      alt={s.name}
                      onError={(e) => {
                        e.currentTarget.src = fallbackAvatar(s.name);
                      }}
                    />
                    <div className="compat-badge" style={isStar ? { background: "#eef2ff", color: "#4338ca" } : { background: "#fff1f2", color: "#be123c" }}>
                      {isStar ? <Star size={13} fill="currentColor" /> : <Heart size={13} fill="currentColor" />}
                      {isStar ? "Starred You" : "Liked You"}
                    </div>
                    <div className="photo-overlay">
                      <h2 style={{ fontSize: "1.28rem" }}>
                        {s.name}, {s.age}
                      </h2>
                      <p style={{ fontSize: "0.84rem" }}>
                        {s.occupation || s.location}
                        {s.pronouns ? ` · ${s.pronouns}` : ""}
                      </p>
                    </div>
                  </div>

                  <div className="profile-card-body" style={{ display: "flex", flexDirection: "column", flex: 1 }}>
                    <div style={{ display: "flex", gap: 10, fontSize: "0.8rem", color: "var(--text-muted)", flexWrap: "wrap" }}>
                      {s.location && (
                        <span style={{ display: "inline-flex", alignItems: "center", gap: 4 }}>
                          <MapPin size={14} />
                          {s.location}
                        </span>
                      )}
                      {s.occupation && (
                        <span style={{ display: "inline-flex", alignItems: "center", gap: 4 }}>
                          <Briefcase size={14} />
                          {s.occupation}
                        </span>
                      )}
                    </div>

                    <p style={{ margin: "10px 0 0", fontSize: "0.9rem", lineHeight: 1.5, flex: 1 }}>
                      {s.bio || "Interested in getting to know you!"}
                    </p>

                    {s.interests?.length > 0 && (
                      <div className="tags-row">
                        {s.interests.slice(0, 4).map((tag) => (
                          <span key={tag} className="tag">
                            {tag}
                          </span>
                        ))}
                      </div>
                    )}

                    <div style={{ marginTop: 16, display: "flex", gap: 8, flexWrap: "wrap" }}>
                      {item.status === "matched" ? (
                        <button
                          type="button"
                          className="btn btn-primary"
                          style={{ width: "100%" }}
                          onClick={() => onOpenChat?.(item.match_id)}
                        >
                          <MessageCircle size={15} />
                          Matched · Open Chat
                        </button>
                      ) : item.status === "passed" ? (
                        <>
                          <button
                            type="button"
                            className="btn btn-secondary"
                            style={{ flex: 1 }}
                            disabled={busyId === s.id}
                            onClick={() => handleRespond(s, "like")}
                          >
                            <Heart size={15} />
                            Like Back
                          </button>
                          <button
                            type="button"
                            className="btn btn-ghost"
                            style={{ flex: 1 }}
                            onClick={() => setChatRequestTarget(s)}
                          >
                            <Send size={15} />
                            Request Chat
                          </button>
                        </>
                      ) : (
                        <>
                          <button
                            type="button"
                            className="btn btn-ghost"
                            style={{ padding: "10px 12px" }}
                            disabled={busyId === s.id}
                            onClick={() => handleRespond(s, "pass")}
                            title="Pass"
                          >
                            <X size={15} />
                          </button>
                          <button
                            type="button"
                            className="btn btn-secondary"
                            style={{ flex: 1 }}
                            onClick={() => setChatRequestTarget(s)}
                          >
                            <Send size={15} />
                            Request Chat
                          </button>
                          <button
                            type="button"
                            className="btn btn-primary"
                            style={{ flex: 1 }}
                            disabled={busyId === s.id}
                            onClick={() => handleRespond(s, "like")}
                          >
                            <Heart size={15} fill="currentColor" />
                            Like Back
                          </button>
                        </>
                      )}
                    </div>
                  </div>
                </article>
              );
            })}
          </div>
        )}
      </section>

      {matchedModal && (
        <div className="modal-backdrop" role="dialog" aria-modal="true">
          <div className="card modal-card" style={{ textAlign: "center" }}>
            <div
              style={{
                width: 64,
                height: 64,
                borderRadius: "50%",
                margin: "0 auto 12px",
                background: "linear-gradient(135deg, var(--primary), var(--secondary))",
                color: "#fff",
                display: "grid",
                placeItems: "center",
              }}
            >
              <Heart size={30} fill="currentColor" />
            </div>
            <h2 style={{ margin: "0 0 8px" }}>It&apos;s a Match!</h2>
            <p style={{ margin: "0 0 20px", color: "var(--text-muted)" }}>
              You and <strong>{matchedModal.partner.name}</strong> liked each other. Start chatting now!
            </p>
            <div style={{ display: "flex", gap: 10, justifyContent: "center" }}>
              <button type="button" className="btn btn-secondary" onClick={() => setMatchedModal(null)}>
                Stay Here
              </button>
              <button
                type="button"
                className="btn btn-primary"
                onClick={() => {
                  const id = matchedModal.id;
                  setMatchedModal(null);
                  onOpenChat?.(id);
                }}
              >
                Send a Message
              </button>
            </div>
          </div>
        </div>
      )}
      {chatRequestTarget && (
        <ChatRequestModal
          targetUser={chatRequestTarget}
          onClose={() => setChatRequestTarget(null)}
          onSent={(res) => {
            if (res.status === "accepted" && res.match_id) {
              onMatchCreated?.();
              onOpenChat?.(res.match_id);
            } else {
              setBanner(`Chat request sent to ${chatRequestTarget.name}!`);
            }
          }}
        />
      )}
    </div>
  );
}
