export interface ResumeContactInfo {
  name: string;
  email: string;
  phone: string;
  location: string;
  links: string[];
}

export interface ResumeSkillGroup {
  category: string;
  items: string[];
}

export interface ResumeExperienceEntry {
  title: string;
  company: string;
  dates: string;
  location: string;
  bullets: string[];
  original_bullets?: string[];
}

export interface ResumeProjectEntry {
  name: string;
  dates: string;
  technologies: string;
  bullets: string[];
  original_bullets?: string[];
}

export interface ResumeEducationEntry {
  degree: string;
  institution: string;
  dates: string;
  details: string;
}

export interface StructuredResumeContent {
  contact: ResumeContactInfo;
  summary: string;
  skills: ResumeSkillGroup[];
  experience: ResumeExperienceEntry[];
  projects: ResumeProjectEntry[];
  education: ResumeEducationEntry[];
  certifications: string[];
}

export interface GeneratedResumeSummary {
  id: number;
  user_id: number;
  original_resume_id: number | null;
  job_description_id: number | null;
  original_resume_file_name: string;
  job_title: string;
  company_name: string;
  version_label: string;
  ats_score: number;
  original_ats_score: number;
  skill_match_score: number;
  keyword_match_score: number;
  similarity_score: number;
  matched_skills: string[];
  missing_skills: string[];
  verified_resume_skills: string[];
  disclaimer: string;
  created_at: string | null;
  updated_at: string | null;
}

export interface GeneratedResumeDetail extends GeneratedResumeSummary {
  job_description_text: string;
  structured_content: StructuredResumeContent;
  generated_text: string;
  tailoring_notes: string[];
}

export interface GenerateResumeRequest {
  resume_id: number;
  job_description_id?: number;
  job_title?: string;
  company_name?: string;
  job_description?: string;
  version_label?: string;
}

export interface GenerateResumeResponse {
  message: string;
  generated_resume: GeneratedResumeDetail;
}

export interface ListGeneratedResumesResponse {
  generated_resumes: GeneratedResumeSummary[];
  total: number;
  page: number;
  per_page: number;
}

export interface SingleGeneratedResumeResponse {
  generated_resume: GeneratedResumeDetail;
}

export interface UpdateGeneratedResumeRequest {
  version_label?: string;
  structured_content?: Pick<
    StructuredResumeContent,
    "summary" | "skills" | "experience" | "projects"
  >;
}
