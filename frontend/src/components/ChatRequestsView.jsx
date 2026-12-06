import { useEffect, useState } from "react";
import { Briefcase, Check, Clock, Heart, MapPin, MessageCircle, Search, Send, Star, User, UserPlus, X } from "lucide-react";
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
  const svg = `<svg xmlns='http://www.w3.org/2000/svg' viewBox='0 0 120 120'><rect width='120' height='120' fill='#4f46e5'/><text x='60' y='70' text-anchor='middle' font-size='44' font-family='sans-serif' font-weight='700' fill='#fff'>${initials}</text></svg>`;
  return `data:image/svg+xml;utf8,${encodeURIComponent(svg)}`;
}

export default function ChatRequestsView({ currentUser, onRequestsCountChanged, onMatchCreated, onOpenChat, onOpenProfile }) {
  const [incoming, setIncoming] = useState([]);
  const [outgoing, setOutgoing] = useState([]);
  const [directory, setDirectory] = useState([]);
  const [search, setSearch] = useState("");
  const [loading, setLoading] = useState(true);
  const [busyId, setBusyId] = useState(null);
  const [modalTarget, setModalTarget] = useState(null);
  const [banner, setBanner] = useState("");

  async function loadData(query = search) {
    setLoading(true);
    try {
      const res = await api.getChatRequests(query);
      setIncoming(res.incoming || []);
      setOutgoing(res.outgoing || []);
      setDirectory(res.directory || []);
      onRequestsCountChanged?.(res.pending_incoming_count || 0);
    } finally {
      setLoading(false);
    }
  }

  useEffect(() => {
    if (currentUser?.profile_completed) {
      loadData("");
    } else {
      setLoading(false);
    }
  }, [currentUser?.profile_completed]);

  async function handleRespond(requestId, action, senderName) {
    setBusyId(`in-${requestId}`);
    try {
      const res = await api.respondChatRequest(requestId, action);
      if (res.status === "accepted") {
        onMatchCreated?.();
        setBanner(`Accepted chat request from ${senderName}!`);
        await loadData();
        if (res.match_id) {
          onOpenChat?.(res.match_id);
        }
      } else {
        setBanner(`Declined chat request from ${senderName}.`);
        await loadData();
      }
    } finally {
      setBusyId(null);
    }
  }

  async function handleCancel(requestId) {
    setBusyId(`out-${requestId}`);
    try {
      await api.cancelChatRequest(requestId);
      setBanner("Chat request cancelled.");
      await loadData();
    } finally {
      setBusyId(null);
    }
  }

  if (!currentUser?.profile_completed) {
    return (
      <div className="card" style={{ maxWidth: 520, margin: "32px auto", padding: 36, textAlign: "center" }}>
        <User size={38} color="#4f46e5" />
        <h2 style={{ marginBottom: 8 }}>Finish your profile first</h2>
        <p style={{ color: "var(--text-muted)", lineHeight: 1.6, marginBottom: 22 }}>
          Complete your profile before sending or accepting chat requests.
        </p>
        <button type="button" className="btn btn-primary" onClick={onOpenProfile}>
          Complete My Profile
        </button>
      </div>
    );
  }

  const pendingIncoming = incoming.filter((r) => r.status === "pending");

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

      {/* Incoming Chat Requests */}
      <section className="card" style={{ padding: 22 }}>
        <h2 style={{ margin: "0 0 4px", fontSize: "1.35rem", display: "flex", alignItems: "center", gap: 8 }}>
          <UserPlus size={20} color="#e11d48" />
          Incoming Chat Requests ({pendingIncoming.length})
        </h2>
        <p style={{ margin: "0 0 16px", fontSize: "0.88rem", color: "var(--text-muted)" }}>
          Accept a request to unlock a private real-time chat with that person
        </p>

        {loading ? (
          <p style={{ color: "var(--text-muted)" }}>Loading requests...</p>
        ) : pendingIncoming.length === 0 ? (
          <p style={{ color: "var(--text-muted)", margin: 0 }}>
            No pending incoming chat requests right now.
          </p>
        ) : (
          <div style={{ display: "grid", gap: 12 }}>
            {pendingIncoming.map((req) => (
              <div
                key={req.id}
                style={{
                  display: "flex",
                  justifyContent: "space-between",
                  alignItems: "center",
                  gap: 14,
                  padding: 14,
                  borderRadius: 14,
                  border: "1px solid var(--border)",
                  background: "#fff9fa",
                  flexWrap: "wrap",
                }}
              >
                <div style={{ display: "flex", alignItems: "center", gap: 12, flex: 1, minWidth: 240 }}>
                  <img
                    className="avatar-sm"
                    style={{ width: 52, height: 52 }}
                    src={req.sender.photo_url || fallbackAvatar(req.sender.name)}
                    alt={req.sender.name}
                  />
                  <div>
                    <div style={{ fontWeight: 700 }}>
                      {req.sender.name}, {req.sender.age}
                    </div>
                    <div style={{ fontSize: "0.82rem", color: "var(--text-muted)" }}>
                      {[req.sender.location, req.sender.occupation].filter(Boolean).join(" · ")}
                    </div>
                    {req.intro_message && (
                      <div
                        style={{
                          marginTop: 6,
                          padding: "6px 10px",
                          borderRadius: 10,
                          background: "#fff",
                          border: "1px solid var(--border)",
                          fontSize: "0.86rem",
                        }}
                      >
                        &ldquo;{req.intro_message}&rdquo;
                      </div>
                    )}
                  </div>
                </div>

                <div style={{ display: "flex", gap: 8 }}>
                  <button
                    type="button"
                    className="btn btn-ghost"
                    disabled={busyId === `in-${req.id}`}
                    onClick={() => handleRespond(req.id, "decline", req.sender.name)}
                  >
                    <X size={15} />
                    Decline
                  </button>
                  <button
                    type="button"
                    className="btn btn-primary"
                    disabled={busyId === `in-${req.id}`}
                    onClick={() => handleRespond(req.id, "accept", req.sender.name)}
                  >
                    <Check size={15} />
                    Accept &amp; Chat
                  </button>
                </div>
              </div>
            ))}
          </div>
        )}
      </section>

      {/* People Who Liked or Starred You — Available for Chat Request */}
      <section className="card" style={{ padding: 22 }}>
        <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", gap: 12, marginBottom: 16, flexWrap: "wrap" }}>
          <div>
            <h2 style={{ margin: 0, fontSize: "1.35rem" }}>People Who Liked or Starred You</h2>
            <span style={{ fontSize: "0.88rem", color: "var(--text-muted)" }}>
              Only people who gave you a Like or Star can request a chat — send a chat request to anyone below
            </span>
          </div>

          <form
            style={{ display: "flex", gap: 8 }}
            onSubmit={(e) => {
              e.preventDefault();
              loadData(search);
            }}
          >
            <input
              className="input"
              style={{ width: 230 }}
              placeholder="Search name, city, interests..."
              value={search}
              onChange={(e) => setSearch(e.target.value)}
            />
            <button type="submit" className="btn btn-secondary">
              <Search size={15} />
              Search
            </button>
          </form>
        </div>

        {loading ? (
          <p style={{ color: "var(--text-muted)" }}>Loading members...</p>
        ) : directory.length === 0 ? (
          <p style={{ color: "var(--text-muted)", margin: 0 }}>
            No one who liked or starred you matches right now. When someone gives you a Like or Star, you can request a chat with them here.
          </p>
        ) : (
          <div className="likes-grid">
            {directory.map((item) => {
              const m = item.member;
              const isStar = item.received_direction === "superlike";
              return (
                <article key={m.id} className="card profile-card" style={{ boxShadow: "none" }}>
                  <div className="profile-photo-wrap" style={{ height: 210 }}>
                    <img
                      src={m.photo_url || fallbackAvatar(m.name)}
                      alt={m.name}
                      onError={(e) => {
                        e.currentTarget.src = fallbackAvatar(m.name);
                      }}
                    />
                    <div
                      className="compat-badge"
                      style={isStar ? { background: "#eef2ff", color: "#4338ca" } : { background: "#fff1f2", color: "#be123c" }}
                    >
                      {isStar ? <Star size={12} fill="currentColor" /> : <Heart size={12} fill="currentColor" />}
                      {isStar ? "Starred You" : "Liked You"}
                    </div>
                    <div className="photo-overlay">
                      <h2 style={{ fontSize: "1.2rem" }}>
                        {m.name}, {m.age}
                      </h2>
                      <p style={{ fontSize: "0.82rem" }}>{m.occupation || m.location}</p>
                    </div>
                  </div>

                  <div className="profile-card-body" style={{ display: "flex", flexDirection: "column", flex: 1 }}>
                    <div style={{ display: "flex", gap: 10, fontSize: "0.8rem", color: "var(--text-muted)", flexWrap: "wrap" }}>
                      {m.location && (
                        <span style={{ display: "inline-flex", alignItems: "center", gap: 4 }}>
                          <MapPin size={13} />
                          {m.location}
                        </span>
                      )}
                      {m.occupation && (
                        <span style={{ display: "inline-flex", alignItems: "center", gap: 4 }}>
                          <Briefcase size={13} />
                          {m.occupation}
                        </span>
                      )}
                    </div>

                    <p style={{ margin: "8px 0 14px", fontSize: "0.88rem", lineHeight: 1.45, flex: 1 }}>
                      {m.bio || "Say hi with a chat request!"}
                    </p>

                    {item.relationship === "matched" ? (
                      <button
                        type="button"
                        className="btn btn-primary"
                        style={{ width: "100%" }}
                        onClick={() => onOpenChat?.(item.match_id)}
                      >
                        <MessageCircle size={15} />
                        Open Chat
                      </button>
                    ) : item.relationship === "incoming_pending" ? (
                      <button
                        type="button"
                        className="btn btn-primary"
                        style={{ width: "100%" }}
                        onClick={() => handleRespond(item.incoming_request_id, "accept", m.name)}
                      >
                        <Check size={15} />
                        Accept Their Request
                      </button>
                    ) : item.relationship === "outgoing_pending" ? (
                      <button
                        type="button"
                        className="btn btn-ghost"
                        style={{ width: "100%" }}
                        disabled={busyId === `out-${item.outgoing_request_id}`}
                        onClick={() => handleCancel(item.outgoing_request_id)}
                      >
                        <Clock size={15} />
                        Requested · Cancel
                      </button>
                    ) : (
                      <button
                        type="button"
                        className="btn btn-secondary"
                        style={{ width: "100%" }}
                        onClick={() => setModalTarget(m)}
                      >
                        <Send size={15} />
                        Request Chat
                      </button>
                    )}
                  </div>
                </article>
              );
            })}
          </div>
        )}
      </section>

      {/* Sent Requests History */}
      {outgoing.length > 0 && (
        <section className="card" style={{ padding: 22 }}>
          <h3 style={{ margin: "0 0 12px" }}>Sent Chat Requests ({outgoing.length})</h3>
          <div style={{ display: "grid", gap: 10 }}>
            {outgoing.map((req) => (
              <div
                key={req.id}
                style={{
                  display: "flex",
                  justifyContent: "space-between",
                  alignItems: "center",
                  gap: 12,
                  padding: "10px 14px",
                  border: "1px solid var(--border)",
                  borderRadius: 12,
                  flexWrap: "wrap",
                }}
              >
                <div style={{ display: "flex", alignItems: "center", gap: 10 }}>
                  <img
                    className="avatar-sm"
                    src={req.receiver.photo_url || fallbackAvatar(req.receiver.name)}
                    alt={req.receiver.name}
                  />
                  <div>
                    <div style={{ fontWeight: 700, fontSize: "0.92rem" }}>
                      {req.receiver.name}, {req.receiver.age}
                    </div>
                    <div style={{ fontSize: "0.8rem", color: "var(--text-muted)" }}>
                      Status: <strong>{req.status.toUpperCase()}</strong>
                      {req.intro_message ? ` · "${req.intro_message}"` : ""}
                    </div>
                  </div>
                </div>

                {req.status === "accepted" && req.match_id ? (
                  <button type="button" className="btn btn-primary" style={{ padding: "6px 12px", fontSize: "0.82rem" }} onClick={() => onOpenChat?.(req.match_id)}>
                    <MessageCircle size={14} />
                    Open Chat
                  </button>
                ) : req.status === "pending" ? (
                  <button
                    type="button"
                    className="btn btn-ghost"
                    style={{ padding: "6px 12px", fontSize: "0.82rem" }}
                    disabled={busyId === `out-${req.id}`}
                    onClick={() => handleCancel(req.id)}
                  >
                    Cancel Request
                  </button>
                ) : null}
              </div>
            ))}
          </div>
        </section>
      )}

      {modalTarget && (
        <ChatRequestModal
          targetUser={modalTarget}
          onClose={() => setModalTarget(null)}
          onSent={(res) => {
            if (res.status === "accepted" && res.match_id) {
              onMatchCreated?.();
              onOpenChat?.(res.match_id);
            } else {
              setBanner(`Chat request sent to ${modalTarget.name}!`);
              loadData();
            }
          }}
        />
      )}
    </div>
  );
}
