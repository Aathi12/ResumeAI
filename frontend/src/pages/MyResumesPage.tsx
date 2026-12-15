import { useCallback, useEffect, useState } from "react";
import { Link } from "react-router-dom";
import {
  AlertCircle,
  CheckCircle2,
  Eye,
  FilePlus2,
  FileText,
  RefreshCw,
  Trash2,
  TriangleAlert,
} from "lucide-react";
import { useToast } from "../hooks/useToast";
import {
  deleteResume,
  fetchResumes,
  fetchResumeText,
} from "../services/api";
import type { ResumeItem, ResumeTextResponse } from "../types/resume";
import { parseApiError } from "../utils/error";
import { formatDateTime, formatFileSize } from "../utils/format";
import { Button } from "../components/ui/Button";
import { Card } from "../components/ui/Card";
import { EmptyState } from "../components/ui/EmptyState";
import { LoadingSpinner } from "../components/ui/LoadingSpinner";
import { Modal } from "../components/ui/Modal";
import { PageHeader } from "../components/ui/PageHeader";
import { Skeleton } from "../components/ui/Skeleton";

export function MyResumesPage() {
  const { showToast } = useToast();

  const [resumes, setResumes] = useState<ResumeItem[]>([]);
  const [loading, setLoading] = useState(true);
  const [loadError, setLoadError] = useState<string | null>(null);

  const [textModalOpen, setTextModalOpen] = useState(false);
  const [textLoading, setTextLoading] = useState(false);
  const [selectedText, setSelectedText] = useState<ResumeTextResponse | null>(null);
  const [textError, setTextError] = useState<string | null>(null);

  const [deleteTarget, setDeleteTarget] = useState<ResumeItem | null>(null);
  const [deleting, setDeleting] = useState(false);

  const loadResumes = useCallback(async () => {
    setLoading(true);
    setLoadError(null);
    try {
      const items = await fetchResumes();
      setResumes(items);
    } catch (error) {
      const parsed = parseApiError(error, "Unable to load your resumes.");
      setLoadError(parsed.message);
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    void loadResumes();
  }, [loadResumes]);

  const handleViewText = async (resume: ResumeItem) => {
    setTextModalOpen(true);
    setTextLoading(true);
    setSelectedText(null);
    setTextError(null);

    try {
      const data = await fetchResumeText(resume.id);
      setSelectedText(data);
    } catch (error) {
      const parsed = parseApiError(error, "Failed to load extracted resume text.");
      setTextError(parsed.message);
    } finally {
      setTextLoading(false);
    }
  };

  const handleConfirmDelete = async () => {
    if (!deleteTarget) return;
    setDeleting(true);
    try {
      await deleteResume(deleteTarget.id);
      setResumes((prev) => prev.filter((item) => item.id !== deleteTarget.id));
      showToast({
        title: "Resume deleted",
        description: `${deleteTarget.file_name} was removed permanently.`,
        variant: "success",
      });
      setDeleteTarget(null);
    } catch (error) {
      const parsed = parseApiError(error, "Failed to delete resume.");
      showToast({
        title: "Delete failed",
        description: parsed.message,
        variant: "error",
      });
    } finally {
      setDeleting(false);
    }
  };

  return (
    <div className="space-y-6">
      <PageHeader
        title="My Resumes"
        description="Manage your uploaded PDF resumes, inspect extracted text, or remove old files."
        actions={
          <Link to="/analyzer">
            <Button leftIcon={<FilePlus2 className="h-4 w-4" />}>
              Upload New Resume
            </Button>
          </Link>
        }
      />

      {loading ? (
        <Card padding="md" className="space-y-4">
          <Skeleton className="h-6 w-48" />
          <Skeleton className="h-16 w-full" />
          <Skeleton className="h-16 w-full" />
          <Skeleton className="h-16 w-full" />
        </Card>
      ) : loadError ? (
        <Card padding="md">
          <div
            role="alert"
            className="flex flex-col items-start justify-between gap-4 rounded-xl border border-rose-200 bg-rose-50 p-4 sm:flex-row sm:items-center"
          >
            <div className="flex items-start gap-2.5 text-sm text-rose-700">
              <AlertCircle className="mt-0.5 h-4 w-4 shrink-0 text-rose-600" />
              <span>{loadError}</span>
            </div>
            <Button
              variant="outline"
              size="sm"
              leftIcon={<RefreshCw className="h-3.5 w-3.5" />}
              onClick={() => void loadResumes()}
            >
              Retry
            </Button>
          </div>
        </Card>
      ) : resumes.length === 0 ? (
        <Card padding="md">
          <EmptyState
            icon={<FileText className="h-5 w-5" />}
            title="No resumes uploaded yet"
            description="Upload a PDF resume to extract its text and keep it ready for job description analysis."
            action={
              <Link to="/analyzer">
                <Button leftIcon={<FilePlus2 className="h-4 w-4" />}>
                  Upload Resume
                </Button>
              </Link>
            }
          />
        </Card>
      ) : (
        <Card padding="none" className="overflow-hidden">
          <div className="divide-y divide-slate-200/80">
            {resumes.map((resume) => {
              const isExtracted = resume.extraction_status === "extracted";
              return (
                <div
                  key={resume.id}
                  className="flex flex-col justify-between gap-4 p-5 transition-colors hover:bg-slate-50/70 sm:flex-row sm:items-center"
                >
                  <div className="flex min-w-0 items-start gap-3.5">
                    <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-indigo-50 text-indigo-600">
                      <FileText className="h-5 w-5" />
                    </div>
                    <div className="min-w-0">
                      <div className="flex flex-wrap items-center gap-2">
                        <p className="truncate text-sm font-semibold text-slate-900">
                          {resume.file_name}
                        </p>
                        <span
                          className={`inline-flex items-center gap-1 rounded-full border px-2 py-0.5 text-[11px] font-medium ${
                            isExtracted
                              ? "border-emerald-200 bg-emerald-50 text-emerald-700"
                              : "border-amber-200 bg-amber-50 text-amber-800"
                          }`}
                        >
                          {isExtracted ? (
                            <CheckCircle2 className="h-3 w-3" />
                          ) : (
                            <TriangleAlert className="h-3 w-3" />
                          )}
                          {isExtracted ? "Text Extracted" : "Scanned (No OCR)"}
                        </span>
                      </div>
                      <div className="mt-1 flex flex-wrap items-center gap-x-3 gap-y-1 text-xs text-slate-500">
                        <span>Uploaded {formatDateTime(resume.uploaded_at)}</span>
                        <span>·</span>
                        <span>{formatFileSize(resume.file_size)}</span>
                        <span>·</span>
                        <span>
                          {resume.page_count}{" "}
                          {resume.page_count === 1 ? "page" : "pages"}
                        </span>
                      </div>
                    </div>
                  </div>

                  <div className="flex shrink-0 items-center gap-2">
                    <Button
                      variant="outline"
                      size="sm"
                      leftIcon={<Eye className="h-3.5 w-3.5" />}
                      onClick={() => void handleViewText(resume)}
                    >
                      View Text
                    </Button>
                    <Button
                      variant="ghost"
                      size="sm"
                      aria-label={`Delete ${resume.file_name}`}
                      className="text-rose-600 hover:bg-rose-50 hover:text-rose-700"
                      leftIcon={<Trash2 className="h-3.5 w-3.5" />}
                      onClick={() => setDeleteTarget(resume)}
                    >
                      Delete
                    </Button>
                  </div>
                </div>
              );
            })}
          </div>
        </Card>
      )}

      {/* Extracted Text Modal */}
      <Modal
        isOpen={textModalOpen}
        onClose={() => setTextModalOpen(false)}
        title={selectedText?.file_name ?? "Extracted Resume Text"}
        description={
          selectedText
            ? `${selectedText.page_count} ${
                selectedText.page_count === 1 ? "page" : "pages"
              } · ${
                selectedText.extraction_status === "extracted"
                  ? "Text extracted"
                  : "Scanned PDF"
              }`
            : undefined
        }
        maxWidthClass="max-w-2xl"
        footer={
          <Button variant="outline" onClick={() => setTextModalOpen(false)}>
            Close
          </Button>
        }
      >
        {textLoading ? (
          <div className="flex justify-center py-10">
            <LoadingSpinner label="Loading extracted text..." />
          </div>
        ) : textError ? (
          <div
            role="alert"
            className="flex items-start gap-2.5 rounded-xl border border-rose-200 bg-rose-50 p-4 text-sm text-rose-700"
          >
            <AlertCircle className="mt-0.5 h-4 w-4 shrink-0 text-rose-600" />
            <span>{textError}</span>
          </div>
        ) : selectedText ? (
          selectedText.extraction_status === "scanned_no_text" ? (
            <div className="rounded-xl border border-amber-200 bg-amber-50 p-4 text-sm text-amber-900">
              {selectedText.extraction_message}
            </div>
          ) : (
            <pre className="max-h-[420px] overflow-y-auto whitespace-pre-wrap rounded-xl border border-slate-200 bg-slate-50 p-4 font-mono text-xs leading-relaxed text-slate-800">
              {selectedText.extracted_text}
            </pre>
          )
        ) : null}
      </Modal>

      {/* Delete Confirmation Modal */}
      <Modal
        isOpen={Boolean(deleteTarget)}
        onClose={() => {
          if (!deleting) setDeleteTarget(null);
        }}
        title="Delete Resume"
        description="This action permanently deletes the uploaded PDF and its extracted text."
        footer={
          <>
            <Button
              variant="outline"
              disabled={deleting}
              onClick={() => setDeleteTarget(null)}
            >
              Cancel
            </Button>
            <Button
              variant="danger"
              isLoading={deleting}
              onClick={() => void handleConfirmDelete()}
            >
              {deleting ? "Deleting..." : "Confirm Delete"}
            </Button>
          </>
        }
      >
        <p className="text-sm text-slate-600">
          Are you sure you want to delete{" "}
          <span className="font-semibold text-slate-900">
            {deleteTarget?.file_name}
          </span>
          ?
        </p>
      </Modal>
    </div>
  );
}
