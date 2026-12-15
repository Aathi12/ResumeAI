import { useEffect, useMemo, useState } from "react";
import { Link } from "react-router-dom";
import {
  BarElement,
  CategoryScale,
  Chart as ChartJS,
  Legend,
  LinearScale,
  Tooltip,
} from "chart.js";
import { Bar } from "react-chartjs-2";
import {
  ArrowRight,
  BarChart3,
  Briefcase,
  Building2,
  FilePlus2,
  FileText,
  History,
  Plus,
  Sparkles,
  Target,
} from "lucide-react";
import { useAuth } from "../hooks/useAuth";
import {
  fetchAnalysisHistory,
  fetchJobDescriptions,
  fetchResumes,
} from "../services/api";
import type { AnalysisHistoryItem } from "../types/analysis";
import type { JobDescriptionItem } from "../types/job";
import type { ResumeItem } from "../types/resume";
import { formatDateTime } from "../utils/format";
import { Button } from "../components/ui/Button";
import { Card, CardHeader } from "../components/ui/Card";
import { EmptyState } from "../components/ui/EmptyState";
import { PageHeader } from "../components/ui/PageHeader";
import { Skeleton } from "../components/ui/Skeleton";
import { StatCard } from "../components/ui/StatCard";

ChartJS.register(CategoryScale, LinearScale, BarElement, Tooltip, Legend);

const CHART_OPTIONS = {
  responsive: true,
  maintainAspectRatio: false,
  plugins: {
    legend: {
      display: false,
    },
  },
  scales: {
    y: {
      beginAtZero: true,
      ticks: {
        stepSize: 1,
      },
      grid: {
        color: "#f1f5f9",
      },
    },
    x: {
      grid: {
        display: false,
      },
    },
  },
};

