import { useState } from "react";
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
  AlertCircle,
  Briefcase,
  CheckCircle2,
  Download,
  FileText,
  Info,
  Lightbulb,
  Sparkles,
} from "lucide-react";
import { useToast } from "../../hooks/useToast";
import { downloadAnalysisReport } from "../../services/api";
import type { AnalysisResultData } from "../../types/analysis";
import { triggerBlobDownload } from "../../utils/download";
import { parseApiError } from "../../utils/error";
import { formatDateTime } from "../../utils/format";
import { Button } from "../ui/Button";
import { Card, CardHeader } from "../ui/Card";

ChartJS.register(CategoryScale, LinearScale, BarElement, Tooltip, Legend);

export interface AnalysisResultProps {
  analysis: AnalysisResultData;
  showChart?: boolean;
}

function getScoreBadgeClasses(score: number): string {
  if (score >= 75) {
    return "border-emerald-200 bg-emerald-50 text-emerald-700";
  }
  if (score >= 45) {
    return "border-indigo-200 bg-indigo-50 text-indigo-700";
  }
  return "border-amber-200 bg-amber-50 text-amber-800";
}

function getScoreStrokeColor(score: number): string {
  if (score >= 75) return "#059669";
  if (score >= 45) return "#4f46e5";
  return "#d97706";
}

