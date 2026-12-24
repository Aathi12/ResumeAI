from datetime import datetime, timezone

from app.extensions import db


def _utc_now() -> datetime:
    return datetime.now(timezone.utc)


class JobDescription(db.Model):
    """Saved target job description owned by a User."""

    __tablename__ = "job_descriptions"

    id = db.Column(db.Integer, primary_key=True)
    user_id = db.Column(
        db.Integer,
        db.ForeignKey("users.id", ondelete="CASCADE"),
        nullable=False,
        index=True,
    )
    job_title = db.Column(db.String(160), nullable=False, index=True)
    company_name = db.Column(db.String(160), nullable=False)
    description = db.Column(db.Text, nullable=False)
    location = db.Column(db.String(160), nullable=False, default="")
    employment_type = db.Column(db.String(80), nullable=False, default="")
    experience_level = db.Column(db.String(80), nullable=False, default="")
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

    user = db.relationship("User", back_populates="job_descriptions")
    analyses = db.relationship(
        "ResumeAnalysis",
        back_populates="job_description",
        lazy="dynamic",
    )
    generated_resumes = db.relationship(
        "GeneratedResume",
        back_populates="job_description",
        lazy="dynamic",
    )

    def to_dict(self) -> dict[str, object]:
        """Serialize job description fields safely."""
        return {
            "id": self.id,
            "user_id": self.user_id,
            "job_title": self.job_title,
            "company_name": self.company_name,
            "description": self.description,
            "location": self.location,
            "employment_type": self.employment_type,
            "experience_level": self.experience_level,
            "created_at": self.created_at.isoformat() if self.created_at else None,
            "updated_at": self.updated_at.isoformat() if self.updated_at else None,
        }

    def __repr__(self) -> str:
        return (
            f"<JobDescription id={self.id} user_id={self.user_id} "
            f"job_title={self.job_title!r}>"
        )
