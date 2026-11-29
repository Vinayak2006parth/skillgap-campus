"""Evaluate skill extraction agreement against 20 hand-labelled job postings."""

import asyncio
import json
import sys
from pathlib import Path
from typing import List, Set

ROOT = Path(__file__).resolve().parents[1]
sys.path.insert(0, str(ROOT / "backend"))

from app.models import NormalizedPosting  # noqa: E402
from app.services.llm import extract_skills_for_postings  # noqa: E402
from app.services.skills import normalize_skill_list  # noqa: E402


async def run_eval() -> int:
    dataset_path = Path(__file__).resolve().parent / "labeled_postings.json"
    rows = json.loads(dataset_path.read_text(encoding="utf-8"))

    postings = [
        NormalizedPosting(
            job_id=r["job_id"],
            title=r["title"],
            company="Eval Benchmark",
            location="Jaipur",
            description=r["description"],
            source="linkedin",
        )
        for r in rows
    ]

    extractions, _, mode = await extract_skills_for_postings(postings)
    ext_map = {e.job_id: e for e in extractions}

    jaccards: List[float] = []
    precisions: List[float] = []
    recalls: List[float] = []

    print(f"Running skill-extraction evaluation on {len(rows)} hand-labelled postings (mode={mode}):\n")
    for row in rows:
        expected: Set[str] = {
            s.lower()
            for s in normalize_skill_list(row["expected_required"] + row["expected_nice_to_have"])
        }
        ext = ext_map[row["job_id"]]
        predicted: Set[str] = {
            s.lower()
            for s in normalize_skill_list(ext.required_skills + ext.nice_to_have)
        }

        intersection = expected & predicted
        union = expected | predicted
        precision = len(intersection) / len(predicted) if predicted else 1.0
        recall = len(intersection) / len(expected) if expected else 1.0
        jaccard = len(intersection) / len(union) if union else 1.0

        precisions.append(precision)
        recalls.append(recall)
        jaccards.append(jaccard)

        missing = sorted(expected - predicted)
        extra = sorted(predicted - expected)
        print(
            f"  [{row['job_id']}] {row['title']:<40} "
            f"P={precision:.2f} R={recall:.2f} J={jaccard:.2f}"
            + (f" | missed={missing}" if missing else "")
            + (f" | extra={extra}" if extra else "")
        )

    avg_p = sum(precisions) / len(precisions)
    avg_r = sum(recalls) / len(recalls)
    avg_j = sum(jaccards) / len(jaccards)
    f1 = (2 * avg_p * avg_r / (avg_p + avg_r)) if (avg_p + avg_r) else 0.0

    print("\n=== EVALUATION SUMMARY ===")
    print(f"  Postings evaluated : {len(rows)}")
    print(f"  Extraction mode    : {mode}")
    print(f"  Mean Precision     : {avg_p * 100:.1f}%")
    print(f"  Mean Recall        : {avg_r * 100:.1f}%")
    print(f"  F1 Agreement       : {f1 * 100:.1f}%")
    print(f"  Mean Jaccard       : {avg_j * 100:.1f}%")
    return 0


if __name__ == "__main__":
    raise SystemExit(asyncio.run(run_eval()))
