import {
  useCallback,
  useEffect,
  useMemo,
  useState,
  type FormEvent,
} from "react";
import { useSearchParams } from "react-router-dom";
import {
  AlertCircle,
  Briefcase,
  Building2,
  Eye,
  MapPin,
  Pencil,
  Plus,
  RefreshCw,
  Search,
  Trash2,
} from "lucide-react";
import { useToast } from "../hooks/useToast";
import {
  createJobDescription,
  deleteJobDescription,
  fetchJobDescriptions,
  updateJobDescription,
} from "../services/api";
import type {
  JobDescriptionItem,
  JobDescriptionPayload,
} from "../types/job";
import { parseApiError } from "../utils/error";
import { formatDateTime } from "../utils/format";
import { Button } from "../components/ui/Button";
import { Card } from "../components/ui/Card";
import { EmptyState } from "../components/ui/EmptyState";
import { Input } from "../components/ui/Input";
import { Modal } from "../components/ui/Modal";
import { PageHeader } from "../components/ui/PageHeader";
import { Skeleton } from "../components/ui/Skeleton";

const MAX_DESCRIPTION_LENGTH = 30000;

const EMPLOYMENT_TYPES = [
  "",
  "Full-time",
  "Part-time",
  "Contract",
  "Internship",
  "Freelance",
  "Remote",
];

const EXPERIENCE_LEVELS = [
  "",
  "Entry-level",
  "Mid-level",
  "Senior",
  "Lead",
  "Principal",
];

interface JobFormState {
  job_title: string;
  company_name: string;
  location: string;
  employment_type: string;
  experience_level: string;
  description: string;
}

interface JobFormErrors {
  job_title?: string;
  company_name?: string;
  description?: string;
}

const EMPTY_FORM: JobFormState = {
  job_title: "",
  company_name: "",
  location: "",
  employment_type: "",
  experience_level: "",
  description: "",
};