export function AnalysisResult({
  analysis,
  showChart = true,
}: AnalysisResultProps) {
  const { showToast } = useToast();
  const [downloading, setDownloading] = useState(false);
  const [downloadError, setDownloadError] = useState<string | null>(null);

  const clampedScore = Math.max(0, Math.min(100, Math.round(analysis.overall_score)));
  const radius = 44;
  const circumference = 2 * Math.PI * radius;
  const dashOffset = circumference - (clampedScore / 100) * circumference;

  const handleDownloadPdf = async () => {
    setDownloading(true);
    setDownloadError(null);
    try {
      const { blob, filename } = await downloadAnalysisReport(analysis.id);
      triggerBlobDownload(blob, filename);
      showToast({
        title: "Report downloaded",
        description: `Saved ${filename}.`,
        variant: "success",
      });
    } catch (error) {
      const parsed = parseApiError(error, "Unable to download PDF report.");
      setDownloadError(parsed.message);
      showToast({
        title: "PDF download failed",
        description: parsed.message,
        variant: "error",
      });
    } finally {
      setDownloading(false);
    }
  };

  const breakdownChartData = {
    labels: ["Skill Match (50%)", "Keyword Relevance (30%)", "TF-IDF Similarity (20%)"],
    datasets: [
      {
        label: "Score (%)",
        data: [
          analysis.skill_match_score,
          analysis.keyword_match_score,
          analysis.similarity_score,
        ],
        backgroundColor: [
          "rgba(79, 70, 229, 0.85)",
          "rgba(14, 165, 233, 0.85)",
          "rgba(124, 58, 237, 0.85)",
        ],
        borderRadius: 6,
      },
    ],
  };

  const breakdownChartOptions = {
    responsive: true,
    maintainAspectRatio: false,
    plugins: {
      legend: { display: false },
    },
    scales: {
      y: {
        beginAtZero: true,
        max: 100,
        grid: { color: "#f1f5f9" },
      },
      x: {
        grid: { display: false },
      },
    },
  };

  return (
    <div className="space-y-6" data-testid="analysis-result">
      {/* Header Summary + Circular Score */}
      <Card padding="md">
        <div className="flex flex-col justify-between gap-6 md:flex-row md:items-center">
          <div className="space-y-3">
            <div className="flex flex-wrap items-center gap-2.5">
              <div className="inline-flex items-center gap-2 rounded-full border border-indigo-200 bg-indigo-50 px-3 py-1 text-xs font-medium text-indigo-700">
                <Sparkles className="h-3.5 w-3.5" />
                Resume Match Estimate
              </div>
              <Button
                type="button"
                variant="outline"
                size="sm"
                isLoading={downloading}
                disabled={downloading}
                leftIcon={<Download className="h-3.5 w-3.5" />}
                onClick={() => void handleDownloadPdf()}
              >
                {downloading ? "Downloading PDF..." : "Download PDF Report"}
              </Button>
            </div>
            <div>
              <h2 className="text-xl font-bold text-slate-900">
                {analysis.job_title}
              </h2>
              <p className="mt-1 flex flex-wrap items-center gap-x-3 gap-y-1 text-sm text-slate-600">
                <span className="inline-flex items-center gap-1.5 font-medium text-slate-800">
                  <Briefcase className="h-4 w-4 text-slate-400" />
                  {analysis.company_name}
                </span>
                <span>·</span>
                <span className="inline-flex items-center gap-1.5">
                  <FileText className="h-4 w-4 text-slate-400" />
                  {analysis.resume_file_name}
                </span>
              </p>
            </div>
            <p className="text-xs text-slate-500">
              Analyzed {formatDateTime(analysis.created_at)}
            </p>
          </div>

          <div className="flex items-center gap-5 self-start md:self-center">
            <div className="relative flex h-28 w-28 items-center justify-center">
              <svg className="h-28 w-28 -rotate-90" viewBox="0 0 100 100" aria-hidden="true">
                <circle
                  cx="50"
                  cy="50"
                  r={radius}
                  fill="none"
                  stroke="#e2e8f0"
                  strokeWidth="8"
                />
                <circle
                  cx="50"
                  cy="50"
                  r={radius}
                  fill="none"
                  stroke={getScoreStrokeColor(clampedScore)}
                  strokeWidth="8"
                  strokeLinecap="round"
                  strokeDasharray={circumference}
                  strokeDashoffset={dashOffset}
                />
              </svg>
              <div className="absolute inset-0 flex flex-col items-center justify-center">
                <span className="text-2xl font-bold text-slate-900">
                  {Math.round(analysis.overall_score)}%
                </span>
                <span className="text-[11px] font-medium text-slate-500">Match</span>
              </div>
            </div>

            <div className="space-y-1.5 text-xs">
              <span
                className={`inline-flex rounded-full border px-2.5 py-0.5 font-semibold ${getScoreBadgeClasses(
                  analysis.overall_score
                )}`}
              >
                Overall: {analysis.overall_score.toFixed(1)} / 100
              </span>
              <p className="text-slate-600">
                Skills:{" "}
                <span className="font-semibold text-slate-900">
                  {analysis.skill_match_score.toFixed(1)}%
                </span>
              </p>
              <p className="text-slate-600">
                Keywords:{" "}
                <span className="font-semibold text-slate-900">
                  {analysis.keyword_match_score.toFixed(1)}%
                </span>
              </p>
              <p className="text-slate-600">
                TF-IDF:{" "}
                <span className="font-semibold text-slate-900">
                  {analysis.similarity_score.toFixed(1)}%
                </span>
              </p>
            </div>
          </div>
        </div>

        {downloadError ? (
          <div
            role="alert"
            className="mt-4 flex items-start gap-2.5 rounded-xl border border-rose-200 bg-rose-50 px-3.5 py-3 text-sm text-rose-700"
          >
            <AlertCircle className="mt-0.5 h-4 w-4 shrink-0 text-rose-600" />
            <span>{downloadError}</span>
          </div>
        ) : null}

        {/* Estimate Disclaimer */}
        <div className="mt-5 flex items-start gap-2.5 rounded-xl border border-slate-200 bg-slate-50 px-4 py-3 text-xs text-slate-600">
          <Info className="mt-0.5 h-4 w-4 shrink-0 text-indigo-600" />
          <span>
            {analysis.disclaimer ||
              "This score is an estimate based on resume and job description content. It does not guarantee ATS acceptance or interview selection."}
          </span>
        </div>
      </Card>

      {/* Component Breakdown */}
      <div className="grid gap-4 sm:grid-cols-3">
        <Card padding="md">
          <p className="text-xs font-medium uppercase tracking-wider text-slate-500">
            Skill Coverage (50% weight)
          </p>
          <p className="mt-2 text-2xl font-bold text-slate-900">
            {analysis.skill_match_score.toFixed(1)}%
          </p>
          <p className="mt-1 text-xs text-slate-500">
            {analysis.matched_skills.length} matched · {analysis.missing_skills.length} missing
          </p>
        </Card>
        <Card padding="md">
          <p className="text-xs font-medium uppercase tracking-wider text-slate-500">
            Keyword Relevance (30% weight)
          </p>
          <p className="mt-2 text-2xl font-bold text-slate-900">
            {analysis.keyword_match_score.toFixed(1)}%
          </p>
          <p className="mt-1 text-xs text-slate-500">
            Job description keyword overlap
          </p>
        </Card>
        <Card padding="md">
          <p className="text-xs font-medium uppercase tracking-wider text-slate-500">
            TF-IDF Similarity (20% weight)
          </p>
          <p className="mt-2 text-2xl font-bold text-slate-900">
            {analysis.similarity_score.toFixed(1)}%
          </p>
          <p className="mt-1 text-xs text-slate-500">Cosine text similarity</p>
        </Card>
      </div>

      {showChart ? (
        <Card padding="md">
          <CardHeader
            title="Score Component Breakdown"
            description="Weighted contribution across skill coverage, keyword relevance, and TF-IDF similarity."
          />
          <div className="mt-4 h-52">
            <Bar data={breakdownChartData} options={breakdownChartOptions} />
          </div>
        </Card>
      ) : null}

      {/* Matched & Missing Skills */}
      <div className="grid gap-6 lg:grid-cols-2">
        <Card padding="md">
          <CardHeader
            title={`Matched Skills (${analysis.matched_skills.length})`}
            description="Skills detected in both the job description and your resume."
          />
          <div className="mt-4">
            {analysis.matched_skills.length === 0 ? (
              <p className="text-sm text-slate-500">
                No overlapping skills from the dictionary were detected.
              </p>
            ) : (
              <div className="flex flex-wrap gap-2">
                {analysis.matched_skills.map((skill) => (
                  <span
                    key={skill}
                    className="inline-flex items-center gap-1.5 rounded-full border border-emerald-200 bg-emerald-50 px-3 py-1 text-xs font-medium text-emerald-800"
                  >
                    <CheckCircle2 className="h-3.5 w-3.5 text-emerald-600" />
                    {skill}
                  </span>
                ))}
              </div>
            )}
          </div>
        </Card>

        <Card padding="md">
          <CardHeader
            title={`Missing Skills (${analysis.missing_skills.length})`}
            description="Job skills not currently detected in your resume text."
          />
          <div className="mt-4">
            {analysis.missing_skills.length === 0 ? (
              <p className="text-sm text-emerald-700">
                All skills detected in this job description were also found in your resume.
              </p>
            ) : (
              <div className="flex flex-wrap gap-2">
                {analysis.missing_skills.map((skill) => (
                  <span
                    key={skill}
                    className="inline-flex items-center gap-1.5 rounded-full border border-amber-200 bg-amber-50 px-3 py-1 text-xs font-medium text-amber-800"
                  >
                    <AlertCircle className="h-3.5 w-3.5 text-amber-600" />
                    {skill}
                  </span>
                ))}
              </div>
            )}
          </div>
        </Card>
      </div>

      {/* Recommendations */}
      <Card padding="md">
        <CardHeader
          title="Improvement Suggestions"
          description="Actionable recommendations derived from your resume and target job description."
        />
        <ul className="mt-4 space-y-2.5">
          {analysis.recommendations.map((rec, index) => (
            <li
              key={`${index}-${rec.slice(0, 24)}`}
              className="flex items-start gap-3 rounded-xl border border-slate-200/80 bg-slate-50/70 p-3.5 text-sm text-slate-700"
            >
              <Lightbulb className="mt-0.5 h-4 w-4 shrink-0 text-indigo-600" />
              <span>{rec}</span>
            </li>
          ))}
        </ul>
      </Card>
    </div>
  );
}
