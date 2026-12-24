from datetime import datetime, timezone

from app.extensions import db


def _utc_now() -> datetime:
    return datetime.now(timezone.utc)


class Resume(db.Model):
    """Uploaded PDF resume metadata and extracted text owned by a User."""

    __tablename__ = "resumes"

    id = db.Column(db.Integer, primary_key=True)
    user_id = db.Column(
        db.Integer,
        db.ForeignKey("users.id", ondelete="CASCADE"),
        nullable=False,
        index=True,
    )
    file_name = db.Column(db.String(255), nullable=False)
    stored_file_name = db.Column(db.String(255), unique=True, nullable=False, index=True)
    extracted_text = db.Column(db.Text, nullable=False, default="")
    file_size = db.Column(db.Integer, nullable=False)
    page_count = db.Column(db.Integer, nullable=False)
    uploaded_at = db.Column(
        db.DateTime(timezone=True),
        nullable=False,
        default=_utc_now,
        index=True,
    )

    user = db.relationship("User", back_populates="resumes")
    analyses = db.relationship("ResumeAnalysis", back_populates="resume", lazy="dynamic")
    generated_resumes = db.relationship(
        "GeneratedResume",
        back_populates="original_resume",
        lazy="dynamic",
    )

    @property
    def extraction_status(self) -> str:
        """Return extraction status derived from extracted text content."""
        if self.extracted_text and self.extracted_text.strip():
            return "extracted"
        return "scanned_no_text"

    @property
    def extraction_message(self) -> str:
        """Return human-readable extraction status explanation."""
        if self.extraction_status == "extracted":
            return "Text extracted successfully."
        return (
            "No selectable text was found in this PDF. It appears to be a scanned "
            "document, and OCR is not yet supported."
        )

    def to_dict(self, include_text: bool = False) -> dict[str, object]:
        """Serialize safe resume fields without exposing internal storage paths."""
        payload: dict[str, object] = {
            "id": self.id,
            "user_id": self.user_id,
            "file_name": self.file_name,
            "file_size": self.file_size,
            "page_count": self.page_count,
            "uploaded_at": self.uploaded_at.isoformat() if self.uploaded_at else None,
            "extraction_status": self.extraction_status,
            "extraction_message": self.extraction_message,
        }
        if include_text:
            payload["extracted_text"] = self.extracted_text
        return payload

    def __repr__(self) -> str:
        return f"<Resume id={self.id} user_id={self.user_id} file_name={self.file_name!r}>"
