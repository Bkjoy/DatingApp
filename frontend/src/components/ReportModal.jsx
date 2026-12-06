import { useState } from "react";
import { Flag, X } from "lucide-react";
import { api } from "../api";

const REPORT_REASONS = [
  "Inappropriate messages or harassment",
  "Fake profile / Impersonation",
  "Spam / Promotional links",
  "Safety concern",
];

export default function ReportModal({ targetUser, matchId = null, onClose, onSubmitted }) {
  const [reason, setReason] = useState(REPORT_REASONS[0]);
  const [details, setDetails] = useState("");
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState("");

  async function handleSubmit(e) {
    e.preventDefault();
    setSubmitting(true);
    setError("");
    try {
      await api.createReport({
        reported_user_id: targetUser.id,
        match_id: matchId,
        reason,
        details,
      });
      onSubmitted?.();
      onClose();
    } catch (err) {
      setError(err.message);
    } finally {
      setSubmitting(false);
    }
  }

  return (
    <div className="modal-backdrop" role="dialog" aria-modal="true">
      <div className="card modal-card">
        <div style={{ display: "flex", alignItems: "center", justifyContent: "space-between", marginBottom: 14 }}>
          <div style={{ display: "flex", alignItems: "center", gap: 8 }}>
            <Flag size={18} color="#ef4444" />
            <h3 style={{ margin: 0 }}>Report {targetUser.name}</h3>
          </div>
          <button type="button" className="btn btn-ghost" style={{ padding: 6 }} onClick={onClose}>
            <X size={16} />
          </button>
        </div>

        <p style={{ marginTop: 0, fontSize: "0.88rem", color: "var(--text-muted)" }}>
          Reports go straight to our Trust &amp; Safety moderation console.
        </p>

        {error && (
          <div className="alert-error" style={{ marginBottom: 12 }}>
            {error}
          </div>
        )}

        <form onSubmit={handleSubmit} style={{ display: "grid", gap: 12 }}>
          <label style={{ fontSize: "0.85rem", fontWeight: 600 }}>
            Reason
            <select className="select" style={{ marginTop: 6 }} value={reason} onChange={(e) => setReason(e.target.value)}>
              {REPORT_REASONS.map((r) => (
                <option key={r} value={r}>
                  {r}
                </option>
              ))}
            </select>
          </label>

          <label style={{ fontSize: "0.85rem", fontWeight: 600 }}>
            Additional context (optional)
            <textarea
              className="textarea"
              rows={3}
              style={{ marginTop: 6 }}
              placeholder="Share any helpful details for moderators..."
              value={details}
              onChange={(e) => setDetails(e.target.value)}
            />
          </label>

          <div style={{ display: "flex", justifyContent: "flex-end", gap: 10 }}>
            <button type="button" className="btn btn-ghost" onClick={onClose}>
              Cancel
            </button>
            <button type="submit" className="btn btn-danger" disabled={submitting}>
              {submitting ? "Submitting..." : "Submit Report"}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}
