import { useEffect, useState } from "react";
import { ArrowLeft, ArrowRight, CheckCircle2, Sparkles } from "lucide-react";
import { api } from "../api";

export default function QuestionnaireView({ user, mandatory = false, onCompleted, onBackToProfile }) {
  const [sections, setSections] = useState([]);
  const [questions, setQuestions] = useState([]);
  const [answers, setAnswers] = useState(() => ({ ...(user?.questionnaire_answers || {}) }));
  const [sectionIdx, setSectionIdx] = useState(0);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState("");

  useEffect(() => {
    api
      .getQuestionnaire()
      .then((res) => {
        setSections(res.sections || []);
        setQuestions(res.questions || []);
      })
      .catch((err) => setError(err.message))
      .finally(() => setLoading(false));
  }, []);

  if (loading) {
    return (
      <div className="card quiz-shell" style={{ padding: 48, textAlign: "center", color: "var(--text-muted)" }}>
        Loading compatibility questions...
      </div>
    );
  }

  const totalCount = questions.length;
  const answeredCount = questions.filter((q) => Boolean(answers[q.id])).length;
  const pct = totalCount > 0 ? Math.round((answeredCount / totalCount) * 100) : 0;

  const currentSection = sections[sectionIdx] || "";
  const sectionQuestions = questions.filter((q) => q.section === currentSection);
  const sectionComplete = sectionQuestions.every((q) => Boolean(answers[q.id]));
  const isLastSection = sectionIdx >= sections.length - 1;

  function selectOption(qid, letter) {
    setError("");
    setAnswers((prev) => ({ ...prev, [qid]: letter }));
  }

  function handleNextSection() {
    if (!sectionComplete) {
      setError("Please answer every question in this section before continuing.");
      return;
    }
    setError("");
    setSectionIdx((i) => Math.min(sections.length - 1, i + 1));
    window.scrollTo({ top: 0, behavior: "smooth" });
  }

  async function handleSubmit() {
    const missing = questions.filter((q) => !answers[q.id]);
    if (missing.length > 0) {
      const targetSecIndex = sections.indexOf(missing[0].section);
      if (targetSecIndex >= 0) setSectionIdx(targetSecIndex);
      setError(`Please answer all 26 questions (question #${missing[0].id} is unanswered).`);
      return;
    }

    setSaving(true);
    setError("");
    try {
      const res = await api.saveQuestionnaire(answers);
      onCompleted?.(res.user);
    } catch (err) {
      setError(err.message);
    } finally {
      setSaving(false);
    }
  }

  return (
    <div className="quiz-shell">
      {mandatory && (
        <div className="alert-info" style={{ marginBottom: 18, display: "flex", alignItems: "center", gap: 10 }}>
          <Sparkles size={18} />
          <span>
            <strong>Step 2 of 2: Compatibility Questions</strong> — Answer these 26 quick questions so we can find your
            best match suggestions.
          </span>
        </div>
      )}

      <section className="card" style={{ padding: 26 }}>
        <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", gap: 12, flexWrap: "wrap" }}>
          <div>
            <div style={{ fontSize: "0.78rem", fontWeight: 700, color: "var(--secondary)", textTransform: "uppercase" }}>
              Section {sectionIdx + 1} of {sections.length}
            </div>
            <h2 style={{ margin: "4px 0 0", fontSize: "1.4rem" }}>{currentSection}</h2>
          </div>

          <div style={{ textAlign: "right" }}>
            <div style={{ fontWeight: 700, fontSize: "0.92rem" }}>
              {answeredCount} / {totalCount} answered
            </div>
            <div style={{ fontSize: "0.78rem", color: "var(--text-muted)" }}>{pct}% complete</div>
          </div>
        </div>

        <div className="quiz-progress-track" style={{ marginTop: 14 }}>
          <div className="quiz-progress-fill" style={{ width: `${pct}%` }} />
        </div>

        <div style={{ display: "flex", gap: 6, flexWrap: "wrap", marginTop: 14 }}>
          {sections.map((sec, idx) => {
            const secQs = questions.filter((q) => q.section === sec);
            const done = secQs.length > 0 && secQs.every((q) => Boolean(answers[q.id]));
            return (
              <button
                key={sec}
                type="button"
                className={`btn ${idx === sectionIdx ? "btn-primary" : "btn-secondary"}`}
                style={{ padding: "5px 10px", fontSize: "0.76rem" }}
                onClick={() => {
                  setError("");
                  setSectionIdx(idx);
                }}
              >
                {done && <CheckCircle2 size={12} />}
                {idx + 1}. {sec.split(" ")[0]}
              </button>
            );
          })}
        </div>

        {error && (
          <div className="alert-error" style={{ marginTop: 16 }}>
            {error}
          </div>
        )}

        <div style={{ display: "grid", gap: 20, marginTop: 22 }}>
          {sectionQuestions.map((q) => (
            <div
              key={q.id}
              style={{
                padding: 16,
                borderRadius: 16,
                border: "1px solid var(--border)",
                background: answers[q.id] ? "#fcfbfd" : "#fff",
              }}
            >
              <div style={{ fontWeight: 700, fontSize: "0.98rem" }}>
                {q.id}. {q.text}
              </div>

              <div className="quiz-options-grid">
                {Object.entries(q.options).map(([letter, label]) => {
                  const selected = answers[q.id] === letter;
                  return (
                    <button
                      key={letter}
                      type="button"
                      className={`quiz-option-btn ${selected ? "selected" : ""}`}
                      onClick={() => selectOption(q.id, letter)}
                    >
                      <span className="quiz-option-letter">{letter}</span>
                      <span>{label}</span>
                    </button>
                  );
                })}
              </div>
            </div>
          ))}
        </div>

        <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", gap: 12, marginTop: 24, flexWrap: "wrap" }}>
          <div style={{ display: "flex", gap: 8 }}>
            {!mandatory && onBackToProfile && (
              <button type="button" className="btn btn-ghost" onClick={onBackToProfile}>
                Back to Profile
              </button>
            )}
            {sectionIdx > 0 && (
              <button
                type="button"
                className="btn btn-secondary"
                onClick={() => {
                  setError("");
                  setSectionIdx((i) => Math.max(0, i - 1));
                }}
              >
                <ArrowLeft size={16} />
                Previous
              </button>
            )}
          </div>

          {!isLastSection ? (
            <button type="button" className="btn btn-primary" onClick={handleNextSection}>
              Next Section
              <ArrowRight size={16} />
            </button>
          ) : (
            <button type="button" className="btn btn-primary" disabled={saving} onClick={handleSubmit}>
              <Sparkles size={16} />
              {saving ? "Calculating Matches..." : "Save & See Suggested Matches"}
            </button>
          )}
        </div>
      </section>
    </div>
  );
}
