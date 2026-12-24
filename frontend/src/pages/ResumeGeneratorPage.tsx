import { useCallback, useEffect, useMemo, useState } from "react";
import { Link } from "react-router-dom";
import {
  AlertCircle,
  Briefcase,
  Download,
  Eye,
  FileCheck2,
  FileDown,
  FileText,
  History,
  Plus,
  RefreshCw,
  Search,
  Trash2,
  Wand2,
} from "lucide-react";
import { useToast } from "../hooks/useToast";
import {
  deleteGeneratedResume,
  downloadGeneratedResumeDocx,
  downloadGeneratedResumePdf,
  fetchGeneratedResumeById,
  fetchGeneratedResumes,
  fetchJobDescriptions,
  fetchResumes,
  generateTailoredResume,
  updateGeneratedResume,
} from "../services/api";
import type {
  GeneratedResumeDetail,
  GeneratedResumeSummary,
  UpdateGeneratedResumeRequest,
} from "../types/generator";
import type { JobDescriptionItem } from "../types/job";
import type { ResumeItem } from "../types/resume";
import { triggerBlobDownload } from "../utils/download";
import { parseApiError } from "../utils/error";
import { formatDateTime, formatFileSize } from "../utils/format";
import { ResumePreviewAndEditor } from "../components/generator/ResumePreviewAndEditor";
import { Button } from "../components/ui/Button";
import { Card, CardHeader } from "../components/ui/Card";
import { EmptyState } from "../components/ui/EmptyState";
import { LoadingSpinner } from "../components/ui/LoadingSpinner";
import { Modal } from "../components/ui/Modal";
import { PageHeader } from "../components/ui/PageHeader";
import { Skeleton } from "../components/ui/Skeleton";

type JobInputMode = "saved" | "paste";

