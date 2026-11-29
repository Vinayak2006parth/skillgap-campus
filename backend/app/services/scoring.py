from collections import defaultdict
from typing import Dict, List, Set, Tuple

from app.models import (
    CompanyLead,
    ExtractedPostingSkills,
    NormalizedPosting,
    PostingEvidence,
    SkillDemandItem,
)
from app.services.skills import normalize_skill_list


def compute_skill_demand(
    postings: List[NormalizedPosting],
    extractions: List[ExtractedPostingSkills],
) -> List[SkillDemandItem]:
    """Compute demand_share per skill: required=1.0, nice_to_have=0.5, divided by total postings."""
    if not postings or not extractions:
        return []

    posting_by_id: Dict[str, NormalizedPosting] = {p.job_id: p for p in postings}
    ext_by_id: Dict[str, ExtractedPostingSkills] = {e.job_id: e for e in extractions if e.job_id in posting_by_id}
    total = len(ext_by_id)
    if total == 0:
        return []

    weighted_sums: Dict[str, float] = defaultdict(float)
    mention_counts: Dict[str, int] = defaultdict(int)
    req_counts: Dict[str, int] = defaultdict(int)
    nice_counts: Dict[str, int] = defaultdict(int)
    evidence_map: Dict[str, List[PostingEvidence]] = defaultdict(list)

    for job_id, ext in ext_by_id.items():
        posting = posting_by_id[job_id]
        req_norm = normalize_skill_list(ext.required_skills)
        nice_norm = normalize_skill_list(ext.nice_to_have)

        req_set = {s.lower() for s in req_norm}
        seen_in_posting: Dict[str, Tuple[str, float]] = {}

        for skill in req_norm:
            seen_in_posting[skill.lower()] = (skill, 1.0)
        for skill in nice_norm:
            key = skill.lower()
            if key not in req_set and key not in seen_in_posting:
                seen_in_posting[key] = (skill, 0.5)

        for skill_display, weight in seen_in_posting.values():
            weighted_sums[skill_display] += weight
            mention_counts[skill_display] += 1
            if weight >= 1.0:
                req_counts[skill_display] += 1
            else:
                nice_counts[skill_display] += 1
            evidence_map[skill_display].append(
                PostingEvidence(
                    job_id=posting.job_id,
                    title=posting.title,
                    company=posting.company,
                    location=posting.location,
                    apply_link=posting.apply_link,
                    source=posting.source,
                    weight=weight,
                )
            )

    items: List[SkillDemandItem] = []
    for skill, wsum in weighted_sums.items():
        items.append(
            SkillDemandItem(
                skill=skill,
                demand_share=round(wsum / total, 4),
                weighted_count=round(wsum, 2),
                mention_count=mention_counts[skill],
                required_count=req_counts[skill],
                nice_to_have_count=nice_counts[skill],
                total_postings=total,
                evidence=evidence_map[skill],
            )
        )

    items.sort(key=lambda x: (-x.demand_share, -x.mention_count, x.skill.lower()))
    return items


def compute_match_and_gaps(
    top_skills: List[SkillDemandItem],
    student_skills: List[str],
) -> Tuple[float, List[str], List[SkillDemandItem]]:
    """Compute match score (0-100) and missing skills against top-15 market skills."""
    top_15 = top_skills[:15]
    if not top_15:
        return 0.0, [], []

    normalized_student = normalize_skill_list(student_skills)
    student_set: Set[str] = {s.lower() for s in normalized_student}

    total_weight = sum(item.demand_share for item in top_15)
    matched_weight = 0.0
    covered: List[str] = []
    missing: List[SkillDemandItem] = []

    for item in top_15:
        if item.skill.lower() in student_set:
            matched_weight += item.demand_share
            covered.append(item.skill)
        else:
            missing.append(item)

    score = round((matched_weight / total_weight) * 100.0, 1) if total_weight > 0 else 0.0
    return score, covered, missing


def extract_hiring_companies(postings: List[NormalizedPosting], limit: int = 8) -> List[CompanyLead]:
    """Summarize top hiring companies from cached live postings."""
    grouped: Dict[str, List[NormalizedPosting]] = defaultdict(list)
    for p in postings:
        if p.company and p.company.lower() != "unknown company":
            grouped[p.company].append(p)

    leads: List[CompanyLead] = []
    for company, items in grouped.items():
        first = items[0]
        leads.append(
            CompanyLead(
                company=company,
                openings=len(items),
                sample_title=first.title,
                location=first.location,
                apply_link=first.apply_link,
            )
        )
    leads.sort(key=lambda x: (-x.openings, x.company.lower()))
    return leads[:limit]
