from collections import defaultdict
from statistics import median
from typing import Dict, List, Optional, Set, Tuple

from app.models import (
    CompanyLead,
    CompensationSummary,
    ExtractedPostingSkills,
    NormalizedPosting,
    PostingEvidence,
    SkillDemandItem,
    UnlockedJobOpportunity,
)
from app.services.skills import normalize_skill_list

BUCKET_ORDER = {"new": 0, "closing_soon": 1, "other": 2}


def priority_sort_tuple(
    priority_bucket: str,
    posted_hours_ago: Optional[int],
    deadline_days_left: Optional[int],
) -> Tuple[int, int, int]:
    """Order jobs by bucket: New (newest first) -> Closing Soon (earliest deadline) -> Others."""
    rank = BUCKET_ORDER.get(priority_bucket, 2)
    hours_key = posted_hours_ago if posted_hours_ago is not None else 999999
    dl_key = deadline_days_left if deadline_days_left is not None else 999999
    return (rank, hours_key if rank == 0 else dl_key, hours_key)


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
    skill_annual_lpas: Dict[str, List[float]] = defaultdict(list)
    skill_monthly_inrs: Dict[str, List[float]] = defaultdict(list)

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

        annual_mid: Optional[float] = None
        if posting.salary_min_lpa is not None and posting.salary_max_lpa is not None:
            mid = (posting.salary_min_lpa + posting.salary_max_lpa) / 2.0
            if mid >= 1.5 and "intern" not in posting.title.lower():
                annual_mid = mid
        monthly_mid: Optional[float] = None
        if posting.salary_min_monthly_inr is not None and posting.salary_max_monthly_inr is not None:
            monthly_mid = (posting.salary_min_monthly_inr + posting.salary_max_monthly_inr) / 2.0

        for skill_display, weight in seen_in_posting.values():
            weighted_sums[skill_display] += weight
            mention_counts[skill_display] += 1
            if weight >= 1.0:
                req_counts[skill_display] += 1
            else:
                nice_counts[skill_display] += 1
            if annual_mid is not None:
                skill_annual_lpas[skill_display].append(annual_mid)
            if monthly_mid is not None:
                skill_monthly_inrs[skill_display].append(monthly_mid)
            evidence_map[skill_display].append(
                PostingEvidence(
                    job_id=posting.job_id,
                    title=posting.title,
                    company=posting.company,
                    location=posting.location,
                    apply_link=posting.apply_link,
                    source=posting.source,
                    weight=weight,
                    salary_text=posting.salary_text,
                    is_remote=posting.is_remote,
                    employment_type=posting.employment_type,
                    apply_options=posting.apply_options,
                    posted_date=posting.posted_date,
                    posted_hours_ago=posting.posted_hours_ago,
                    is_new_job=posting.is_new_job,
                    deadline_text=posting.deadline_text,
                    deadline_days_left=posting.deadline_days_left,
                    is_closing_soon=posting.is_closing_soon,
                    priority_bucket=posting.priority_bucket,
                )
            )

    items: List[SkillDemandItem] = []
    for skill, wsum in weighted_sums.items():
        lpas = skill_annual_lpas.get(skill, [])
        mos = skill_monthly_inrs.get(skill, [])
        ev_sorted = sorted(
            evidence_map[skill],
            key=lambda e: (*priority_sort_tuple(e.priority_bucket, e.posted_hours_ago, e.deadline_days_left), -e.weight),
        )
        items.append(
            SkillDemandItem(
                skill=skill,
                demand_share=round(wsum / total, 4),
                weighted_count=round(wsum, 2),
                mention_count=mention_counts[skill],
                required_count=req_counts[skill],
                nice_to_have_count=nice_counts[skill],
                total_postings=total,
                salary_postings_count=len(lpas) + len(mos),
                median_annual_lpa=round(float(median(lpas)), 1) if lpas else None,
                median_monthly_inr=int(round(float(median(mos)))) if mos else None,
                evidence=ev_sorted,
            )
        )

    items.sort(key=lambda x: (-x.demand_share, -x.mention_count, x.skill.lower()))
    return items


