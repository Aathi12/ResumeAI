from datetime import datetime, timezone

from app.extensions import db
from app.models.resume_analysis import ESTIMATE_DISCLAIMER


def _utc_now() -> datetime:
    return datetime.now(timezone.utc)


class GeneratedResume(db.Model):
    """Tailored, ATS-friendly resume version generated from an original Resume and target JD."""

    __tablename__ = "generated_resumes"

    id = db.Column(db.Integer, primary_key=True)
    user_id = db.Column(
        db.Integer,
        db.ForeignKey("users.id", ondelete="CASCADE"),
        nullable=False,
        index=True,
    )
    original_resume_id = db.Column(
        db.Integer,
        db.ForeignKey("resumes.id", ondelete="SET NULL"),
        nullable=True,
        index=True,
    )
    job_description_id = db.Column(
        db.Integer,
        db.ForeignKey("job_descriptions.id", ondelete="SET NULL"),
        nullable=True,
        index=True,
    )
    original_resume_file_name = db.Column(db.String(255), nullable=False)
    job_title = db.Column(db.String(160), nullable=False, index=True)
    company_name = db.Column(db.String(160), nullable=False, default="")
    job_description_text = db.Column(db.Text, nullable=False)
    version_label = db.Column(db.String(200), nullable=False)
    structured_content = db.Column(db.JSON, nullable=False, default=dict)
    generated_text = db.Column(db.Text, nullable=False, default="")
    ats_score = db.Column(db.Float, nullable=False, default=0.0)
    original_ats_score = db.Column(db.Float, nullable=False, default=0.0)
    skill_match_score = db.Column(db.Float, nullable=False, default=0.0)
    keyword_match_score = db.Column(db.Float, nullable=False, default=0.0)
    similarity_score = db.Column(db.Float, nullable=False, default=0.0)
    matched_skills = db.Column(db.JSON, nullable=False, default=list)
    missing_skills = db.Column(db.JSON, nullable=False, default=list)
    verified_resume_skills = db.Column(db.JSON, nullable=False, default=list)
    tailoring_notes = db.Column(db.JSON, nullable=False, default=list)
    created_at = db.Column(
        db.DateTime(timezone=True),
        nullable=False,
        default=_utc_now,
        index=True,
    )
    updated_at = db.Column(
        db.DateTime(timezone=True),
        nullable=False,
        default=_utc_now,
        onupdate=_utc_now,
    )

    user = db.relationship("User", back_populates="generated_resumes")
    original_resume = db.relationship("Resume", back_populates="generated_resumes")
    job_description = db.relationship("JobDescription", back_populates="generated_resumes")

    def to_dict(self, include_details: bool = True) -> dict[str, object]:
        """Serialize tailored resume record safely without exposing internal storage paths."""
        payload: dict[str, object] = {
            "id": self.id,
            "user_id": self.user_id,
            "original_resume_id": self.original_resume_id,
            "job_description_id": self.job_description_id,
            "original_resume_file_name": self.original_resume_file_name,
            "job_title": self.job_title,
            "company_name": self.company_name,
            "version_label": self.version_label,
            "ats_score": round(float(self.ats_score or 0.0), 2),
            "original_ats_score": round(float(self.original_ats_score or 0.0), 2),
            "skill_match_score": round(float(self.skill_match_score or 0.0), 2),
            "keyword_match_score": round(float(self.keyword_match_score or 0.0), 2),
            "similarity_score": round(float(self.similarity_score or 0.0), 2),
            "matched_skills": list(self.matched_skills or []),
            "missing_skills": list(self.missing_skills or []),
            "verified_resume_skills": list(self.verified_resume_skills or []),
            "disclaimer": ESTIMATE_DISCLAIMER,
            "created_at": self.created_at.isoformat() if self.created_at else None,
            "updated_at": self.updated_at.isoformat() if self.updated_at else None,
        }
        if include_details:
            payload["job_description_text"] = self.job_description_text
            payload["structured_content"] = dict(self.structured_content or {})
            payload["generated_text"] = self.generated_text
            payload["tailoring_notes"] = list(self.tailoring_notes or [])
        return payload

    def __repr__(self) -> str:
        return (
            f"<GeneratedResume id={self.id} user_id={self.user_id} "
            f"job_title={self.job_title!r} ats_score={self.ats_score}>"
        )
