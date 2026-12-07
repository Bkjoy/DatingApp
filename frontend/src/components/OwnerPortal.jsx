import { useEffect, useState } from "react";
import {
  Activity,
  ArrowLeft,
  Ban,
  Camera,
  CheckCircle,
  Edit3,
  Eye,
  EyeOff,
  Heart,
  KeyRound,
  Lock,
  LogOut,
  MessageSquare,
  Plus,
  RefreshCw,
  Save,
  Search,
  Settings,
  ShieldAlert,
  Sparkles,
  Trash2,
  UserCheck,
  Users,
  X,
} from "lucide-react";
import { api, getOwnerToken, setOwnerToken } from "../api";

function avatarFallback(name = "Member") {
  const initials = (name[0] || "U").toUpperCase();
  const svg = `<svg xmlns='http://www.w3.org/2000/svg' viewBox='0 0 100 100'><rect width='100' height='100' fill='#4f46e5'/><text x='50' y='58' text-anchor='middle' font-size='42' font-family='sans-serif' font-weight='700' fill='#fff'>${initials}</text></svg>`;
  return `data:image/svg+xml;utf8,${encodeURIComponent(svg)}`;
}

function OwnerAuthGate({ onAuthenticated, onBackToSite }) {
  const [checking, setChecking] = useState(true);
  const [configured, setConfigured] = useState(true);
  const [password, setPassword] = useState("");
  const [confirm, setConfirm] = useState("");
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState("");

  useEffect(() => {
    api
      .ownerStatus()
      .then((res) => setConfigured(Boolean(res.password_configured)))
      .catch((err) => setError(err.message))
      .finally(() => setChecking(false));
  }, []);

  async function handleSubmit(e) {
    e.preventDefault();
    setError("");
    if (!configured && password !== confirm) {
      setError("Passwords do not match.");
      return;
    }
    setLoading(true);
    try {
      const res = configured ? await api.ownerLogin(password) : await api.ownerSetup(password);
      setOwnerToken(res.token);
      onAuthenticated();
    } catch (err) {
      setError(err.message);
    } finally {
      setLoading(false);
    }
  }

  return (
    <div className="main-content" style={{ display: "grid", placeItems: "center", minHeight: "100vh" }}>
      <div className="card" style={{ maxWidth: 440, width: "100%", padding: 32 }}>
        <div style={{ display: "flex", alignItems: "center", gap: 12, marginBottom: 14 }}>
          <div className="brand-icon">
            <Lock size={20} />
          </div>
          <div>
            <h2 style={{ margin: 0, fontSize: "1.3rem" }}>
              {checking ? "Checking Owner Portal..." : configured ? "Owner Portal Sign In" : "Create Owner Password"}
            </h2>
            <span style={{ fontSize: "0.84rem", color: "var(--text-muted)" }}>
              {configured
                ? "Enter your chosen password to manage all profiles & site controls"
                : "Set a private password so only you can access the Owner Portal"}
            </span>
          </div>
        </div>

        {error && (
          <div className="alert-error" style={{ marginBottom: 14 }}>
            {error}
          </div>
        )}

        {!checking && (
          <form onSubmit={handleSubmit} style={{ display: "grid", gap: 14 }}>
            <label style={{ fontSize: "0.86rem", fontWeight: 600 }}>
              {configured ? "Owner Password" : "Choose Owner Password (min 6 characters)"}
              <input
                className="input"
                style={{ marginTop: 6 }}
                type="password"
                required
                minLength={6}
                autoFocus
                placeholder="••••••••"
                value={password}
                onChange={(e) => setPassword(e.target.value)}
              />
            </label>

            {!configured && (
              <label style={{ fontSize: "0.86rem", fontWeight: 600 }}>
                Confirm Password
                <input
                  className="input"
                  style={{ marginTop: 6 }}
                  type="password"
                  required
                  minLength={6}
                  placeholder="••••••••"
                  value={confirm}
                  onChange={(e) => setConfirm(e.target.value)}
                />
              </label>
            )}

            <button type="submit" className="btn btn-primary" disabled={loading}>
              <KeyRound size={16} />
              {loading ? "Authenticating..." : configured ? "Unlock Owner Portal" : "Save Password & Enter"}
            </button>
          </form>
        )}

        <div style={{ marginTop: 18, textAlign: "center" }}>
          <button type="button" className="btn btn-ghost" style={{ border: "none" }} onClick={onBackToSite}>
            <ArrowLeft size={15} />
            Back to Public Dating Site
          </button>
        </div>
      </div>
    </div>
  );
}