export function DashboardPage() {
  const { user } = useAuth();
  const [jobs, setJobs] = useState<JobDescriptionItem[]>([]);
  const [resumes, setResumes] = useState<ResumeItem[]>([]);
  const [analyses, setAnalyses] = useState<AnalysisHistoryItem[]>([]);
  const [loadingWorkspaceData, setLoadingWorkspaceData] = useState(true);

  useEffect(() => {
    let active = true;
    Promise.allSettled([
      fetchJobDescriptions(),
      fetchResumes(),
      fetchAnalysisHistory(),
    ])
      .then(([jobsResult, resumesResult, analysesResult]) => {
        if (!active) return;
        if (jobsResult.status === "fulfilled") {
          setJobs(jobsResult.value);
        }
        if (resumesResult.status === "fulfilled") {
          setResumes(resumesResult.value);
        }
        if (analysesResult.status === "fulfilled") {
          setAnalyses(analysesResult.value.analyses);
        }
      })
      .finally(() => {
        if (active) {
          setLoadingWorkspaceData(false);
        }
      });
    return () => {
      active = false;
    };
  }, []);

  const averageScore = useMemo(() => {
    if (analyses.length === 0) return null;
    const total = analyses.reduce((acc, item) => acc + item.overall_score, 0);
    return Math.round((total / analyses.length) * 10) / 10;
  }, [analyses]);

  const topMatchedSkillsChart = useMemo(() => {
    if (analyses.length === 0) return null;
    const counts = new Map<string, number>();
    for (const analysis of analyses) {
      for (const skill of analysis.matched_skills) {
        counts.set(skill, (counts.get(skill) ?? 0) + 1);
      }
    }
    const sorted = Array.from(counts.entries())
      .sort((a, b) => b[1] - a[1])
      .slice(0, 6);

    if (sorted.length === 0) return null;

    return {
      labels: sorted.map(([skill]) => skill),
      datasets: [
        {
          label: "Matched Frequency",
          data: sorted.map(([, count]) => count),
          backgroundColor: "rgba(79, 70, 229, 0.82)",
          borderRadius: 6,
        },
      ],
    };
  }, [analyses]);

  const recentJobs = jobs.slice(0, 4);
  const recentAnalyses = analyses.slice(0, 4);

  return (
    <div className="space-y-6">
      <PageHeader
        title={`Welcome back, ${user?.name ?? "there"}`}
        description="Overview of your uploaded resumes, saved job descriptions, and analysis results."
        actions={
          <div className="flex flex-wrap items-center gap-2.5">
            <Link to="/jobs?new=1">
              <Button variant="outline" leftIcon={<Plus className="h-4 w-4" />}>
                Add Job Description
              </Button>
            </Link>
            <Link to="/analyzer">
              <Button leftIcon={<Sparkles className="h-4 w-4" />}>
                Analyze Resume
              </Button>
            </Link>
          </div>
        }
      />

      {/* Top stats — real database-backed values */}
      <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
        <StatCard
          label="Total Resumes Uploaded"
          value={loadingWorkspaceData ? "—" : resumes.length}
          helperText={
            loadingWorkspaceData
              ? "Loading uploaded resumes..."
              : resumes.length > 0
                ? "PDF resumes in your library"
                : "Upload a PDF to begin"
          }
          icon={<FilePlus2 className="h-5 w-5" />}
          accentClass="bg-slate-100 text-slate-700"
        />
        <StatCard
          label="Total Resumes Analyzed"
          value={loadingWorkspaceData ? "—" : analyses.length}
          helperText={
            loadingWorkspaceData
              ? "Loading analysis history..."
              : analyses.length > 0
                ? "Saved match analyses"
                : "No resume analyses run yet"
          }
          icon={<FileText className="h-5 w-5" />}
          accentClass="bg-indigo-50 text-indigo-600"
        />
        <StatCard
          label="Average Match Score"
          value={
            loadingWorkspaceData
              ? "—"
              : averageScore !== null
                ? `${averageScore}%`
                : "0%"
          }
          helperText={
            analyses.length > 0
              ? `Across ${analyses.length} ${analyses.length === 1 ? "analysis" : "analyses"}`
              : "Calculated from completed analyses"
          }
          icon={<Target className="h-5 w-5" />}
          accentClass="bg-violet-50 text-violet-600"
        />
        <StatCard
          label="Total Job Descriptions"
          value={loadingWorkspaceData ? "—" : jobs.length}
          helperText={
            loadingWorkspaceData
              ? "Loading saved job descriptions..."
              : jobs.length > 0
                ? "Saved in your workspace"
                : "Save job descriptions to compare"
          }
          icon={<Briefcase className="h-5 w-5" />}
          accentClass="bg-sky-50 text-sky-600"
        />
      </div>

      {/* Quick Actions */}
      <Card padding="md">
        <CardHeader
          title="Quick Actions"
          description="Jump straight into your resume and job matching workflow."
        />
        <div className="mt-4 grid gap-3 sm:grid-cols-3">
          <Link
            to="/analyzer"
            className="group flex items-center justify-between rounded-xl border border-slate-200 bg-slate-50/70 p-4 transition-colors hover:border-indigo-200 hover:bg-indigo-50/40"
          >
            <div className="flex items-center gap-3">
              <div className="flex h-9 w-9 items-center justify-center rounded-lg bg-white text-indigo-600 shadow-2xs">
                <Sparkles className="h-4 w-4" />
              </div>
              <div>
                <p className="text-sm font-semibold text-slate-900">Analyze Resume</p>
                <p className="text-xs text-slate-500">Compare resume &amp; role</p>
              </div>
            </div>
            <ArrowRight className="h-4 w-4 text-slate-400 transition-transform group-hover:translate-x-0.5 group-hover:text-indigo-600" />
          </Link>

          <Link
            to="/jobs?new=1"
            className="group flex items-center justify-between rounded-xl border border-slate-200 bg-slate-50/70 p-4 transition-colors hover:border-indigo-200 hover:bg-indigo-50/40"
          >
            <div className="flex items-center gap-3">
              <div className="flex h-9 w-9 items-center justify-center rounded-lg bg-white text-sky-600 shadow-2xs">
                <Briefcase className="h-4 w-4" />
              </div>
              <div>
                <p className="text-sm font-semibold text-slate-900">
                  Add Job Description
                </p>
                <p className="text-xs text-slate-500">Save target role details</p>
              </div>
            </div>
            <ArrowRight className="h-4 w-4 text-slate-400 transition-transform group-hover:translate-x-0.5 group-hover:text-indigo-600" />
          </Link>

          <Link
            to="/resumes"
            className="group flex items-center justify-between rounded-xl border border-slate-200 bg-slate-50/70 p-4 transition-colors hover:border-indigo-200 hover:bg-indigo-50/40"
          >
            <div className="flex items-center gap-3">
              <div className="flex h-9 w-9 items-center justify-center rounded-lg bg-white text-violet-600 shadow-2xs">
                <FileText className="h-4 w-4" />
              </div>
              <div>
                <p className="text-sm font-semibold text-slate-900">My Resumes</p>
                <p className="text-xs text-slate-500">View extracted text</p>
              </div>
            </div>
            <ArrowRight className="h-4 w-4 text-slate-400 transition-transform group-hover:translate-x-0.5 group-hover:text-indigo-600" />
          </Link>
        </div>
      </Card>

      {/* Recent Job Descriptions & Recent Analyses */}
      <div className="grid gap-6 lg:grid-cols-2">
        <Card padding="md">
          <CardHeader
            title="Recent Job Descriptions"
            description="Your most recently saved target roles."
            action={
              <Link
                to="/jobs"
                className="text-xs font-semibold text-indigo-600 hover:text-indigo-700"
              >
                Manage jobs
              </Link>
            }
          />
          <div className="mt-5">
            {loadingWorkspaceData ? (
              <div className="space-y-3">
                <Skeleton className="h-14 w-full" />
                <Skeleton className="h-14 w-full" />
              </div>
            ) : recentJobs.length === 0 ? (
              <EmptyState
                icon={<Briefcase className="h-5 w-5" />}
                title="No saved job descriptions yet"
                description="Save job descriptions for roles you are targeting so you can analyze resume alignment."
                action={
                  <Link to="/jobs?new=1">
                    <Button size="sm" variant="outline">
                      Add Job Description
                    </Button>
                  </Link>
                }
              />
            ) : (
              <div className="divide-y divide-slate-100 rounded-xl border border-slate-200/80">
                {recentJobs.map((job) => (
                  <div
                    key={job.id}
                    className="flex items-center justify-between gap-3 px-4 py-3"
                  >
                    <div className="min-w-0">
                      <p className="truncate text-sm font-semibold text-slate-900">
                        {job.job_title}
                      </p>
                      <p className="mt-0.5 flex items-center gap-1.5 truncate text-xs text-slate-500">
                        <Building2 className="h-3.5 w-3.5 shrink-0 text-slate-400" />
                        <span>{job.company_name}</span>
                        {job.location ? <span>· {job.location}</span> : null}
                      </p>
                    </div>
                    <span className="shrink-0 text-xs text-slate-400">
                      {formatDateTime(job.updated_at || job.created_at)}
                    </span>
                  </div>
                ))}
              </div>
            )}
          </div>
        </Card>

        <Card padding="md">
          <CardHeader
            title="Recent Analyses"
            description="Your latest resume-to-job match scores."
            action={
              <Link
                to="/history"
                className="text-xs font-semibold text-indigo-600 hover:text-indigo-700"
              >
                View all
              </Link>
            }
          />
          <div className="mt-5">
            {loadingWorkspaceData ? (
              <div className="space-y-3">
                <Skeleton className="h-14 w-full" />
                <Skeleton className="h-14 w-full" />
              </div>
            ) : recentAnalyses.length === 0 ? (
              <EmptyState
                icon={<History className="h-5 w-5" />}
                title="No analyses recorded yet"
                description="Run your first resume analysis to see matched skills, missing skills, and similarity scores here."
                action={
                  <Link to="/analyzer">
                    <Button size="sm" variant="outline">
                      Go to Resume Analyzer
                    </Button>
                  </Link>
                }
              />
            ) : (
              <div className="divide-y divide-slate-100 rounded-xl border border-slate-200/80">
                {recentAnalyses.map((item) => (
                  <div
                    key={item.id}
                    className="flex items-center justify-between gap-3 px-4 py-3"
                  >
                    <div className="min-w-0">
                      <p className="truncate text-sm font-semibold text-slate-900">
                        {item.job_title}
                      </p>
                      <p className="mt-0.5 truncate text-xs text-slate-500">
                        {item.company_name} · {item.resume_file_name}
                      </p>
                    </div>
                    <span className="shrink-0 rounded-full border border-indigo-200 bg-indigo-50 px-2.5 py-0.5 text-xs font-semibold text-indigo-700">
                      {item.overall_score.toFixed(1)}%
                    </span>
                  </div>
                ))}
              </div>
            )}
          </div>
        </Card>
      </div>

      {/* Skills Analytics */}
      <Card padding="md">
        <CardHeader
          title="Frequently Matched Skills"
          description="Top skills detected across your completed resume analyses."
        />
        <div className="mt-5">
          {topMatchedSkillsChart ? (
            <div className="h-60">
              <Bar data={topMatchedSkillsChart} options={CHART_OPTIONS} />
            </div>
          ) : (
            <EmptyState
              icon={<BarChart3 className="h-5 w-5" />}
              title="No skill analytics yet"
              description="Once you run an analysis between a resume and a job description, your matched skill frequency chart will appear here."
            />
          )}
        </div>
      </Card>
    </div>
  );
}
