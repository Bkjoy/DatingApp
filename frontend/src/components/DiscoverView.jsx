import { useEffect, useState } from "react";
import { Ban, Briefcase, Flag, Heart, MapPin, RotateCcw, Search, Sparkles, Star, User, UserPlus, X } from "lucide-react";
import { api } from "../api";
import ChatRequestModal from "./ChatRequestModal";
import ReportModal from "./ReportModal";

function fallbackAvatar(name = "Member") {
  const initials =
    name
      .split(" ")
      .filter(Boolean)
      .map((p) => p[0])
      .join("")
      .slice(0, 2)
      .toUpperCase() || "U";
  const svg = `<svg xmlns='http://www.w3.org/2000/svg' viewBox='0 0 400 400'><defs><linearGradient id='g' x1='0' y1='0' x2='1' y2='1'><stop offset='0%' stop-color='#e11d48'/><stop offset='100%' stop-color='#4f46e5'/></linearGradient></defs><rect width='400' height='400' fill='url(#g)'/><text x='200' y='215' text-anchor='middle' font-size='88' font-family='sans-serif' font-weight='700' fill='#ffffff'>${initials}</text></svg>`;
  return `data:image/svg+xml;utf8,${encodeURIComponent(svg)}`;
}

export default function DiscoverView({ currentUser, onMatchCreated, onOpenChat, onOpenProfile, onOpenLikes }) {
  const [profiles, setProfiles] = useState([]);
  const [locations, setLocations] = useState([]);
  const [likesCount, setLikesCount] = useState(0);
  const [location, setLocation] = useState("all");
  const [ageRange, setAgeRange] = useState("all");
  const [search, setSearch] = useState("");
  const [loading, setLoading] = useState(true);
  const [swiping, setSwiping] = useState(false);
  const [matchedModal, setMatchedModal] = useState(null);
  const [reportTarget, setReportTarget] = useState(null);
  const [chatRequestTarget, setChatRequestTarget] = useState(null);
  const [banner, setBanner] = useState("");

  function parseAgeRange(rangeVal) {
    if (rangeVal === "18-24") return [18, 24];
    if (rangeVal === "25-32") return [25, 32];
    if (rangeVal === "33-45") return [33, 45];
    if (rangeVal === "46+") return [46, ""];
    return ["", ""];
  }

  async function loadDeck(nextLocation = location, nextAgeRange = ageRange, nextSearch = search) {
    setLoading(true);
    const [minAge, maxAge] = parseAgeRange(nextAgeRange);
    try {
      const res = await api.discover(nextLocation, minAge, maxAge, nextSearch);
      setProfiles(res.profiles || []);
      setLocations(res.locations || []);
      setLikesCount(res.likes_received_count || 0);
    } finally {
      setLoading(false);
    }
  }

  useEffect(() => {
    if (currentUser?.profile_completed) {
      loadDeck();
    } else {
      setLoading(false);
    }
  }, [currentUser?.profile_completed]);

  async function handleSwipe(direction) {
    if (!profiles.length || swiping) return;
    const current = profiles[0];
    setSwiping(true);
    try {
      const res = await api.swipe(current.id, direction);
      setProfiles((prev) => prev.slice(1));
      if (res.matched && res.match) {
        setMatchedModal(res.match);
        onMatchCreated?.();
      }
    } finally {
      setSwiping(false);
    }
  }

  async function handleBlock(user) {
    await api.blockUser(user.id);
    setProfiles((prev) => prev.filter((p) => p.id !== user.id));
    setBanner(`Blocked ${user.name}. They will no longer see your profile.`);
  }

  async function handleResetPasses() {
    await api.resetPasses();
    await loadDeck();
  }

  function handleFilterSubmit(e) {
    e.preventDefault();
    loadDeck(location, ageRange, search);
  }

  if (!currentUser?.profile_completed) {
    return (
      <div className="card" style={{ maxWidth: 520, margin: "32px auto", padding: 36, textAlign: "center" }}>
        <User size={38} color="#e11d48" />
        <h2 style={{ marginBottom: 8 }}>Finish your profile first</h2>
        <p style={{ color: "var(--text-muted)", lineHeight: 1.6, marginBottom: 22 }}>
          Add your name, city, and bio so people know who you are before you start discovering matches.
        </p>
        <button type="button" className="btn btn-primary" onClick={onOpenProfile}>
          Complete My Profile
        </button>
      </div>
    );
  }

  const active = profiles[0];

  return (
    <div>
      <form className="discover-toolbar" onSubmit={handleFilterSubmit}>
        <div>
          <div style={{ display: "flex", alignItems: "center", gap: 10, flexWrap: "wrap" }}>
            <h2 style={{ margin: 0, fontSize: "1.45rem" }}>Discover</h2>
            {likesCount > 0 && (
              <button
                type="button"
                className="likes-pill"
                style={{ cursor: "pointer" }}
                onClick={() => onOpenLikes?.()}
                title="See who liked or starred you"
              >
                <Heart size={13} fill="currentColor" />
                {likesCount} {likesCount > 1 ? "people" : "person"} liked you
              </button>
            )}
          </div>
          <span style={{ fontSize: "0.88rem", color: "var(--text-muted)" }}>
            People ranked by shared interests, city, and preferences
          </span>
        </div>

        <div style={{ display: "flex", gap: 10, flexWrap: "wrap", alignItems: "center" }}>
          {locations.length > 1 && (
            <select
              className="select"
              style={{ width: 170 }}
              value={location}
              onChange={(e) => {
                const val = e.target.value;
                setLocation(val);
                loadDeck(val, ageRange, search);
              }}
            >
              <option value="all">All Cities</option>
              {locations.map((loc) => (
                <option key={loc} value={loc}>
                  {loc}
                </option>
              ))}
            </select>
          )}

          <select
            className="select"
            style={{ width: 135 }}
            value={ageRange}
            onChange={(e) => {
              const val = e.target.value;
              setAgeRange(val);
              loadDeck(location, val, search);
            }}
          >
            <option value="all">All Ages</option>
            <option value="18-24">18 – 24</option>
            <option value="25-32">25 – 32</option>
            <option value="33-45">33 – 45</option>
            <option value="46+">46+</option>
          </select>

          <div style={{ width: 220 }}>
            <input
              className="input"
              placeholder="Search interests, city, work..."
              value={search}
              onChange={(e) => setSearch(e.target.value)}
            />
          </div>

          <button type="submit" className="btn btn-secondary">
            <Search size={16} />
            Filter
          </button>
        </div>
      </form>

      {banner && (
        <div className="alert-success" style={{ maxWidth: 450, margin: "0 auto 16px" }}>
          {banner}
        </div>
      )}

      <div className="swipe-stage">
        {loading ? (
          <div className="card" style={{ padding: 48, textAlign: "center", color: "var(--text-muted)" }}>
            Loading profiles...
          </div>
        ) : !active ? (
          <div className="card" style={{ padding: 42, textAlign: "center" }}>
            <Sparkles size={36} color="#4f46e5" />
            <h3 style={{ marginBottom: 8 }}>No profiles to show right now</h3>
            <p style={{ color: "var(--text-muted)", fontSize: "0.92rem", lineHeight: 1.55, marginBottom: 20 }}>
              You&apos;ve seen everyone matching your current filters, or new people are still joining.
            </p>
            <div style={{ display: "flex", gap: 10, justifyContent: "center", flexWrap: "wrap" }}>
              <button type="button" className="btn btn-secondary" onClick={handleResetPasses}>
                <RotateCcw size={16} />
                Review Passed Profiles
              </button>
              <button type="button" className="btn btn-primary" onClick={() => onOpenChat?.()}>
                View Matches
              </button>
            </div>
          </div>
        ) : (
          <>
            <article className="card profile-card">
              <div className="profile-photo-wrap">
                <img
                  src={active.photo_url || fallbackAvatar(active.name)}
                  alt={active.name}
                  onError={(e) => {
                    e.currentTarget.src = fallbackAvatar(active.name);
                  }}
                />
                {(active.match_percentage > 0 ||
                  active.shared_interests?.length > 0 ||
                  (currentUser.location && active.location?.toLowerCase() === currentUser.location.toLowerCase())) && (
                  <div className="compat-badge">
                    <Sparkles size={13} color="#e11d48" />
                    {active.match_percentage > 0
                      ? `${active.match_percentage}% Match`
                      : active.shared_interests?.length
                        ? `${active.shared_interests.length} shared interest${active.shared_interests.length > 1 ? "s" : ""}`
                        : "Same City"}
                  </div>
                )}
                <div className="photo-overlay">
                  <h2>
                    {active.name}, {active.age}
                  </h2>
                  <p>
                    {active.occupation || active.location}
                    {active.pronouns ? ` · ${active.pronouns}` : ""}
                  </p>
                </div>
              </div>

              <div className="profile-card-body">
                <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", gap: 8, flexWrap: "wrap" }}>
                  <div style={{ display: "flex", gap: 12, fontSize: "0.84rem", color: "var(--text-muted)", flexWrap: "wrap" }}>
                    {active.location && (
                      <span style={{ display: "inline-flex", alignItems: "center", gap: 4 }}>
                        <MapPin size={15} />
                        {active.location}
                        {active.neighborhood ? ` · ${active.neighborhood}` : ""}
                      </span>
                    )}
                    {active.occupation && (
                      <span style={{ display: "inline-flex", alignItems: "center", gap: 4 }}>
                        <Briefcase size={15} />
                        {active.occupation}
                      </span>
                    )}
                  </div>

                  <div style={{ display: "flex", gap: 6 }}>
                    <button
                      type="button"
                      className="btn btn-ghost"
                      style={{ padding: "4px 9px", fontSize: "0.78rem" }}
                      onClick={() => handleBlock(active)}
                      title="Block user"
                    >
                      <Ban size={13} />
                      Block
                    </button>
                    <button
                      type="button"
                      className="btn btn-ghost"
                      style={{ padding: "4px 9px", fontSize: "0.78rem" }}
                      onClick={() => setReportTarget(active)}
                      title="Report user"
                    >
                      <Flag size={13} />
                      Report
                    </button>
                  </div>
                </div>

                <p style={{ margin: "12px 0 0", lineHeight: 1.55, fontSize: "0.95rem" }}>
                  {active.bio || "Say hello if you match!"}
                </p>

                {active.interests?.length > 0 && (
                  <div className="tags-row">
                    {active.interests.map((interest) => {
                      const isShared = active.shared_interests?.includes(interest);
                      return (
                        <span key={interest} className={`tag ${isShared ? "shared" : ""}`}>
                          {interest}
                        </span>
                      );
                    })}
                  </div>
                )}
              </div>
            </article>

            <div className="swipe-actions">
              <button
                type="button"
                className="circle-btn pass"
                aria-label="Pass"
                title="Pass"
                disabled={swiping}
                onClick={() => handleSwipe("pass")}
              >
                <X size={28} />
              </button>

              <button
                type="button"
                className="circle-btn super"
                aria-label="Super Like"
                title="Super Like"
                disabled={swiping}
                onClick={() => handleSwipe("superlike")}
              >
                <Star size={24} />
              </button>

              <button
                type="button"
                className="circle-btn like"
                aria-label="Like"
                title="Like"
                disabled={swiping}
                onClick={() => handleSwipe("like")}
              >
                <Heart size={30} fill="currentColor" />
              </button>
            </div>

            <div style={{ textAlign: "center", marginTop: 14 }}>
              {active.liked_you ? (
                <button
                  type="button"
                  className="btn btn-secondary"
                  onClick={() => setChatRequestTarget(active)}
                >
                  <UserPlus size={16} />
                  {active.liked_you_direction === "superlike"
                    ? "Starred you · Send Chat Request"
                    : "Liked you · Send Chat Request"}
                </button>
              ) : (
                <span style={{ fontSize: "0.8rem", color: "var(--text-muted)" }}>
                  Give a Like or Star so they can request to chat with you
                </span>
              )}
            </div>
          </>
        )}
      </div>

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
              You and <strong>{matchedModal.partner.name}</strong> liked each other. Start a live chat!
            </p>
            <div style={{ display: "flex", gap: 10, justifyContent: "center" }}>
              <button type="button" className="btn btn-secondary" onClick={() => setMatchedModal(null)}>
                Keep Swiping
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

      {reportTarget && (
        <ReportModal
          targetUser={reportTarget}
          onClose={() => setReportTarget(null)}
          onSubmitted={() => setBanner(`Safety report submitted for ${reportTarget.name}.`)}
        />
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