function MemberEditorModal({ member, onClose, onSaved }) {
  const isNew = !member;
  const [form, setForm] = useState({
    email: member?.email || "",
    password: "",
    name: member?.name || "",
    age: member?.age || 24,
    pronouns: member?.pronouns || "",
    gender: member?.gender || "prefer_not_to_say",
    looking_for: member?.looking_for || "everyone",
    location: member?.location || "",
    occupation: member?.occupation || "",
    neighborhood: member?.neighborhood || "",
    bio: member?.bio || "",
    interestsText: (member?.interests || []).join(", "),
    profile_completed: member ? Boolean(member.profile_completed) : true,
    is_suspended: Boolean(member?.is_suspended),
  });
  const [photoUrl, setPhotoUrl] = useState(member?.photo_url || "");
  const [saving, setSaving] = useState(false);
  const [uploading, setUploading] = useState(false);
  const [error, setError] = useState("");

  async function handleSubmit(e) {
    e.preventDefault();
    setSaving(true);
    setError("");
    const interests = form.interestsText
      .split(",")
      .map((s) => s.trim())
      .filter(Boolean)
      .slice(0, 8);

    const payload = {
      email: form.email.trim(),
      password: form.password.trim(),
      name: form.name.trim(),
      age: Number(form.age),
      pronouns: form.pronouns.trim(),
      gender: form.gender,
      looking_for: form.looking_for,
      location: form.location.trim(),
      occupation: form.occupation.trim(),
      neighborhood: form.neighborhood.trim(),
      bio: form.bio.trim(),
      interests,
      profile_completed: form.profile_completed,
      is_suspended: form.is_suspended,
    };

    try {
      if (isNew) {
        await api.adminCreateUser(payload);
      } else {
        await api.adminUpdateUser(member.id, payload);
      }
      onSaved();
      onClose();
    } catch (err) {
      setError(err.message);
    } finally {
      setSaving(false);
    }
  }

  async function handlePhotoUpload(e) {
    const file = e.target.files?.[0];
    if (!file || isNew) return;
    setUploading(true);
    setError("");
    try {
      const res = await api.adminUploadUserPhoto(member.id, file);
      setPhotoUrl(res.user.photo_url);
      onSaved();
    } catch (err) {
      setError(err.message);
    } finally {
      setUploading(false);
    }
  }

  async function handleRemovePhoto() {
    if (isNew) return;
    setUploading(true);
    try {
      await api.adminRemoveUserPhoto(member.id);
      setPhotoUrl("");
      onSaved();
    } finally {
      setUploading(false);
    }
  }

  return (
    <div className="modal-backdrop" role="dialog" aria-modal="true">
      <div className="card modal-card" style={{ maxWidth: 620, maxHeight: "90vh", overflowY: "auto" }}>
        <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", marginBottom: 14 }}>
          <h3 style={{ margin: 0 }}>{isNew ? "Create Member Profile" : `Edit Profile · ${member.name || member.email}`}</h3>
          <button type="button" className="btn btn-ghost" style={{ padding: 6 }} onClick={onClose}>
            <X size={16} />
          </button>
        </div>

        {error && (
          <div className="alert-error" style={{ marginBottom: 12 }}>
            {error}
          </div>
        )}

        {!isNew && (
          <div
            style={{
              display: "flex",
              alignItems: "center",
              gap: 14,
              padding: 12,
              borderRadius: 14,
              background: "var(--surface-muted)",
              marginBottom: 14,
            }}
          >
            <img className="avatar-sm" style={{ width: 60, height: 60 }} src={photoUrl || avatarFallback(form.name)} alt="" />
            <div style={{ display: "flex", gap: 8, flexWrap: "wrap" }}>
              <label className="btn btn-secondary" style={{ padding: "7px 12px", fontSize: "0.82rem", cursor: "pointer" }}>
                <Camera size={14} />
                {uploading ? "Uploading..." : "Change Photo"}
                <input type="file" accept="image/*" hidden onChange={handlePhotoUpload} disabled={uploading} />
              </label>
              {photoUrl && (
                <button
                  type="button"
                  className="btn btn-danger"
                  style={{ padding: "7px 12px", fontSize: "0.82rem" }}
                  disabled={uploading}
                  onClick={handleRemovePhoto}
                >
                  Remove Photo
                </button>
              )}
            </div>
          </div>
        )}

        <form onSubmit={handleSubmit} style={{ display: "grid", gap: 12 }}>
          <div className="form-grid-3">
            <label style={{ fontSize: "0.82rem", fontWeight: 600 }}>
              Email *
              <input
                className="input"
                style={{ marginTop: 4 }}
                type="email"
                required
                value={form.email}
                onChange={(e) => setForm({ ...form, email: e.target.value })}
              />
            </label>
            <label style={{ fontSize: "0.82rem", fontWeight: 600 }}>
              Name *
              <input
                className="input"
                style={{ marginTop: 4 }}
                required
                value={form.name}
                onChange={(e) => setForm({ ...form, name: e.target.value })}
              />
            </label>
            <label style={{ fontSize: "0.82rem", fontWeight: 600 }}>
              {isNew ? "Login Password" : "Reset Password"}
              <input
                className="input"
                style={{ marginTop: 4 }}
                type="password"
                minLength={6}
                placeholder={isNew ? "Min 6 chars (optional)" : "Leave blank to keep"}
                value={form.password}
                onChange={(e) => setForm({ ...form, password: e.target.value })}
              />
            </label>
          </div>

          <div className="form-grid-4">
            <label style={{ fontSize: "0.82rem", fontWeight: 600 }}>
              Age *
              <input
                className="input"
                style={{ marginTop: 4 }}
                type="number"
                min={18}
                max={99}
                required
                value={form.age}
                onChange={(e) => setForm({ ...form, age: e.target.value })}
              />
            </label>
            <label style={{ fontSize: "0.82rem", fontWeight: 600 }}>
              Pronouns
              <input
                className="input"
                style={{ marginTop: 4 }}
                value={form.pronouns}
                onChange={(e) => setForm({ ...form, pronouns: e.target.value })}
              />
            </label>
            <label style={{ fontSize: "0.82rem", fontWeight: 600 }}>
              Gender
              <select className="select" style={{ marginTop: 4 }} value={form.gender} onChange={(e) => setForm({ ...form, gender: e.target.value })}>
                <option value="prefer_not_to_say">Prefer not to say</option>
                <option value="woman">Woman</option>
                <option value="man">Man</option>
                <option value="nonbinary">Non-binary</option>
              </select>
            </label>
            <label style={{ fontSize: "0.82rem", fontWeight: 600 }}>
              Interested In
              <select className="select" style={{ marginTop: 4 }} value={form.looking_for} onChange={(e) => setForm({ ...form, looking_for: e.target.value })}>
                <option value="everyone">Everyone</option>
                <option value="women">Women</option>
                <option value="men">Men</option>
                <option value="nonbinary">Non-binary</option>
              </select>
            </label>
          </div>

          <div className="form-grid-3">
            <label style={{ fontSize: "0.82rem", fontWeight: 600 }}>
              City / Location {isNew ? "*" : ""}
              <input
                className="input"
                style={{ marginTop: 4 }}
                required={isNew}
                value={form.location}
                onChange={(e) => setForm({ ...form, location: e.target.value })}
              />
            </label>
            <label style={{ fontSize: "0.82rem", fontWeight: 600 }}>
              Occupation
              <input
                className="input"
                style={{ marginTop: 4 }}
                value={form.occupation}
                onChange={(e) => setForm({ ...form, occupation: e.target.value })}
              />
            </label>
            <label style={{ fontSize: "0.82rem", fontWeight: 600 }}>
              Neighborhood
              <input
                className="input"
                style={{ marginTop: 4 }}
                value={form.neighborhood}
                onChange={(e) => setForm({ ...form, neighborhood: e.target.value })}
              />
            </label>
          </div>

          <label style={{ fontSize: "0.82rem", fontWeight: 600 }}>
            Bio
            <textarea
              className="textarea"
              rows={3}
              style={{ marginTop: 4 }}
              value={form.bio}
              onChange={(e) => setForm({ ...form, bio: e.target.value })}
            />
          </label>

          <label style={{ fontSize: "0.82rem", fontWeight: 600 }}>
            Interests (comma-separated, up to 8)
            <input
              className="input"
              style={{ marginTop: 4 }}
              placeholder="Coffee, Travel, Design"
              value={form.interestsText}
              onChange={(e) => setForm({ ...form, interestsText: e.target.value })}
            />
          </label>

          <div style={{ display: "flex", gap: 18, flexWrap: "wrap", paddingTop: 4 }}>
            <label style={{ display: "inline-flex", alignItems: "center", gap: 7, fontSize: "0.86rem", fontWeight: 600 }}>
              <input
                type="checkbox"
                checked={form.profile_completed}
                onChange={(e) => setForm({ ...form, profile_completed: e.target.checked })}
              />
              Visible in Discover (Profile Completed)
            </label>
            {!isNew && (
              <label style={{ display: "inline-flex", alignItems: "center", gap: 7, fontSize: "0.86rem", fontWeight: 600, color: "#b91c1c" }}>
                <input
                  type="checkbox"
                  checked={form.is_suspended}
                  onChange={(e) => setForm({ ...form, is_suspended: e.target.checked })}
                />
                Account Suspended
              </label>
            )}
          </div>

          <div style={{ display: "flex", justifyContent: "flex-end", gap: 10, marginTop: 6 }}>
            <button type="button" className="btn btn-ghost" onClick={onClose}>
              Cancel
            </button>
            <button type="submit" className="btn btn-primary" disabled={saving}>
              <Save size={16} />
              {saving ? "Saving..." : isNew ? "Create Profile" : "Save Changes"}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}

function MatchMessagesModal({ match, onClose, onChanged }) {
  const [messages, setMessages] = useState([]);
  const [loading, setLoading] = useState(true);

  async function loadMsgs() {
    setLoading(true);
    try {
      const res = await api.adminInspectMatchMessages(match.id);
      setMessages(res.messages || []);
    } finally {
      setLoading(false);
    }
  }

  useEffect(() => {
    loadMsgs();
  }, [match.id]);

  async function handleDeleteMsg(msgId) {
    await api.adminDeleteMessage(msgId);
    await loadMsgs();
    onChanged?.();
  }

  return (
    <div className="modal-backdrop" role="dialog" aria-modal="true">
      <div className="card modal-card" style={{ maxWidth: 560, maxHeight: "85vh", display: "flex", flexDirection: "column" }}>
        <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", marginBottom: 12 }}>
          <h3 style={{ margin: 0 }}>
            Chat: {match.user1_name || match.user1_email} &amp; {match.user2_name || match.user2_email}
          </h3>
          <button type="button" className="btn btn-ghost" style={{ padding: 6 }} onClick={onClose}>
            <X size={16} />
          </button>
        </div>

        <div style={{ overflowY: "auto", flex: 1, display: "grid", gap: 8 }}>
          {loading ? (
            <p style={{ color: "var(--text-muted)" }}>Loading messages...</p>
          ) : messages.length === 0 ? (
            <p style={{ color: "var(--text-muted)" }}>No messages in this match yet.</p>
          ) : (
            messages.map((m) => (
              <div
                key={m.id}
                style={{
                  display: "flex",
                  justifyContent: "space-between",
                  alignItems: "center",
                  gap: 10,
                  padding: "9px 12px",
                  border: "1px solid var(--border)",
                  borderRadius: 10,
                }}
              >
                <div>
                  <div style={{ fontSize: "0.78rem", fontWeight: 700, color: "var(--text-muted)" }}>
                    {m.sender_name || m.sender_email}
                  </div>
                  <div style={{ fontSize: "0.9rem" }}>{m.body}</div>
                </div>
                <button
                  type="button"
                  className="btn btn-danger"
                  style={{ padding: "5px 9px", fontSize: "0.78rem" }}
                  onClick={() => handleDeleteMsg(m.id)}
                  title="Delete message"
                >
                  <Trash2 size={13} />
                </button>
              </div>
            ))
          )}
        </div>
      </div>
    </div>
  );
}

export default function OwnerPortal({ onBackToSite, onSiteSettingsChanged }) {
  const [authed, setAuthed] = useState(false);
  const [checkingAuth, setCheckingAuth] = useState(true);
  const [tab, setTab] = useState("members");
  const [data, setData] = useState(null);
  const [loading, setLoading] = useState(false);
  const [search, setSearch] = useState("");
  const [statusFilter, setStatusFilter] = useState("all");
  const [editingMember, setEditingMember] = useState(undefined);
  const [inspectMatch, setInspectMatch] = useState(null);
  const [revealedIds, setRevealedIds] = useState({});
  const [compatData, setCompatData] = useState(null);
  const [compatUserFilter, setCompatUserFilter] = useState("all");
  const [banner, setBanner] = useState("");
  const [error, setError] = useState("");

  // Site & security settings form
  const [siteForm, setSiteForm] = useState({ app_name: "Spark", site_tagline: "", require_email_verification: false });
  const [pwForm, setPwForm] = useState({ current: "", next: "", confirm: "" });

  async function loadOverview() {
    setLoading(true);
    setError("");
    try {
      const [res, compatRes] = await Promise.all([api.adminOverview(), api.adminCompatibility()]);
      setData(res);
      setCompatData(compatRes);
      if (res.site_settings) {
        setSiteForm({
          app_name: res.site_settings.app_name || "Spark",
          site_tagline: res.site_settings.site_tagline || "",
          require_email_verification: Boolean(res.site_settings.require_email_verification),
        });
      }
    } catch (err) {
      setError(err.message);
    } finally {
      setLoading(false);
    }
  }

  useEffect(() => {
    const token = getOwnerToken();
    if (!token) {
      setCheckingAuth(false);
      return;
    }
    api
      .ownerMe()
      .then(() => {
        setAuthed(true);
        loadOverview();
      })
      .catch(() => {
        setOwnerToken("");
      })
      .finally(() => setCheckingAuth(false));
  }, []);

  async function handleOwnerLogout() {
    try {
      await api.ownerLogout();
    } catch {
      // ignore
    }
    setOwnerToken("");
    setAuthed(false);
    setData(null);
  }

  async function handleDeleteUser(member) {
    if (!window.confirm(`Permanently delete ${member.name || member.email} and all of their matches/messages?`)) {
      return;
    }
    await api.adminDeleteUser(member.id);
    setBanner(`Deleted member ${member.name || member.email}.`);
    await loadOverview();
  }

  async function handleToggleSuspend(member) {
    if (member.is_suspended) {
      await api.unsuspendUser(member.id);
      setBanner(`Restored ${member.name || member.email}.`);
    } else {
      await api.suspendUser(member.id);
      setBanner(`Suspended ${member.name || member.email}.`);
    }
    await loadOverview();
  }

  async function handleDeleteMatch(match) {
    if (!window.confirm("Delete this match and all its chat messages?")) return;
    await api.adminDeleteMatch(match.id);
    setBanner("Match deleted.");
    await loadOverview();
  }

  async function handleResolveReport(reportId, action) {
    const note = action === "suspend" ? "Account suspended by Owner" : "Dismissed by Owner";
    await api.resolveReport(reportId, action, note);
    setBanner(`Report #${reportId} ${action === "suspend" ? "resolved (user suspended)" : "dismissed"}.`);
    await loadOverview();
  }

  async function handleDeleteReport(reportId) {
    await api.adminDeleteReport(reportId);
    setBanner(`Deleted report #${reportId}.`);
    await loadOverview();
  }

  async function handleSaveSettings(e) {
    e.preventDefault();
    setError("");
    try {
      const res = await api.adminUpdateSettings(siteForm);
      onSiteSettingsChanged?.(res.site_settings);
      setBanner("Site settings updated!");
      await loadOverview();
    } catch (err) {
      setError(err.message);
    }
  }

  async function handleChangePassword(e) {
    e.preventDefault();
    setError("");
    if (pwForm.next !== pwForm.confirm) {
      setError("New passwords do not match.");
      return;
    }
    try {
      await api.ownerChangePassword(pwForm.current, pwForm.next);
      setPwForm({ current: "", next: "", confirm: "" });
      setBanner("Owner password updated!");
    } catch (err) {
      setError(err.message);
    }
  }

  if (checkingAuth) {
    return (
      <div className="main-content" style={{ display: "grid", placeItems: "center", minHeight: "100vh" }}>
        <div style={{ color: "var(--text-muted)", fontWeight: 600 }}>Loading Owner Portal...</div>
      </div>
    );
  }

  if (!authed) {
    return (
      <OwnerAuthGate
        onBackToSite={onBackToSite}
        onAuthenticated={() => {
          setAuthed(true);
          loadOverview();
        }}
      />
    );
  }

  const m = data?.metrics || {};
  const users = (data?.users || []).filter((u) => {
    if (statusFilter === "active" && (u.is_suspended || !u.profile_completed)) return false;
    if (statusFilter === "suspended" && !u.is_suspended) return false;
    if (statusFilter === "incomplete" && u.profile_completed) return false;
    if (search.trim()) {
      const q = search.trim().toLowerCase();
      const hay = `${u.name} ${u.email} ${u.location} ${u.occupation} ${u.bio}`.toLowerCase();
      if (!hay.includes(q)) return false;
    }
    return true;
  });

  return (
    <div className="app-shell">
      <header className="navbar">
        <div className="navbar-inner" style={{ flexWrap: "wrap" }}>
          <div className="brand">
            <div className="brand-icon">
              <ShieldAlert size={20} />
            </div>
            <div>
              <span>Owner Control Center</span>
              <span className="brand-subtitle">Private Admin Portal</span>
            </div>
          </div>

          <nav className="nav-tabs">
            <button type="button" className={`nav-tab ${tab === "members" ? "active" : ""}`} onClick={() => setTab("members")}>
              <Users size={15} />
              Members ({data?.users?.length ?? 0})
            </button>
            <button type="button" className={`nav-tab ${tab === "matches" ? "active" : ""}`} onClick={() => setTab("matches")}>
              <Heart size={15} />
              Matches ({data?.matches?.length ?? 0})
            </button>
            <button type="button" className={`nav-tab ${tab === "compatibility" ? "active" : ""}`} onClick={() => setTab("compatibility")}>
              <Sparkles size={15} />
              Compatibility
            </button>
            <button type="button" className={`nav-tab ${tab === "reports" ? "active" : ""}`} onClick={() => setTab("reports")}>
              <ShieldAlert size={15} />
              Reports
              {(m.open_reports ?? 0) > 0 && <span className="badge-count">{m.open_reports}</span>}
            </button>
            <button type="button" className={`nav-tab ${tab === "events" ? "active" : ""}`} onClick={() => setTab("events")}>
              <Activity size={15} />
              Events
            </button>
            <button type="button" className={`nav-tab ${tab === "settings" ? "active" : ""}`} onClick={() => setTab("settings")}>
              <Settings size={15} />
              Settings
            </button>
          </nav>

          <div className="nav-user">
            <button type="button" className="btn btn-secondary" onClick={onBackToSite}>
              <Eye size={15} />
              Public Site
            </button>
            <button type="button" className="btn btn-ghost" onClick={handleOwnerLogout}>
              <LogOut size={15} />
              Lock
            </button>
          </div>
        </div>
      </header>

      <main className="main-content">
        <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", marginBottom: 18, flexWrap: "wrap", gap: 10 }}>
          <div>
            <h2 style={{ margin: 0 }}>Full Site Administration</h2>
            <span style={{ fontSize: "0.88rem", color: "var(--text-muted)" }}>
              View, edit, suspend, or delete any member profile, match, message, or site setting
            </span>
          </div>
          <button type="button" className="btn btn-secondary" onClick={loadOverview} disabled={loading}>
            <RefreshCw size={15} />
            Refresh
          </button>
        </div>

        {error && (
          <div className="alert-error" style={{ marginBottom: 14 }}>
            {error}
          </div>
        )}
        {banner && (
          <div className="alert-success" style={{ marginBottom: 14, display: "flex", justifyContent: "space-between", alignItems: "center" }}>
            <span>{banner}</span>
            <button type="button" className="btn btn-ghost" style={{ padding: 2, border: "none" }} onClick={() => setBanner("")}>
              <X size={14} />
            </button>
          </div>
        )}

        <div className="metrics-grid">
          <div className="card metric-card">
            <div style={{ fontSize: "0.8rem", color: "var(--text-muted)", fontWeight: 600 }}>Total Members</div>
            <div className="metric-value">{m.total_members ?? 0}</div>
          </div>
          <div className="card metric-card">
            <div style={{ fontSize: "0.8rem", color: "var(--text-muted)", fontWeight: 600 }}>Active Profiles</div>
            <div className="metric-value">{m.completed_profiles ?? 0}</div>
          </div>
          <div className="card metric-card">
            <div style={{ fontSize: "0.8rem", color: "var(--text-muted)", fontWeight: 600 }}>Suspended</div>
            <div className="metric-value">{m.suspended_accounts ?? 0}</div>
          </div>
          <div className="card metric-card">
            <div style={{ fontSize: "0.8rem", color: "var(--text-muted)", fontWeight: 600 }}>Matches</div>
            <div className="metric-value">{m.total_matches ?? 0}</div>
          </div>
          <div className="card metric-card">
            <div style={{ fontSize: "0.8rem", color: "var(--text-muted)", fontWeight: 600 }}>Messages</div>
            <div className="metric-value">{m.total_messages ?? 0}</div>
          </div>
          <div className="card metric-card">
            <div style={{ fontSize: "0.8rem", color: "var(--text-muted)", fontWeight: 600 }}>Open Reports</div>
            <div className="metric-value" style={{ color: m.open_reports ? "#dc2626" : "inherit" }}>
              {m.open_reports ?? 0}
            </div>
          </div>
        </div>

        {tab === "members" && (
          <section className="card" style={{ padding: 22 }}>
            <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", gap: 12, marginBottom: 16, flexWrap: "wrap" }}>
              <div style={{ display: "flex", gap: 10, flexWrap: "wrap", flex: 1 }}>
                <div style={{ position: "relative", minWidth: 230, flex: 1, maxWidth: 340 }}>
                  <input
                    className="input"
                    placeholder="Search name, email, city, bio..."
                    value={search}
                    onChange={(e) => setSearch(e.target.value)}
                  />
                </div>
                <select className="select" style={{ width: 170 }} value={statusFilter} onChange={(e) => setStatusFilter(e.target.value)}>
                  <option value="all">All Statuses</option>
                  <option value="active">Active &amp; Complete</option>
                  <option value="incomplete">Incomplete Profile</option>
                  <option value="suspended">Suspended</option>
                </select>
              </div>

              <button type="button" className="btn btn-primary" onClick={() => setEditingMember(null)}>
                <Plus size={16} />
                Add Member
              </button>
            </div>

            {users.length === 0 ? (
              <p style={{ color: "var(--text-muted)" }}>No members match your current filter.</p>
            ) : (
              <div style={{ display: "grid", gap: 12 }}>
                {users.map((member) => (
                  <div
                    key={member.id}
                    style={{
                      display: "flex",
                      justifyContent: "space-between",
                      alignItems: "center",
                      gap: 14,
                      padding: 14,
                      border: "1px solid var(--border)",
                      borderRadius: 14,
                      background: member.is_suspended ? "#fff5f5" : "#fff",
                      flexWrap: "wrap",
                    }}
                  >
                    <div style={{ display: "flex", alignItems: "center", gap: 14, minWidth: 240, flex: 1 }}>
                      <img
                        className="avatar-sm"
                        style={{ width: 54, height: 54 }}
                        src={member.photo_url || avatarFallback(member.name || member.email)}
                        alt={member.name || member.email}
                      />
                      <div>
                        <div style={{ fontWeight: 700, display: "flex", alignItems: "center", gap: 8, flexWrap: "wrap" }}>
                          <span>
                            {member.name || "(No name yet)"}, {member.age}
                          </span>
                          {!member.profile_completed && (
                            <span className="tag" style={{ background: "#eef2ff", color: "#3730a3", fontSize: "0.72rem" }}>
                              INCOMPLETE
                            </span>
                          )}
                          {member.is_suspended && (
                            <span className="tag" style={{ background: "#fee2e2", color: "#b91c1c", fontSize: "0.72rem" }}>
                              SUSPENDED
                            </span>
                          )}
                        </div>
                        <div style={{ fontSize: "0.84rem", color: "var(--text-muted)" }}>
                          {member.email} · {member.location || "No city"} · {member.occupation || "No headline"}
                        </div>
                        <div style={{ fontSize: "0.78rem", color: "var(--text-muted)", marginTop: 2 }}>
                          Matches: {member.match_count ?? 0} · Messages: {member.message_count ?? 0}
                          {member.bio ? ` · "${member.bio.slice(0, 70)}${member.bio.length > 70 ? "…" : ""}"` : ""}
                        </div>
                        <div style={{ fontSize: "0.78rem", color: "var(--text-muted)", marginTop: 4, display: "flex", alignItems: "center", gap: 6 }}>
                          <span>Password:</span>
                          {member.login_password ? (
                            <>
                              <code style={{ background: "var(--surface-muted)", padding: "2px 6px", borderRadius: 6 }}>
                                {revealedIds[member.id] ? member.login_password : "••••••••"}
                              </code>
                              <button
                                type="button"
                                className="btn btn-ghost"
                                style={{ padding: "2px 6px", fontSize: "0.74rem" }}
                                onClick={() =>
                                  setRevealedIds((prev) => ({ ...prev, [member.id]: !prev[member.id] }))
                                }
                                title={revealedIds[member.id] ? "Hide password" : "Show password"}
                              >
                                {revealedIds[member.id] ? <EyeOff size={12} /> : <Eye size={12} />}
                              </button>
                            </>
                          ) : (
                            <span>Not set</span>
                          )}
                        </div>
                      </div>
                    </div>

                    <div style={{ display: "flex", gap: 8, flexWrap: "wrap" }}>
                      <button
                        type="button"
                        className="btn btn-secondary"
                        style={{ padding: "7px 12px", fontSize: "0.82rem" }}
                        onClick={() => setEditingMember(member)}
                      >
                        <Edit3 size={14} />
                        Edit Profile
                      </button>
                      <button
                        type="button"
                        className={`btn ${member.is_suspended ? "btn-secondary" : "btn-ghost"}`}
                        style={{ padding: "7px 12px", fontSize: "0.82rem" }}
                        onClick={() => handleToggleSuspend(member)}
                      >
                        {member.is_suspended ? <UserCheck size={14} /> : <Ban size={14} />}
                        {member.is_suspended ? "Restore" : "Suspend"}
                      </button>
                      <button
                        type="button"
                        className="btn btn-danger"
                        style={{ padding: "7px 12px", fontSize: "0.82rem" }}
                        onClick={() => handleDeleteUser(member)}
                      >
                        <Trash2 size={14} />
                        Delete
                      </button>
                    </div>
                  </div>
                ))}
              </div>
            )}
          </section>
        )}

        {tab === "matches" && (
          <section className="card" style={{ padding: 22 }}>
            <h3 style={{ margin: "0 0 14px" }}>All Platform Matches &amp; Conversations</h3>
            {data?.matches?.length === 0 ? (
              <p style={{ color: "var(--text-muted)" }}>No matches yet.</p>
            ) : (
              <div style={{ display: "grid", gap: 10 }}>
                {data.matches.map((match) => (
                  <div
                    key={match.id}
                    style={{
                      display: "flex",
                      justifyContent: "space-between",
                      alignItems: "center",
                      gap: 12,
                      padding: 14,
                      border: "1px solid var(--border)",
                      borderRadius: 14,
                      flexWrap: "wrap",
                    }}
                  >
                    <div>
                      <div style={{ fontWeight: 700 }}>
                        {match.user1_name || match.user1_email} &harr; {match.user2_name || match.user2_email}
                      </div>
                      <div style={{ fontSize: "0.82rem", color: "var(--text-muted)" }}>
                        Match #{match.id} · {match.message_count} message{match.message_count === 1 ? "" : "s"}
                      </div>
                    </div>

                    <div style={{ display: "flex", gap: 8 }}>
                      <button
                        type="button"
                        className="btn btn-secondary"
                        style={{ padding: "7px 12px", fontSize: "0.82rem" }}
                        onClick={() => setInspectMatch(match)}
                      >
                        <MessageSquare size={14} />
                        Inspect Chat
                      </button>
                      <button
                        type="button"
                        className="btn btn-danger"
                        style={{ padding: "7px 12px", fontSize: "0.82rem" }}
                        onClick={() => handleDeleteMatch(match)}
                      >
                        <Trash2 size={14} />
                        Delete Match
                      </button>
                    </div>
                  </div>
                ))}
              </div>
            )}
          </section>
        )}

        {tab === "compatibility" && (
          <section className="card" style={{ padding: 22 }}>
            <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", gap: 12, marginBottom: 16, flexWrap: "wrap" }}>
              <div>
                <h3 style={{ margin: 0, display: "flex", alignItems: "center", gap: 8 }}>
                  <Sparkles size={18} color="#e11d48" />
                  Owner-Only Compatibility Matrix
                </h3>
                <span style={{ fontSize: "0.84rem", color: "var(--text-muted)" }}>
                  Only you can see every member&apos;s compatibility percentage after they complete the 26 questions
                </span>
              </div>

              <select
                className="select filter-select"
                value={compatUserFilter}
                onChange={(e) => setCompatUserFilter(e.target.value)}
              >
                <option value="all">All Pairs ({compatData?.pairs?.length ?? 0})</option>
                {(compatData?.completed_users || []).map((u) => (
                  <option key={u.id} value={String(u.id)}>
                    {u.name || u.email}
                  </option>
                ))}
              </select>
            </div>

            {!compatData?.pairs?.length ? (
              <p style={{ color: "var(--text-muted)", margin: 0 }}>
                At least 2 members need to complete the 26 compatibility questions to compute pairwise compatibility.
              </p>
            ) : (
              <div style={{ display: "grid", gap: 10 }}>
                {compatData.pairs
                  .filter(
                    (pair) =>
                      compatUserFilter === "all" ||
                      String(pair.user_a.id) === compatUserFilter ||
                      String(pair.user_b.id) === compatUserFilter
                  )
                  .map((pair) => (
                    <div
                      key={`${pair.user_a.id}-${pair.user_b.id}`}
                      style={{
                        display: "flex",
                        justifyContent: "space-between",
                        alignItems: "center",
                        gap: 12,
                        padding: 14,
                        border: "1px solid var(--border)",
                        borderRadius: 14,
                        flexWrap: "wrap",
                      }}
                    >
                      <div style={{ minWidth: 220, flex: 1 }}>
                        <div style={{ fontWeight: 700, fontSize: "0.95rem" }}>
                          {pair.user_a.name || pair.user_a.email} &harr; {pair.user_b.name || pair.user_b.email}
                        </div>
                        <div style={{ fontSize: "0.8rem", color: "var(--text-muted)", marginTop: 2 }}>
                          {pair.exact_matches_count}/26 answers aligned ({pair.answer_match_percentage}% exact)
                          {pair.both_messaged
                            ? " · Unlocked for both (liked & messaged)"
                            : pair.is_matched
                              ? " · Matched (waiting for both to message)"
                              : " · Not matched yet"}
                        </div>
                        {pair.matched_highlights?.length > 0 && (
                          <div className="tags-row" style={{ marginTop: 8 }}>
                            {pair.matched_highlights.map((h) => (
                              <span key={h} className="tag shared" style={{ fontSize: "0.74rem" }}>
                                {h}
                              </span>
                            ))}
                          </div>
                        )}
                      </div>

                      <div style={{ textAlign: "right" }}>
                        <span
                          className="tag"
                          style={{
                            background: "#151324",
                            color: "#fff",
                            fontSize: "0.9rem",
                            padding: "6px 12px",
                          }}
                        >
                          {pair.match_percentage}% Match
                        </span>
                      </div>
                    </div>
                  ))}
              </div>
            )}
          </section>
        )}

        {tab === "reports" && (
          <section className="card" style={{ padding: 22 }}>
            <h3 style={{ margin: "0 0 14px" }}>Safety Reports Queue</h3>
            {data?.reports?.length === 0 ? (
              <p style={{ color: "var(--text-muted)" }}>No safety reports submitted.</p>
            ) : (
              <div style={{ display: "grid", gap: 12 }}>
                {data.reports.map((rep) => (
                  <div
                    key={rep.id}
                    style={{
                      border: "1px solid var(--border)",
                      borderRadius: 14,
                      padding: 14,
                      background: rep.status === "open" ? "#fff9fa" : "#fbfafd",
                    }}
                  >
                    <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", gap: 8 }}>
                      <strong>{rep.reported_name || rep.reported_email}</strong>
                      <span className="tag">{rep.status.toUpperCase()}</span>
                    </div>
                    <div style={{ fontSize: "0.82rem", color: "var(--text-muted)", marginTop: 4 }}>
                      Reported by {rep.reporter_name || rep.reporter_email} · Reason: <strong>{rep.reason}</strong>
                    </div>
                    {rep.details && <p style={{ margin: "8px 0 0", fontSize: "0.88rem" }}>{rep.details}</p>}

                    <div style={{ display: "flex", gap: 8, marginTop: 12, flexWrap: "wrap" }}>
                      {rep.status === "open" && (
                        <>
                          <button
                            type="button"
                            className="btn btn-secondary"
                            style={{ padding: "6px 12px", fontSize: "0.82rem" }}
                            onClick={() => handleResolveReport(rep.id, "dismiss")}
                          >
                            <CheckCircle size={14} />
                            Dismiss
                          </button>
                          <button
                            type="button"
                            className="btn btn-danger"
                            style={{ padding: "6px 12px", fontSize: "0.82rem" }}
                            onClick={() => handleResolveReport(rep.id, "suspend")}
                          >
                            <Ban size={14} />
                            Suspend User
                          </button>
                        </>
                      )}
                      <button
                        type="button"
                        className="btn btn-ghost"
                        style={{ padding: "6px 12px", fontSize: "0.82rem" }}
                        onClick={() => handleDeleteReport(rep.id)}
                      >
                        <Trash2 size={14} />
                        Delete Report
                      </button>
                    </div>
                  </div>
                ))}
              </div>
            )}
          </section>
        )}

        {tab === "events" && (
          <section className="card" style={{ padding: 22 }}>
            <h3 style={{ margin: "0 0 14px" }}>Recent Platform Events</h3>
            <div style={{ display: "grid", gap: 8 }}>
              {(data?.recent_events || []).map((ev) => (
                <div
                  key={ev.id}
                  style={{
                    display: "flex",
                    justifyContent: "space-between",
                    gap: 10,
                    padding: "9px 12px",
                    borderRadius: 10,
                    background: "var(--surface-muted)",
                    fontSize: "0.84rem",
                  }}
                >
                  <div>
                    <code>{ev.event_type}</code>
                    <span style={{ color: "var(--text-muted)", marginLeft: 8 }}>{ev.metadata}</span>
                  </div>
                  <span style={{ color: "var(--text-muted)", fontSize: "0.76rem", whiteSpace: "nowrap" }}>#{ev.id}</span>
                </div>
              ))}
            </div>
          </section>
        )}

        {tab === "settings" && (
          <div className="two-col">
            <section className="card" style={{ padding: 24 }}>
              <h3 style={{ margin: "0 0 12px" }}>Site Configuration</h3>
              <form onSubmit={handleSaveSettings} style={{ display: "grid", gap: 14 }}>
                <label style={{ fontSize: "0.84rem", fontWeight: 600 }}>
                  Website Name
                  <input
                    className="input"
                    style={{ marginTop: 5 }}
                    required
                    value={siteForm.app_name}
                    onChange={(e) => setSiteForm({ ...siteForm, app_name: e.target.value })}
                  />
                </label>

                <label style={{ fontSize: "0.84rem", fontWeight: 600 }}>
                  Tagline / Subtitle (optional)
                  <input
                    className="input"
                    style={{ marginTop: 5 }}
                    placeholder="e.g. Meet genuine people near you"
                    value={siteForm.site_tagline}
                    onChange={(e) => setSiteForm({ ...siteForm, site_tagline: e.target.value })}
                  />
                </label>

                <label style={{ display: "inline-flex", alignItems: "center", gap: 8, fontSize: "0.88rem", fontWeight: 600 }}>
                  <input
                    type="checkbox"
                    checked={siteForm.require_email_verification}
                    onChange={(e) => setSiteForm({ ...siteForm, require_email_verification: e.target.checked })}
                  />
                  Require 6-digit email OTP verification on login
                </label>

                <button type="submit" className="btn btn-primary">
                  <Save size={16} />
                  Save Site Settings
                </button>
              </form>
            </section>

            <section className="card" style={{ padding: 24 }}>
              <h3 style={{ margin: "0 0 12px" }}>Change Owner Password</h3>
              <form onSubmit={handleChangePassword} style={{ display: "grid", gap: 14 }}>
                <label style={{ fontSize: "0.84rem", fontWeight: 600 }}>
                  Current Password
                  <input
                    className="input"
                    style={{ marginTop: 5 }}
                    type="password"
                    required
                    value={pwForm.current}
                    onChange={(e) => setPwForm({ ...pwForm, current: e.target.value })}
                  />
                </label>
                <label style={{ fontSize: "0.84rem", fontWeight: 600 }}>
                  New Password (min 6 characters)
                  <input
                    className="input"
                    style={{ marginTop: 5 }}
                    type="password"
                    minLength={6}
                    required
                    value={pwForm.next}
                    onChange={(e) => setPwForm({ ...pwForm, next: e.target.value })}
                  />
                </label>
                <label style={{ fontSize: "0.84rem", fontWeight: 600 }}>
                  Confirm New Password
                  <input
                    className="input"
                    style={{ marginTop: 5 }}
                    type="password"
                    minLength={6}
                    required
                    value={pwForm.confirm}
                    onChange={(e) => setPwForm({ ...pwForm, confirm: e.target.value })}
                  />
                </label>
                <button type="submit" className="btn btn-secondary">
                  <KeyRound size={16} />
                  Update Owner Password
                </button>
              </form>
            </section>
          </div>
        )}
      </main>

      {editingMember !== undefined && (
        <MemberEditorModal member={editingMember} onClose={() => setEditingMember(undefined)} onSaved={loadOverview} />
      )}

      {inspectMatch && (
        <MatchMessagesModal match={inspectMatch} onClose={() => setInspectMatch(null)} onChanged={loadOverview} />
      )}
    </div>
  );
}
