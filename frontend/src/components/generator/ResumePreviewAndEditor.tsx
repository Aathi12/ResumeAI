import { useEffect, useMemo, useState } from "react";
import {
  AlertTriangle,
  CheckCircle2,
  Download,
  Edit3,
  Eye,
  FileDown,
  Lock,
  RotateCcw,
  Save,
  ShieldCheck,
  Sparkles,
} from "lucide-react";
import { useToast } from "../../hooks/useToast";
import {
  downloadGeneratedResumeDocx,
  downloadGeneratedResumePdf,
} from "../../services/api";
import type {
  GeneratedResumeDetail,
  StructuredResumeContent,
  UpdateGeneratedResumeRequest,
} from "../../types/generator";
import { triggerBlobDownload } from "../../utils/download";
import { parseApiError } from "../../utils/error";
import { formatDateTime } from "../../utils/format";
import { Button } from "../ui/Button";
import { Card } from "../ui/Card";

export interface ResumePreviewAndEditorProps {
  record: GeneratedResumeDetail;
  saving: boolean;
  onSave: (id: number, payload: UpdateGeneratedResumeRequest) => Promise<void>;
}

type ViewMode = "split" | "preview" | "edit";

function getScoreBadgeClasses(score: number): string {
  if (score >= 75) return "border-emerald-200 bg-emerald-50 text-emerald-700";
  if (score >= 45) return "border-indigo-200 bg-indigo-50 text-indigo-700";
  return "border-amber-200 bg-amber-50 text-amber-800";
}

