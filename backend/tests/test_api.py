import base64
import io
import sys
import zipfile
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


def test_report_data_includes_full_postings_and_extracted_skills() -> None:
    res = client.post(
        "/report-data",
        json={
            "role": "Web Developer",
            "city": "Jaipur",
            "branch": "CSE",
            "skills": ["HTML", "CSS", "JavaScript", "Python"],
        },
    )
    assert res.status_code == 200
    body = res.json()
    assert body["role"] == "Web Developer"
    assert body["postings"]
    assert len({row["posting"]["job_id"] for row in body["postings"]}) == len(body["postings"])
    assert all("required_skills" in row and "nice_to_have" in row for row in body["postings"])
    assert all(row["posting"]["source"] in {"linkedin", "google_jobs"} for row in body["postings"])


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


def test_extract_resume_skills_txt_docx_and_pdf() -> None:
    txt_bytes = b"Built full stack apps with React, Node.js, PostgreSQL, Docker, and Python."
    res_txt = client.post(
        "/extract-resume-skills",
        json={
            "filename": "resume.txt",
            "content_base64": base64.b64encode(txt_bytes).decode("ascii"),
        },
    )
    assert res_txt.status_code == 200
    skills_txt = res_txt.json()["detected_skills"]
    for expected in ("React", "Node.js", "PostgreSQL", "Docker", "Python"):
        assert expected in skills_txt

    buf = io.BytesIO()
    with zipfile.ZipFile(buf, "w") as zf:
        zf.writestr(
            "word/document.xml",
            '<w:document xmlns:w="http://schemas.openxmlformats.org/wordprocessingml/2006/main">'
            "<w:body><w:p><w:r><w:t>Skills: FastAPI, Kubernetes, SQL, Git</w:t></w:r></w:p></w:body>"
            "</w:document>",
        )
    res_docx = client.post(
        "/extract-resume-skills",
        json={
            "filename": "cv.docx",
            "content_base64": base64.b64encode(buf.getvalue()).decode("ascii"),
        },
    )
    assert res_docx.status_code == 200
    skills_docx = res_docx.json()["detected_skills"]
    for expected in ("FastAPI", "Kubernetes", "SQL", "Git"):
        assert expected in skills_docx

    guide_pdf = Path(__file__).resolve().parents[2] / "SkillGap_Campus_Teammate_Guide.pdf"
    if guide_pdf.exists():
        res_pdf = client.post(
            "/extract-resume-skills",
            json={
                "filename": "guide.pdf",
                "content_base64": base64.b64encode(guide_pdf.read_bytes()).decode("ascii"),
            },
        )
        assert res_pdf.status_code == 200
        assert res_pdf.json()["extracted_chars"] > 100
        assert len(res_pdf.json()["detected_skills"]) > 0


def test_recommend_roles_with_matching_jobs() -> None:
    web_res = client.post(
        "/recommend-roles",
        json={
            "city": "Jaipur",
            "branch": "CSE",
            "skills": ["HTML", "CSS", "JavaScript", "React", "Tailwind CSS"],
            "fetch_live_top": False,
        },
    )
    assert web_res.status_code == 200
    web_body = web_res.json()
    assert web_body["best_role"] is not None
    assert len(web_body["recommendations"]) > 0
    # Cached Web Developer in Jaipur has real job matches
    web_item = next((r for r in web_body["recommendations"] if r["role"] == "Web Developer"), None)
    assert web_item is not None
    assert web_item["market_backed"] is True
    assert len(web_item["matching_jobs"]) > 0
    assert len(web_item["matching_jobs"][0]["matched_skills"]) > 0

    devops_res = client.post(
        "/recommend-roles",
        json={
            "city": "Jaipur",
            "branch": "CSE",
            "skills": ["Linux", "Docker", "Kubernetes", "AWS", "Terraform", "CI/CD"],
            "fetch_live_top": False,
        },
    )
    assert devops_res.status_code == 200
    assert devops_res.json()["best_role"]["role"] in ("DevOps Engineer", "Cloud Engineer")


def test_internships_hub_2nd_and_3rd_year() -> None:
    from app.services.skills import has_paid_training_warning, is_intern_posting

    assert is_intern_posting("Software Engineer Intern", "") is True
    assert is_intern_posting("Sales Operations Coordinator", "Works with internal teams") is False
    assert has_paid_training_warning("Pay registration fee for certificate") is True
    assert has_paid_training_warning("Monthly stipend 20000 INR") is False

    res_2nd = client.post(
        "/internships",
        json={
            "year": "2nd",
            "track": "Software Engineer Intern",
            "city": "Jaipur",
            "branch": "CSE",
            "skills": ["HTML", "CSS", "JavaScript", "Git"],
            "fetch_live": False,
        },
    )
    assert res_2nd.status_code == 200
    body2 = res_2nd.json()
    assert body2["year"] == "2nd"
    assert len(body2["starter_checklist"]) == 4
    assert body2["market_backed"] is True
    assert len(body2["postings"]) > 0
    assert all(
        m["skill"].lower() not in {"kubernetes", "terraform", "system design"}
        for m in body2["missing_skills"]
    )

    res_3rd = client.post(
        "/internships",
        json={
            "year": "3rd",
            "track": "Software Engineer Intern",
            "city": "Jaipur",
            "branch": "CSE",
            "skills": ["HTML", "CSS", "JavaScript", "Git"],
            "fetch_live": False,
        },
    )
    assert res_3rd.status_code == 200
    assert res_3rd.json()["year"] == "3rd"
