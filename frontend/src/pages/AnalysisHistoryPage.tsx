import { useCallback, useEffect, useState } from "react";
import { Link } from "react-router-dom";
import {
  AlertCircle,
  Briefcase,
  Eye,
  FileText,
  History,
  RefreshCw,
  Sparkles,
  Trash2,
} from "lucide-react";
import { useToast } from "../hooks/useToast";
import {
  deleteAnalysis,
  fetchAnalysisById,
  fetchAnalysisHistory,
} from "../services/api";
import type { AnalysisHistoryItem, AnalysisResultData } from "../types/analysis";
import { parseApiError } from "../utils/error";
import { formatDateTime } from "../utils/format";
import { AnalysisResult } from "../components/analysis/AnalysisResult";
import { Button } from "../components/ui/Button";
import { Card } from "../components/ui/Card";
import { EmptyState } from "../components/ui/EmptyState";
import { LoadingSpinner } from "../components/ui/LoadingSpinner";
import { Modal } from "../components/ui/Modal";
import { PageHeader } from "../components/ui/PageHeader";
import { Skeleton } from "../components/ui/Skeleton";

function getScorePillClass(score: number): string {
  if (score >= 75) {
    return "border-emerald-200 bg-emerald-50 text-emerald-700";
  }
  if (score >= 45) {
    return "border-indigo-200 bg-indigo-50 text-indigo-700";
  }
  return "border-amber-200 bg-amber-50 text-amber-800";
}

