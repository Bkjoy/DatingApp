"""26-question compatibility questionnaire definition and weighted match scoring."""

from __future__ import annotations

QUESTIONS: list[dict] = [
    # 1. Lifestyle & Goals
    {
        "id": "1",
        "section": "Lifestyle & Goals",
        "text": "What do you enjoy most?",
        "options": {"A": "Travelling", "B": "Watching movies", "C": "Gaming", "D": "Sports & fitness", "E": "Reading & learning"},
        "weight": 1.2,
        "ordinal": False,
    },
    {
        "id": "2",
        "section": "Lifestyle & Goals",
        "text": "What is your biggest passion?",
        "options": {"A": "Career", "B": "Family", "C": "Travel", "D": "Creativity", "E": "Helping others"},
        "weight": 1.5,
        "ordinal": False,
    },
    {
        "id": "3",
        "section": "Lifestyle & Goals",
        "text": "What's your biggest life goal?",
        "options": {"A": "Becoming successful", "B": "Building a happy family", "C": "Becoming financially independent", "D": "Travelling the world", "E": "Making a difference"},
        "weight": 1.6,
        "ordinal": False,
    },
    {
        "id": "4",
        "section": "Lifestyle & Goals",
        "text": "What's your current priority?",
        "options": {"A": "Career growth", "B": "Education", "C": "Finding love", "D": "Self-improvement", "E": "Enjoying life"},
        "weight": 1.4,
        "ordinal": False,
    },
    # 2. Relationship Expectations
    {
        "id": "5",
        "section": "Relationship Expectations",
        "text": "What type of relationship do you want?",
        "options": {"A": "Serious relationship", "B": "Casual dating", "C": "Long-term commitment", "D": "Marriage-oriented", "E": "Still figuring it out"},
        "weight": 3.0,
        "ordinal": False,
    },
    {
        "id": "6",
        "section": "Relationship Expectations",
        "text": "What will you never compromise on?",
        "options": {"A": "Loyalty", "B": "Respect", "C": "Trust", "D": "Honesty", "E": "Personal freedom"},
        "weight": 1.8,
        "ordinal": False,
    },
    {
        "id": "7",
        "section": "Relationship Expectations",
        "text": "What can you compromise on?",
        "options": {"A": "Lifestyle", "B": "Hobbies", "C": "Travel plans", "D": "Daily routines", "E": "Almost nothing"},
        "weight": 1.1,
        "ordinal": False,
    },
    {
        "id": "8",
        "section": "Relationship Expectations",
        "text": "What matters most in a partner?",
        "options": {"A": "Loyalty", "B": "Sense of humour", "C": "Intelligence", "D": "Kindness", "E": "Ambition"},
        "weight": 1.5,
        "ordinal": False,
    },
    {
        "id": "9",
        "section": "Relationship Expectations",
        "text": "What makes love last?",
        "options": {"A": "Trust", "B": "Communication", "C": "Loyalty", "D": "Understanding", "E": "Mutual effort"},
        "weight": 1.5,
        "ordinal": False,
    },
    # 3. Communication & Emotions
    {
        "id": "10",
        "section": "Communication & Emotions",
        "text": "How do you usually communicate?",
        "options": {"A": "Very openly", "B": "Through texting", "C": "Through calls", "D": "Face-to-face", "E": "I take time to open up"},
        "weight": 1.6,
        "ordinal": False,
    },
    {
        "id": "11",
        "section": "Communication & Emotions",
        "text": "How do you handle arguments?",
        "options": {"A": "Talk immediately", "B": "Take some time alone", "C": "Apologize first", "D": "Discuss calmly later", "E": "Avoid arguments"},
        "weight": 1.8,
        "ordinal": False,
    },
    {
        "id": "12",
        "section": "Communication & Emotions",
        "text": "What's your love language?",
        "options": {"A": "Words of affirmation", "B": "Quality time", "C": "Physical touch", "D": "Acts of service", "E": "Receiving gifts"},
        "weight": 1.7,
        "ordinal": False,
    },
    {
        "id": "13",
        "section": "Communication & Emotions",
        "text": "What makes you feel neglected?",
        "options": {"A": "Being ignored", "B": "Lack of attention", "C": "Broken promises", "D": "Lack of affection", "E": "Poor communication"},
        "weight": 1.3,
        "ordinal": False,
    },
    {
        "id": "14",
        "section": "Communication & Emotions",
        "text": "What communication do you expect?",
        "options": {"A": "Regular texting", "B": "Daily phone calls", "C": "Honest conversations", "D": "Occasional updates", "E": "Space and independence"},
        "weight": 2.0,
        "ordinal": False,
    },
    # 4. Love & Commitment
    {
        "id": "15",
        "section": "Love & Commitment",
        "text": "How important is physical intimacy?",
        "options": {"A": "Extremely important", "B": "Very important", "C": "Moderately important", "D": "Not very important", "E": "Not important"},
        "weight": 2.2,
        "ordinal": True,
    },
    {
        "id": "16",
        "section": "Love & Commitment",
        "text": "How important is emotional intimacy?",
        "options": {"A": "Extremely important", "B": "Very important", "C": "Moderately important", "D": "Not very important", "E": "Not important"},
        "weight": 2.2,
        "ordinal": True,
    },
    {
        "id": "17",
        "section": "Love & Commitment",
        "text": "What's your view on marriage?",
        "options": {"A": "Definitely want marriage", "B": "Probably in the future", "C": "Open to it", "D": "Prefer staying unmarried", "E": "Not sure yet"},
        "weight": 2.8,
        "ordinal": True,
    },
    {
        "id": "18",
        "section": "Love & Commitment",
        "text": "How do you handle relationship stress?",
        "options": {"A": "Talk to my partner", "B": "Take personal space", "C": "Spend quality time together", "D": "Find solutions together", "E": "Keep feelings to myself"},
        "weight": 1.7,
        "ordinal": False,
    },
    {
        "id": "19",
        "section": "Love & Commitment",
        "text": "How do you balance love and career?",
        "options": {"A": "Love comes first", "B": "Career comes first", "C": "Both are equally important", "D": "Depends on the situation", "E": "I prefer independence"},
        "weight": 1.8,
        "ordinal": False,
    },
    # 5. Future & Family
    {
        "id": "20",
        "section": "Future & Family",
        "text": "Do you want children someday?",
        "options": {"A": "Definitely yes", "B": "Probably yes", "C": "Maybe", "D": "Probably not", "E": "Definitely not"},
        "weight": 3.0,
        "ordinal": True,
    },
    {
        "id": "21",
        "section": "Future & Family",
        "text": "How should couples manage money?",
        "options": {"A": "Share everything", "B": "Split expenses equally", "C": "Take turns paying", "D": "Keep finances separate", "E": "Decide together based on income"},
        "weight": 2.0,
        "ordinal": False,
    },
    {
        "id": "22",
        "section": "Future & Family",
        "text": "How do you prefer socializing?",
        "options": {"A": "With friends", "B": "With family", "C": "With my partner", "D": "Alone", "E": "A balance of everything"},
        "weight": 1.4,
        "ordinal": False,
    },
    # 6. Interests & Personal Values
    {
        "id": "23",
        "section": "Interests & Personal Values",
        "text": "How do you spend your free time?",
        "options": {"A": "Watching movies", "B": "Going out with friends", "C": "Learning new things", "D": "Travelling", "E": "Staying at home"},
        "weight": 1.3,
        "ordinal": False,
    },
    {
        "id": "24",
        "section": "Interests & Personal Values",
        "text": "What's your ideal adventure?",
        "options": {"A": "Mountain trips", "B": "Beach holidays", "C": "International travel", "D": "Road trips", "E": "Staying somewhere peaceful"},
        "weight": 1.3,
        "ordinal": False,
    },
    {
        "id": "25",
        "section": "Interests & Personal Values",
        "text": "How important is religion or spirituality?",
        "options": {"A": "Extremely important", "B": "Very important", "C": "Somewhat important", "D": "Not very important", "E": "Not important"},
        "weight": 2.4,
        "ordinal": True,
    },
    {
        "id": "26",
        "section": "Interests & Personal Values",
        "text": "How important is personal growth?",
        "options": {"A": "Extremely important", "B": "Very important", "C": "Moderately important", "D": "Not very important", "E": "Not important"},
        "weight": 1.7,
        "ordinal": True,
    },
]

