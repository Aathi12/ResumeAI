from datetime import datetime, timezone

from app.extensions import db

ESTIMATE_DISCLAIMER = (
    "This score is an estimate based on resume and job description content. "
    "It does not guarantee ATS acceptance or interview selection."
)


def _utc_now() -> datetime:
    return datetime.now(timezone.utc)


class ResumeAnalysis(db.Model):
    """Stored resume-to-job-description analysis owned by a User."""

    __tablename__ = "resume_analyses"

    id = db.Column(db.Integer, primary_key=True)
    user_id = db.Column(
        db.Integer,
        db.ForeignKey("users.id", ondelete="CASCADE"),
        nullable=False,
        index=True,
    )
    resume_id = db.Column(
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
    overall_score = db.Column(db.Float, nullable=False)
    skill_match_score = db.Column(db.Float, nullable=False)
    keyword_match_score = db.Column(db.Float, nullable=False)
    similarity_score = db.Column(db.Float, nullable=False)
    matched_skills = db.Column(db.JSON, nullable=False, default=list)
    missing_skills = db.Column(db.JSON, nullable=False, default=list)
    recommendations = db.Column(db.JSON, nullable=False, default=list)
    resume_file_name = db.Column(db.String(255), nullable=False)
    job_title = db.Column(db.String(160), nullable=False)
    company_name = db.Column(db.String(160), nullable=False)
    created_at = db.Column(
        db.DateTime(timezone=True),
        nullable=False,
        default=_utc_now,
        index=True,
    )

    user = db.relationship("User", back_populates="analyses")
    resume = db.relationship("Resume", back_populates="analyses")
    job_description = db.relationship("JobDescription", back_populates="analyses")

    def to_dict(self) -> dict[str, object]:
        """Serialize analysis results safely."""
        return {
            "id": self.id,
            "user_id": self.user_id,
            "resume_id": self.resume_id,
            "job_description_id": self.job_description_id,
            "overall_score": round(float(self.overall_score), 2),
            "skill_match_score": round(float(self.skill_match_score), 2),
            "keyword_match_score": round(float(self.keyword_match_score), 2),
            "similarity_score": round(float(self.similarity_score), 2),
            "matched_skills": list(self.matched_skills or []),
            "missing_skills": list(self.missing_skills or []),
            "recommendations": list(self.recommendations or []),
            "resume_file_name": self.resume_file_name,
            "job_title": self.job_title,
            "company_name": self.company_name,
            "disclaimer": ESTIMATE_DISCLAIMER,
            "created_at": self.created_at.isoformat() if self.created_at else None,
        }

    def __repr__(self) -> str:
        return (
            f"<ResumeAnalysis id={self.id} user_id={self.user_id} "
            f"overall_score={self.overall_score}>"
        )