export function JobDescriptionsPage() {
  const { showToast } = useToast();
  const [searchParams, setSearchParams] = useSearchParams();

  const [jobs, setJobs] = useState<JobDescriptionItem[]>([]);
  const [loading, setLoading] = useState(true);
  const [loadError, setLoadError] = useState<string | null>(null);
  const [searchQuery, setSearchQuery] = useState("");

  const [formModalOpen, setFormModalOpen] = useState(false);
  const [editingJob, setEditingJob] = useState<JobDescriptionItem | null>(null);
  const [formState, setFormState] = useState<JobFormState>(EMPTY_FORM);
  const [formErrors, setFormErrors] = useState<JobFormErrors>({});
  const [formApiError, setFormApiError] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);

  const [viewingJob, setViewingJob] = useState<JobDescriptionItem | null>(null);
  const [deleteTarget, setDeleteTarget] = useState<JobDescriptionItem | null>(null);
  const [deleting, setDeleting] = useState(false);

  const loadJobs = useCallback(async () => {
    setLoading(true);
    setLoadError(null);
    try {
      const data = await fetchJobDescriptions();
      setJobs(data);
    } catch (error) {
      const parsed = parseApiError(error, "Unable to load saved job descriptions.");
      setLoadError(parsed.message);
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    void loadJobs();
  }, [loadJobs]);

  const openCreateModal = useCallback(() => {
    setEditingJob(null);
    setFormState(EMPTY_FORM);
    setFormErrors({});
    setFormApiError(null);
    setFormModalOpen(true);
  }, []);

  useEffect(() => {
    if (searchParams.get("new") === "1") {
      openCreateModal();
      const nextParams = new URLSearchParams(searchParams);
      nextParams.delete("new");
      setSearchParams(nextParams, { replace: true });
    }
  }, [searchParams, setSearchParams, openCreateModal]);

  const openEditModal = (job: JobDescriptionItem) => {
    setEditingJob(job);
    setFormState({
      job_title: job.job_title,
      company_name: job.company_name,
      location: job.location ?? "",
      employment_type: job.employment_type ?? "",
      experience_level: job.experience_level ?? "",
      description: job.description,
    });
    setFormErrors({});
    setFormApiError(null);
    setFormModalOpen(true);
  };

  const filteredJobs = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    if (!q) return jobs;
    return jobs.filter((job) =>
      [
        job.job_title,
        job.company_name,
        job.location,
        job.employment_type,
        job.experience_level,
        job.description,
      ]
        .join(" ")
        .toLowerCase()
        .includes(q)
    );
  }, [jobs, searchQuery]);

  const handleFormSubmit = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    setFormApiError(null);

    const errors: JobFormErrors = {};
    if (!formState.job_title.trim()) {
      errors.job_title = "Job title is required.";
    } else if (formState.job_title.trim().length > 160) {
      errors.job_title = "Job title must be 160 characters or fewer.";
    }

    if (!formState.company_name.trim()) {
      errors.company_name = "Company name is required.";
    } else if (formState.company_name.trim().length > 160) {
      errors.company_name = "Company name must be 160 characters or fewer.";
    }

    if (!formState.description.trim()) {
      errors.description = "Job description is required.";
    } else if (formState.description.trim().length > MAX_DESCRIPTION_LENGTH) {
      errors.description = "Job description must be 30,000 characters or fewer.";
    }

    setFormErrors(errors);
    if (Object.keys(errors).length > 0) {
      return;
    }

    const payload: JobDescriptionPayload = {
      job_title: formState.job_title.trim(),
      company_name: formState.company_name.trim(),
      location: formState.location.trim(),
      employment_type: formState.employment_type.trim(),
      experience_level: formState.experience_level.trim(),
      description: formState.description.trim(),
    };

    setSaving(true);
    try {
      if (editingJob) {
        const res = await updateJobDescription(editingJob.id, payload);
        setJobs((prev) =>
          prev.map((item) => (item.id === editingJob.id ? res.job : item))
        );
        showToast({
          title: "Job description updated",
          description: `${res.job.job_title} at ${res.job.company_name} was saved.`,
          variant: "success",
        });
      } else {
        const res = await createJobDescription(payload);
        setJobs((prev) => [res.job, ...prev]);
        showToast({
          title: "Job description saved",
          description: `${res.job.job_title} at ${res.job.company_name} was added.`,
          variant: "success",
        });
      }
      setFormModalOpen(false);
    } catch (error) {
      const parsed = parseApiError(error, "Unable to save job description.");
      setFormApiError(parsed.message);
      if (parsed.fields) {
        setFormErrors((prev) => ({ ...prev, ...parsed.fields }));
      }
    } finally {
      setSaving(false);
    }
  };

  const handleConfirmDelete = async () => {
    if (!deleteTarget) return;
    setDeleting(true);
    try {
      await deleteJobDescription(deleteTarget.id);
      setJobs((prev) => prev.filter((item) => item.id !== deleteTarget.id));
      showToast({
        title: "Job description deleted",
        description: `${deleteTarget.job_title} was removed.`,
        variant: "success",
      });
      setDeleteTarget(null);
    } catch (error) {
      const parsed = parseApiError(error, "Unable to delete job description.");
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
        title="Job Descriptions"
        description="Save, organize, and edit target job descriptions to compare against your resumes."
        actions={
          <Button
            leftIcon={<Plus className="h-4 w-4" />}
            onClick={openCreateModal}
          >
            Add Job Description
          </Button>
        }
      />

      {/* Search bar */}
      <div className="max-w-md">
        <Input
          type="search"
          aria-label="Search job descriptions"
          placeholder="Search by title, company, location, or keywords..."
          value={searchQuery}
          onChange={(e) => setSearchQuery(e.target.value)}
          leftIcon={<Search className="h-4 w-4" />}
        />
      </div>

      {loading ? (
        <div className="grid gap-4 md:grid-cols-2">
          <Card padding="md" className="space-y-3">
            <Skeleton className="h-5 w-48" />
            <Skeleton className="h-4 w-32" />
            <Skeleton className="h-16 w-full" />
          </Card>
          <Card padding="md" className="space-y-3">
            <Skeleton className="h-5 w-44" />
            <Skeleton className="h-4 w-28" />
            <Skeleton className="h-16 w-full" />
          </Card>
        </div>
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
              onClick={() => void loadJobs()}
            >
              Retry
            </Button>
          </div>
        </Card>
      ) : jobs.length === 0 ? (
        <Card padding="md">
          <EmptyState
            icon={<Briefcase className="h-5 w-5" />}
            title="No saved job descriptions yet"
            description="Add a target job posting with role details and requirements to keep it ready for resume matching."
            action={
              <Button
                leftIcon={<Plus className="h-4 w-4" />}
                onClick={openCreateModal}
              >
                Add Job Description
              </Button>
            }
          />
        </Card>
      ) : filteredJobs.length === 0 ? (
        <Card padding="md">
          <EmptyState
            icon={<Search className="h-5 w-5" />}
            title="No matching job descriptions"
            description={`No saved job descriptions match "${searchQuery}".`}
            action={
              <Button
                variant="outline"
                size="sm"
                onClick={() => setSearchQuery("")}
              >
                Clear search
              </Button>
            }
          />
        </Card>
      ) : (
        <div className="grid gap-4 md:grid-cols-2">
          {filteredJobs.map((job) => (
            <Card
              key={job.id}
              padding="md"
              className="flex flex-col justify-between transition-shadow duration-150 hover:shadow-xs"
            >
              <div>
                <div className="flex items-start justify-between gap-3">
                  <div className="min-w-0">
                    <h3 className="truncate text-base font-semibold text-slate-900">
                      {job.job_title}
                    </h3>
                    <div className="mt-1 flex flex-wrap items-center gap-x-3 gap-y-1 text-xs text-slate-600">
                      <span className="inline-flex items-center gap-1 font-medium text-slate-700">
                        <Building2 className="h-3.5 w-3.5 text-slate-400" />
                        {job.company_name}
                      </span>
                      {job.location ? (
                        <span className="inline-flex items-center gap-1">
                          <MapPin className="h-3.5 w-3.5 text-slate-400" />
                          {job.location}
                        </span>
                      ) : null}
                    </div>
                  </div>
                </div>

                {(job.employment_type || job.experience_level) && (
                  <div className="mt-3 flex flex-wrap gap-2">
                    {job.employment_type ? (
                      <span className="rounded-full border border-indigo-200 bg-indigo-50 px-2.5 py-0.5 text-[11px] font-medium text-indigo-700">
                        {job.employment_type}
                      </span>
                    ) : null}
                    {job.experience_level ? (
                      <span className="rounded-full border border-slate-200 bg-slate-100 px-2.5 py-0.5 text-[11px] font-medium text-slate-700">
                        {job.experience_level}
                      </span>
                    ) : null}
                  </div>
                )}

                <p className="mt-3 line-clamp-3 text-sm leading-relaxed text-slate-600">
                  {job.description}
                </p>
              </div>

              <div className="mt-5 flex flex-wrap items-center justify-between gap-3 border-t border-slate-100 pt-3.5">
                <span className="text-xs text-slate-400">
                  Updated {formatDateTime(job.updated_at || job.created_at)}
                </span>
                <div className="flex items-center gap-1.5">
                  <Button
                    variant="outline"
                    size="sm"
                    leftIcon={<Eye className="h-3.5 w-3.5" />}
                    onClick={() => setViewingJob(job)}
                  >
                    View
                  </Button>
                  <Button
                    variant="outline"
                    size="sm"
                    aria-label={`Edit ${job.job_title}`}
                    leftIcon={<Pencil className="h-3.5 w-3.5" />}
                    onClick={() => openEditModal(job)}
                  >
                    Edit
                  </Button>
                  <Button
                    variant="ghost"
                    size="sm"
                    aria-label={`Delete ${job.job_title}`}
                    className="text-rose-600 hover:bg-rose-50 hover:text-rose-700"
                    leftIcon={<Trash2 className="h-3.5 w-3.5" />}
                    onClick={() => setDeleteTarget(job)}
                  >
                    Delete
                  </Button>
                </div>
              </div>
            </Card>
          ))}
        </div>
      )}

      {/* Create / Edit Modal */}
      <Modal
        isOpen={formModalOpen}
        onClose={() => {
          if (!saving) setFormModalOpen(false);
        }}
        title={editingJob ? "Edit Job Description" : "Add Job Description"}
        description="Provide the target role details and full job description text."
        maxWidthClass="max-w-2xl"
      >
        {formApiError ? (
          <div
            role="alert"
            className="mb-4 flex items-start gap-2.5 rounded-xl border border-rose-200 bg-rose-50 px-3.5 py-3 text-sm text-rose-700"
          >
            <AlertCircle className="mt-0.5 h-4 w-4 shrink-0 text-rose-600" />
            <span>{formApiError}</span>
          </div>
        ) : null}

        <form onSubmit={handleFormSubmit} noValidate className="space-y-4">
          <div className="grid gap-4 sm:grid-cols-2">
            <Input
              label="Job Title"
              name="job_title"
              placeholder="e.g. Senior Backend Engineer"
              value={formState.job_title}
              onChange={(e) => {
                setFormState((prev) => ({ ...prev, job_title: e.target.value }));
                if (formErrors.job_title) {
                  setFormErrors((prev) => ({ ...prev, job_title: undefined }));
                }
              }}
              error={formErrors.job_title}
              required
            />
            <Input
              label="Company Name"
              name="company_name"
              placeholder="e.g. Acme Corp"
              value={formState.company_name}
              onChange={(e) => {
                setFormState((prev) => ({ ...prev, company_name: e.target.value }));
                if (formErrors.company_name) {
                  setFormErrors((prev) => ({ ...prev, company_name: undefined }));
                }
              }}
              error={formErrors.company_name}
              required
            />
          </div>

          <div className="grid gap-4 sm:grid-cols-3">
            <Input
              label="Location"
              name="location"
              placeholder="e.g. Remote / New York"
              value={formState.location}
              onChange={(e) =>
                setFormState((prev) => ({ ...prev, location: e.target.value }))
              }
            />

            <div>
              <label
                htmlFor="employment-type-select"
                className="mb-1.5 block text-sm font-medium text-slate-700"
              >
                Employment Type
              </label>
              <select
                id="employment-type-select"
                value={formState.employment_type}
                onChange={(e) =>
                  setFormState((prev) => ({
                    ...prev,
                    employment_type: e.target.value,
                  }))
                }
                className="block w-full rounded-lg border border-slate-200 bg-white px-3 py-2.5 text-sm text-slate-900 focus:border-indigo-500 focus:outline-none focus:ring-2 focus:ring-indigo-500/20"
              >
                {EMPLOYMENT_TYPES.map((opt) => (
                  <option key={opt || "empty"} value={opt}>
                    {opt || "Select type (optional)"}
                  </option>
                ))}
              </select>
            </div>

            <div>
              <label
                htmlFor="experience-level-select"
                className="mb-1.5 block text-sm font-medium text-slate-700"
              >
                Experience Level
              </label>
              <select
                id="experience-level-select"
                value={formState.experience_level}
                onChange={(e) =>
                  setFormState((prev) => ({
                    ...prev,
                    experience_level: e.target.value,
                  }))
                }
                className="block w-full rounded-lg border border-slate-200 bg-white px-3 py-2.5 text-sm text-slate-900 focus:border-indigo-500 focus:outline-none focus:ring-2 focus:ring-indigo-500/20"
              >
                {EXPERIENCE_LEVELS.map((opt) => (
                  <option key={opt || "empty"} value={opt}>
                    {opt || "Select level (optional)"}
                  </option>
                ))}
              </select>
            </div>
          </div>

          <div>
            <div className="mb-1.5 flex items-center justify-between">
              <label
                htmlFor="job-description-textarea"
                className="block text-sm font-medium text-slate-700"
              >
                Job Description
              </label>
              <span className="text-xs text-slate-400">
                {formState.description.length.toLocaleString()} /{" "}
                {MAX_DESCRIPTION_LENGTH.toLocaleString()}
              </span>
            </div>
            <textarea
              id="job-description-textarea"
              name="description"
              rows={8}
              placeholder="Paste the full job responsibilities, required skills, and qualifications..."
              value={formState.description}
              onChange={(e) => {
                setFormState((prev) => ({ ...prev, description: e.target.value }));
                if (formErrors.description) {
                  setFormErrors((prev) => ({ ...prev, description: undefined }));
                }
              }}
              aria-invalid={Boolean(formErrors.description)}
              className={[
                "block w-full rounded-lg border bg-white px-3.5 py-2.5 text-sm text-slate-900 placeholder:text-slate-400 focus:outline-none focus:ring-2",
                formErrors.description
                  ? "border-rose-300 focus:border-rose-500 focus:ring-rose-500/20"
                  : "border-slate-200 focus:border-indigo-500 focus:ring-indigo-500/20",
              ].join(" ")}
              required
            />
            {formErrors.description ? (
              <p role="alert" className="mt-1.5 text-xs font-medium text-rose-600">
                {formErrors.description}
              </p>
            ) : null}
          </div>

          <div className="flex items-center justify-end gap-3 border-t border-slate-100 pt-4">
            <Button
              variant="outline"
              disabled={saving}
              onClick={() => setFormModalOpen(false)}
            >
              Cancel
            </Button>
            <Button type="submit" isLoading={saving}>
              {saving
                ? "Saving..."
                : editingJob
                  ? "Save Changes"
                  : "Save Job Description"}
            </Button>
          </div>
        </form>
      </Modal>

      {/* View Details Modal */}
      <Modal
        isOpen={Boolean(viewingJob)}
        onClose={() => setViewingJob(null)}
        title={viewingJob?.job_title ?? "Job Details"}
        description={
          viewingJob
            ? [
                viewingJob.company_name,
                viewingJob.location,
                viewingJob.employment_type,
                viewingJob.experience_level,
              ]
                .filter(Boolean)
                .join(" · ")
            : undefined
        }
        maxWidthClass="max-w-2xl"
        footer={
          <>
            <Button variant="outline" onClick={() => setViewingJob(null)}>
              Close
            </Button>
            {viewingJob ? (
              <Button
                leftIcon={<Pencil className="h-3.5 w-3.5" />}
                onClick={() => {
                  const job = viewingJob;
                  setViewingJob(null);
                  openEditModal(job);
                }}
              >
                Edit Job
              </Button>
            ) : null}
          </>
        }
      >
        <pre className="max-h-[420px] overflow-y-auto whitespace-pre-wrap rounded-xl border border-slate-200 bg-slate-50 p-4 font-sans text-sm leading-relaxed text-slate-800">
          {viewingJob?.description}
        </pre>
      </Modal>

      {/* Delete Confirmation Modal */}
      <Modal
        isOpen={Boolean(deleteTarget)}
        onClose={() => {
          if (!deleting) setDeleteTarget(null);
        }}
        title="Delete Job Description"
        description="This action permanently removes the saved job description."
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
            {deleteTarget?.job_title}
          </span>{" "}
          at{" "}
          <span className="font-semibold text-slate-900">
            {deleteTarget?.company_name}
          </span>
          ?
        </p>
      </Modal>
    </div>
  );
}
