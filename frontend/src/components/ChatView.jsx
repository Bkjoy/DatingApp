import { useEffect, useRef, useState } from "react";
import { Ban, ChevronDown, ChevronUp, Flag, Lock, MessageCircle, Send, Sparkles, UserX, Wifi } from "lucide-react";
import { api, createChatSocket } from "../api";
import ReportModal from "./ReportModal";

function avatarFallback(name = "Member") {
  const initials = (name[0] || "U").toUpperCase();
  const svg = `<svg xmlns='http://www.w3.org/2000/svg' viewBox='0 0 100 100'><rect width='100' height='100' fill='#4f46e5'/><text x='50' y='58' text-anchor='middle' font-size='42' font-family='sans-serif' font-weight='700' fill='#fff'>${initials}</text></svg>`;
  return `data:image/svg+xml;utf8,${encodeURIComponent(svg)}`;
}

function formatTime(iso) {
  if (!iso) return "";
  const date = new Date(iso.endsWith("Z") ? iso : `${iso}Z`);
  if (Number.isNaN(date.getTime())) return "";
  return date.toLocaleTimeString([], { hour: "2-digit", minute: "2-digit" });
}

export default function ChatView({ currentUser, initialMatchId = null, onMatchesUpdated }) {
  const [matches, setMatches] = useState([]);
  const [selectedMatchId, setSelectedMatchId] = useState(initialMatchId);
  const [messages, setMessages] = useState([]);
  const [compatState, setCompatState] = useState({
    compatibility_unlocked: false,
    compatibility_status: "both_needed",
    compatibility: null,
  });
  const [showBreakdown, setShowBreakdown] = useState(false);
  const [draft, setDraft] = useState("");
  const [wsStatus, setWsStatus] = useState("connecting");
  const [loadingMatches, setLoadingMatches] = useState(true);
  const [reportTarget, setReportTarget] = useState(null);
  const [banner, setBanner] = useState("");

  const socketRef = useRef(null);
  const endRef = useRef(null);

  async function refreshMatches(preferredId = null) {
    setLoadingMatches(true);
    try {
      const res = await api.listMatches();
      const list = res.matches || [];
      setMatches(list);
      onMatchesUpdated?.(list.length);

      const targetId = preferredId ?? selectedMatchId;
      if (targetId && list.some((m) => m.id === targetId)) {
        setSelectedMatchId(targetId);
      } else if (list.length > 0) {
        setSelectedMatchId(list[0].id);
      } else {
        setSelectedMatchId(null);
      }
    } finally {
      setLoadingMatches(false);
    }
  }

  async function syncMatchMessages(matchId) {
    const res = await api.getMessages(matchId);
    setMessages(res.messages || []);
    setCompatState({
      compatibility_unlocked: Boolean(res.compatibility_unlocked),
      compatibility_status: res.compatibility_status || "both_needed",
      compatibility: res.compatibility || null,
    });
    setMatches((prev) =>
      prev.map((m) =>
        m.id === matchId
          ? {
              ...m,
              compatibility_unlocked: Boolean(res.compatibility_unlocked),
              compatibility_status: res.compatibility_status || m.compatibility_status,
              compatibility: res.compatibility || null,
            }
          : m
      )
    );
  }

  useEffect(() => {
    refreshMatches(initialMatchId);
  }, [initialMatchId]);

  useEffect(() => {
    setShowBreakdown(false);
    if (!selectedMatchId) {
      setMessages([]);
      setCompatState({ compatibility_unlocked: false, compatibility_status: "both_needed", compatibility: null });
      return;
    }

    let cancelled = false;
    api.getMessages(selectedMatchId).then((res) => {
      if (!cancelled) {
        setMessages(res.messages || []);
        setCompatState({
          compatibility_unlocked: Boolean(res.compatibility_unlocked),
          compatibility_status: res.compatibility_status || "both_needed",
          compatibility: res.compatibility || null,
        });
      }
    });

    const ws = createChatSocket(
      selectedMatchId,
      (incoming, frame) => {
        setMessages((prev) => (prev.some((m) => m.id === incoming.id) ? prev : [...prev, incoming]));
        setMatches((prev) =>
          prev.map((m) => (m.id === incoming.match_id ? { ...m, last_message: incoming } : m))
        );
        if (frame?.both_messaged) {
          syncMatchMessages(selectedMatchId);
        } else {
          api.getMessages(selectedMatchId).then((res) => {
            if (!cancelled) {
              setCompatState({
                compatibility_unlocked: Boolean(res.compatibility_unlocked),
                compatibility_status: res.compatibility_status || "both_needed",
                compatibility: res.compatibility || null,
              });
            }
          });
        }
      },
      (status) => {
        if (!cancelled) setWsStatus(status);
      }
    );
    socketRef.current = ws;

    return () => {
      cancelled = true;
      ws.close();
      socketRef.current = null;
    };
  }, [selectedMatchId]);

  useEffect(() => {
    endRef.current?.scrollIntoView({ behavior: "smooth" });
  }, [messages]);

  const activeMatch = matches.find((m) => m.id === selectedMatchId) || null;

  async function handleSend(e) {
    e.preventDefault();
    const text = draft.trim();
    if (!text || !activeMatch) return;
    setDraft("");

    if (socketRef.current && socketRef.current.readyState === WebSocket.OPEN) {
      socketRef.current.send(JSON.stringify({ body: text }));
    } else {
      const res = await api.sendMessage(activeMatch.id, text);
      if (res.message) {
        setMessages((prev) => (prev.some((m) => m.id === res.message.id) ? prev : [...prev, res.message]));
      }
      setCompatState({
        compatibility_unlocked: Boolean(res.compatibility_unlocked),
        compatibility_status: res.compatibility_status || "both_needed",
        compatibility: res.compatibility || null,
      });
    }
  }

  async function handleUnmatch() {
    if (!activeMatch) return;
    await api.unmatch(activeMatch.id);
    setBanner(`Unmatched with ${activeMatch.partner.name}.`);
    await refreshMatches(null);
  }

  async function handleBlock() {
    if (!activeMatch) return;
    await api.blockUser(activeMatch.partner.id);
    setBanner(`Blocked ${activeMatch.partner.name}.`);
    await refreshMatches(null);
  }

  if (loadingMatches) {
    return (
      <div className="card" style={{ padding: 48, textAlign: "center", color: "var(--text-muted)" }}>
        Loading your matches...
      </div>
    );
  }

  if (matches.length === 0) {
    return (
      <div className="card" style={{ padding: 48, textAlign: "center", maxWidth: 480, margin: "24px auto" }}>
        <MessageCircle size={36} color="#e11d48" />
        <h3>No matches yet</h3>
        <p style={{ color: "var(--text-muted)", marginBottom: 0, lineHeight: 1.55 }}>
          Head to Discover or Suggested and like profiles you connect with. Once you match and both send a message,
          your Compatibility % unlocks!
        </p>
      </div>
    );
  }

  const compat = compatState.compatibility;
  const lockMessage =
    compatState.compatibility_status === "waiting_for_you"
      ? `Reply to ${activeMatch?.partner?.name} to unlock your Compatibility %`
      : compatState.compatibility_status === "waiting_for_partner"
        ? `Waiting for ${activeMatch?.partner?.name} to message back to unlock Compatibility %`
        : compatState.compatibility_status === "quiz_incomplete"
          ? "Complete the 26 compatibility questions to unlock Compatibility %"
          : "Both of you send a message to unlock your Compatibility %";

  return (
    <div>
      {banner && (
        <div className="alert-success" style={{ marginBottom: 14 }}>
          {banner}
        </div>
      )}

      <div className="chat-layout">
        <aside className="card matches-sidebar">
          <div style={{ padding: "14px 16px", borderBottom: "1px solid var(--border)", fontWeight: 700 }}>
            Matches ({matches.length})
          </div>
          <div className="matches-list">
            {matches.map((m) => (
              <button
                key={m.id}
                type="button"
                className={`match-row ${m.id === selectedMatchId ? "active" : ""}`}
                onClick={() => setSelectedMatchId(m.id)}
              >
                <img
                  className="avatar-sm"
                  src={m.partner.photo_url || avatarFallback(m.partner.name)}
                  alt={m.partner.name}
                />
                <div style={{ minWidth: 0, flex: 1 }}>
                  <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", gap: 6 }}>
                    <span style={{ fontWeight: 700, fontSize: "0.94rem" }}>{m.partner.name}</span>
                    {m.compatibility_unlocked && m.compatibility && (
                      <span className="pill-verified" style={{ padding: "2px 7px", fontSize: "0.7rem" }}>
                        {m.compatibility.match_percentage}%
                      </span>
                    )}
                  </div>
                  <div
                    style={{
                      fontSize: "0.8rem",
                      color: "var(--text-muted)",
                      whiteSpace: "nowrap",
                      overflow: "hidden",
                      textOverflow: "ellipsis",
                    }}
                  >
                    {m.last_message ? m.last_message.body : `${m.partner.location || "New match"}`}
                  </div>
                </div>
              </button>
            ))}
          </div>
        </aside>

        {activeMatch && (
          <section className="card chat-pane">
            <div className="chat-header">
              <div style={{ display: "flex", alignItems: "center", gap: 12 }}>
                <img
                  className="avatar-sm"
                  src={activeMatch.partner.photo_url || avatarFallback(activeMatch.partner.name)}
                  alt={activeMatch.partner.name}
                />
                <div>
                  <div style={{ fontWeight: 700 }}>
                    {activeMatch.partner.name}, {activeMatch.partner.age}
                  </div>
                  <div
                    style={{
                      fontSize: "0.8rem",
                      color: "var(--text-muted)",
                      display: "flex",
                      gap: 8,
                      alignItems: "center",
                      flexWrap: "wrap",
                    }}
                  >
                    <span>
                      {[activeMatch.partner.location, activeMatch.partner.occupation].filter(Boolean).join(" · ") || "Member"}
                    </span>
                    <span>·</span>
                    <span
                      style={{
                        display: "inline-flex",
                        alignItems: "center",
                        gap: 4,
                        color: wsStatus === "connected" ? "#059669" : "#64748b",
                      }}
                    >
                      <Wifi size={12} />
                      {wsStatus === "connected" ? "Live" : "Reconnecting"}
                    </span>
                  </div>
                </div>
              </div>

              <div style={{ display: "flex", gap: 8, flexWrap: "wrap" }}>
                <button
                  type="button"
                  className="btn btn-ghost"
                  style={{ padding: "7px 11px", fontSize: "0.82rem" }}
                  onClick={() => setReportTarget(activeMatch.partner)}
                >
                  <Flag size={14} />
                  Report
                </button>
                <button
                  type="button"
                  className="btn btn-ghost"
                  style={{ padding: "7px 11px", fontSize: "0.82rem" }}
                  onClick={handleBlock}
                >
                  <Ban size={14} />
                  Block
                </button>
                <button
                  type="button"
                  className="btn btn-danger"
                  style={{ padding: "7px 11px", fontSize: "0.82rem" }}
                  onClick={handleUnmatch}
                >
                  <UserX size={14} />
                  Unmatch
                </button>
              </div>
            </div>

            {/* Compatibility Bar (Unlocked only after liking & both messaging) */}
            <div
              style={{
                padding: "10px 16px",
                borderBottom: "1px solid var(--border)",
                background: compatState.compatibility_unlocked ? "#fff5f7" : "var(--surface-muted)",
              }}
            >
              {compatState.compatibility_unlocked && compat ? (
                <div>
                  <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", gap: 8, flexWrap: "wrap" }}>
                    <div style={{ display: "flex", alignItems: "center", gap: 8, fontSize: "0.88rem", fontWeight: 700 }}>
                      <Sparkles size={16} color="#e11d48" />
                      <span>{compat.match_percentage}% Compatible</span>
                      <span style={{ fontWeight: 500, color: "var(--text-muted)", fontSize: "0.8rem" }}>
                        · {compat.exact_matches_count}/26 answers aligned
                      </span>
                    </div>
                    <button
                      type="button"
                      className="btn btn-ghost"
                      style={{ padding: "4px 9px", fontSize: "0.78rem", background: "#fff" }}
                      onClick={() => setShowBreakdown((s) => !s)}
                    >
                      Details
                      {showBreakdown ? <ChevronUp size={14} /> : <ChevronDown size={14} />}
                    </button>
                  </div>

                  {showBreakdown && (
                    <div style={{ marginTop: 10, display: "grid", gap: 8 }}>
                      {compat.matched_highlights?.length > 0 && (
                        <div className="tags-row" style={{ marginTop: 0 }}>
                          {compat.matched_highlights.map((h) => (
                            <span key={h} className="tag shared" style={{ fontSize: "0.75rem" }}>
                              {h}
                            </span>
                          ))}
                        </div>
                      )}
                      <div className="form-grid-2" style={{ gap: 8 }}>
                        {Object.entries(compat.section_scores || {}).map(([sec, score]) => (
                          <div key={sec}>
                            <div style={{ display: "flex", justifyContent: "space-between", fontSize: "0.74rem", fontWeight: 600 }}>
                              <span>{sec}</span>
                              <span>{score}%</span>
                            </div>
                            <div className="compat-bar-track">
                              <div className="compat-bar-fill" style={{ width: `${score}%` }} />
                            </div>
                          </div>
                        ))}
                      </div>
                    </div>
                  )}
                </div>
              ) : (
                <div style={{ display: "flex", alignItems: "center", gap: 7, fontSize: "0.82rem", color: "var(--text-muted)", fontWeight: 600 }}>
                  <Lock size={14} />
                  <span>{lockMessage}</span>
                </div>
              )}
            </div>

            <div className="chat-messages">
              {messages.length === 0 ? (
                <div style={{ textAlign: "center", color: "var(--text-muted)", margin: "auto 0", fontSize: "0.9rem" }}>
                  You matched with {activeMatch.partner.name}! Say hello and break the ice.
                </div>
              ) : (
                messages.map((msg) => {
                  const mine = msg.sender_id === currentUser.id;
                  return (
                    <div key={msg.id} className={`msg-wrap ${mine ? "mine" : "theirs"}`}>
                      <div className="msg-bubble">{msg.body}</div>
                      <span className="msg-time">{formatTime(msg.created_at)}</span>
                    </div>
                  );
                })
              )}
              <div ref={endRef} />
            </div>

            <form className="chat-input-bar" onSubmit={handleSend}>
              <input
                className="input"
                placeholder={`Message ${activeMatch.partner.name}...`}
                value={draft}
                onChange={(e) => setDraft(e.target.value)}
              />
              <button type="submit" className="btn btn-primary" disabled={!draft.trim()}>
                <Send size={16} />
                Send
              </button>
            </form>
          </section>
        )}
      </div>

      {reportTarget && (
        <ReportModal
          targetUser={reportTarget}
          matchId={activeMatch?.id ?? null}
          onClose={() => setReportTarget(null)}
          onSubmitted={() => setBanner(`Safety report submitted for ${reportTarget.name}.`)}
        />
      )}
    </div>
  );
}