export function ResumeGeneratorPage() {
  const { showToast } = useToast();

  const [resumes, setResumes] = useState<ResumeItem[]>([]);
  const [jobs, setJobs] = useState<JobDescriptionItem[]>([]);
  const [history, setHistory] = useState<GeneratedResumeSummary[]>([]);
  const [loadingInitial, setLoadingInitial] = useState(true);
  const [loadError, setLoadError] = useState<string | null>(null);

  const [selectedResumeId, setSelectedResumeId] = useState<string>("");
  const [jobMode, setJobMode] = useState<JobInputMode>("saved");
  const [selectedJobId, setSelectedJobId] = useState<string>("");
  const [pastedJobTitle, setPastedJobTitle] = useState("");
  const [pastedCompanyName, setPastedCompanyName] = useState("");
  const [pastedJobDescription, setPastedJobDescription] = useState("");
  const [versionLabel, setVersionLabel] = useState("");

  const [generating, setGenerating] = useState(false);
  const [generateError, setGenerateError] = useState<string | null>(null);
  const [activeRecord, setActiveRecord] = useState<GeneratedResumeDetail | null>(null);
  const [loadingDetail, setLoadingDetail] = useState(false);
  const [savingEdits, setSavingEdits] = useState(false);

  const [historySearch, setHistorySearch] = useState("");
  const [rowDownloadingKey, setRowDownloadingKey] = useState<string | null>(null);
  const [deleteTarget, setDeleteTarget] = useState<GeneratedResumeSummary | null>(null);
  const [deleting, setDeleting] = useState(false);

  const loadWorkspaceData = useCallback(async () => {
    setLoadingInitial(true);
    setLoadError(null);
    try {
      const [resumeList, jobList, generatedResp] = await Promise.all([
        fetchResumes(),
        fetchJobDescriptions(),
        fetchGeneratedResumes(),
      ]);
      setResumes(resumeList);
      setJobs(jobList);
      setHistory(generatedResp.generated_resumes);
      if (jobList.length === 0) {
        setJobMode("paste");
      }
    } catch (error) {
      const parsed = parseApiError(
        error,
        "Unable to load resumes, job descriptions, and generated history."
      );
      setLoadError(parsed.message);
    } finally {
      setLoadingInitial(false);
    }
  }, []);

  useEffect(() => {
    void loadWorkspaceData();
  }, [loadWorkspaceData]);

  const selectedResume = useMemo(
    () => resumes.find((r) => String(r.id) === selectedResumeId) ?? null,
    [resumes, selectedResumeId]
  );

  const selectedJob = useMemo(
    () => jobs.find((j) => String(j.id) === selectedJobId) ?? null,
    [jobs, selectedJobId]
  );

  const canGenerate = useMemo(() => {
    if (!selectedResume || selectedResume.extraction_status !== "extracted") {
      return false;
    }
    if (jobMode === "saved") {
      return Boolean(selectedJob);
    }
    return Boolean(pastedJobTitle.trim() && pastedJobDescription.trim());
  }, [jobMode, pastedJobDescription, pastedJobTitle, selectedJob, selectedResume]);

  const filteredHistory = useMemo(() => {
    const q = historySearch.trim().toLowerCase();
    if (!q) return history;
    return history.filter(
      (item) =>
        item.version_label.toLowerCase().includes(q) ||
        item.job_title.toLowerCase().includes(q) ||
        item.company_name.toLowerCase().includes(q) ||
        item.original_resume_file_name.toLowerCase().includes(q)
    );
  }, [history, historySearch]);

  const handleGenerate = async () => {
    if (!selectedResume || !canGenerate) return;

    setGenerating(true);
    setGenerateError(null);

    try {
      const payload =
        jobMode === "saved" && selectedJob
          ? {
              resume_id: selectedResume.id,
              job_description_id: selectedJob.id,
              version_label: versionLabel.trim() || undefined,
            }
          : {
              resume_id: selectedResume.id,
              job_title: pastedJobTitle.trim(),
              company_name: pastedCompanyName.trim(),
              job_description: pastedJobDescription.trim(),
              version_label: versionLabel.trim() || undefined,
            };

      const response = await generateTailoredResume(payload);
      const created = response.generated_resume;
      setActiveRecord(created);
      setHistory((prev) => [
        created,
        ...prev.filter((item) => item.id !== created.id),
      ]);
      showToast({
        title: "Tailored resume generated",
        description: `ATS score: ${created.ats_score.toFixed(1)}% (original resume preserved).`,
        variant: "success",
      });
    } catch (error) {
      const parsed = parseApiError(error, "Unable to generate tailored resume.");
      setGenerateError(parsed.message);
      showToast({
        title: "Generation failed",
        description: parsed.message,
        variant: "error",
      });
    } finally {
      setGenerating(false);
    }
  };

  const handleSelectHistoryItem = async (item: GeneratedResumeSummary) => {
    setLoadingDetail(true);
    try {
      const detail = await fetchGeneratedResumeById(item.id);
      setActiveRecord(detail);
    } catch (error) {
      const parsed = parseApiError(error, "Unable to load saved generated resume.");
      showToast({
        title: "Load failed",
        description: parsed.message,
        variant: "error",
      });
    } finally {
      setLoadingDetail(false);
    }
  };

  const handleSaveEdits = async (
    id: number,
    payload: UpdateGeneratedResumeRequest
  ) => {
    setSavingEdits(true);
    try {
      const response = await updateGeneratedResume(id, payload);
      const updated = response.generated_resume;
      setActiveRecord(updated);
      setHistory((prev) =>
        prev.map((item) => (item.id === updated.id ? updated : item))
      );
      showToast({
        title: "Tailored resume saved",
        description: `Updated ATS score: ${updated.ats_score.toFixed(1)}%`,
        variant: "success",
      });
    } catch (error) {
      const parsed = parseApiError(error, "Unable to save resume edits.");
      showToast({
        title: "Save failed",
        description: parsed.message,
        variant: "error",
      });
    } finally {
      setSavingEdits(false);
    }
  };

  const handleHistoryDownload = async (
    item: GeneratedResumeSummary,
    format: "pdf" | "docx"
  ) => {
    const key = `${item.id}-${format}`;
    setRowDownloadingKey(key);
    try {
      const result =
        format === "pdf"
          ? await downloadGeneratedResumePdf(item.id)
          : await downloadGeneratedResumeDocx(item.id);
      triggerBlobDownload(result.blob, result.filename);
      showToast({
        title: `${format.toUpperCase()} downloaded`,
        description: `Saved ${result.filename}`,
        variant: "success",
      });
    } catch (error) {
      const parsed = parseApiError(
        error,
        `Unable to download ${format.toUpperCase()} file.`
      );
      showToast({
        title: "Download failed",
        description: parsed.message,
        variant: "error",
      });
    } finally {
      setRowDownloadingKey(null);
    }
  };

  const handleConfirmDelete = async () => {
    if (!deleteTarget) return;
    setDeleting(true);
    try {
      await deleteGeneratedResume(deleteTarget.id);
      setHistory((prev) => prev.filter((item) => item.id !== deleteTarget.id));
      if (activeRecord?.id === deleteTarget.id) {
        setActiveRecord(null);
      }
      showToast({
        title: "Generated version deleted",
        description: `Removed "${deleteTarget.version_label}". Your original resume remains untouched.`,
        variant: "success",
      });
      setDeleteTarget(null);
    } catch (error) {
      const parsed = parseApiError(error, "Unable to delete generated resume.");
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
    <div className="space-y-8">
      <PageHeader
        title="AI Resume Generator"
        description="Generate separate, ATS-friendly resume versions tailored to each target role using only verified experience, skills, and dates from your uploaded resume."
        actions={
          <div className="flex flex-wrap items-center gap-2.5">
            <Link to="/resumes">
              <Button type="button" variant="outline" size="sm">
                <FileText className="h-4 w-4" />
                My Resumes
              </Button>
            </Link>
            <Link to="/jobs">
              <Button type="button" variant="outline" size="sm">
                <Briefcase className="h-4 w-4" />
                Saved Jobs
              </Button>
            </Link>
          </div>
        }
      />

      {/* Generator Setup Form */}
      <Card>
        <CardHeader
          title="Create Tailored ATS Resume"
          description="Select your uploaded original resume and either choose a saved job description or paste a new role description."
        />

        {loadingInitial ? (
          <div className="mt-5 grid gap-5 lg:grid-cols-2">
            <Skeleton className="h-28 w-full" />
            <Skeleton className="h-28 w-full" />
          </div>
        ) : loadError ? (
          <div className="mt-5 flex flex-col items-start gap-3 rounded-xl border border-rose-200 bg-rose-50 p-4 sm:flex-row sm:items-center sm:justify-between">
            <div className="flex items-start gap-2.5 text-sm text-rose-700">
              <AlertCircle className="mt-0.5 h-4 w-4 shrink-0" />
              <span>{loadError}</span>
            </div>
            <Button
              type="button"
              variant="secondary"
              size="sm"
              onClick={() => void loadWorkspaceData()}
            >
              <RefreshCw className="h-4 w-4" />
              Retry
            </Button>
          </div>
        ) : (
          <div className="mt-5 space-y-6">
            <div className="grid gap-6 lg:grid-cols-2">
              {/* Step 1: Original Resume Selector */}
              <div className="space-y-3">
                <div className="flex items-center justify-between">
                  <label
                    htmlFor="generator-resume-select"
                    className="text-sm font-semibold text-slate-900"
                  >
                    1. Original Uploaded Resume
                  </label>
                  <Link
                    to="/resumes"
                    className="text-xs font-medium text-indigo-600 hover:text-indigo-700"
                  >
                    Upload new PDF
                  </Link>
                </div>

                {resumes.length === 0 ? (
                  <div className="rounded-xl border border-dashed border-slate-300 bg-slate-50/70 p-4 text-sm text-slate-600">
                    <p>No uploaded PDF resumes yet.</p>
                    <Link
                      to="/resumes"
                      className="mt-2 inline-flex items-center gap-1.5 text-xs font-semibold text-indigo-600 hover:text-indigo-700"
                    >
                      <Plus className="h-3.5 w-3.5" />
                      Upload your base PDF resume first
                    </Link>
                  </div>
                ) : (
                  <select
                    id="generator-resume-select"
                    value={selectedResumeId}
                    onChange={(e) => setSelectedResumeId(e.target.value)}
                    className="w-full rounded-lg border border-slate-300 bg-white px-3.5 py-2.5 text-sm text-slate-900 focus:border-indigo-500 focus:outline-none focus:ring-2 focus:ring-indigo-500/20"
                  >
                    <option value="">Choose an uploaded resume...</option>
                    {resumes.map((resume) => (
                      <option key={resume.id} value={String(resume.id)}>
                        {resume.file_name} ({formatFileSize(resume.file_size)})
                      </option>
                    ))}
                  </select>
                )}

                {selectedResume ? (
                  <div
                    className={`rounded-xl border p-3 text-xs ${
                      selectedResume.extraction_status === "extracted"
                        ? "border-slate-200 bg-slate-50 text-slate-600"
                        : "border-amber-200 bg-amber-50 text-amber-800"
                    }`}
                  >
                    <p className="font-semibold text-slate-800">
                      Original file: {selectedResume.file_name}
                    </p>
                    <p className="mt-0.5">
                      {selectedResume.page_count} page(s) ·{" "}
                      {selectedResume.extraction_status === "extracted"
                        ? "Ready for tailoring. Your original PDF stays permanently preserved."
                        : "No selectable text found (scanned PDF). Please upload a text-based PDF."}
                    </p>
                  </div>
                ) : null}
              </div>

              {/* Step 2: Target Job Mode & Input */}
              <div className="space-y-3">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <span className="text-sm font-semibold text-slate-900">
                    2. Target Job Description
                  </span>
                  <div
                    role="group"
                    aria-label="Job description input mode"
                    className="inline-flex rounded-lg border border-slate-200 bg-slate-50 p-0.5"
                  >
                    <button
                      type="button"
                      onClick={() => setJobMode("saved")}
                      className={`rounded-md px-2.5 py-1 text-xs font-medium transition-colors cursor-pointer ${
                        jobMode === "saved"
                          ? "bg-white text-slate-900 shadow-2xs"
                          : "text-slate-600 hover:text-slate-900"
                      }`}
                    >
                      Saved Job
                    </button>
                    <button
                      type="button"
                      onClick={() => setJobMode("paste")}
                      className={`rounded-md px-2.5 py-1 text-xs font-medium transition-colors cursor-pointer ${
                        jobMode === "paste"
                          ? "bg-white text-slate-900 shadow-2xs"
                          : "text-slate-600 hover:text-slate-900"
                      }`}
                    >
                      Paste JD Text
                    </button>
                  </div>
                </div>

                {jobMode === "saved" ? (
                  jobs.length === 0 ? (
                    <div className="rounded-xl border border-dashed border-slate-300 bg-slate-50/70 p-4 text-sm text-slate-600">
                      <p>No saved job descriptions found.</p>
                      <button
                        type="button"
                        onClick={() => setJobMode("paste")}
                        className="mt-2 inline-flex items-center gap-1.5 text-xs font-semibold text-indigo-600 hover:text-indigo-700 cursor-pointer"
                      >
                        Paste a job description directly
                      </button>
                    </div>
                  ) : (
                    <>
                      <select
                        id="generator-job-select"
                        aria-label="Target Saved Job Description"
                        value={selectedJobId}
                        onChange={(e) => setSelectedJobId(e.target.value)}
                        className="w-full rounded-lg border border-slate-300 bg-white px-3.5 py-2.5 text-sm text-slate-900 focus:border-indigo-500 focus:outline-none focus:ring-2 focus:ring-indigo-500/20"
                      >
                        <option value="">Choose a saved job description...</option>
                        {jobs.map((job) => (
                          <option key={job.id} value={String(job.id)}>
                            {job.job_title} — {job.company_name}
                          </option>
                        ))}
                      </select>
                      {selectedJob ? (
                        <div className="rounded-xl border border-slate-200 bg-slate-50 p-3 text-xs text-slate-600">
                          <p className="font-semibold text-slate-800">
                            {selectedJob.job_title} · {selectedJob.company_name}
                          </p>
                          <p className="mt-1 line-clamp-2">{selectedJob.description}</p>
                        </div>
                      ) : null}
                    </>
                  )
                ) : (
                  <div className="space-y-3">
                    <div className="grid gap-3 sm:grid-cols-2">
                      <div>
                        <label
                          htmlFor="pasted-job-title"
                          className="block text-xs font-medium text-slate-700"
                        >
                          Target Job Title *
                        </label>
                        <input
                          id="pasted-job-title"
                          type="text"
                          placeholder="e.g. Senior Backend Engineer"
                          value={pastedJobTitle}
                          onChange={(e) => setPastedJobTitle(e.target.value)}
                          className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2 text-sm text-slate-900 focus:border-indigo-500 focus:outline-none focus:ring-2 focus:ring-indigo-500/20"
                        />
                      </div>
                      <div>
                        <label
                          htmlFor="pasted-company-name"
                          className="block text-xs font-medium text-slate-700"
                        >
                          Company Name
                        </label>
                        <input
                          id="pasted-company-name"
                          type="text"
                          placeholder="e.g. Acme Corp"
                          value={pastedCompanyName}
                          onChange={(e) => setPastedCompanyName(e.target.value)}
                          className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2 text-sm text-slate-900 focus:border-indigo-500 focus:outline-none focus:ring-2 focus:ring-indigo-500/20"
                        />
                      </div>
                    </div>
                    <div>
                      <label
                        htmlFor="pasted-job-description"
                        className="block text-xs font-medium text-slate-700"
                      >
                        Job Description Text *
                      </label>
                      <textarea
                        id="pasted-job-description"
                        rows={4}
                        placeholder="Paste the target role responsibilities, required skills, and qualifications..."
                        value={pastedJobDescription}
                        onChange={(e) => setPastedJobDescription(e.target.value)}
                        className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2 text-sm text-slate-900 focus:border-indigo-500 focus:outline-none focus:ring-2 focus:ring-indigo-500/20"
                      />
                    </div>
                  </div>
                )}
              </div>
            </div>

            <div className="flex flex-col gap-4 border-t border-slate-100 pt-4 sm:flex-row sm:items-end sm:justify-between">
              <div className="w-full sm:max-w-sm">
                <label
                  htmlFor="custom-version-label"
                  className="block text-xs font-medium text-slate-600"
                >
                  Optional Version Label
                </label>
                <input
                  id="custom-version-label"
                  type="text"
                  placeholder="Auto-named from job title and company"
                  value={versionLabel}
                  onChange={(e) => setVersionLabel(e.target.value)}
                  maxLength={200}
                  className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2 text-sm text-slate-900 focus:border-indigo-500 focus:outline-none focus:ring-2 focus:ring-indigo-500/20"
                />
              </div>

              <Button
                type="button"
                onClick={() => void handleGenerate()}
                isLoading={generating}
                disabled={!canGenerate || generating}
              >
                <Wand2 className="h-4 w-4" />
                {generating ? "Generating Tailored Resume..." : "Generate Tailored Resume"}
              </Button>
            </div>

            {generateError ? (
              <div className="flex items-start gap-2.5 rounded-xl border border-rose-200 bg-rose-50 p-3.5 text-sm text-rose-700">
                <AlertCircle className="mt-0.5 h-4 w-4 shrink-0" />
                <span>{generateError}</span>
              </div>
            ) : null}
          </div>
        )}
      </Card>

      {/* Active Tailored Resume Preview & Editor */}
      {loadingDetail ? (
        <Card className="flex items-center justify-center py-14">
          <LoadingSpinner label="Loading tailored resume version..." />
        </Card>
      ) : activeRecord ? (
        <ResumePreviewAndEditor
          record={activeRecord}
          saving={savingEdits}
          onSave={handleSaveEdits}
        />
      ) : null}

      {/* Generated Resume History */}
      <Card>
        <div className="flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
          <div>
            <h2 className="text-lg font-semibold text-slate-900">
              Generated Resume History
            </h2>
            <p className="text-sm text-slate-500">
              Saved job-specific tailored versions. Viewing, editing, or deleting a version
              never modifies your original uploaded resume.
            </p>
          </div>
          <div className="relative w-full sm:w-64">
            <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" />
            <input
              type="search"
              aria-label="Search generated resumes"
              placeholder="Search versions or roles..."
              value={historySearch}
              onChange={(e) => setHistorySearch(e.target.value)}
              className="w-full rounded-lg border border-slate-300 bg-white py-2 pl-9 pr-3 text-sm text-slate-900 focus:border-indigo-500 focus:outline-none focus:ring-2 focus:ring-indigo-500/20"
            />
          </div>
        </div>

        {loadingInitial ? (
          <div className="mt-5 space-y-3">
            <Skeleton className="h-16 w-full" />
            <Skeleton className="h-16 w-full" />
          </div>
        ) : filteredHistory.length === 0 ? (
          <div className="mt-5">
            <EmptyState
              icon={<History className="h-6 w-6" />}
              title={
                history.length === 0
                  ? "No tailored resumes generated yet"
                  : "No matching generated resumes"
              }
              description={
                history.length === 0
                  ? "Select an uploaded resume and target job description above to generate your first ATS-friendly version."
                  : "Try a different search keyword."
              }
            />
          </div>
        ) : (
          <div className="mt-5 divide-y divide-slate-100 rounded-xl border border-slate-200">
            {filteredHistory.map((item) => {
              const isSelected = activeRecord?.id === item.id;
              return (
                <div
                  key={item.id}
                  className={`flex flex-col gap-3 p-4 sm:flex-row sm:items-center sm:justify-between ${
                    isSelected ? "bg-indigo-50/40" : "bg-white"
                  }`}
                >
                  <div className="min-w-0 space-y-1">
                    <div className="flex flex-wrap items-center gap-2">
                      <FileCheck2 className="h-4 w-4 shrink-0 text-indigo-600" />
                      <p className="truncate text-sm font-semibold text-slate-900">
                        {item.version_label}
                      </p>
                      <span className="rounded-full border border-indigo-200 bg-indigo-50 px-2 py-0.5 text-xs font-semibold text-indigo-700">
                        ATS {item.ats_score.toFixed(1)}%
                      </span>
                    </div>
                    <p className="text-xs text-slate-500">
                      Base: {item.original_resume_file_name}
                      {item.updated_at ? ` · Updated ${formatDateTime(item.updated_at)}` : ""}
                    </p>
                  </div>

                  <div className="flex flex-wrap items-center gap-2">
                    <Button
                      type="button"
                      variant="outline"
                      size="sm"
                      onClick={() => void handleSelectHistoryItem(item)}
                    >
                      <Eye className="h-3.5 w-3.5" />
                      View &amp; Edit
                    </Button>
                    <Button
                      type="button"
                      variant="outline"
                      size="sm"
                      isLoading={rowDownloadingKey === `${item.id}-pdf`}
                      disabled={rowDownloadingKey !== null}
                      onClick={() => void handleHistoryDownload(item, "pdf")}
                    >
                      <Download className="h-3.5 w-3.5" />
                      PDF
                    </Button>
                    <Button
                      type="button"
                      variant="outline"
                      size="sm"
                      isLoading={rowDownloadingKey === `${item.id}-docx`}
                      disabled={rowDownloadingKey !== null}
                      onClick={() => void handleHistoryDownload(item, "docx")}
                    >
                      <FileDown className="h-3.5 w-3.5" />
                      DOCX
                    </Button>
                    <Button
                      type="button"
                      variant="ghost"
                      size="sm"
                      aria-label={`Delete ${item.version_label}`}
                      onClick={() => setDeleteTarget(item)}
                      className="text-rose-600 hover:bg-rose-50 hover:text-rose-700"
                    >
                      <Trash2 className="h-3.5 w-3.5" />
                    </Button>
                  </div>
                </div>
              );
            })}
          </div>
        )}
      </Card>

      {/* Delete Confirmation Modal */}
      <Modal
        isOpen={Boolean(deleteTarget)}
        onClose={() => {
          if (!deleting) setDeleteTarget(null);
        }}
        title="Delete Generated Resume Version"
        description="This deletes only the selected tailored version. Your original uploaded PDF resume remains permanently preserved."
      >
        {deleteTarget ? (
          <div className="space-y-4">
            <p className="text-sm text-slate-600">
              Delete <span className="font-semibold text-slate-900">{deleteTarget.version_label}</span>?
            </p>
            <div className="flex justify-end gap-2.5">
              <Button
                type="button"
                variant="outline"
                onClick={() => setDeleteTarget(null)}
                disabled={deleting}
              >
                Cancel
              </Button>
              <Button
                type="button"
                variant="danger"
                isLoading={deleting}
                onClick={() => void handleConfirmDelete()}
              >
                Delete Version
              </Button>
            </div>
          </div>
        ) : null}
      </Modal>
    </div>
  );
}