export function ResumePreviewAndEditor({
  record,
  saving,
  onSave,
}: ResumePreviewAndEditorProps) {
  const { showToast } = useToast();

  const [viewMode, setViewMode] = useState<ViewMode>("split");
  const [versionLabel, setVersionLabel] = useState(record.version_label);
  const [draft, setDraft] = useState<StructuredResumeContent>(record.structured_content);
  const [downloadingFormat, setDownloadingFormat] = useState<"pdf" | "docx" | null>(null);

  useEffect(() => {
    setVersionLabel(record.version_label);
    setDraft(record.structured_content);
  }, [record]);

  const hasUnsavedChanges = useMemo(() => {
    return (
      versionLabel.trim() !== record.version_label.trim() ||
      JSON.stringify(draft) !== JSON.stringify(record.structured_content)
    );
  }, [draft, record, versionLabel]);

  const scoreDelta = useMemo(() => {
    return Number((record.ats_score - record.original_ats_score).toFixed(1));
  }, [record.ats_score, record.original_ats_score]);

  const handleDownload = async (format: "pdf" | "docx") => {
    setDownloadingFormat(format);
    try {
      const result =
        format === "pdf"
          ? await downloadGeneratedResumePdf(record.id)
          : await downloadGeneratedResumeDocx(record.id);
      triggerBlobDownload(result.blob, result.filename);
      showToast({
        title: `${format.toUpperCase()} downloaded`,
        description: `Saved ${result.filename}`,
        variant: "success",
      });
    } catch (error) {
      const parsed = parseApiError(
        error,
        `Unable to download ${format.toUpperCase()} resume.`
      );
      showToast({
        title: "Download failed",
        description: parsed.message,
        variant: "error",
      });
    } finally {
      setDownloadingFormat(null);
    }
  };

  const handleSaveClick = async () => {
    await onSave(record.id, {
      version_label: versionLabel.trim() || record.version_label,
      structured_content: {
        summary: draft.summary,
        skills: draft.skills,
        experience: draft.experience,
        projects: draft.projects,
      },
    });
  };

  const handleSkillGroupItemsChange = (groupIndex: number, rawCommaText: string) => {
    const items = rawCommaText
      .split(",")
      .map((item) => item.trim())
      .filter(Boolean);
    setDraft((prev) => ({
      ...prev,
      skills: prev.skills.map((grp, idx) =>
        idx === groupIndex ? { ...grp, items } : grp
      ),
    }));
  };

  const handleBulletChange = (
    section: "experience" | "projects",
    entryIndex: number,
    bulletIndex: number,
    value: string
  ) => {
    setDraft((prev) => ({
      ...prev,
      [section]: prev[section].map((entry, idx) => {
        if (idx !== entryIndex) return entry;
        const nextBullets = entry.bullets.map((b, bIdx) =>
          bIdx === bulletIndex ? value : b
        );
        return { ...entry, bullets: nextBullets };
      }),
    }));
  };

  const handleRestoreOriginalBullets = (
    section: "experience" | "projects",
    entryIndex: number
  ) => {
    setDraft((prev) => ({
      ...prev,
      [section]: prev[section].map((entry, idx) => {
        if (idx !== entryIndex || !entry.original_bullets) return entry;
        return { ...entry, bullets: [...entry.original_bullets] };
      }),
    }));
  };

  const contact = draft.contact || {
    name: "",
    email: "",
    phone: "",
    location: "",
    links: [],
  };
  const contactLine = [
    contact.email,
    contact.phone,
    contact.location,
    ...(contact.links || []),
  ]
    .filter((item) => Boolean(item && item.trim()))
    .join("  |  ");

  const showEditor = viewMode === "edit" || viewMode === "split";
  const showPreview = viewMode === "preview" || viewMode === "split";

  return (
    <div className="space-y-6">
      {/* Optimization Score & Accuracy Overview */}
      <Card>
        <div className="flex flex-col gap-5 lg:flex-row lg:items-start lg:justify-between">
          <div className="space-y-2">
            <div className="flex flex-wrap items-center gap-2">
              <span className="inline-flex items-center gap-1.5 rounded-full border border-indigo-200 bg-indigo-50 px-2.5 py-0.5 text-xs font-semibold text-indigo-700">
                <Sparkles className="h-3.5 w-3.5" />
                Tailored ATS Resume #{record.id}
              </span>
              <span className="text-xs text-slate-500">
                Source: {record.original_resume_file_name}
              </span>
              {record.updated_at ? (
                <span className="text-xs text-slate-400">
                  Updated {formatDateTime(record.updated_at)}
                </span>
              ) : null}
            </div>
            <h2 className="text-xl font-bold text-slate-900">{record.version_label}</h2>
            <p className="text-sm text-slate-600">
              Target Role: <span className="font-medium text-slate-800">{record.job_title}</span>
              {record.company_name ? (
                <>
                  {" "}
                  at <span className="font-medium text-slate-800">{record.company_name}</span>
                </>
              ) : null}
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-2.5">
            <Button
              type="button"
              variant="outline"
              onClick={() => void handleDownload("pdf")}
              isLoading={downloadingFormat === "pdf"}
              disabled={downloadingFormat !== null}
            >
              <Download className="h-4 w-4" />
              {downloadingFormat === "pdf" ? "Exporting PDF..." : "Download PDF"}
            </Button>
            <Button
              type="button"
              variant="outline"
              onClick={() => void handleDownload("docx")}
              isLoading={downloadingFormat === "docx"}
              disabled={downloadingFormat !== null}
            >
              <FileDown className="h-4 w-4" />
              {downloadingFormat === "docx" ? "Exporting DOCX..." : "Download DOCX"}
            </Button>
          </div>
        </div>

        {/* ATS Optimization Metrics */}
        <div className="mt-6 grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
          <div className="rounded-xl border border-slate-200 bg-slate-50/70 p-4">
            <p className="text-xs font-medium text-slate-500">ATS Optimization Score</p>
            <div className="mt-1.5 flex items-baseline gap-2">
              <span
                data-testid="ats-optimization-score"
                className="text-2xl font-bold text-slate-900"
              >
                {record.ats_score.toFixed(1)}%
              </span>
              <span
                className={`rounded-full border px-2 py-0.5 text-[11px] font-semibold ${getScoreBadgeClasses(
                  record.ats_score
                )}`}
              >
                {scoreDelta >= 0 ? `+${scoreDelta.toFixed(1)}%` : `${scoreDelta.toFixed(1)}%`} vs
                original ({record.original_ats_score.toFixed(1)}%)
              </span>
            </div>
          </div>

          <div className="rounded-xl border border-slate-200 bg-white p-4">
            <div className="flex items-center justify-between text-xs">
              <span className="font-medium text-slate-600">Skill Coverage (50%)</span>
              <span className="font-semibold text-slate-900">
                {record.skill_match_score.toFixed(1)}%
              </span>
            </div>
            <div className="mt-2.5 h-2 w-full overflow-hidden rounded-full bg-slate-100">
              <div
                className="h-full rounded-full bg-indigo-600 transition-all"
                style={{ width: `${Math.min(100, Math.max(0, record.skill_match_score))}%` }}
              />
            </div>
          </div>

          <div className="rounded-xl border border-slate-200 bg-white p-4">
            <div className="flex items-center justify-between text-xs">
              <span className="font-medium text-slate-600">Keyword Relevance (30%)</span>
              <span className="font-semibold text-slate-900">
                {record.keyword_match_score.toFixed(1)}%
              </span>
            </div>
            <div className="mt-2.5 h-2 w-full overflow-hidden rounded-full bg-slate-100">
              <div
                className="h-full rounded-full bg-emerald-600 transition-all"
                style={{ width: `${Math.min(100, Math.max(0, record.keyword_match_score))}%` }}
              />
            </div>
          </div>

          <div className="rounded-xl border border-slate-200 bg-white p-4">
            <div className="flex items-center justify-between text-xs">
              <span className="font-medium text-slate-600">TF-IDF Similarity (20%)</span>
              <span className="font-semibold text-slate-900">
                {record.similarity_score.toFixed(1)}%
              </span>
            </div>
            <div className="mt-2.5 h-2 w-full overflow-hidden rounded-full bg-slate-100">
              <div
                className="h-full rounded-full bg-sky-600 transition-all"
                style={{ width: `${Math.min(100, Math.max(0, record.similarity_score))}%` }}
              />
            </div>
          </div>
        </div>

        {/* Matched vs Omitted Skills */}
        <div className="mt-5 grid gap-4 md:grid-cols-2">
          <div className="rounded-xl border border-emerald-200/70 bg-emerald-50/40 p-4">
            <div className="flex items-center gap-2 text-xs font-semibold text-emerald-800">
              <CheckCircle2 className="h-4 w-4 text-emerald-600" />
              Verified Matched Skills Highlighted ({record.matched_skills.length})
            </div>
            <div className="mt-2.5 flex flex-wrap gap-1.5">
              {record.matched_skills.length > 0 ? (
                record.matched_skills.map((skill) => (
                  <span
                    key={skill}
                    className="rounded-md border border-emerald-200 bg-white px-2 py-0.5 text-xs font-medium text-emerald-800"
                  >
                    {skill}
                  </span>
                ))
              ) : (
                <p className="text-xs text-slate-500">
                  No direct dictionary skill overlap detected yet.
                </p>
              )}
            </div>
          </div>

          <div className="rounded-xl border border-amber-200/80 bg-amber-50/40 p-4">
            <div className="flex items-center gap-2 text-xs font-semibold text-amber-900">
              <AlertTriangle className="h-4 w-4 text-amber-600" />
              Job Skills Intentionally Omitted ({record.missing_skills.length})
            </div>
            <p className="mt-1 text-[11px] text-amber-800/80">
              Not found in your original resume — never fabricated in generated output.
            </p>
            <div className="mt-2 flex flex-wrap gap-1.5">
              {record.missing_skills.length > 0 ? (
                record.missing_skills.map((skill) => (
                  <span
                    key={skill}
                    className="rounded-md border border-amber-200 bg-white px-2 py-0.5 text-xs font-medium text-amber-900"
                  >
                    {skill}
                  </span>
                ))
              ) : (
                <p className="text-xs text-emerald-700">
                  Your original resume covers all detected target skills.
                </p>
              )}
            </div>
          </div>
        </div>

        {/* Accuracy & Tailoring Notes */}
        {record.tailoring_notes.length > 0 ? (
          <div className="mt-4 rounded-xl border border-slate-200 bg-slate-50/60 p-3.5">
            <div className="flex items-center gap-2 text-xs font-semibold text-slate-800">
              <ShieldCheck className="h-4 w-4 text-indigo-600" />
              Accuracy &amp; Tailoring Log
            </div>
            <ul className="mt-2 space-y-1 text-xs text-slate-600">
              {record.tailoring_notes.map((note, idx) => (
                <li key={idx}>• {note}</li>
              ))}
            </ul>
          </div>
        ) : null}

        <p className="mt-3 text-[11px] text-slate-500">{record.disclaimer}</p>
      </Card>

      {/* Toolbar for Editor & Live Preview */}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div
          role="group"
          aria-label="Resume view mode"
          className="inline-flex rounded-lg border border-slate-200 bg-white p-1 shadow-2xs"
        >
          <button
            type="button"
            onClick={() => setViewMode("split")}
            className={`rounded-md px-3 py-1.5 text-xs font-medium transition-colors cursor-pointer ${
              viewMode === "split"
                ? "bg-indigo-600 text-white"
                : "text-slate-600 hover:bg-slate-100"
            }`}
          >
            Split View
          </button>
          <button
            type="button"
            onClick={() => setViewMode("preview")}
            className={`inline-flex items-center gap-1.5 rounded-md px-3 py-1.5 text-xs font-medium transition-colors cursor-pointer ${
              viewMode === "preview"
                ? "bg-indigo-600 text-white"
                : "text-slate-600 hover:bg-slate-100"
            }`}
          >
            <Eye className="h-3.5 w-3.5" />
            Live Preview
          </button>
          <button
            type="button"
            onClick={() => setViewMode("edit")}
            className={`inline-flex items-center gap-1.5 rounded-md px-3 py-1.5 text-xs font-medium transition-colors cursor-pointer ${
              viewMode === "edit"
                ? "bg-indigo-600 text-white"
                : "text-slate-600 hover:bg-slate-100"
            }`}
          >
            <Edit3 className="h-3.5 w-3.5" />
            Edit Content
          </button>
        </div>

        <div className="flex items-center gap-3">
          {hasUnsavedChanges ? (
            <span className="text-xs font-medium text-amber-700">Unsaved edits</span>
          ) : (
            <span className="text-xs text-slate-400">All edits saved</span>
          )}
          <Button
            type="button"
            onClick={() => void handleSaveClick()}
            isLoading={saving}
            disabled={!hasUnsavedChanges || saving}
          >
            <Save className="h-4 w-4" />
            {saving ? "Saving..." : "Save Edits & Recalculate"}
          </Button>
        </div>
      </div>

      {/* Main Split Workspace */}
      <div
        className={`grid gap-6 ${
          viewMode === "split" ? "xl:grid-cols-2" : "grid-cols-1"
        }`}
      >
        {/* Editor Pane */}
        {showEditor ? (
          <Card className="space-y-5">
            <div className="flex items-start justify-between gap-3 border-b border-slate-100 pb-4">
              <div>
                <h3 className="text-base font-semibold text-slate-900">
                  Tailored Content Editor
                </h3>
                <p className="mt-0.5 text-xs text-slate-500">
                  Refine your summary, skill grouping, and bullet wording. Changes update the
                  live ATS preview immediately.
                </p>
              </div>
              <span className="inline-flex items-center gap-1 rounded-md border border-slate-200 bg-slate-50 px-2 py-1 text-[11px] font-medium text-slate-600">
                <Lock className="h-3 w-3" />
                Identity &amp; Dates Locked
              </span>
            </div>

            <div>
              <label
                htmlFor="version-label-input"
                className="block text-xs font-semibold text-slate-700"
              >
                Version Label
              </label>
              <input
                id="version-label-input"
                type="text"
                value={versionLabel}
                onChange={(e) => setVersionLabel(e.target.value)}
                maxLength={200}
                className="mt-1.5 w-full rounded-lg border border-slate-300 px-3 py-2 text-sm text-slate-900 focus:border-indigo-500 focus:outline-none focus:ring-2 focus:ring-indigo-500/20"
              />
            </div>

            <div>
              <label
                htmlFor="tailored-summary-input"
                className="block text-xs font-semibold text-slate-700"
              >
                Professional Summary
              </label>
              <textarea
                id="tailored-summary-input"
                rows={4}
                value={draft.summary}
                onChange={(e) =>
                  setDraft((prev) => ({ ...prev, summary: e.target.value }))
                }
                className="mt-1.5 w-full rounded-lg border border-slate-300 px-3 py-2 text-sm leading-relaxed text-slate-900 focus:border-indigo-500 focus:outline-none focus:ring-2 focus:ring-indigo-500/20"
              />
            </div>

            {/* Reorganized Skills Editor */}
            {draft.skills.length > 0 ? (
              <div className="space-y-3">
                <div className="flex items-center justify-between">
                  <span className="text-xs font-semibold text-slate-700">
                    Reorganized Skills (comma-separated)
                  </span>
                  <span className="text-[11px] text-slate-500">
                    Keep only skills you genuinely possess
                  </span>
                </div>
                {draft.skills.map((grp, idx) => (
                  <div key={`${grp.category}-${idx}`} className="rounded-lg border border-slate-200 bg-slate-50/50 p-3">
                    <label
                      htmlFor={`skill-group-${idx}`}
                      className="block text-xs font-medium text-slate-700"
                    >
                      {grp.category}
                    </label>
                    <input
                      id={`skill-group-${idx}`}
                      type="text"
                      value={grp.items.join(", ")}
                      onChange={(e) => handleSkillGroupItemsChange(idx, e.target.value)}
                      className="mt-1.5 w-full rounded-md border border-slate-300 bg-white px-2.5 py-1.5 text-xs text-slate-900 focus:border-indigo-500 focus:outline-none focus:ring-2 focus:ring-indigo-500/20"
                    />
                  </div>
                ))}
              </div>
            ) : null}

            {/* Experience Bullets Editor */}
            {draft.experience.length > 0 ? (
              <div className="space-y-3">
                <h4 className="text-xs font-semibold uppercase tracking-wide text-slate-500">
                  Experience Bullets (Roles &amp; Dates Preserved)
                </h4>
                {draft.experience.map((exp, expIdx) => (
                  <div
                    key={`${exp.title}-${expIdx}`}
                    className="space-y-2.5 rounded-xl border border-slate-200 bg-slate-50/40 p-3.5"
                  >
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <div>
                        <p className="text-sm font-semibold text-slate-900">
                          {exp.title}
                          {exp.company ? ` — ${exp.company}` : ""}
                        </p>
                        {exp.dates || exp.location ? (
                          <p className="text-xs text-slate-500">
                            {[exp.location, exp.dates].filter(Boolean).join(" | ")}
                          </p>
                        ) : null}
                      </div>
                      {exp.original_bullets && exp.original_bullets.length > 0 ? (
                        <button
                          type="button"
                          onClick={() =>
                            handleRestoreOriginalBullets("experience", expIdx)
                          }
                          className="inline-flex items-center gap-1 rounded-md border border-slate-200 bg-white px-2 py-1 text-[11px] font-medium text-slate-600 hover:bg-slate-100 cursor-pointer"
                        >
                          <RotateCcw className="h-3 w-3" />
                          Restore Original
                        </button>
                      ) : null}
                    </div>
                    {exp.bullets.map((bullet, bIdx) => (
                      <textarea
                        key={bIdx}
                        rows={2}
                        aria-label={`Experience bullet ${expIdx + 1}.${bIdx + 1}`}
                        value={bullet}
                        onChange={(e) =>
                          handleBulletChange("experience", expIdx, bIdx, e.target.value)
                        }
                        className="w-full rounded-lg border border-slate-300 bg-white px-3 py-1.5 text-xs leading-relaxed text-slate-800 focus:border-indigo-500 focus:outline-none focus:ring-2 focus:ring-indigo-500/20"
                      />
                    ))}
                  </div>
                ))}
              </div>
            ) : null}

            {/* Project Bullets Editor */}
            {draft.projects.length > 0 ? (
              <div className="space-y-3">
                <h4 className="text-xs font-semibold uppercase tracking-wide text-slate-500">
                  Project Bullets
                </h4>
                {draft.projects.map((proj, projIdx) => (
                  <div
                    key={`${proj.name}-${projIdx}`}
                    className="space-y-2.5 rounded-xl border border-slate-200 bg-slate-50/40 p-3.5"
                  >
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <div>
                        <p className="text-sm font-semibold text-slate-900">
                          {proj.name}
                          {proj.technologies ? ` | ${proj.technologies}` : ""}
                        </p>
                        {proj.dates ? (
                          <p className="text-xs text-slate-500">{proj.dates}</p>
                        ) : null}
                      </div>
                      {proj.original_bullets && proj.original_bullets.length > 0 ? (
                        <button
                          type="button"
                          onClick={() =>
                            handleRestoreOriginalBullets("projects", projIdx)
                          }
                          className="inline-flex items-center gap-1 rounded-md border border-slate-200 bg-white px-2 py-1 text-[11px] font-medium text-slate-600 hover:bg-slate-100 cursor-pointer"
                        >
                          <RotateCcw className="h-3 w-3" />
                          Restore Original
                        </button>
                      ) : null}
                    </div>
                    {proj.bullets.map((bullet, bIdx) => (
                      <textarea
                        key={bIdx}
                        rows={2}
                        aria-label={`Project bullet ${projIdx + 1}.${bIdx + 1}`}
                        value={bullet}
                        onChange={(e) =>
                          handleBulletChange("projects", projIdx, bIdx, e.target.value)
                        }
                        className="w-full rounded-lg border border-slate-300 bg-white px-3 py-1.5 text-xs leading-relaxed text-slate-800 focus:border-indigo-500 focus:outline-none focus:ring-2 focus:ring-indigo-500/20"
                      />
                    ))}
                  </div>
                ))}
              </div>
            ) : null}
          </Card>
        ) : null}

        {/* Live ATS Resume Preview Sheet */}
        {showPreview ? (
          <div
            data-testid="live-resume-preview"
            className="rounded-xl border border-slate-200 bg-white p-6 shadow-sm sm:p-8"
          >
            <div className="mb-3 flex items-center justify-between border-b border-slate-100 pb-2 text-[11px] font-medium uppercase tracking-wider text-slate-400">
              <span>Live ATS Resume Preview</span>
              <span>Single-Column ATS Format</span>
            </div>

            {/* Candidate Header */}
            <header className="border-b border-slate-300 pb-3">
              <h3 className="text-2xl font-bold tracking-tight text-slate-900">
                {contact.name || "Candidate Resume"}
              </h3>
              {contactLine ? (
                <p className="mt-1 text-xs text-slate-600">{contactLine}</p>
              ) : null}
            </header>

            <div className="mt-4 space-y-4 text-sm text-slate-700">
              {draft.summary ? (
                <section>
                  <h4 className="border-b border-slate-200 pb-1 text-xs font-bold uppercase tracking-wider text-slate-900">
                    Professional Summary
                  </h4>
                  <p className="mt-2 text-xs leading-relaxed text-slate-700">
                    {draft.summary}
                  </p>
                </section>
              ) : null}

              {draft.skills.length > 0 ? (
                <section>
                  <h4 className="border-b border-slate-200 pb-1 text-xs font-bold uppercase tracking-wider text-slate-900">
                    Skills
                  </h4>
                  <div className="mt-2 space-y-1">
                    {draft.skills.map((grp, idx) => (
                      <p key={`${grp.category}-${idx}`} className="text-xs leading-relaxed">
                        <span className="font-semibold text-slate-900">
                          {grp.category}:
                        </span>{" "}
                        {grp.items.join(", ")}
                      </p>
                    ))}
                  </div>
                </section>
              ) : null}

              {draft.experience.length > 0 ? (
                <section>
                  <h4 className="border-b border-slate-200 pb-1 text-xs font-bold uppercase tracking-wider text-slate-900">
                    Experience
                  </h4>
                  <div className="mt-2 space-y-3">
                    {draft.experience.map((exp, idx) => (
                      <div key={`${exp.title}-${idx}`}>
                        <div className="flex flex-wrap items-baseline justify-between gap-2">
                          <p className="text-xs font-bold text-slate-900">
                            {[exp.title, exp.company].filter(Boolean).join(" — ")}
                          </p>
                          {exp.dates ? (
                            <span className="text-[11px] font-medium text-slate-500">
                              {exp.dates}
                            </span>
                          ) : null}
                        </div>
                        {exp.location ? (
                          <p className="text-[11px] italic text-slate-500">{exp.location}</p>
                        ) : null}
                        {exp.bullets.length > 0 ? (
                          <ul className="mt-1 list-disc space-y-1 pl-4 text-xs leading-relaxed text-slate-700">
                            {exp.bullets.map((b, bIdx) => (
                              <li key={bIdx}>{b}</li>
                            ))}
                          </ul>
                        ) : null}
                      </div>
                    ))}
                  </div>
                </section>
              ) : null}

              {draft.projects.length > 0 ? (
                <section>
                  <h4 className="border-b border-slate-200 pb-1 text-xs font-bold uppercase tracking-wider text-slate-900">
                    Projects
                  </h4>
                  <div className="mt-2 space-y-3">
                    {draft.projects.map((proj, idx) => (
                      <div key={`${proj.name}-${idx}`}>
                        <div className="flex flex-wrap items-baseline justify-between gap-2">
                          <p className="text-xs font-bold text-slate-900">
                            {[proj.name, proj.technologies].filter(Boolean).join(" | ")}
                          </p>
                          {proj.dates ? (
                            <span className="text-[11px] font-medium text-slate-500">
                              {proj.dates}
                            </span>
                          ) : null}
                        </div>
                        {proj.bullets.length > 0 ? (
                          <ul className="mt-1 list-disc space-y-1 pl-4 text-xs leading-relaxed text-slate-700">
                            {proj.bullets.map((b, bIdx) => (
                              <li key={bIdx}>{b}</li>
                            ))}
                          </ul>
                        ) : null}
                      </div>
                    ))}
                  </div>
                </section>
              ) : null}

              {draft.education.length > 0 ? (
                <section>
                  <h4 className="border-b border-slate-200 pb-1 text-xs font-bold uppercase tracking-wider text-slate-900">
                    Education
                  </h4>
                  <div className="mt-2 space-y-2">
                    {draft.education.map((edu, idx) => (
                      <div key={`${edu.degree}-${idx}`}>
                        <div className="flex flex-wrap items-baseline justify-between gap-2">
                          <p className="text-xs font-bold text-slate-900">
                            {[edu.degree, edu.institution].filter(Boolean).join(" — ")}
                          </p>
                          {edu.dates ? (
                            <span className="text-[11px] font-medium text-slate-500">
                              {edu.dates}
                            </span>
                          ) : null}
                        </div>
                        {edu.details ? (
                          <p className="text-[11px] text-slate-600">{edu.details}</p>
                        ) : null}
                      </div>
                    ))}
                  </div>
                </section>
              ) : null}

              {draft.certifications.length > 0 ? (
                <section>
                  <h4 className="border-b border-slate-200 pb-1 text-xs font-bold uppercase tracking-wider text-slate-900">
                    Certifications
                  </h4>
                  <ul className="mt-1.5 list-disc space-y-1 pl-4 text-xs text-slate-700">
                    {draft.certifications.map((cert, idx) => (
                      <li key={idx}>{cert}</li>
                    ))}
                  </ul>
                </section>
              ) : null}
            </div>
          </div>
        ) : null}
      </div>
    </div>
  );
}
