import { useState } from "react";
import { Send, UserPlus, X } from "lucide-react";
import { api } from "../api";

export default function ChatRequestModal({ targetUser, onClose, onSent }) {
  const [intro, setIntro] = useState("");
  const [sending, setSending] = useState(false);
  const [error, setError] = useState("");

  async function handleSubmit(e) {
    e.preventDefault();
    setSending(true);
    setError("");
    try {
      const res = await api.sendChatRequest(targetUser.id, intro);
      onSent?.(res);
      onClose();
    } catch (err) {
      setError(err.message);
    } finally {
      setSending(false);
    }
  }

  return (
    <div className="modal-backdrop" role="dialog" aria-modal="true">
      <div className="card modal-card">
        <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", marginBottom: 12 }}>
          <div style={{ display: "flex", alignItems: "center", gap: 8 }}>
            <UserPlus size={18} color="#4f46e5" />
            <h3 style={{ margin: 0 }}>Request to Chat with {targetUser.name}</h3>
          </div>
          <button type="button" className="btn btn-ghost" style={{ padding: 6 }} onClick={onClose}>
            <X size={16} />
          </button>
        </div>

        <p style={{ marginTop: 0, fontSize: "0.88rem", color: "var(--text-muted)" }}>
          If {targetUser.name} accepts your request, a private chat will open between you two.
        </p>

        {error && (
          <div className="alert-error" style={{ marginBottom: 12 }}>
            {error}
          </div>
        )}

        <form onSubmit={handleSubmit} style={{ display: "grid", gap: 12 }}>
          <label style={{ fontSize: "0.85rem", fontWeight: 600 }}>
            Intro message (optional)
            <textarea
              className="textarea"
              rows={3}
              maxLength={300}
              style={{ marginTop: 6 }}
              placeholder={`Hi ${targetUser.name}, would love to chat!`}
              value={intro}
              onChange={(e) => setIntro(e.target.value)}
            />
          </label>

          <div style={{ display: "flex", justifyContent: "flex-end", gap: 10 }}>
            <button type="button" className="btn btn-ghost" onClick={onClose}>
              Cancel
            </button>
            <button type="submit" className="btn btn-primary" disabled={sending}>
              <Send size={15} />
              {sending ? "Sending..." : "Send Chat Request"}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}
