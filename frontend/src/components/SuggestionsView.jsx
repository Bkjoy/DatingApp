import { useEffect, useState } from "react";
import { Briefcase, ChevronDown, ChevronUp, Heart, MapPin, RefreshCw, Sparkles, Star, UserPlus, X } from "lucide-react";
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

export default function SuggestionsView({ onMatchCreated, onOpenChat }) {
  const [suggestions, setSuggestions] = useState([]);
  const [loading, setLoading] = useState(true);
  const [expandedId, setExpandedId] = useState(null);
  const [busyId, setBusyId] = useState(null);
  const [matchedModal, setMatchedModal] = useState(null);
  const [chatRequestTarget, setChatRequestTarget] = useState(null);
  const [banner, setBanner] = useState("");

  async function loadSuggestions() {
    setLoading(true);
    try {
      const res = await api.getSuggestions();
      setSuggestions(res.suggestions || []);
    } finally {
      setLoading(false);
    }
  }

  useEffect(() => {
    loadSuggestions();
  }, []);

  async function handleSwipe(profile, direction) {
    setBusyId(profile.id);
    try {
      const res = await api.swipe(profile.id, direction);
      if (res.matched && res.match) {
        setMatchedModal(res.match);
        onMatchCreated?.();
      } else if (direction === "like" || direction === "superlike") {
        setBanner(`Sent a ${direction === "superlike" ? "Star" : "Like"} to ${profile.name}!`);
      }
      await loadSuggestions();
    } finally {
      setBusyId(null);
    }
  }

  if (loading) {
    return (
      <div className="card" style={{ padding: 48, textAlign: "center", color: "var(--text-muted)" }}>
        Finding your highest-compatibility matches...
      </div>
    );
  }

  return (
    <div>
      <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", gap: 12, marginBottom: 20, flexWrap: "wrap" }}>
        <div>
          <h2 style={{ margin: 0, display: "flex", alignItems: "center", gap: 8, fontSize: "1.45rem" }}>
            <Sparkles size={21} color="#e11d48" />
            Suggested Matches
          </h2>
          <span style={{ fontSize: "0.88rem", color: "var(--text-muted)" }}>
            Shown when at least 30% of your 26 compatibility answers match
          </span>
        </div>

        <button type="button" className="btn btn-secondary" onClick={loadSuggestions}>
          <RefreshCw size={15} />
          Refresh Suggestions
        </button>
      </div>

      {banner && (
        <div className="alert-success" style={{ marginBottom: 16, display: "flex", justifyContent: "space-between", alignItems: "center" }}>
          <span>{banner}</span>
          <button type="button" className="btn btn-ghost" style={{ padding: 2, border: "none" }} onClick={() => setBanner("")}>
            <X size={14} />
          </button>
        </div>
      )}

      {suggestions.length === 0 ? (
        <div className="card" style={{ padding: 44, textAlign: "center" }}>
          <Sparkles size={36} color="#4f46e5" />
          <h3 style={{ marginBottom: 8 }}>No suggestions right now</h3>
          <p style={{ color: "var(--text-muted)", maxWidth: 460, margin: "0 auto" }}>
            Suggested matches appear here once at least 30% of your 26 compatibility answers match with someone.
          </p>
        </div>
      ) : (
        <div className="likes-grid">
          {suggestions.map((item) => {
            const p = item.profile;
            const isExpanded = expandedId === p.id;
            const sectionEntries = Object.entries(item.section_scores || {});

            return (
              <article key={p.id} className="card profile-card">
                <div className="profile-photo-wrap" style={{ height: 250 }}>
                  <img
                    src={p.photo_url || fallbackAvatar(p.name)}
                    alt={p.name}
                    onError={(e) => {
                      e.currentTarget.src = fallbackAvatar(p.name);
                    }}
                  />
                  <div className="compat-badge" style={{ background: "#151324", color: "#fff" }}>
                    <Sparkles size={13} color="#fb7185" />
                    {item.match_percentage}% Match
                  </div>
                  <div className="photo-overlay">
                    <h2 style={{ fontSize: "1.32rem" }}>
                      {p.name}, {p.age}
                    </h2>
                    <p style={{ fontSize: "0.84rem" }}>
                      {p.occupation || p.location}
                      {p.pronouns ? ` · ${p.pronouns}` : ""}
                    </p>
                  </div>
                </div>

                <div className="profile-card-body" style={{ display: "flex", flexDirection: "column", flex: 1 }}>
                  <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", gap: 8, flexWrap: "wrap" }}>
                    <div style={{ display: "flex", gap: 10, fontSize: "0.82rem", color: "var(--text-muted)", flexWrap: "wrap" }}>
                      {p.location && (
                        <span style={{ display: "inline-flex", alignItems: "center", gap: 4 }}>
                          <MapPin size={14} />
                          {p.location}
                        </span>
                      )}
                      {p.occupation && (
                        <span style={{ display: "inline-flex", alignItems: "center", gap: 4 }}>
                          <Briefcase size={14} />
                          {p.occupation}
                        </span>
                      )}
                    </div>

                    <span style={{ fontSize: "0.78rem", fontWeight: 700, color: "var(--secondary)" }}>
                      {item.exact_matches_count}/26 exact
                    </span>
                  </div>

                  <p style={{ margin: "10px 0 0", fontSize: "0.9rem", lineHeight: 1.5, flex: 1 }}>
                    {p.bio || "Completed compatibility profile"}
                  </p>

                  {item.matched_highlights?.length > 0 && (
                    <div className="tags-row">
                      {item.matched_highlights.map((h) => (
                        <span key={h} className="tag shared">
                          {h}
                        </span>
                      ))}
                    </div>
                  )}

                  {sectionEntries.length > 0 && (
                    <div style={{ marginTop: 12 }}>
                      <button
                        type="button"
                        className="btn btn-ghost"
                        style={{ width: "100%", padding: "6px 10px", fontSize: "0.8rem", justifyContent: "space-between" }}
                        onClick={() => setExpandedId(isExpanded ? null : p.id)}
                      >
                        <span>Why you match ({item.match_percentage}%)</span>
                        {isExpanded ? <ChevronUp size={15} /> : <ChevronDown size={15} />}
                      </button>

                      {isExpanded && (
                        <div style={{ display: "grid", gap: 8, marginTop: 10, padding: 10, borderRadius: 12, background: "var(--surface-muted)" }}>
                          {sectionEntries.map(([secName, score]) => (
                            <div key={secName}>
                              <div style={{ display: "flex", justifyContent: "space-between", fontSize: "0.76rem", fontWeight: 600 }}>
                                <span>{secName}</span>
                                <span>{score}%</span>
                              </div>
                              <div className="compat-bar-track">
                                <div className="compat-bar-fill" style={{ width: `${score}%` }} />
                              </div>
                            </div>
                          ))}
                        </div>
                      )}
                    </div>
                  )}

                  <div style={{ marginTop: 16, display: "flex", gap: 8, flexWrap: "wrap" }}>
                    {item.already_swiped ? (
                      <div
                        className="pill-verified"
                        style={{ width: "100%", justifyContent: "center", padding: "9px 12px" }}
                      >
                        {item.already_swiped === "superlike" ? "Star sent · Waiting for response" : "Like sent · Waiting for response"}
                      </div>
                    ) : (
                      <>
                        <button
                          type="button"
                          className="btn btn-ghost"
                          style={{ padding: "9px 12px" }}
                          disabled={busyId === p.id}
                          onClick={() => handleSwipe(p, "pass")}
                          title="Pass"
                        >
                          <X size={16} />
                        </button>
                        <button
                          type="button"
                          className="btn btn-secondary"
                          style={{ flex: 1 }}
                          disabled={busyId === p.id}
                          onClick={() => handleSwipe(p, "superlike")}
                        >
                          <Star size={15} />
                          Star
                        </button>
                        <button
                          type="button"
                          className="btn btn-primary"
                          style={{ flex: 1 }}
                          disabled={busyId === p.id}
                          onClick={() => handleSwipe(p, "like")}
                        >
                          <Heart size={15} fill="currentColor" />
                          Like
                        </button>
                      </>
                    )}
                    {item.liked_you && (
                      <button
                        type="button"
                        className="btn btn-secondary"
                        style={{ width: "100%" }}
                        onClick={() => setChatRequestTarget(p)}
                      >
                        <UserPlus size={15} />
                        {item.liked_you_direction === "superlike" ? "Starred you · Request Chat" : "Liked you · Request Chat"}
                      </button>
                    )}
                  </div>
                </div>
              </article>
            );
          })}
        </div>
      )}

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
                Keep Browsing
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