export function AnalysisHistoryPage() {
  const { showToast } = useToast();

  const [analyses, setAnalyses] = useState<AnalysisHistoryItem[]>([]);
  const [loading, setLoading] = useState(true);
  const [loadError, setLoadError] = useState<string | null>(null);

  const [detailModalOpen, setDetailModalOpen] = useState(false);
  const [detailLoading, setDetailLoading] = useState(false);
  const [detailError, setDetailError] = useState<string | null>(null);
  const [selectedDetail, setSelectedDetail] = useState<AnalysisResultData | null>(null);

  const [deleteTarget, setDeleteTarget] = useState<AnalysisHistoryItem | null>(null);
  const [deleting, setDeleting] = useState(false);

  const loadHistory = useCallback(async () => {
    setLoading(true);
    setLoadError(null);
    try {
      const response = await fetchAnalysisHistory();
      setAnalyses(response.analyses);
    } catch (error) {
      const parsed = parseApiError(error, "Unable to load analysis history.");
      setLoadError(parsed.message);
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    void loadHistory();
  }, [loadHistory]);

  const handleViewDetails = async (item: AnalysisHistoryItem) => {
    setDetailModalOpen(true);
    setDetailLoading(true);
    setDetailError(null);
    setSelectedDetail(null);

    try {
      const detail = await fetchAnalysisById(item.id);
      setSelectedDetail(detail);
    } catch (error) {
      const parsed = parseApiError(error, "Unable to load analysis details.");
      setDetailError(parsed.message);
    } finally {
      setDetailLoading(false);
    }
  };

  const handleConfirmDelete = async () => {
    if (!deleteTarget) return;
    setDeleting(true);
    try {
      await deleteAnalysis(deleteTarget.id);
      setAnalyses((prev) => prev.filter((item) => item.id !== deleteTarget.id));
      showToast({
        title: "Analysis deleted",
        description: `Removed analysis for ${deleteTarget.job_title}.`,
        variant: "success",
      });
      setDeleteTarget(null);
    } catch (error) {
      const parsed = parseApiError(error, "Unable to delete analysis.");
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
        title="Analysis History"
        description="Review past resume-to-job match analyses, inspect skill breakdowns, or remove old entries."
        actions={
          <Link to="/analyzer">
            <Button leftIcon={<Sparkles className="h-4 w-4" />}>
              New Analysis
            </Button>
          </Link>
        }
      />

      {loading ? (
        <Card padding="md" className="space-y-4">
          <Skeleton className="h-6 w-44" />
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
              onClick={() => void loadHistory()}
            >
              Retry
            </Button>
          </div>
        </Card>
      ) : analyses.length === 0 ? (
        <Card padding="md">
          <EmptyState
            icon={<History className="h-5 w-5" />}
            title="Your analysis history is empty"
            description="Run your first resume analysis against a saved job description to view match scores and suggestions here."
            action={
              <Link to="/analyzer">
                <Button leftIcon={<Sparkles className="h-4 w-4" />}>
                  Go to Resume Analyzer
                </Button>
              </Link>
            }
          />
        </Card>
      ) : (
        <Card padding="none" className="overflow-hidden">
          <div className="divide-y divide-slate-200/80">
            {analyses.map((item) => (
              <div
                key={item.id}
                className="flex flex-col justify-between gap-4 p-5 transition-colors hover:bg-slate-50/70 sm:flex-row sm:items-center"
              >
                <div className="min-w-0 space-y-1">
                  <div className="flex flex-wrap items-center gap-2.5">
                    <h3 className="truncate text-sm font-semibold text-slate-900">
                      {item.job_title}
                    </h3>
                    <span
                      className={`inline-flex rounded-full border px-2.5 py-0.5 text-xs font-semibold ${getScorePillClass(
                        item.overall_score
                      )}`}
                    >
                      {item.overall_score.toFixed(1)}% Match
                    </span>
                  </div>

                  <div className="flex flex-wrap items-center gap-x-3 gap-y-1 text-xs text-slate-500">
                    <span className="inline-flex items-center gap-1 font-medium text-slate-700">
                      <Briefcase className="h-3.5 w-3.5 text-slate-400" />
                      {item.company_name}
                    </span>
                    <span>·</span>
                    <span className="inline-flex items-center gap-1">
                      <FileText className="h-3.5 w-3.5 text-slate-400" />
                      {item.resume_file_name}
                    </span>
                    <span>·</span>
                    <span>{formatDateTime(item.created_at)}</span>
                  </div>
                </div>

                <div className="flex shrink-0 items-center gap-2">
                  <Button
                    variant="outline"
                    size="sm"
                    leftIcon={<Eye className="h-3.5 w-3.5" />}
                    onClick={() => void handleViewDetails(item)}
                  >
                    View Details
                  </Button>
                  <Button
                    variant="ghost"
                    size="sm"
                    aria-label={`Delete analysis for ${item.job_title}`}
                    className="text-rose-600 hover:bg-rose-50 hover:text-rose-700"
                    leftIcon={<Trash2 className="h-3.5 w-3.5" />}
                    onClick={() => setDeleteTarget(item)}
                  >
                    Delete
                  </Button>
                </div>
              </div>
            ))}
          </div>
        </Card>
      )}

      {/* Analysis Details Modal */}
      <Modal
        isOpen={detailModalOpen}
        onClose={() => setDetailModalOpen(false)}
        title="Analysis Details"
        maxWidthClass="max-w-4xl"
        footer={
          <Button variant="outline" onClick={() => setDetailModalOpen(false)}>
            Close
          </Button>
        }
      >
        {detailLoading ? (
          <div className="flex justify-center py-10">
            <LoadingSpinner label="Loading analysis details..." />
          </div>
        ) : detailError ? (
          <div
            role="alert"
            className="flex items-start gap-2.5 rounded-xl border border-rose-200 bg-rose-50 p-4 text-sm text-rose-700"
          >
            <AlertCircle className="mt-0.5 h-4 w-4 shrink-0 text-rose-600" />
            <span>{detailError}</span>
          </div>
        ) : selectedDetail ? (
          <div className="max-h-[70vh] overflow-y-auto pr-1">
            <AnalysisResult analysis={selectedDetail} showChart={false} />
          </div>
        ) : null}
      </Modal>

      {/* Delete Confirmation Modal */}
      <Modal
        isOpen={Boolean(deleteTarget)}
        onClose={() => {
          if (!deleting) setDeleteTarget(null);
        }}
        title="Delete Analysis"
        description="This action permanently deletes this saved analysis record."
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
          Are you sure you want to delete the analysis for{" "}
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
