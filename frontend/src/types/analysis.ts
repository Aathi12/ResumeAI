export interface AnalysisRequest {
  resume_id: number;
  job_description_id: number;
}

export interface AnalysisResultData {
  id: number;
  user_id: number;
  resume_id: number | null;
  job_description_id: number | null;
  overall_score: number;
  skill_match_score: number;
  keyword_match_score: number;
  similarity_score: number;
  matched_skills: string[];
  missing_skills: string[];
  recommendations: string[];
  resume_file_name: string;
  job_title: string;
  company_name: string;
  disclaimer: string;
  created_at: string | null;
}

export type AnalysisHistoryItem = AnalysisResultData;

export interface AnalysisResponse {
  message: string;
  analysis: AnalysisResultData;
}

export interface SingleAnalysisResponse {
  analysis: AnalysisResultData;
}

export interface AnalysisListResponse {
  analyses: AnalysisHistoryItem[];
  total: number;
  page: number;
  per_page: number;
}