SECTIONS = [
    "Lifestyle & Goals",
    "Relationship Expectations",
    "Communication & Emotions",
    "Love & Commitment",
    "Future & Family",
    "Interests & Personal Values",
]

OPTION_INDEX = {"A": 0, "B": 1, "C": 2, "D": 3, "E": 4}
QUESTION_IDS = [q["id"] for q in QUESTIONS]


def compute_compatibility(answers_a: dict[str, str], answers_b: dict[str, str]) -> dict:
    """Compute overall match percentage, raw answer match percentage, section breakdown, and highlights."""
    if not answers_a or not answers_b:
        return {
            "match_percentage": 0,
            "answer_match_percentage": 0,
            "exact_matches_count": 0,
            "matched_highlights": [],
            "section_scores": {},
        }

    total_earned = 0.0
    total_possible = 0.0
    exact_matches = 0
    highlights: list[tuple[float, str]] = []
    section_totals: dict[str, list[float]] = {s: [0.0, 0.0] for s in SECTIONS}

    for q in QUESTIONS:
        qid = q["id"]
        ans_a = answers_a.get(qid)
        ans_b = answers_b.get(qid)
        if not ans_a or not ans_b:
            continue

        weight = float(q["weight"])
        total_possible += weight
        section_totals[q["section"]][1] += weight

        if ans_a == ans_b:
            earned = weight
            exact_matches += 1
            highlights.append((weight, q["options"][ans_a]))
        elif q["ordinal"] and ans_a in OPTION_INDEX and ans_b in OPTION_INDEX:
            dist = abs(OPTION_INDEX[ans_a] - OPTION_INDEX[ans_b])
            if dist == 1:
                earned = weight * 0.65
            elif dist == 2:
                earned = weight * 0.3
            else:
                earned = 0.0
        else:
            earned = 0.0

        total_earned += earned
        section_totals[q["section"]][0] += earned

    overall_pct = round((total_earned / total_possible) * 100) if total_possible > 0 else 0
    answer_match_pct = round((exact_matches / len(QUESTION_IDS)) * 100) if QUESTION_IDS else 0

    section_scores = {}
    for sec, (sec_earned, sec_possible) in section_totals.items():
        section_scores[sec] = round((sec_earned / sec_possible) * 100) if sec_possible > 0 else 0

    highlights.sort(key=lambda item: item[0], reverse=True)
    unique_highlights: list[str] = []
    for _, label in highlights:
        if label not in unique_highlights:
            unique_highlights.append(label)
        if len(unique_highlights) >= 5:
            break

    return {
        "match_percentage": overall_pct,
        "answer_match_percentage": answer_match_pct,
        "exact_matches_count": exact_matches,
        "matched_highlights": unique_highlights,
        "section_scores": section_scores,
    }


