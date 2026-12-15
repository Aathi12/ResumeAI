export type ExtractionStatus = "extracted" | "scanned_no_text";

export interface ResumeItem {
  id: number;
  user_id: number;
  file_name: string;
  file_size: number;
  page_count: number;
  uploaded_at: string | null;
  extraction_status: ExtractionStatus;
  extraction_message: string;
  extracted_text?: string;
}

export interface UploadResumeResponse {
  message: string;
  resume: ResumeItem;
}

export interface ListResumesResponse {
  resumes: ResumeItem[];
}

export interface GetResumeResponse {
  resume: ResumeItem;
}

export interface ResumeTextResponse {
  resume_id: number;
  file_name: string;
  page_count: number;
  extraction_status: ExtractionStatus;
  extraction_message: string;
  extracted_text: string;
}
