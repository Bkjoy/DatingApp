import { useState } from "react";
import { Briefcase, Camera, Check, KeyRound, MapPin, Plus, Save, Sparkles, X } from "lucide-react";
import { api } from "../api";

export default function ProfileView({ user, onUserUpdated, onGoDiscover, onOpenQuestionnaire }) {
  const [form, setForm] = useState({
    name: user.name || "",
    age: user.age || 22,
    pronouns: user.pronouns || "",
    gender: user.gender || "prefer_not_to_say",
    looking_for: user.looking_for || "everyone",
    location: user.location || "",
    occupation: user.occupation || "",
    neighborhood: user.neighborhood || "",
    bio: user.bio || "",
    interests: user.interests || [],
  });
  const [newInterest, setNewInterest] = useState("");
  const [saving, setSaving] = useState(false);
  const [uploading, setUploading] = useState(false);
  const [message, setMessage] = useState("");
  const [error, setError] = useState("");
  const [pwForm, setPwForm] = useState({ current: "", next: "", confirm: "" });
  const [pwBusy, setPwBusy] = useState(false);

  async function handlePasswordChange(e) {
    e.preventDefault();
    setError("");
    setMessage("");
    if (pwForm.next !== pwForm.confirm) {
      setError("New passwords do not match.");
      return;
    }
    setPwBusy(true);
    try {
      await api.changePassword(pwForm.current, pwForm.next);
      setPwForm({ current: "", next: "", confirm: "" });
      setMessage("Login password updated!");
    } catch (err) {
      setError(err.message);
    } finally {
      setPwBusy(false);
    }
  }

  function addInterest() {
    const clean = newInterest.trim();
    if (!clean || form.interests.includes(clean) || form.interests.length >= 8) return;
    setForm((prev) => ({ ...prev, interests: [...prev.interests, clean] }));
    setNewInterest("");
  }

  function removeInterest(tag) {
    setForm((prev) => ({ ...prev, interests: prev.interests.filter((i) => i !== tag) }));
  }

  async function handleSave(e) {
    e.preventDefault();
    setSaving(true);
    setError("");
    setMessage("");
    try {
      const res = await api.updateProfile({
        ...form,
        age: Number(form.age),
      });
      onUserUpdated(res.user);
      setMessage("Profile saved! You are now visible in Discover.");
    } catch (err) {
      setError(err.message);
    } finally {
      setSaving(false);
    }
  }

  async function handlePhotoUpload(e) {
    const file = e.target.files?.[0];
    if (!file) return;
    setUploading(true);
    setError("");
    setMessage("");
    try {
      const res = await api.uploadPhoto(file);
      onUserUpdated(res.user);
      setMessage("Profile photo updated!");
    } catch (err) {
      setError(err.message);
    } finally {
      setUploading(false);
    }
  }

  return (
    <div>
      {!user.profile_completed && (
        <div className="alert-info" style={{ marginBottom: 20, display: "flex", alignItems: "center", gap: 10 }}>
          <Sparkles size={18} />
          <span>
            <strong>Step 1 of 2: Your Profile</strong> — Fill in your name, age, and city, then answer 26 quick
            compatibility questions to unlock your Suggested Matches.
          </span>
        </div>
      )}

      <div className="two-col">
        <aside className="card profile-card">
          <div className="profile-photo-wrap">
            {user.photo_url ? (
              <img src={user.photo_url} alt={form.name || "Your profile"} />
            ) : (
              <div
                style={{
                  width: "100%",
                  height: "100%",
                  display: "grid",
                  placeItems: "center",
                  background: "linear-gradient(135deg, #e11d48, #4f46e5)",
                  color: "#fff",
                  fontSize: "2.6rem",
                  fontWeight: 800,
                }}
              >
                {(form.name || user.email[0] || "U").slice(0, 2).toUpperCase()}
              </div>
            )}
            <div className="photo-overlay">
              <h2>
                {form.name || "Your Name"}, {form.age}
              </h2>
              <p>
                {form.occupation || "Add what you do"}
                {form.pronouns ? ` · ${form.pronouns}` : ""}
              </p>
            </div>
          </div>

          <div className="profile-card-body">
            <div style={{ display: "flex", gap: 12, fontSize: "0.84rem", color: "var(--text-muted)", flexWrap: "wrap" }}>
              {form.location && (
                <span style={{ display: "inline-flex", alignItems: "center", gap: 4 }}>
                  <MapPin size={15} />
                  {form.location}
                  {form.neighborhood ? ` · ${form.neighborhood}` : ""}
                </span>
              )}
              {form.occupation && (
                <span style={{ display: "inline-flex", alignItems: "center", gap: 4 }}>
                  <Briefcase size={15} />
                  {form.occupation}
                </span>
              )}
            </div>

            <p style={{ margin: "12px 0 0", lineHeight: 1.55, fontSize: "0.94rem" }}>
              {form.bio || "Write a short bio about what you enjoy, favorite hangouts, or what you're looking for."}
            </p>

            <div className="tags-row">
              {form.interests.map((tag) => (
                <span key={tag} className="tag">
                  {tag}
                </span>
              ))}
            </div>

            <label className="btn btn-secondary" style={{ width: "100%", marginTop: 18, cursor: "pointer" }}>
              <Camera size={16} />
              {uploading ? "Uploading photo..." : user.photo_url ? "Change Profile Photo" : "Upload Profile Photo"}
              <input type="file" accept="image/*" hidden onChange={handlePhotoUpload} disabled={uploading} />
            </label>

            {onOpenQuestionnaire && user.profile_completed && (
              <button
                type="button"
                className="btn btn-ghost"
                style={{ width: "100%", marginTop: 10 }}
                onClick={onOpenQuestionnaire}
              >
                <Sparkles size={15} />
                {user.questionnaire_completed ? "Edit 26 Compatibility Answers" : "Answer 26 Compatibility Questions"}
              </button>
            )}
          </div>
        </aside>

        <section className="card" style={{ padding: 28 }}>
          <h2 style={{ margin: "0 0 6px" }}>{user.profile_completed ? "Edit Your Profile" : "Set Up Your Profile"}</h2>
          <p style={{ margin: "0 0 18px", color: "var(--text-muted)", fontSize: "0.9rem" }}>
            Signed in as <strong>{user.email}</strong>
          </p>

          {error && (
            <div className="alert-error" style={{ marginBottom: 14 }}>
              {error}
            </div>
          )}
          {message && (
            <div
              className="alert-success"
              style={{ marginBottom: 14, display: "flex", alignItems: "center", justifyContent: "space-between", gap: 10 }}
            >
              <span style={{ display: "inline-flex", alignItems: "center", gap: 6 }}>
                <Check size={16} />
                {message}
              </span>
              {onGoDiscover && (
                <button type="button" className="btn btn-secondary" style={{ padding: "5px 10px", fontSize: "0.8rem" }} onClick={onGoDiscover}>
                  Start Discovering
                </button>
              )}
            </div>
          )}

          <form onSubmit={handleSave} style={{ display: "grid", gap: 14 }}>
            <div style={{ display: "grid", gridTemplateColumns: "2fr 1fr 1fr", gap: 12 }}>
              <label style={{ fontSize: "0.84rem", fontWeight: 600 }}>
                Full Name *
                <input
                  className="input"
                  style={{ marginTop: 5 }}
                  required
                  placeholder="First & last name"
                  value={form.name}
                  onChange={(e) => setForm({ ...form, name: e.target.value })}
                />
              </label>
              <label style={{ fontSize: "0.84rem", fontWeight: 600 }}>
                Age *
                <input
                  className="input"
                  style={{ marginTop: 5 }}
                  type="number"
                  min={18}
                  max={99}
                  required
                  value={form.age}
                  onChange={(e) => setForm({ ...form, age: e.target.value })}
                />
              </label>
              <label style={{ fontSize: "0.84rem", fontWeight: 600 }}>
                Pronouns
                <input
                  className="input"
                  style={{ marginTop: 5 }}
                  placeholder="e.g. she/her"
                  value={form.pronouns}
                  onChange={(e) => setForm({ ...form, pronouns: e.target.value })}
                />
              </label>
            </div>

            <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr", gap: 12 }}>
              <label style={{ fontSize: "0.84rem", fontWeight: 600 }}>
                Gender
                <select
                  className="select"
                  style={{ marginTop: 5 }}
                  value={form.gender}
                  onChange={(e) => setForm({ ...form, gender: e.target.value })}
                >
                  <option value="prefer_not_to_say">Prefer not to say</option>
                  <option value="woman">Woman</option>
                  <option value="man">Man</option>
                  <option value="nonbinary">Non-binary</option>
                </select>
              </label>

              <label style={{ fontSize: "0.84rem", fontWeight: 600 }}>
                Interested In
                <select
                  className="select"
                  style={{ marginTop: 5 }}
                  value={form.looking_for}
                  onChange={(e) => setForm({ ...form, looking_for: e.target.value })}
                >
                  <option value="everyone">Everyone</option>
                  <option value="women">Women</option>
                  <option value="men">Men</option>
                  <option value="nonbinary">Non-binary</option>
                </select>
              </label>
            </div>

            <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr", gap: 12 }}>
              <label style={{ fontSize: "0.84rem", fontWeight: 600 }}>
                City / Location *
                <input
                  className="input"
                  style={{ marginTop: 5 }}
                  required
                  placeholder="e.g. New York, London, Bangalore"
                  value={form.location}
                  onChange={(e) => setForm({ ...form, location: e.target.value })}
                />
              </label>
              <label style={{ fontSize: "0.84rem", fontWeight: 600 }}>
                Neighborhood / Favorite Spot
                <input
                  className="input"
                  style={{ marginTop: 5 }}
                  placeholder="e.g. Downtown, West Village"
                  value={form.neighborhood}
                  onChange={(e) => setForm({ ...form, neighborhood: e.target.value })}
                />
              </label>
            </div>

            <label style={{ fontSize: "0.84rem", fontWeight: 600 }}>
              Work / Study / Headline
              <input
                className="input"
                style={{ marginTop: 5 }}
                placeholder="e.g. Product Designer, Graduate Student, Photographer"
                value={form.occupation}
                onChange={(e) => setForm({ ...form, occupation: e.target.value })}
              />
            </label>

            <label style={{ fontSize: "0.84rem", fontWeight: 600 }}>
              Bio
              <textarea
                className="textarea"
                rows={3}
                style={{ marginTop: 5 }}
                maxLength={500}
                placeholder="Share what you're into, your ideal weekend, or your favorite coffee spot..."
                value={form.bio}
                onChange={(e) => setForm({ ...form, bio: e.target.value })}
              />
            </label>

            <div>
              <div style={{ fontSize: "0.84rem", fontWeight: 600, marginBottom: 6 }}>Interests (up to 8)</div>
              <div style={{ display: "flex", gap: 8 }}>
                <input
                  className="input"
                  placeholder="Add an interest (e.g. Coffee, Travel, Music, Cooking)"
                  value={newInterest}
                  onChange={(e) => setNewInterest(e.target.value)}
                  onKeyDown={(e) => {
                    if (e.key === "Enter") {
                      e.preventDefault();
                      addInterest();
                    }
                  }}
                />
                <button type="button" className="btn btn-secondary" onClick={addInterest}>
                  <Plus size={16} />
                  Add
                </button>
              </div>

              <div className="tags-row">
                {form.interests.map((tag) => (
                  <span key={tag} className="tag" style={{ display: "inline-flex", alignItems: "center", gap: 5 }}>
                    {tag}
                    <button
                      type="button"
                      onClick={() => removeInterest(tag)}
                      style={{ border: "none", background: "transparent", cursor: "pointer", padding: 0, display: "grid" }}
                      aria-label={`Remove ${tag}`}
                    >
                      <X size={13} />
                    </button>
                  </span>
                ))}
              </div>
            </div>

            <button type="submit" className="btn btn-primary" disabled={saving}>
              <Save size={16} />
              {saving ? "Saving..." : "Save Profile"}
            </button>
          </form>

          {user.profile_completed && (
            <form
              onSubmit={handlePasswordChange}
              style={{ marginTop: 26, paddingTop: 22, borderTop: "1px solid var(--border)", display: "grid", gap: 12 }}
            >
              <h3 style={{ margin: 0, fontSize: "1.05rem", display: "flex", alignItems: "center", gap: 7 }}>
                <KeyRound size={16} color="#4f46e5" />
                Change Login Password
              </h3>
              <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr 1fr", gap: 10 }}>
                <input
                  className="input"
                  type="password"
                  required
                  placeholder="Current password"
                  value={pwForm.current}
                  onChange={(e) => setPwForm({ ...pwForm, current: e.target.value })}
                />
                <input
                  className="input"
                  type="password"
                  required
                  minLength={6}
                  placeholder="New password (min 6)"
                  value={pwForm.next}
                  onChange={(e) => setPwForm({ ...pwForm, next: e.target.value })}
                />
                <input
                  className="input"
                  type="password"
                  required
                  minLength={6}
                  placeholder="Confirm new password"
                  value={pwForm.confirm}
                  onChange={(e) => setPwForm({ ...pwForm, confirm: e.target.value })}
                />
              </div>
              <button type="submit" className="btn btn-secondary" style={{ width: "fit-content" }} disabled={pwBusy}>
                {pwBusy ? "Updating..." : "Update Password"}
              </button>
            </form>
          )}
        </section>
      </div>
    </div>
  );
}
