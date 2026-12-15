import { useCallback, useEffect, useMemo, useState } from "react";
import { Link } from "react-router-dom";
import {
  AlertCircle,
  Briefcase,
  FileText,
  FolderOpen,
  History,
  Plus,
  RefreshCw,
  Sparkles,
} from "lucide-react";
import { useToast } from "../hooks/useToast";
import {
  analyzeResume,
  fetchJobDescriptions,
  fetchResumes,
} from "../services/api";
import type { AnalysisResultData } from "../types/analysis";
import type { JobDescriptionItem } from "../types/job";
import type { ResumeItem } from "../types/resume";
import { parseApiError } from "../utils/error";
import { formatFileSize } from "../utils/format";
import { AnalysisResult } from "../components/analysis/AnalysisResult";
import { ResumeUploadSection } from "../components/resumes/ResumeUploadSection";
import { Button } from "../components/ui/Button";
import { Card, CardHeader } from "../components/ui/Card";
import { PageHeader } from "../components/ui/PageHeader";
import { Skeleton } from "../components/ui/Skeleton";

export function AnalyzerPage() {
  const { showToast } = useToast();

  const [resumes, setResumes] = useState<ResumeItem[]>([]);
  const [jobs, setJobs] = useState<JobDescriptionItem[]>([]);
  const [loadingOptions, setLoadingOptions] = useState(true);
  const [optionsError, setOptionsError] = useState<string | null>(null);

  const [selectedResumeId, setSelectedResumeId] = useState<string>("");
  const [selectedJobId, setSelectedJobId] = useState<string>("");

  const [analyzing, setAnalyzing] = useState(false);
  const [analysisError, setAnalysisError] = useState<string | null>(null);
  const [analysisResult, setAnalysisResult] = useState<AnalysisResultData | null>(null);

  const loadOptions = useCallback(async () => {
    setLoadingOptions(true);
    setOptionsError(null);
    try {
      const [resumeList, jobList] = await Promise.all([
        fetchResumes(),
        fetchJobDescriptions(),
      ]);
      setResumes(resumeList);
      setJobs(jobList);
    } catch (error) {
      const parsed = parseApiError(
        error,
        "Unable to load your uploaded resumes and saved job descriptions."
      );
      setOptionsError(parsed.message);
    } finally {
      setLoadingOptions(false);
    }
  }, []);

  useEffect(() => {
    void loadOptions();
  }, [loadOptions]);

  const selectedResume = useMemo(
    () => resumes.find((r) => String(r.id) === selectedResumeId) ?? null,
    [resumes, selectedResumeId]
  );

  const selectedJob = useMemo(
    () => jobs.find((j) => String(j.id) === selectedJobId) ?? null,
    [jobs, selectedJobId]
  );

  const handleAnalyze = async () => {
    if (!selectedResume || !selectedJob) return;

    setAnalyzing(true);
    setAnalysisError(null);

    try {
      const response = await analyzeResume({
        resume_id: selectedResume.id,
        job_description_id: selectedJob.id,
      });
      setAnalysisResult(response.analysis);
      showToast({
        title: "Analysis complete",
        description: `Estimated match score: ${response.analysis.overall_score.toFixed(1)}%`,
        variant: "success",
      });
    } catch (error) {
      const parsed = parseApiError(error, "Unable to analyze resume.");
      setAnalysisError(parsed.message);
      showToast({
        title: "Analysis failed",
        description: parsed.message,
        variant: "error",
      });
    } finally {
      setAnalyzing(false);
    }
  };

  const handleResumeUploaded = (newResume: ResumeItem) => {
    setResumes((prev) => [newResume, ...prev.filter((r) => r.id !== newResume.id)]);
    setSelectedResumeId(String(newResume.id));
  };

  return (
    <div className="space-y-8">
      <PageHeader
        title="Resume Analyzer"
        description="Compare an uploaded PDF resume against a saved job description using skill coverage, keyword relevance, and TF-IDF similarity."
        actions={
          <div className="flex flex-wrap items-center gap-2.5">
            <Link to="/resumes">
              <Button variant="outline" leftIcon={<FolderOpen className="h-4 w-4" />}>
                My Resumes
              </Button>
            </Link>
            <Link to="/history">
              <Button variant="outline" leftIcon={<History className="h-4 w-4" />}>
                Analysis History
              </Button>
            </Link>
          </div>
        }
      />

      {/* Match Analyzer Selection Card */}
      <Card padding="md">
        <CardHeader
          title="Run Resume-to-Job Analysis"
          description="Select one uploaded resume and one saved job description to generate a transparent match estimate."
        />

        {loadingOptions ? (
          <div className="mt-5 grid gap-4 md:grid-cols-2">
            <Skeleton className="h-20 w-full" />
            <Skeleton className="h-20 w-full" />
          </div>
        ) : optionsError ? (
          <div
            role="alert"
            className="mt-5 flex flex-col items-start justify-between gap-4 rounded-xl border border-rose-200 bg-rose-50 p-4 sm:flex-row sm:items-center"
          >
            <div className="flex items-start gap-2.5 text-sm text-rose-700">
              <AlertCircle className="mt-0.5 h-4 w-4 shrink-0 text-rose-600" />
              <span>{optionsError}</span>
            </div>
            <Button
              variant="outline"
              size="sm"
              leftIcon={<RefreshCw className="h-3.5 w-3.5" />}
              onClick={() => void loadOptions()}
            >
              Retry
            </Button>
          </div>
        ) : (
          <div className="mt-5 space-y-5">
            <div className="grid gap-5 md:grid-cols-2">
              {/* Resume selector */}
              <div>
                <div className="mb-1.5 flex items-center justify-between">
                  <label
                    htmlFor="analyzer-resume-select"
                    className="block text-sm font-medium text-slate-700"
                  >
                    Select Uploaded Resume
                  </label>
                  <Link
                    to="/resumes"
                    className="text-xs font-medium text-indigo-600 hover:text-indigo-700"
                  >
                    Manage resumes
                  </Link>
                </div>
                <select
                  id="analyzer-resume-select"
                  value={selectedResumeId}
                  onChange={(e) => setSelectedResumeId(e.target.value)}
                  className="block w-full rounded-lg border border-slate-200 bg-white px-3.5 py-2.5 text-sm text-slate-900 focus:border-indigo-500 focus:outline-none focus:ring-2 focus:ring-indigo-500/20"
                >
                  <option value="">
                    {resumes.length === 0
                      ? "No uploaded resumes available — upload below"
                      : "-- Choose a resume --"}
                  </option>
                  {resumes.map((resume) => (
                    <option key={resume.id} value={String(resume.id)}>
                      {resume.file_name} ({formatFileSize(resume.file_size)})
                    </option>
                  ))}
                </select>

                {selectedResume ? (
                  <div className="mt-2.5 flex items-center gap-2 rounded-lg border border-slate-200 bg-slate-50/70 px-3 py-2 text-xs text-slate-600">
                    <FileText className="h-4 w-4 shrink-0 text-indigo-600" />
                    <span className="truncate font-medium text-slate-900">
                      {selectedResume.file_name}
                    </span>
                    <span>·</span>
                    <span>{selectedResume.page_count} page(s)</span>
                  </div>
                ) : null}
              </div>

              {/* Job Description selector */}
              <div>
                <div className="mb-1.5 flex items-center justify-between">
                  <label
                    htmlFor="analyzer-job-select"
                    className="block text-sm font-medium text-slate-700"
                  >
                    Select Saved Job Description
                  </label>
                  <Link
                    to="/jobs?new=1"
                    className="inline-flex items-center gap-1 text-xs font-medium text-indigo-600 hover:text-indigo-700"
                  >
                    <Plus className="h-3 w-3" />
                    Add job
                  </Link>
                </div>
                <select
                  id="analyzer-job-select"
                  value={selectedJobId}
                  onChange={(e) => setSelectedJobId(e.target.value)}
                  className="block w-full rounded-lg border border-slate-200 bg-white px-3.5 py-2.5 text-sm text-slate-900 focus:border-indigo-500 focus:outline-none focus:ring-2 focus:ring-indigo-500/20"
                >
                  <option value="">
                    {jobs.length === 0
                      ? "No saved job descriptions — add one first"
                      : "-- Choose a job description --"}
                  </option>
                  {jobs.map((job) => (
                    <option key={job.id} value={String(job.id)}>
                      {job.job_title} — {job.company_name}
                    </option>
                  ))}
                </select>

                {selectedJob ? (
                  <div className="mt-2.5 flex items-center gap-2 rounded-lg border border-slate-200 bg-slate-50/70 px-3 py-2 text-xs text-slate-600">
                    <Briefcase className="h-4 w-4 shrink-0 text-sky-600" />
                    <span className="truncate font-medium text-slate-900">
                      {selectedJob.job_title}
                    </span>
                    <span>at</span>
                    <span className="truncate font-medium text-slate-800">
                      {selectedJob.company_name}
                    </span>
                  </div>
                ) : null}
              </div>
            </div>

            {analysisError ? (
              <div
                role="alert"
                className="flex items-start gap-2.5 rounded-xl border border-rose-200 bg-rose-50 px-3.5 py-3 text-sm text-rose-700"
              >
                <AlertCircle className="mt-0.5 h-4 w-4 shrink-0 text-rose-600" />
                <span>{analysisError}</span>
              </div>
            ) : null}

            <div className="flex flex-wrap items-center justify-between gap-4 border-t border-slate-100 pt-4">
              <p className="text-xs text-slate-500">
                Weighted score: Skill Coverage (50%) + Keyword Relevance (30%) + TF-IDF Similarity (20%).
              </p>
              <Button
                type="button"
                disabled={!selectedResume || !selectedJob || analyzing}
                isLoading={analyzing}
                leftIcon={<Sparkles className="h-4 w-4" />}
                onClick={() => void handleAnalyze()}
              >
                {analyzing ? "Analyzing Resume..." : "Analyze Resume"}
              </Button>
            </div>
          </div>
        )}
      </Card>

      {/* Analysis Result View */}
      {analysisResult ? <AnalysisResult analysis={analysisResult} /> : null}

      {/* Direct PDF Upload & Text Extraction Section */}
      <ResumeUploadSection onResumeUploaded={handleResumeUploaded} />
    </div>
  );
}
