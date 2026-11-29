import sys
from pathlib import Path
from fastapi.testclient import TestClient

sys.path.insert(0, str(Path(__file__).resolve().parents[1]))

from app.cache import get_connection  # noqa: E402
from app.main import app  # noqa: E402
from app.services.skills import normalize_skill  # noqa: E402


client = TestClient(app)


def test_health_and_roles() -> None:
    res = client.get("/health")
    assert res.status_code == 200
    assert res.json()["status"] == "ok"

    roles_res = client.get("/roles")
    assert roles_res.status_code == 200
    body = roles_res.json()
    assert "Web Developer" in body["roles"]
    assert "Data Analyst" in body["roles"]
    assert "Software Engineer Intern" in body["roles"]


def test_skill_normalization_deterministic() -> None:
    assert normalize_skill("ReactJS") == "React"
    assert normalize_skill("React.js") == "React"
    assert normalize_skill("Java") == "Java"
    assert normalize_skill("JavaScript") == "JavaScript"
    assert normalize_skill("NodeJS") == "Node.js"


def test_analyze_and_roadmap_all_three_roles_cached() -> None:
    for role in ("Web Developer", "Data Analyst", "Software Engineer Intern"):
        res = client.post(
            "/analyze",
            json={
                "role": role,
                "city": "Jaipur",
                "branch": "CSE",
                "skills": ["HTML", "CSS", "JavaScript", "Python"],
            },
        )
        assert res.status_code == 200
        data = res.json()
        assert data["total_postings"] >= 15
        assert 0.0 <= data["match_score"] <= 100.0
        assert len(data["top_skills"]) > 0

        missing_names = [m["skill"] for m in data["missing_skills"][:4]]
        road_res = client.post(
            "/roadmap",
            json={"role": role, "city": "Jaipur", "missing_skills": missing_names},
        )
        assert road_res.status_code == 200
        road = road_res.json()
        assert len(road["weeks"]) == 4
        for week in road["weeks"]:
            for resource in week["resources"]:
                assert resource["url"].startswith("http")


def test_survey_requires_consent_and_marks_real_row() -> None:
    bad = client.post(
        "/survey",
        json={
            "branch": "CSE",
            "target_role": "Web Developer",
            "skills": ["HTML", "CSS", "React"],
            "consent": False,
        },
    )
    assert bad.status_code == 400

    good = client.post(
        "/survey",
        json={
            "branch": "CSE",
            "target_role": "Web Developer",
            "skills": ["HTML", "CSS", "React", "Git"],
            "consent": True,
        },
    )
    assert good.status_code == 200
    payload = good.json()
    assert payload["is_sample"] is False
    assert payload["student_id"].startswith("stu_")

    # Clean up synthetic test row so DB keeps only sample cohort + genuine user submissions
    with get_connection() as conn:
        conn.execute("DELETE FROM results WHERE student_id = ?", (payload["student_id"],))
        conn.execute("DELETE FROM students WHERE id = ?", (payload["student_id"],))


def test_campus_report() -> None:
    res = client.get("/campus-report", params={"branch": "CSE", "role": "Web Developer", "city": "Jaipur"})
    assert res.status_code == 200
    report = res.json()
    assert report["sample_count"] >= 1
    assert len(report["top_gaps"]) > 0
    assert len(report["workshops"]) > 0