def get_match_compatibility(conn, match_id: int, viewer_id: int) -> dict:
    """Unlock compatibility percentage only after both matched users have sent at least one message."""
    import json

    match_row = conn.execute(
        "SELECT user1_id, user2_id FROM matches WHERE id = ?",
        (match_id,),
    ).fetchone()
    if not match_row:
        return {"compatibility_unlocked": False, "compatibility_status": "not_found", "compatibility": None}

    u1, u2 = match_row["user1_id"], match_row["user2_id"]
    if viewer_id not in (u1, u2):
        return {"compatibility_unlocked": False, "compatibility_status": "forbidden", "compatibility": None}

    partner_id = u2 if viewer_id == u1 else u1
    sender_rows = conn.execute(
        "SELECT DISTINCT sender_id FROM messages WHERE match_id = ?",
        (match_id,),
    ).fetchall()
    senders = {r["sender_id"] for r in sender_rows}

    viewer_sent = viewer_id in senders
    partner_sent = partner_id in senders

    if not (viewer_sent and partner_sent):
        if viewer_sent:
            status_code = "waiting_for_partner"
        elif partner_sent:
            status_code = "waiting_for_you"
        else:
            status_code = "both_needed"
        return {"compatibility_unlocked": False, "compatibility_status": status_code, "compatibility": None}

    users_rows = conn.execute(
        "SELECT id, questionnaire_completed, questionnaire_answers FROM users WHERE id IN (?, ?)",
        (viewer_id, partner_id),
    ).fetchall()
    by_id = {r["id"]: r for r in users_rows}
    viewer_row = by_id.get(viewer_id)
    partner_row = by_id.get(partner_id)

    if not viewer_row or not partner_row or not viewer_row["questionnaire_completed"] or not partner_row["questionnaire_completed"]:
        return {"compatibility_unlocked": False, "compatibility_status": "quiz_incomplete", "compatibility": None}

    try:
        ans_a = json.loads(viewer_row["questionnaire_answers"] or "{}")
    except json.JSONDecodeError:
        ans_a = {}
    try:
        ans_b = json.loads(partner_row["questionnaire_answers"] or "{}")
    except json.JSONDecodeError:
        ans_b = {}

    return {
        "compatibility_unlocked": True,
        "compatibility_status": "unlocked",
        "compatibility": compute_compatibility(ans_a, ans_b),
    }
