import { useRef, useState, type ChangeEvent, type DragEvent } from "react";
import {
  AlertCircle,
  CheckCircle2,
  FileText,
  Trash2,
  TriangleAlert,
  UploadCloud,
} from "lucide-react";
import { useToast } from "../../hooks/useToast";
import { uploadResume } from "../../services/api";
import type { ResumeItem } from "../../types/resume";
import { parseApiError } from "../../utils/error";
import { formatDateTime, formatFileSize } from "../../utils/format";
import { Button } from "../ui/Button";
import { Card, CardHeader } from "../ui/Card";
import { EmptyState } from "../ui/EmptyState";

const MAX_FILE_SIZE_BYTES = 5 * 1024 * 1024;

function validateSelectedPdf(file: File): string | null {
  const isPdfName = file.name.toLowerCase().endsWith(".pdf");
  const isPdfMime = !file.type || file.type === "application/pdf";
  if (!isPdfName || !isPdfMime) {
    return "Invalid file type. Please select a PDF (.pdf) resume.";
  }
  if (file.size === 0) {
    return "The selected file is empty (0 bytes).";
  }
  if (file.size > MAX_FILE_SIZE_BYTES) {
    return "File exceeds the 5 MB maximum upload limit.";
  }
  return null;
}

export interface ResumeUploadSectionProps {
  onResumeUploaded?: (resume: ResumeItem) => void;
}