def compute_compensation_summary(postings: List[NormalizedPosting]) -> CompensationSummary:
    """Aggregate real INR salary, internship stipend, and work-mode stats across postings."""
    monthly_mins: List[int] = []
    monthly_maxs: List[int] = []
    monthly_mids: List[float] = []
    annual_mins: List[float] = []
    annual_maxs: List[float] = []
    annual_mids: List[float] = []
    sample_ranges: List[str] = []
    seen_samples: Set[str] = set()

    remote_count = 0
    internship_count = 0
    fulltime_count = 0
    disclosed_count = 0

    for p in postings:
        if p.is_remote:
            remote_count += 1
        emp = (p.employment_type or "").lower()
        if "intern" in emp or "intern" in p.title.lower():
            internship_count += 1
        if "full" in emp:
            fulltime_count += 1
        if p.salary_text:
            disclosed_count += 1
            if p.salary_text not in seen_samples and len(sample_ranges) < 5:
                seen_samples.add(p.salary_text)
                sample_ranges.append(p.salary_text)
        if p.salary_min_monthly_inr is not None and p.salary_max_monthly_inr is not None:
            monthly_mins.append(p.salary_min_monthly_inr)
            monthly_maxs.append(p.salary_max_monthly_inr)
            monthly_mids.append((p.salary_min_monthly_inr + p.salary_max_monthly_inr) / 2.0)
        if p.salary_min_lpa is not None and p.salary_max_lpa is not None:
            mid_lpa = (p.salary_min_lpa + p.salary_max_lpa) / 2.0
            if mid_lpa >= 1.5 and "intern" not in p.title.lower():
                annual_mins.append(p.salary_min_lpa)
                annual_maxs.append(p.salary_max_lpa)
                annual_mids.append(mid_lpa)

    return CompensationSummary(
        disclosed_count=disclosed_count,
        total_postings=len(postings),
        monthly_min_inr=min(monthly_mins) if monthly_mins else None,
        monthly_max_inr=max(monthly_maxs) if monthly_maxs else None,
        monthly_median_inr=int(round(float(median(monthly_mids)))) if monthly_mids else None,
        annual_min_lpa=round(min(annual_mins), 1) if annual_mins else None,
        annual_max_lpa=round(max(annual_maxs), 1) if annual_maxs else None,
        annual_median_lpa=round(float(median(annual_mids)), 1) if annual_mids else None,
        remote_count=remote_count,
        internship_count=internship_count,
        fulltime_count=fulltime_count,
        sample_ranges=sample_ranges,
    )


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


def compute_post_skill_unlocks(
    postings: List[NormalizedPosting],
    extractions: List[ExtractedPostingSkills],
    top_skills: List[SkillDemandItem],
    student_skills: List[str],
    limit: int = 8,
) -> Tuple[List[str], Optional[float], List[UnlockedJobOpportunity]]:
    """Simulate readiness & real job openings unlocked after learning top 3 missing skills."""
    _, _, missing_top = compute_match_and_gaps(top_skills, student_skills)
    target_skills = [m.skill for m in missing_top[:3]]
    if not target_skills:
        return [], None, []

    cur_norm = normalize_skill_list(student_skills)
    cur_set = {s.lower() for s in cur_norm}
    target_set = {s.lower() for s in target_skills}
    after_norm = normalize_skill_list(cur_norm + target_skills)
    after_set = {s.lower() for s in after_norm}
    post_score, _, _ = compute_match_and_gaps(top_skills, after_norm)

    posting_by_id = {p.job_id: p for p in postings}
    ext_by_id = {e.job_id: e for e in extractions if e.job_id in posting_by_id}

    candidates: List[Tuple[Tuple[int, int, float, float], UnlockedJobOpportunity]] = []
    for job_id, ext in ext_by_id.items():
        p = posting_by_id[job_id]
        job_skills = normalize_skill_list(list(ext.required_skills) + list(ext.nice_to_have))
        if not job_skills:
            continue
        cur_hits = sum(1 for s in job_skills if s.lower() in cur_set)
        after_hits = sum(1 for s in job_skills if s.lower() in after_set)
        if after_hits <= cur_hits:
            continue

        cur_pct = round((cur_hits / len(job_skills)) * 100.0, 1)
        after_pct = round((after_hits / len(job_skills)) * 100.0, 1)
        if after_pct < 60.0:
            continue

        needed = [s for s in job_skills if s.lower() not in cur_set and s.lower() in target_set]
        if not needed:
            continue

        crosses_70 = 1 if (cur_pct < 70.0 <= after_pct) else 0
        bucket_rank = BUCKET_ORDER.get(p.priority_bucket, 2)
        item = UnlockedJobOpportunity(
            job_id=p.job_id,
            title=p.title,
            company=p.company,
            location=p.location,
            apply_link=p.apply_link,
            source=p.source,
            current_match_percent=cur_pct,
            after_learning_match_percent=after_pct,
            skills_needed_to_unlock=needed[:3],
            salary_text=p.salary_text,
            is_remote=p.is_remote,
            posted_date=p.posted_date,
            is_new_job=p.is_new_job,
            deadline_text=p.deadline_text,
            is_closing_soon=p.is_closing_soon,
            priority_bucket=p.priority_bucket,
            apply_options=p.apply_options,
        )
        candidates.append(((-crosses_70, bucket_rank, -after_pct, -(after_pct - cur_pct)), item))

    candidates.sort(key=lambda pair: (*pair[0], pair[1].title.lower()))
    return target_skills, post_score, [item for _, item in candidates[:limit]]