export function ResumeUploadSection({
  onResumeUploaded,
}: ResumeUploadSectionProps) {
  const { showToast } = useToast();
  const fileInputRef = useRef<HTMLInputElement>(null);

  const [selectedFile, setSelectedFile] = useState<File | null>(null);
  const [isDragging, setIsDragging] = useState(false);
  const [validationError, setValidationError] = useState<string | null>(null);
  const [uploading, setUploading] = useState(false);
  const [uploadProgress, setUploadProgress] = useState<number>(0);
  const [uploadedResume, setUploadedResume] = useState<ResumeItem | null>(null);

  const handleFileSelection = (file: File | undefined | null) => {
    setValidationError(null);
    if (!file) return;

    const error = validateSelectedPdf(file);
    if (error) {
      setSelectedFile(null);
      setValidationError(error);
      showToast({
        title: "Invalid file",
        description: error,
        variant: "error",
      });
      return;
    }

    setSelectedFile(file);
    setUploadProgress(0);
  };

  const handleInputChange = (event: ChangeEvent<HTMLInputElement>) => {
    handleFileSelection(event.target.files?.[0]);
    event.target.value = "";
  };

  const handleDragOver = (event: DragEvent<HTMLDivElement>) => {
    event.preventDefault();
    setIsDragging(true);
  };

  const handleDragLeave = (event: DragEvent<HTMLDivElement>) => {
    event.preventDefault();
    setIsDragging(false);
  };

  const handleDrop = (event: DragEvent<HTMLDivElement>) => {
    event.preventDefault();
    setIsDragging(false);
    handleFileSelection(event.dataTransfer.files?.[0]);
  };

  const handleUpload = async () => {
    if (!selectedFile) {
      setValidationError("Please select a PDF resume before uploading.");
      return;
    }

    setValidationError(null);
    setUploading(true);
    setUploadProgress(0);

    try {
      const response = await uploadResume(selectedFile, (percent) => {
        setUploadProgress(percent);
      });
      setUploadProgress(100);
      setUploadedResume(response.resume);
      setSelectedFile(null);
      onResumeUploaded?.(response.resume);

      if (response.resume.extraction_status === "scanned_no_text") {
        showToast({
          title: "Resume uploaded (scanned PDF)",
          description: response.message,
          variant: "warning",
        });
      } else {
        showToast({
          title: "Resume uploaded",
          description: "PDF text extracted and ready for analysis.",
          variant: "success",
        });
      }
    } catch (error) {
      const parsed = parseApiError(error, "Failed to upload resume.");
      setValidationError(parsed.message);
      showToast({
        title: "Upload failed",
        description: parsed.message,
        variant: "error",
      });
    } finally {
      setUploading(false);
    }
  };

  return (
    <section aria-labelledby="resume-upload-heading" className="space-y-4">
      <div>
        <h2
          id="resume-upload-heading"
          className="text-lg font-semibold text-slate-900"
        >
          Resume Upload &amp; Text Extraction
        </h2>
        <p className="mt-0.5 text-sm text-slate-500">
          Upload a new PDF resume (max 5 MB) to extract text and add it to your analyzer list.
        </p>
      </div>

      <div className="grid gap-6 lg:grid-cols-12">
        <Card padding="md" className="lg:col-span-5">
          <CardHeader
            title="Upload PDF Resume"
            description="Drag and drop a PDF file or browse from your device."
          />

          <div
            role="button"
            tabIndex={0}
            aria-label="Upload PDF resume drop zone"
            onClick={() => fileInputRef.current?.click()}
            onKeyDown={(e) => {
              if (e.key === "Enter" || e.key === " ") {
                e.preventDefault();
                fileInputRef.current?.click();
              }
            }}
            onDragOver={handleDragOver}
            onDragLeave={handleDragLeave}
            onDrop={handleDrop}
            className={[
              "mt-5 flex cursor-pointer flex-col items-center justify-center rounded-xl border-2 border-dashed px-6 py-8 text-center transition-colors duration-150",
              isDragging
                ? "border-indigo-500 bg-indigo-50/60"
                : "border-slate-300 bg-slate-50/70 hover:border-indigo-400 hover:bg-indigo-50/30",
            ].join(" ")}
          >
            <div className="flex h-11 w-11 items-center justify-center rounded-xl border border-slate-200 bg-white text-indigo-600 shadow-2xs">
              <UploadCloud className="h-5 w-5" />
            </div>
            <p className="mt-3 text-sm font-semibold text-slate-900">
              Drop your PDF resume here, or{" "}
              <span className="text-indigo-600">browse files</span>
            </p>
            <p className="mt-1 text-xs text-slate-500">
              PDF format only · Maximum file size 5 MB
            </p>
            <input
              ref={fileInputRef}
              type="file"
              accept=".pdf,application/pdf"
              aria-label="Select PDF file"
              onChange={handleInputChange}
              className="hidden"
            />
          </div>

          {validationError ? (
            <div
              role="alert"
              className="mt-4 flex items-start gap-2.5 rounded-xl border border-rose-200 bg-rose-50 px-3.5 py-3 text-sm text-rose-700"
            >
              <AlertCircle className="mt-0.5 h-4 w-4 shrink-0 text-rose-600" />
              <span>{validationError}</span>
            </div>
          ) : null}

          {selectedFile ? (
            <div className="mt-4 rounded-xl border border-slate-200 bg-white p-4">
              <div className="flex items-center justify-between gap-3">
                <div className="flex min-w-0 items-center gap-3">
                  <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-lg bg-indigo-50 text-indigo-600">
                    <FileText className="h-5 w-5" />
                  </div>
                  <div className="min-w-0">
                    <p className="truncate text-sm font-medium text-slate-900">
                      {selectedFile.name}
                    </p>
                    <p className="text-xs text-slate-500">
                      {formatFileSize(selectedFile.size)}
                    </p>
                  </div>
                </div>
                <button
                  type="button"
                  disabled={uploading}
                  onClick={() => {
                    setSelectedFile(null);
                    setUploadProgress(0);
                  }}
                  aria-label="Remove selected file"
                  className="rounded-lg p-1.5 text-slate-400 hover:bg-slate-100 hover:text-rose-600 disabled:opacity-50 cursor-pointer"
                >
                  <Trash2 className="h-4 w-4" />
                </button>
              </div>

              {uploading ? (
                <div className="mt-4">
                  <div className="mb-1 flex items-center justify-between text-xs text-slate-600">
                    <span>Uploading &amp; extracting text...</span>
                    <span>{uploadProgress}%</span>
                  </div>
                  <div className="h-2 w-full overflow-hidden rounded-full bg-slate-100">
                    <div
                      className="h-full rounded-full bg-indigo-600 transition-all duration-150"
                      style={{ width: `${uploadProgress}%` }}
                    />
                  </div>
                </div>
              ) : null}

              <div className="mt-4">
                <Button
                  type="button"
                  fullWidth
                  isLoading={uploading}
                  onClick={handleUpload}
                >
                  {uploading ? "Uploading Resume..." : "Upload & Extract Text"}
                </Button>
              </div>
            </div>
          ) : null}
        </Card>

        <Card padding="md" className="lg:col-span-7">
          <CardHeader
            title="Extracted Text Preview"
            description="Review the plain text extracted from your uploaded PDF resume."
            action={
              uploadedResume ? (
                <span
                  className={`inline-flex items-center gap-1.5 rounded-full px-2.5 py-1 text-xs font-medium ${
                    uploadedResume.extraction_status === "extracted"
                      ? "border border-emerald-200 bg-emerald-50 text-emerald-700"
                      : "border border-amber-200 bg-amber-50 text-amber-800"
                  }`}
                >
                  {uploadedResume.extraction_status === "extracted" ? (
                    <CheckCircle2 className="h-3.5 w-3.5" />
                  ) : (
                    <TriangleAlert className="h-3.5 w-3.5" />
                  )}
                  {uploadedResume.extraction_status === "extracted"
                    ? "Extracted"
                    : "Scanned PDF"}
                </span>
              ) : null
            }
          />

          <div className="mt-5">
            {uploadedResume ? (
              <div className="space-y-4">
                <div className="flex flex-wrap items-center gap-x-4 gap-y-1 rounded-xl border border-slate-200 bg-slate-50/70 px-4 py-3 text-xs text-slate-600">
                  <span className="font-semibold text-slate-900">
                    {uploadedResume.file_name}
                  </span>
                  <span>{formatFileSize(uploadedResume.file_size)}</span>
                  <span>
                    {uploadedResume.page_count}{" "}
                    {uploadedResume.page_count === 1 ? "page" : "pages"}
                  </span>
                  <span>Uploaded {formatDateTime(uploadedResume.uploaded_at)}</span>
                </div>

                {uploadedResume.extraction_status === "scanned_no_text" ? (
                  <div className="rounded-xl border border-amber-200 bg-amber-50 p-4 text-sm text-amber-900">
                    {uploadedResume.extraction_message}
                  </div>
                ) : (
                  <pre className="max-h-[340px] overflow-y-auto whitespace-pre-wrap rounded-xl border border-slate-200 bg-slate-50 p-4 font-mono text-xs leading-relaxed text-slate-800">
                    {uploadedResume.extracted_text}
                  </pre>
                )}
              </div>
            ) : (
              <EmptyState
                icon={<FileText className="h-5 w-5" />}
                title="No resume preview yet"
                description="Upload a PDF resume on the left to inspect its extracted text, page count, and extraction status."
              />
            )}
          </div>
        </Card>
      </div>
    </section>
  );
}
